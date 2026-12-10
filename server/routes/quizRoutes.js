import express from "express";
import dotenv from "dotenv";
import Razorpay from "razorpay";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import Payment from "../models/Payment.js";
import QuizRegistration from "../models/QuizRegistration.js";
import QuizSubmission from "../models/QuizSubmission.js";
import {
  QUIZ_META,
  QUIZ_QUESTIONS,
  ORGANIZER_ANSWER_KEY,
} from "../data/jee2027QuizData.js";

dotenv.config();

const router = express.Router();

const ADMIN_TOKEN = "admin-authenticated";
const VALID_OPTIONS = new Set(["A", "B", "C", "D"]);
const ENTRY_FEE_INR = QUIZ_META.entryFee || 49;
const EXAM_START_MS = new Date(QUIZ_META.examStartIso).getTime();
const getJwtSecret = () => process.env.JWT_SECRET || "mentorlink_quiz_secret";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

function normalizePhoneOrRoll(value = "") {
  const trimmed = String(value).trim();
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : trimmed.toLowerCase();
}

function signEntryToken(payload, expiresIn = "30d") {
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

async function generateExamCredentials() {
  const count = await QuizRegistration.countDocuments({ quizId: QUIZ_META.id });
  let examId = `ML27-${1001 + count}`;
  // Ensure uniqueness if any entries were deleted or concurrent
  while (await QuizRegistration.exists({ examId })) {
    examId = `ML27-${crypto.randomInt(1001, 9999)}`;
  }
  const examPassword = String(crypto.randomInt(100000, 999999));
  return { examId, examPassword };
}

function evaluateSubmission(rawAnswers = {}) {
  const cleanAnswers = {};
  const sectionAttempted = { Physics: 0, Chemistry: 0, Mathematics: 0 };
  const sectionScores = { Physics: 0, Chemistry: 0, Mathematics: 0 };

  let attemptedCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let score = 0;
  let advScore = 0;

  for (const q of QUIZ_QUESTIONS) {
    const key = String(q.number);
    const chosen =
      typeof rawAnswers[key] === "string"
        ? rawAnswers[key].trim().toUpperCase()
        : "";

    if (!VALID_OPTIONS.has(chosen)) {
      continue;
    }

    cleanAnswers[key] = chosen;
    attemptedCount += 1;
    sectionAttempted[q.section] += 1;

    const correctOpt = ORGANIZER_ANSWER_KEY[q.number];
    if (chosen === correctOpt) {
      correctCount += 1;
      score += QUIZ_META.correctMarks;
      sectionScores[q.section] += QUIZ_META.correctMarks;
      if (q.tag === "JEE Adv") {
        advScore += QUIZ_META.correctMarks;
      }
    } else {
      wrongCount += 1;
      score += QUIZ_META.wrongMarks;
      sectionScores[q.section] += QUIZ_META.wrongMarks;
      if (q.tag === "JEE Adv") {
        advScore += QUIZ_META.wrongMarks;
      }
    }
  }

  return {
    cleanAnswers,
    attemptedCount,
    sectionAttempted,
    correctCount,
    wrongCount,
    unattemptedCount: QUIZ_QUESTIONS.length - attemptedCount,
    score,
    advScore,
    sectionScores,
  };
}

// GET /api/quiz — Public competition metadata + unlock status (questions withheld until 19 Dec 10:00 AM IST)
router.get("/", async (req, res) => {
  const now = Date.now();
  let registeredCount = 0;
  try {
    registeredCount = await QuizRegistration.countDocuments({ quizId: QUIZ_META.id });
  } catch {
    registeredCount = 0;
  }
  res.json({
    success: true,
    meta: QUIZ_META,
    registeredCount,
    serverNow: new Date(now).toISOString(),
    isUnlocked: now >= EXAM_START_MS,
  });
});

// POST /api/quiz/paper — Unlock & fetch the 75 questions once 19 Dec 10:00 AM IST arrives (or Admin Test Mode)
router.post("/paper", async (req, res) => {
  try {
    const { entryToken } = req.body || {};
    if (!entryToken) {
      return res.status(403).json({
        success: false,
        message: "₹49 registration is required to access the competition paper.",
      });
    }

    let decodedPass;
    try {
      decodedPass = jwt.verify(entryToken, getJwtSecret());
    } catch {
      return res.status(403).json({
        success: false,
        message: "Invalid or expired entry pass. Please retrieve your seat using Roll/Mobile.",
      });
    }

    if (decodedPass.quizId !== QUIZ_META.id || !decodedPass.paymentId) {
      return res.status(403).json({
        success: false,
        message: "Entry pass is not valid for this competition.",
      });
    }

    const isTestEntry = Boolean(decodedPass.isTestEntry);
    const now = Date.now();
    if (!isTestEntry && now < EXAM_START_MS) {
      return res.status(403).json({
        success: false,
        locked: true,
        serverNow: new Date(now).toISOString(),
        examStartIso: QUIZ_META.examStartIso,
        message: `Test unlocks on ${QUIZ_META.examDate} at ${QUIZ_META.examTime}.`,
      });
    }

    if (!isTestEntry) {
      const existingSubmission = await QuizSubmission.findOne({
        paymentId: decodedPass.paymentId,
      }).lean();
      if (existingSubmission) {
        return res.status(409).json({
          success: false,
          alreadySubmitted: true,
          message: "You have already submitted your competition paper.",
        });
      }
    }

    return res.json({
      success: true,
      meta: QUIZ_META,
      questions: QUIZ_QUESTIONS,
      serverNow: new Date(now).toISOString(),
    });
  } catch (error) {
    console.error("Quiz paper unlock error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load competition paper." });
  }
});

