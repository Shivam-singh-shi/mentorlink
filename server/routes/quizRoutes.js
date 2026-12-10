import express from "express";
import dotenv from "dotenv";
import Razorpay from "razorpay";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import Payment from "../models/Payment.js";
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
const getJwtSecret = () => process.env.JWT_SECRET || "mentorlink_quiz_secret";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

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

// GET /api/quiz — Public competition metadata & questions (NO answer key exposed)
router.get("/", (req, res) => {
  res.json({
    success: true,
    meta: QUIZ_META,
    questions: QUIZ_QUESTIONS,
  });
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

// POST /api/quiz/verify-entry — Verify ₹39 Razorpay payment & issue signed entry pass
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

    // Record ₹39 entry fee in Payments collection (avoid duplicate insert on retry)
    let paymentRecord = await Payment.findOne({ razorpayPaymentId: razorpay_payment_id });
    if (!paymentRecord) {
      paymentRecord = await Payment.create({
        userName: (candidateName || "Student").trim(),
        userEmail: (email && email.trim()) || `quiz_${Date.now()}@mentorlink.app`,
        userPhone: (rollOrPhone || "—").trim(),
        planTitle: "🏆 JEE Main 2027 Quiz Entry",
        amount: ENTRY_FEE_INR,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        status: "Success",
        durationDays: 1,
      });
    }

    const entryToken = jwt.sign(
      {
        quizId: QUIZ_META.id,
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
        candidateName: (candidateName || "Student").trim(),
        rollOrPhone: (rollOrPhone || "—").trim(),
        email: typeof email === "string" ? email.trim().toLowerCase() : "",
      },
      getJwtSecret(),
      { expiresIn: "12h" }
    );

    return res.status(200).json({
      success: true,
      message: "₹49 Entry Fee Verified! Competition unlocked.",
      entryToken,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
    });
  } catch (error) {
    console.error("Quiz verify-entry error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Payment verification failed" });
  }
});

// POST /api/quiz/admin/test-pass — Issue a free test entryToken for the Admin to test the quiz
router.post("/admin/test-pass", (req, res) => {
  if (req.headers["x-admin-token"] !== ADMIN_TOKEN) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const testId = `admin_test_${Date.now()}`;
  const entryToken = jwt.sign(
    {
      quizId: QUIZ_META.id,
      paymentId: testId,
      orderId: "admin_preview",
      isTestEntry: true,
      candidateName: "Admin Preview",
      rollOrPhone: "ADMIN-TEST",
      email: "",
    },
    getJwtSecret(),
    { expiresIn: "6h" }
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
      score: evaluation.score,
      advScore: evaluation.advScore,
      correctCount: evaluation.correctCount,
      wrongCount: evaluation.wrongCount,
      unattemptedCount: evaluation.unattemptedCount,
      sectionScores: evaluation.sectionScores,
    });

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

// GET /api/quiz/admin/submissions — Protected organizer leaderboard & entries
router.get("/admin/submissions", async (req, res) => {
  if (req.headers["x-admin-token"] !== ADMIN_TOKEN) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  try {
    const submissions = await QuizSubmission.find({ quizId: QUIZ_META.id })
      .sort({ score: -1, advScore: -1, timeTakenSeconds: 1, createdAt: 1 })
      .lean();

    return res.json({
      success: true,
      totalSubmissions: submissions.length,
      submissions,
    });
  } catch (error) {
    console.error("Admin quiz submissions error:", error);
    return res.json({
      success: true,
      totalSubmissions: 0,
      submissions: [],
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
