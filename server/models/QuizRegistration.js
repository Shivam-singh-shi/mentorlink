import mongoose from "mongoose";

const quizRegistrationSchema = new mongoose.Schema(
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
      index: true,
    },
    normalizedPhone: {
      type: String,
      trim: true,
      index: true,
      default: "",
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
    examId: {
      type: String,
      trim: true,
      uppercase: true,
      index: true,
      default: "",
    },
    examPassword: {
      type: String,
      trim: true,
      default: "",
    },
    paymentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    orderId: {
      type: String,
      default: "",
    },
    amountPaid: {
      type: Number,
      default: 49,
    },
    hasSubmitted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

const QuizRegistration = mongoose.model("QuizRegistration", quizRegistrationSchema);

export default QuizRegistration;