// POST /api/quiz/create-entry-order — Create ₹49 Razorpay order for quiz participation
router.post("/create-entry-order", async (req, res) => {
  try {
    const { candidateName, rollOrPhone } = req.body || {};

    if (!candidateName || !candidateName.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Candidate name is required" });
    }
    if (!rollOrPhone || !rollOrPhone.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Roll number or phone is required" });
    }

    const normalizedPhone = normalizePhoneOrRoll(rollOrPhone);
    const existingReg = await QuizRegistration.findOne({
      quizId: QUIZ_META.id,
      normalizedPhone,
    }).lean();

    if (existingReg) {
      return res.status(409).json({
        success: false,
        alreadyRegistered: true,
        message:
          "This Roll / Mobile number is already registered & paid! Use 'Already Registered?' to view your Admit Card & unlock countdown.",
      });
    }

    const order = await razorpay.orders.create({
      amount: ENTRY_FEE_INR * 100, // ₹49 -> 4900 paise
      currency: "INR",
      receipt: `quiz_${Date.now()}`,
      notes: {
        quizId: QUIZ_META.id,
        candidateName: candidateName.trim(),
        rollOrPhone: rollOrPhone.trim(),
      },
    });

    return res.status(200).json({
      success: true,
      order,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error("Quiz create-entry-order error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to initialize ₹49 entry payment",
    });
  }
});

// POST /api/quiz/verify-entry — Verify ₹49 Razorpay payment, save registration & issue entry pass
router.post("/verify-entry", async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      candidateName,
      rollOrPhone,
      email,
    } = req.body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res
        .status(400)
        .json({ success: false, message: "Missing payment verification details" });
    }

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid payment signature" });
    }

    const cleanName = (candidateName || "Student").trim();
    const cleanRoll = (rollOrPhone || "—").trim();
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    let paymentRecord = await Payment.findOne({ razorpayPaymentId: razorpay_payment_id });
    if (!paymentRecord) {
      paymentRecord = await Payment.create({
        userName: cleanName,
        userEmail: cleanEmail || `quiz_${Date.now()}@mentorlink.app`,
        userPhone: cleanRoll,
        planTitle: "🏆 JEE Main 2027 Quiz Entry",
        amount: ENTRY_FEE_INR,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        status: "Success",
        durationDays: 1,
      });
    }

    let registration = await QuizRegistration.findOne({
      paymentId: razorpay_payment_id,
    });
    if (!registration) {
      const { examId, examPassword } = await generateExamCredentials();
      registration = await QuizRegistration.create({
        candidateName: cleanName,
        rollOrPhone: cleanRoll,
        normalizedPhone: normalizePhoneOrRoll(cleanRoll),
        email: cleanEmail,
        quizId: QUIZ_META.id,
        examId,
        examPassword,
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
        amountPaid: ENTRY_FEE_INR,
      });
    } else if (!registration.examId || !registration.examPassword) {
      const { examId, examPassword } = await generateExamCredentials();
      registration.examId = registration.examId || examId;
      registration.examPassword = registration.examPassword || examPassword;
      await registration.save();
    }

    const entryToken = signEntryToken({
      quizId: QUIZ_META.id,
      examId: registration.examId,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
      candidateName: cleanName,
      rollOrPhone: cleanRoll,
      email: cleanEmail,
    });

    const now = Date.now();
    return res.status(200).json({
      success: true,
      message: "₹49 Entry Fee Verified! Your Admit Card is generated.",
      entryToken,
      examId: registration.examId,
      examPassword: registration.examPassword,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
      candidateName: cleanName,
      rollOrPhone: cleanRoll,
      email: cleanEmail,
      isUnlocked: now >= EXAM_START_MS,
      serverNow: new Date(now).toISOString(),
    });
  } catch (error) {
    console.error("Quiz verify-entry error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Payment verification failed" });
  }
});

