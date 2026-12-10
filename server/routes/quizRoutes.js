import express from "express";
import QuizSubmission from "../models/QuizSubmission.js";
import {
  QUIZ_META,
  QUIZ_QUESTIONS,
  ORGANIZER_ANSWER_KEY,
} from "../data/jee2027QuizData.js";

const router = express.Router();

const ADMIN_TOKEN = "admin-authenticated";
const VALID_OPTIONS = new Set(["A", "B", "C", "D"]);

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

// POST /api/quiz/submit — Save participant responses (answer key remains server-side only)
router.post("/submit", async (req, res) => {
  try {
    const { candidateName, rollOrPhone, email, answers, timeTakenSeconds } =
      req.body || {};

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

    const evaluation = evaluateSubmission(answers);
    const safeTime = Math.max(
      0,
      Math.min(QUIZ_META.durationMinutes * 60, Number(timeTakenSeconds) || 0)
    );

    const submission = await QuizSubmission.create({
      candidateName: candidateName.trim(),
      rollOrPhone: rollOrPhone.trim(),
      email: typeof email === "string" ? email.trim().toLowerCase() : "",
      quizId: QUIZ_META.id,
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
