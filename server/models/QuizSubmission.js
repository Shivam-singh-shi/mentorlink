import mongoose from "mongoose";

const quizSubmissionSchema = new mongoose.Schema(
  {
    candidateName: {
      type: String,
      required: true,
      trim: true,
    },
    rollOrPhone: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    quizId: {
      type: String,
      default: "jee-main-2027-competition",
    },
    paymentId: {
      type: String,
      required: true,
      trim: true,
    },
    orderId: {
      type: String,
      default: "",
    },
    entryFeePaid: {
      type: Number,
      default: 49,
    },
    answers: {
      type: Map,
      of: String,
      default: {},
    },
    attemptedCount: {
      type: Number,
      default: 0,
    },
    sectionAttempted: {
      Physics: { type: Number, default: 0 },
      Chemistry: { type: Number, default: 0 },
      Mathematics: { type: Number, default: 0 },
    },
    timeTakenSeconds: {
      type: Number,
      default: 0,
    },
    tabSwitchCount: {
      type: Number,
      default: 0,
    },
    // Evaluated server-side for organizer use; not returned to public participants
    score: {
      type: Number,
      default: 0,
    },
    advScore: {
      type: Number,
      default: 0,
    },
    correctCount: {
      type: Number,
      default: 0,
    },
    wrongCount: {
      type: Number,
      default: 0,
    },
    unattemptedCount: {
      type: Number,
      default: 75,
    },
    sectionScores: {
      Physics: { type: Number, default: 0 },
      Chemistry: { type: Number, default: 0 },
      Mathematics: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

const QuizSubmission = mongoose.model("QuizSubmission", quizSubmissionSchema);

export default QuizSubmission;