// POST /api/quiz/lookup-registration — Login with generated Admit Card ID + Password (or Mobile/Payment ID)
router.post("/lookup-registration", async (req, res) => {
  try {
    const { query, password } = req.body || {};
    const raw = String(query || "").trim();
    if (!raw) {
      return res.status(400).json({
        success: false,
        message: "Please enter your Admit Card ID (ML27-...) or registered Mobile Number.",
      });
    }

    const normalized = normalizePhoneOrRoll(raw);
    const registration = await QuizRegistration.findOne({
      quizId: QUIZ_META.id,
      $or: [
        { examId: raw.toUpperCase() },
        { paymentId: raw },
        { normalizedPhone: normalized },
        { rollOrPhone: raw },
      ],
    });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: "No ₹49 registration found for this Admit Card ID or Mobile Number.",
      });
    }

    // Backfill ID/Password if this registration was created before credentials were enabled
    if (!registration.examId || !registration.examPassword) {
      const { examId, examPassword } = await generateExamCredentials();
      registration.examId = registration.examId || examId;
      registration.examPassword = registration.examPassword || examPassword;
      await registration.save();
    } else {
      const providedPass = String(password || "").trim();
      if (!providedPass || providedPass !== registration.examPassword) {
        return res.status(401).json({
          success: false,
          message: "Incorrect Admit Card Password. Check your saved Admit Card or contact Admin.",
        });
      }
    }

    if (registration.hasSubmitted) {
      const submission = await QuizSubmission.findOne({
        paymentId: registration.paymentId,
      }).lean();

      return res.status(200).json({
        success: true,
        alreadySubmitted: true,
        receipt: submission
          ? {
              submissionId: submission._id,
              paymentId: submission.paymentId,
              entryFeePaid: submission.entryFeePaid,
              candidateName: submission.candidateName,
              rollOrPhone: submission.rollOrPhone,
              email: submission.email,
              attemptedCount: submission.attemptedCount,
              totalQuestions: QUIZ_QUESTIONS.length,
              sectionAttempted: submission.sectionAttempted,
              timeTakenSeconds: submission.timeTakenSeconds,
              submittedAt: submission.createdAt,
            }
          : null,
      });
    }

    const entryToken = signEntryToken({
      quizId: QUIZ_META.id,
      examId: registration.examId || "",
      paymentId: registration.paymentId,
      orderId: registration.orderId || "",
      candidateName: registration.candidateName,
      rollOrPhone: registration.rollOrPhone,
      email: registration.email || "",
    });

    const now = Date.now();
    return res.status(200).json({
      success: true,
      alreadySubmitted: false,
      entryToken,
      examId: registration.examId || "",
      examPassword: registration.examPassword || "",
      paymentId: registration.paymentId,
      orderId: registration.orderId || "",
      candidateName: registration.candidateName,
      rollOrPhone: registration.rollOrPhone,
      email: registration.email || "",
      isUnlocked: now >= EXAM_START_MS,
      serverNow: new Date(now).toISOString(),
    });
  } catch (error) {
    console.error("Lookup registration error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to look up registration." });
  }
});

// POST /api/quiz/admin/test-pass — Issue a free test entryToken for the Admin to test the quiz anytime
router.post("/admin/test-pass", (req, res) => {
  if (req.headers["x-admin-token"] !== ADMIN_TOKEN) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const testId = `admin_test_${Date.now()}`;
  const entryToken = signEntryToken(
    {
      quizId: QUIZ_META.id,
      paymentId: testId,
      orderId: "admin_preview",
      isTestEntry: true,
      candidateName: "Admin Preview",
      rollOrPhone: "ADMIN-TEST",
      email: "",
    },
    "6h"
  );

  return res.status(200).json({
    success: true,
    entryToken,
    paymentId: testId,
    isTestEntry: true,
  });
});

// POST /api/quiz/submit — Save participant responses (requires verified ₹49 entryToken)
router.post("/submit", async (req, res) => {
  try {
    const {
      entryToken,
      candidateName,
      rollOrPhone,
      email,
      answers,
      timeTakenSeconds,
      tabSwitchCount,
    } = req.body || {};

    if (!entryToken) {
      return res.status(403).json({
        success: false,
        message: "₹49 entry fee payment is required before submitting.",
      });
    }

    let decodedPass;
    try {
      decodedPass = jwt.verify(entryToken, getJwtSecret());
    } catch {
      return res.status(403).json({
        success: false,
        message: "Invalid or expired quiz entry pass.",
      });
    }

    if (decodedPass.quizId !== QUIZ_META.id || !decodedPass.paymentId) {
      return res.status(403).json({
        success: false,
        message: "Entry pass is not valid for this competition.",
      });
    }

    const isTestEntry = Boolean(decodedPass.isTestEntry);
    if (!isTestEntry && Date.now() < EXAM_START_MS) {
      return res.status(403).json({
        success: false,
        message: `Competition unlocks on ${QUIZ_META.examDate} at ${QUIZ_META.examTime}.`,
      });
    }

    // Prevent reusing the same ₹49 payment for multiple submissions
    const existingSubmission = await QuizSubmission.findOne({
      paymentId: decodedPass.paymentId,
    });
    if (existingSubmission) {
      return res.status(409).json({
        success: false,
        message: "This ₹49 entry pass has already been used to submit the quiz.",
      });
    }

    const finalName = (candidateName || decodedPass.candidateName || "").trim();
    const finalRoll = (rollOrPhone || decodedPass.rollOrPhone || "").trim();
    const finalEmail =
      (typeof email === "string" ? email.trim().toLowerCase() : "") ||
      decodedPass.email ||
      "";

    if (!finalName || !finalRoll) {
      return res
        .status(400)
        .json({ success: false, message: "Candidate details are required" });
    }

    const evaluation = evaluateSubmission(answers);
    const safeTime = Math.max(
      0,
      Math.min(QUIZ_META.durationMinutes * 60, Number(timeTakenSeconds) || 0)
    );
    const safeTabSwitches = Math.max(0, Math.min(999, Number(tabSwitchCount) || 0));

    const submission = await QuizSubmission.create({
      candidateName: finalName,
      rollOrPhone: finalRoll,
      email: finalEmail,
      quizId: QUIZ_META.id,
      paymentId: decodedPass.paymentId,
      orderId: decodedPass.orderId || "",
      entryFeePaid: isTestEntry ? 0 : ENTRY_FEE_INR,
      answers: evaluation.cleanAnswers,
      attemptedCount: evaluation.attemptedCount,
      sectionAttempted: evaluation.sectionAttempted,
      timeTakenSeconds: safeTime,
      tabSwitchCount: safeTabSwitches,
      score: evaluation.score,
      advScore: evaluation.advScore,
      correctCount: evaluation.correctCount,
      wrongCount: evaluation.wrongCount,
      unattemptedCount: evaluation.unattemptedCount,
      sectionScores: evaluation.sectionScores,
    });

    if (!isTestEntry) {
      await QuizRegistration.findOneAndUpdate(
        { paymentId: decodedPass.paymentId },
        { hasSubmitted: true }
      );
    }

    return res.status(201).json({
      success: true,
      message: "Your quiz response has been recorded successfully.",
      receipt: {
        submissionId: submission._id,
        paymentId: submission.paymentId,
        entryFeePaid: submission.entryFeePaid,
        candidateName: submission.candidateName,
        rollOrPhone: submission.rollOrPhone,
        email: submission.email,
        attemptedCount: submission.attemptedCount,
        totalQuestions: QUIZ_QUESTIONS.length,
        sectionAttempted: submission.sectionAttempted,
        timeTakenSeconds: submission.timeTakenSeconds,
        submittedAt: submission.createdAt,
      },
    });
  } catch (error) {
    console.error("Quiz submit error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to submit quiz. Please try again." });
  }
});

// GET /api/quiz/admin/submissions — Protected organizer leaderboard, entries & paid registrations
router.get("/admin/submissions", async (req, res) => {
  if (req.headers["x-admin-token"] !== ADMIN_TOKEN) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  try {
    const [submissions, registrations] = await Promise.all([
      QuizSubmission.find({ quizId: QUIZ_META.id })
        .sort({ score: -1, advScore: -1, timeTakenSeconds: 1, createdAt: 1 })
        .lean(),
      QuizRegistration.find({ quizId: QUIZ_META.id })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    return res.json({
      success: true,
      totalSubmissions: submissions.length,
      totalRegistrations: registrations.length,
      submissions,
      registrations,
    });
  } catch (error) {
    console.error("Admin quiz submissions error:", error);
    return res.json({
      success: true,
      totalSubmissions: 0,
      totalRegistrations: 0,
      submissions: [],
      registrations: [],
    });
  }
});

// DELETE /api/quiz/admin/submissions/:id — Protected delete single submission
router.delete("/admin/submissions/:id", async (req, res) => {
  if (req.headers["x-admin-token"] !== ADMIN_TOKEN) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  try {
    await QuizSubmission.findByIdAndDelete(req.params.id);
    return res.json({ success: true, message: "Submission deleted" });
  } catch (error) {
    console.error("Delete submission error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to delete submission" });
  }
});

export default router;
