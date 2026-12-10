import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../services/api";
import { loadRazorpaySDK } from "../utils/payment";
import FormattedText from "../components/quiz/FormattedText";
import prizePoster from "../assets/images/jeemain-prize.png";

const STORAGE_KEY = "mentorlink_jee2027_quiz_state_v1";
const ENTRY_PASS_KEY = "mentorlink_jee2027_entry_pass_v1";

const TAG_STYLES = {
  PYQ: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  "JEE Adv": "bg-purple-500/20 text-purple-300 border-purple-500/40",
  Core: "bg-zinc-700/40 text-gray-300 border-zinc-600/50",
};

const formatTimer = (totalSeconds) => {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
};

const formatDurationReadable = (totalSeconds) => {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
};

const JeeQuiz = () => {
  const [meta, setMeta] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loadingPaper, setLoadingPaper] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Phases: "lobby" | "exam" | "submitted"
  const [phase, setPhase] = useState("lobby");

  // Candidate registration & ₹39 entry pass
  const [candidateName, setCandidateName] = useState("");
  const [rollOrPhone, setRollOrPhone] = useState("");
  const [email, setEmail] = useState("");
  const [agreedRules, setAgreedRules] = useState(false);
  const [entryPass, setEntryPass] = useState(null);
  const [payingEntry, setPayingEntry] = useState(false);
  const isAdminLoggedIn = Boolean(localStorage.getItem("adminToken"));

  // Exam state
  const [currentIndex, setCurrentIndex] = useState(0); // 0..74
  const [answers, setAnswers] = useState({}); // { "1": "B", ... }
  const [visited, setVisited] = useState({ 1: true }); // { 1: true, ... }
  const [marked, setMarked] = useState({}); // { 1: true, ... }
  const [secondsLeft, setSecondsLeft] = useState(180 * 60);
  const [paletteOpenMobile, setPaletteOpenMobile] = useState(false);

  // Submission state
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const autoSubmittedRef = useRef(false);

  // Load question paper from backend (answer key never sent by API)
  const fetchQuizPaper = async () => {
    setLoadingPaper(true);
    setLoadError("");
    try {
      const res = await api.get("/quiz");
      if (res.data?.success && Array.isArray(res.data.questions)) {
        setMeta(res.data.meta);
        setQuestions(res.data.questions);

        // Restore paid entry pass if available
        let restoredPass = null;
        const passRaw = localStorage.getItem(ENTRY_PASS_KEY);
        if (passRaw) {
          try {
            const parsedPass = JSON.parse(passRaw);
            if (parsedPass?.entryToken && parsedPass?.paymentId) {
              restoredPass = parsedPass;
              setEntryPass(parsedPass);
              if (parsedPass.candidateName) setCandidateName(parsedPass.candidateName);
              if (parsedPass.rollOrPhone) setRollOrPhone(parsedPass.rollOrPhone);
              if (parsedPass.email) setEmail(parsedPass.email);
            }
          } catch {
            localStorage.removeItem(ENTRY_PASS_KEY);
          }
        }

        // Restore in-progress exam if present (only if paid pass exists)
        const savedRaw = localStorage.getItem(STORAGE_KEY);
        if (savedRaw && restoredPass) {
          try {
            const saved = JSON.parse(savedRaw);
            if (saved?.phase === "exam" && saved.candidateName && saved.rollOrPhone) {
              setCandidateName(saved.candidateName);
              setRollOrPhone(saved.rollOrPhone);
              setEmail(saved.email || "");
              setAnswers(saved.answers || {});
              setVisited(saved.visited || { 1: true });
              setMarked(saved.marked || {});
              setCurrentIndex(saved.currentIndex || 0);
              const elapsed = Math.floor((Date.now() - (saved.lastSavedAt || Date.now())) / 1000);
              const remaining = Math.max(0, (saved.secondsLeft ?? res.data.meta.durationMinutes * 60) - elapsed);
              setSecondsLeft(remaining);
              setPhase("exam");
            }
          } catch {
            localStorage.removeItem(STORAGE_KEY);
          }
        }
      } else {
        setLoadError("Unable to load competition paper.");
      }
    } catch (err) {
      console.error("Fetch quiz error:", err);
      setLoadError("Server se quiz load nahi ho pa raha. Please check connection and retry.");
    } finally {
      setLoadingPaper(false);
    }
  };

  useEffect(() => {
    fetchQuizPaper();
  }, []);

  // Persist active exam progress in localStorage
  useEffect(() => {
    if (phase !== "exam") return;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        phase,
        candidateName,
        rollOrPhone,
        email,
        answers,
        visited,
        marked,
        currentIndex,
        secondsLeft,
        lastSavedAt: Date.now(),
      })
    );
  }, [phase, candidateName, rollOrPhone, email, answers, visited, marked, currentIndex, secondsLeft]);

  // Countdown timer
  useEffect(() => {
    if (phase !== "exam") return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [phase]);

  // Auto-submit when timer hits 0
  useEffect(() => {
    if (phase === "exam" && secondsLeft === 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      toast("Time is up! Submitting your competition paper...", { icon: "⏱️" });
      handleSubmitQuiz();
    }
  }, [phase, secondsLeft]);

  const activeQuestion = questions[currentIndex] || null;

  // Group question indices by section
  const sectionRanges = useMemo(() => {
    if (!questions.length) return [];
    const names = ["Physics", "Chemistry", "Mathematics"];
    return names
      .map((name) => {
        const list = questions
          .map((q, idx) => ({ ...q, idx }))
          .filter((q) => q.section === name);
        return {
          name,
          items: list,
          startIdx: list[0]?.idx ?? 0,
        };
      })
      .filter((s) => s.items.length > 0);
  }, [questions]);

  const statsSummary = useMemo(() => {
    let answered = 0;
    let notAnswered = 0;
    let markedOnly = 0;
    let answeredAndMarked = 0;
    let notVisited = 0;

    const bySection = {
      Physics: { total: 0, answered: 0 },
      Chemistry: { total: 0, answered: 0 },
      Mathematics: { total: 0, answered: 0 },
    };

    for (const q of questions) {
      const key = String(q.number);
      const isAns = Boolean(answers[key]);
      const isMarked = Boolean(marked[q.number]);
      const isVisited = Boolean(visited[q.number]);

      if (bySection[q.section]) {
        bySection[q.section].total += 1;
        if (isAns) bySection[q.section].answered += 1;
      }

      if (!isVisited && !isAns && !isMarked) {
        notVisited += 1;
      } else if (isAns && isMarked) {
        answeredAndMarked += 1;
        answered += 1;
      } else if (isAns) {
        answered += 1;
      } else if (isMarked) {
        markedOnly += 1;
      } else {
        notAnswered += 1;
      }
    }

    return {
      answered,
      notAnswered,
      markedOnly,
      answeredAndMarked,
      notVisited,
      bySection,
    };
  }, [questions, answers, marked, visited]);

  const goToQuestion = (idx) => {
    if (idx < 0 || idx >= questions.length) return;
    const targetQ = questions[idx];
    setCurrentIndex(idx);
    setVisited((prev) => ({ ...prev, [targetQ.number]: true }));
    setPaletteOpenMobile(false);
  };

  const beginExamSession = () => {
    autoSubmittedRef.current = false;
    setCurrentIndex(0);
    setVisited({ 1: true });
    setSecondsLeft((meta?.durationMinutes || 180) * 60);
    setPhase("exam");
  };

  const handleAdminTestStart = async () => {
    setPayingEntry(true);
    try {
      const res = await api.post(
        "/quiz/admin/test-pass",
        {},
        { headers: { "x-admin-token": "admin-authenticated" } }
      );
      if (res.data?.success && res.data?.entryToken) {
        const testName = candidateName.trim() || "Admin Test";
        const testRoll = rollOrPhone.trim() || "ADMIN-PREVIEW";
        const testPass = {
          entryToken: res.data.entryToken,
          paymentId: res.data.paymentId,
          isTestEntry: true,
          candidateName: testName,
          rollOrPhone: testRoll,
          email: email.trim(),
        };
        setCandidateName(testName);
        setRollOrPhone(testRoll);
        setEntryPass(testPass);
        localStorage.setItem(ENTRY_PASS_KEY, JSON.stringify(testPass));
        toast.success("Admin Test Mode unlocked! Testing all 75 questions.");
        beginExamSession();
      } else {
        toast.error("Could not start Admin Test Mode.");
      }
    } catch (err) {
      console.error("Admin test pass error:", err);
      toast.error("Admin authorization failed. Please re-login at /admin.");
    } finally {
      setPayingEntry(false);
    }
  };

  const handleStartCompetition = async (e) => {
    e.preventDefault();
    if (!candidateName.trim()) {
      toast.error("Please enter your full name");
      return;
    }
    if (!rollOrPhone.trim()) {
      toast.error("Please enter your Roll Number or Mobile Number");
      return;
    }
    if (!agreedRules) {
      toast.error("Please accept the competition rules to begin");
      return;
    }

    // If ₹39 entry fee already verified, start immediately
    if (entryPass?.entryToken) {
      beginExamSession();
      return;
    }

    // Otherwise open Razorpay checkout for ₹39 entry fee
    setPayingEntry(true);
    try {
      const sdkLoaded = await loadRazorpaySDK();
      if (!sdkLoaded) {
        toast.error("Failed to load Razorpay. Check your internet connection.");
        setPayingEntry(false);
        return;
      }

      const { data } = await api.post("/quiz/create-entry-order", {
        candidateName: candidateName.trim(),
        rollOrPhone: rollOrPhone.trim(),
      });

      if (!data?.success || !data?.order) {
        toast.error(data?.message || "Could not create payment order.");
        setPayingEntry(false);
        return;
      }

      const razorpayKey = data.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (!razorpayKey) {
        toast.error("Razorpay key is not configured.");
        setPayingEntry(false);
        return;
      }

      const cleanPhone = rollOrPhone.replace(/\D/g, "").slice(-10);

      const options = {
        key: razorpayKey,
        amount: data.order.amount,
        currency: data.order.currency || "INR",
        name: "MentorLink",
        description: "JEE Main 2027 Quiz Competition Entry Fee (₹49)",
        order_id: data.order.id,
        config: {
          display: {
            blocks: {
              upi_block: {
                name: "Pay via UPI App",
                instruments: [
                  {
                    method: "upi",
                    flows: ["intent", "collect", "qr"],
                    apps: ["google_pay", "phonepe", "paytm", "bhim"],
                  },
                ],
              },
              other: {
                name: "Other Payment Methods",
                instruments: [
                  { method: "card" },
                  { method: "netbanking" },
                  { method: "wallet" },
                ],
              },
            },
            sequence: ["block.upi_block", "block.other"],
            preferences: {
              show_default_blocks: false,
            },
          },
        },
        handler: async (response) => {
          try {
            const verifyRes = await api.post("/quiz/verify-entry", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              candidateName: candidateName.trim(),
              rollOrPhone: rollOrPhone.trim(),
              email: email.trim(),
            });

            if (verifyRes.data?.success && verifyRes.data?.entryToken) {
              const verifiedPass = {
                entryToken: verifyRes.data.entryToken,
                paymentId: verifyRes.data.paymentId,
                candidateName: candidateName.trim(),
                rollOrPhone: rollOrPhone.trim(),
                email: email.trim(),
              };
              setEntryPass(verifiedPass);
              localStorage.setItem(ENTRY_PASS_KEY, JSON.stringify(verifiedPass));
              toast.success("₹49 Entry Fee Paid! Starting Competition...");
              beginExamSession();
            } else {
              toast.error(verifyRes.data?.message || "Payment verification failed.");
            }
          } catch (err) {
            console.error("Verify entry error:", err);
            toast.error(err.response?.data?.message || "Payment verification failed.");
          } finally {
            setPayingEntry(false);
          }
        },
        prefill: {
          name: candidateName.trim(),
          email: email.trim() || "student@mentorlink.app",
          contact: cleanPhone.length === 10 ? cleanPhone : "9999999999",
        },
        modal: {
          confirm_close: true,
          ondismiss: () => setPayingEntry(false),
        },
        theme: {
          color: "#facc15",
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (response) => {
        toast.error(response.error?.description || "Payment failed. Please try again.");
        setPayingEntry(false);
      });
      rzp.open();
    } catch (err) {
      console.error("Quiz payment error:", err);
      toast.error(err.response?.data?.message || "Payment initialization failed.");
      setPayingEntry(false);
    }
  };

  const selectOption = (optKey) => {
    if (!activeQuestion) return;
    const qKey = String(activeQuestion.number);
    setAnswers((prev) => ({ ...prev, [qKey]: optKey }));
    setVisited((prev) => ({ ...prev, [activeQuestion.number]: true }));
  };

  const handleClearResponse = () => {
    if (!activeQuestion) return;
    const qKey = String(activeQuestion.number);
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[qKey];
      return next;
    });
    setMarked((prev) => {
      const next = { ...prev };
      delete next[activeQuestion.number];
      return next;
    });
  };

  const handleSaveAndNext = () => {
    if (!activeQuestion) return;
    // Remove review flag if saving normally
    setMarked((prev) => {
      if (!prev[activeQuestion.number]) return prev;
      const next = { ...prev };
      delete next[activeQuestion.number];
      return next;
    });
    if (currentIndex < questions.length - 1) {
      goToQuestion(currentIndex + 1);
    }
  };

  const handleMarkAndNext = () => {
    if (!activeQuestion) return;
    setMarked((prev) => ({ ...prev, [activeQuestion.number]: true }));
    if (currentIndex < questions.length - 1) {
      goToQuestion(currentIndex + 1);
    }
  };

  const handleSubmitQuiz = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const totalDuration = (meta?.durationMinutes || 180) * 60;
      const timeTakenSeconds = Math.max(0, totalDuration - secondsLeft);

      const res = await api.post("/quiz/submit", {
        entryToken: entryPass?.entryToken,
        candidateName: candidateName.trim(),
        rollOrPhone: rollOrPhone.trim(),
        email: email.trim(),
        answers,
        timeTakenSeconds,
      });

      if (res.data?.success) {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(ENTRY_PASS_KEY);
        setEntryPass(null);
        setReceipt(res.data.receipt);
        setShowSubmitModal(false);
        setPhase("submitted");
        toast.success("Competition paper submitted successfully!");
      } else {
        toast.error(res.data?.message || "Submission failed");
      }
    } catch (err) {
      console.error("Quiz submit error:", err);
      toast.error(err.response?.data?.message || "Server error while submitting. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const getPaletteButtonClass = (q, idx) => {
    const isCurrent = idx === currentIndex;
    const isAns = Boolean(answers[String(q.number)]);
    const isMarked = Boolean(marked[q.number]);
    const isVisited = Boolean(visited[q.number]);

    let style = "bg-zinc-800/80 text-gray-400 border-zinc-700 hover:border-gray-500";
    if (isAns && isMarked) {
      style = "bg-purple-600/80 text-white border-emerald-400 ring-1 ring-emerald-400";
    } else if (isAns) {
      style = "bg-emerald-600 text-white border-emerald-500";
    } else if (isMarked) {
      style = "bg-purple-600 text-white border-purple-400";
    } else if (isVisited) {
      style = "bg-red-600/80 text-white border-red-500";
    }

    if (isCurrent) {
      style += " ring-2 ring-yellow-400 ring-offset-2 ring-offset-[#0f1017] scale-105";
    }
    return style;
  };

  if (loadingPaper) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400 font-medium">Loading JEE Main 2027 Quiz Competition...</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center px-4 text-white">
        <div className="max-w-md w-full bg-white/5 border border-red-500/30 rounded-3xl p-8 text-center">
          <p className="text-3xl mb-3">⚠️</p>
          <h2 className="text-xl font-bold mb-2">Unable to Load Quiz</h2>
          <p className="text-gray-400 text-sm mb-6">{loadError}</p>
          <button
            onClick={fetchQuizPaper}
            className="bg-yellow-400 text-black font-bold px-6 py-3 rounded-xl hover:bg-yellow-300 transition cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // PHASE 1: COMPETITION LOBBY & INSTRUCTIONS
  // ─────────────────────────────────────────────────────────────
  if (phase === "lobby") {
    return (
      <div className="min-h-screen bg-[#0a0a0f] text-white py-10 px-4 sm:px-6 relative overflow-hidden">
        <div className="fixed top-[-150px] left-[-100px] w-[420px] h-[420px] bg-yellow-400 opacity-10 rounded-full blur-[130px] pointer-events-none" />
        <div className="fixed bottom-[-120px] right-[-100px] w-[380px] h-[380px] bg-blue-500 opacity-10 rounded-full blur-[130px] pointer-events-none" />

        <div className="max-w-6xl mx-auto relative z-10">
          {/* Header Banner */}
          <div className="text-center mb-10">
            <div className="flex flex-wrap items-center justify-center gap-2.5 mb-4">
              <span className="inline-flex items-center gap-2 bg-yellow-400/10 border border-yellow-400/30 text-yellow-400 text-xs font-bold px-4 py-1.5 rounded-full uppercase tracking-widest">
                🏆 {meta?.edition}
              </span>
              <span className="inline-flex items-center gap-2 bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold px-4 py-1.5 rounded-full">
                📅 {meta?.examDate || "19 December 2026"} • {meta?.examTime || "10:00 AM IST"}
              </span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
              {meta?.title}
            </h1>
            <p className="text-gray-400 mt-3 text-sm sm:text-base max-w-2xl mx-auto">
              {meta?.subtitle}
            </p>
          </div>

          {/* Official Prize Poster */}
          <div className="mb-8 max-w-4xl mx-auto rounded-3xl overflow-hidden border-2 border-yellow-400/40 bg-black shadow-[0_0_60px_rgba(250,204,21,0.15)]">
            <img
              src={prizePoster}
              alt="JEE Main 2027 Quiz Competition Prizes Poster"
              className="w-full h-auto object-contain"
            />
          </div>

          {/* Highlights Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            {[
              { label: "Entry Fee", value: `₹${meta?.entryFee || 49} Only`, icon: "🎟️" },
              { label: "Total Questions", value: `${meta?.totalQuestions} MCQs`, icon: "📝" },
              { label: "Maximum Marks", value: `${meta?.maxMarks} Marks`, icon: "🎯" },
              { label: "Duration", value: `${meta?.durationMinutes} Minutes`, icon: "⏱️" },
              { label: "Marking Scheme", value: "+4 / −1", icon: "⚖️" },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-white/5 border border-white/10 rounded-2xl p-5 flex items-center gap-4"
              >
                <span className="text-2xl sm:text-3xl">{card.icon}</span>
                <div>
                  <p className="text-xs text-gray-400">{card.label}</p>
                  <p className="text-lg sm:text-xl font-bold text-yellow-400">{card.value}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Left: Pattern Table & Rules */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                  📋 Paper Pattern &amp; Section Breakdown
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-white/10 text-gray-400 text-xs uppercase">
                        <th className="py-3 pr-4">Subject Section</th>
                        <th className="py-3 px-3">Questions</th>
                        <th className="py-3 px-3">PYQ</th>
                        <th className="py-3 px-3">Core</th>
                        <th className="py-3 px-3">JEE Adv</th>
                        <th className="py-3 pl-3 text-right">Marks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {meta?.sections?.map((sec) => (
                        <tr key={sec.name} className="hover:bg-white/5">
                          <td className="py-3.5 pr-4 font-semibold text-white">{sec.label}</td>
                          <td className="py-3.5 px-3 text-gray-300">{sec.range} ({sec.count})</td>
                          <td className="py-3.5 px-3 text-blue-300">{sec.pyqCount}</td>
                          <td className="py-3.5 px-3 text-gray-300">{sec.coreCount}</td>
                          <td className="py-3.5 px-3 text-purple-300">{sec.advCount}</td>
                          <td className="py-3.5 pl-3 text-right font-bold text-yellow-400">{sec.maxMarks}</td>
                        </tr>
                      ))}
                      <tr className="bg-white/5 font-bold">
                        <td className="py-3.5 pr-4 text-yellow-400">Total Paper</td>
                        <td className="py-3.5 px-3">75 Questions</td>
                        <td className="py-3.5 px-3 text-blue-300">30</td>
                        <td className="py-3.5 px-3">33</td>
                        <td className="py-3.5 px-3 text-purple-300">12</td>
                        <td className="py-3.5 pl-3 text-right text-yellow-400">300</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white/5 border border-yellow-400/20 rounded-3xl p-6 sm:p-8">
                <h2 className="text-xl font-bold mb-4 text-yellow-400">
                  ⚡ Competition Rules &amp; Instructions
                </h2>
                <ul className="space-y-3 text-sm text-gray-300 leading-relaxed">
                  <li className="flex gap-3">
                    <span className="text-yellow-400 font-bold">1.</span>
                    <span>
                      Total duration is <strong>180 Minutes</strong>. The test will automatically submit when the countdown reaches zero.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-yellow-400 font-bold">2.</span>
                    <span>
                      Marking Scheme: <strong className="text-emerald-400">+4 marks</strong> for each correct response,{" "}
                      <strong className="text-red-400">−1 mark</strong> for an incorrect response, and{" "}
                      <strong>0 marks</strong> for unattempted questions.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-yellow-400 font-bold">3.</span>
                    <span>
                      <strong>Prize &amp; Tie-Breaker Rule:</strong> Top 3 scorers win competition prizes. In case of a tie in total score, higher score in{" "}
                      <span className="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 text-xs font-semibold">
                        JEE Adv
                      </span>{" "}
                      tagged questions breaks the tie.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-yellow-400 font-bold">4.</span>
                    <span>
                      You can switch freely between Physics, Chemistry &amp; Mathematics sections and mark questions for review at any time before submitting.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Right: Candidate Entry Form */}
            <div className="lg:col-span-5">
              <form
                onSubmit={handleStartCompetition}
                className="bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h2 className="text-2xl font-extrabold text-white">Candidate Registration</h2>
                    <span className="bg-yellow-400 text-black text-xs font-extrabold px-3 py-1 rounded-full shrink-0">
                      ₹{meta?.entryFee || 49} Entry
                    </span>
                  </div>
                  <p className="text-gray-400 text-sm">
                    Pay ₹{meta?.entryFee || 49} entry fee to unlock your official competition seat.
                  </p>
                </div>

                {entryPass?.entryToken ? (
                  <div className="bg-emerald-500/15 border border-emerald-500/35 rounded-2xl p-4 text-xs sm:text-sm text-emerald-300">
                    <p className="font-bold">✅ ₹{meta?.entryFee || 49} Entry Fee Verified!</p>
                    <p className="text-emerald-200/80 text-xs mt-1 font-mono">
                      Payment ID: {entryPass.paymentId}
                    </p>
                  </div>
                ) : (
                  <div className="bg-yellow-400/10 border border-yellow-400/30 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-gray-300 font-medium">Competition Entry Fee</p>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        UPI (GPay, PhonePe, Paytm) • Card • NetBanking
                      </p>
                    </div>
                    <span className="text-2xl font-extrabold text-yellow-400">
                      ₹{meta?.entryFee || 49}
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-sm text-gray-300 font-medium mb-2">
                    Candidate Full Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    required
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-yellow-400 transition"
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-300 font-medium mb-2">
                    Roll No. / Mobile Number <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={rollOrPhone}
                    onChange={(e) => setRollOrPhone(e.target.value)}
                    placeholder="e.g. 9876543210 or ML-101"
                    required
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-yellow-400 transition"
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-300 font-medium mb-2">
                    Email Address <span className="text-gray-500 text-xs">(Optional)</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. student@example.com"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-yellow-400 transition"
                  />
                </div>

                <label className="flex items-start gap-3 text-xs sm:text-sm text-gray-300 cursor-pointer select-none bg-zinc-900/70 border border-zinc-800 rounded-xl p-3.5">
                  <input
                    type="checkbox"
                    checked={agreedRules}
                    onChange={(e) => setAgreedRules(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-yellow-400 cursor-pointer shrink-0"
                  />
                  <span>
                    I have read and understood all competition rules, marking scheme (+4 / −1), and tie-breaker policy.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={payingEntry}
                  className="w-full bg-yellow-400 hover:bg-yellow-300 text-black font-extrabold py-3.5 rounded-xl transition hover:scale-[1.01] shadow-lg shadow-yellow-400/20 cursor-pointer text-base disabled:opacity-60"
                >
                  {payingEntry
                    ? "Processing ₹49 Payment..."
                    : entryPass?.entryToken
                    ? "Start Competition Now →"
                    : `Pay ₹${meta?.entryFee || 49} & Join Competition →`}
                </button>

                {isAdminLoggedIn && !entryPass?.entryToken && (
                  <button
                    type="button"
                    disabled={payingEntry}
                    onClick={handleAdminTestStart}
                    className="w-full bg-purple-600/20 hover:bg-purple-600/35 border border-purple-400/40 text-purple-200 font-bold py-3 rounded-xl transition cursor-pointer text-sm disabled:opacity-60"
                  >
                    🧪 Admin Test Mode (Skip ₹49 &amp; Test Questions)
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // PHASE 3: SUBMISSION CONFIRMATION (NO ANSWER KEY SHOWN)
  // ─────────────────────────────────────────────────────────────
  if (phase === "submitted" && receipt) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] text-white py-14 px-4 sm:px-6 flex items-center justify-center relative overflow-hidden">
        <div className="fixed top-[-150px] left-[-100px] w-[420px] h-[420px] bg-emerald-500 opacity-10 rounded-full blur-[130px] pointer-events-none" />
        <div className="max-w-xl w-full bg-white/5 border border-emerald-500/30 rounded-3xl p-8 sm:p-10 text-center relative z-10 shadow-2xl">
          <div className="w-20 h-20 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-4xl mx-auto mb-6">
            ✅
          </div>
          <span className="inline-block bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider mb-3">
            Submission Recorded
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mb-2">
            Quiz Submitted Successfully!
          </h1>
          <p className="text-gray-400 text-sm mb-8">
            Thank you for participating in the <strong className="text-white">{meta?.title}</strong>.
          </p>

          <div className="bg-zinc-900/80 border border-white/10 rounded-2xl p-5 text-left space-y-3 text-sm mb-6">
            <div className="flex justify-between">
              <span className="text-gray-400">Candidate Name</span>
              <span className="font-semibold text-white">{receipt.candidateName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Roll / Mobile</span>
              <span className="font-semibold text-white">{receipt.rollOrPhone}</span>
            </div>
            {receipt.paymentId && (
              <div className="flex justify-between">
                <span className="text-gray-400">Entry Fee Paid</span>
                <span className="font-semibold text-emerald-400 font-mono text-xs">
                  ₹{receipt.entryFeePaid || 49} ({receipt.paymentId})
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-gray-400">Questions Attempted</span>
              <span className="font-bold text-yellow-400">
                {receipt.attemptedCount} / {receipt.totalQuestions}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Time Taken</span>
              <span className="font-semibold text-white">
                {formatDurationReadable(receipt.timeTakenSeconds)}
              </span>
            </div>
            <div className="pt-2 border-t border-white/10 grid grid-cols-3 gap-2 text-center">
              <div className="bg-white/5 rounded-xl p-2">
                <p className="text-[11px] text-gray-400">Physics</p>
                <p className="font-bold text-white">{receipt.sectionAttempted?.Physics ?? 0}/25</p>
              </div>
              <div className="bg-white/5 rounded-xl p-2">
                <p className="text-[11px] text-gray-400">Chemistry</p>
                <p className="font-bold text-white">{receipt.sectionAttempted?.Chemistry ?? 0}/25</p>
              </div>
              <div className="bg-white/5 rounded-xl p-2">
                <p className="text-[11px] text-gray-400">Maths</p>
                <p className="font-bold text-white">{receipt.sectionAttempted?.Mathematics ?? 0}/25</p>
              </div>
            </div>
          </div>

          <div className="bg-yellow-400/10 border border-yellow-400/25 rounded-2xl p-4 text-xs sm:text-sm text-yellow-200 mb-8 leading-relaxed">
            🔒 Official Answer Key, detailed evaluation &amp; Top 3 Prize Rankings will be announced by the Organizer.
          </div>

          <Link
            to="/"
            className="inline-block w-full bg-yellow-400 hover:bg-yellow-300 text-black font-bold py-3.5 rounded-xl transition"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // PHASE 2: LIVE CBT COMPETITION INTERFACE
  // ─────────────────────────────────────────────────────────────
  const currentSection =
    sectionRanges.find((s) => s.name === activeQuestion?.section) || sectionRanges[0];
  const selectedOpt = activeQuestion ? answers[String(activeQuestion.number)] : null;
  const isTimerDanger = secondsLeft <= 5 * 60;
  const isTimerWarn = secondsLeft > 5 * 60 && secondsLeft <= 15 * 60;

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white flex flex-col">
      {/* Top Competition Bar */}
      <div className="bg-[#11121a] border-b border-white/10 px-4 sm:px-6 py-3 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-sm sm:text-base font-extrabold text-yellow-400">
              {meta?.title}
            </h1>
            <p className="text-xs text-gray-400">
              Candidate: <span className="text-white font-semibold">{candidateName}</span> • ID:{" "}
              <span className="text-gray-300">{rollOrPhone}</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Timer */}
            <div
              className={`px-3.5 py-2 rounded-xl border font-mono font-bold text-sm sm:text-base flex items-center gap-2 ${
                isTimerDanger
                  ? "bg-red-500/20 border-red-500/50 text-red-300 animate-pulse"
                  : isTimerWarn
                  ? "bg-amber-500/20 border-amber-500/40 text-amber-300"
                  : "bg-zinc-900 border-white/15 text-white"
              }`}
            >
              <span>⏱️</span>
              <span>{formatTimer(secondsLeft)}</span>
            </div>

            {/* Mobile Palette Toggle */}
            <button
              type="button"
              onClick={() => setPaletteOpenMobile((v) => !v)}
              className="lg:hidden bg-white/10 border border-white/15 text-white text-xs font-semibold px-3 py-2 rounded-xl cursor-pointer"
            >
              Palette ({statsSummary.answered}/75)
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs sm:text-sm px-4 py-2 rounded-xl transition cursor-pointer shadow-lg shadow-emerald-500/20"
            >
              Submit Test
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="max-w-7xl mx-auto mt-3 flex flex-wrap gap-2">
          {sectionRanges.map((sec) => {
            const isActiveSec = activeQuestion?.section === sec.name;
            const secStats = statsSummary.bySection[sec.name];
            return (
              <button
                key={sec.name}
                type="button"
                onClick={() => goToQuestion(sec.startIdx)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-2 ${
                  isActiveSec
                    ? "bg-yellow-400 text-black"
                    : "bg-white/5 border border-white/10 text-gray-300 hover:bg-white/10"
                }`}
              >
                <span>{sec.name}</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full ${
                    isActiveSec ? "bg-black/15 text-black" : "bg-white/10 text-gray-400"
                  }`}
                >
                  {secStats?.answered ?? 0}/{secStats?.total ?? 25}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl w-full mx-auto flex-1 grid lg:grid-cols-12 gap-6 p-4 sm:p-6">
        {/* Question Card */}
        <div className="lg:col-span-8 flex flex-col">
          {activeQuestion && (
            <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-8 flex-1 flex flex-col justify-between">
              <div>
                {/* Question Meta Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10 mb-6">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="bg-yellow-400 text-black font-extrabold text-sm px-3 py-1 rounded-lg">
                      Q{activeQuestion.number}
                    </span>
                    <span className="text-xs text-gray-400 font-medium">
                      {activeQuestion.section} • Question {activeQuestion.number} of {questions.length}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                        TAG_STYLES[activeQuestion.tag] || TAG_STYLES.Core
                      }`}
                    >
                      {activeQuestion.tag === "JEE Adv"
                        ? "JEE Adv (Tie-Breaker)"
                        : activeQuestion.tag}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                      +4
                    </span>
                    <span className="bg-red-500/15 text-red-300 border border-red-500/30 px-2.5 py-1 rounded-lg">
                      −1
                    </span>
                  </div>
                </div>

                {/* Question Prompt */}
                <div className="text-base sm:text-lg text-gray-100 leading-relaxed font-medium mb-8">
                  <FormattedText text={activeQuestion.text} />
                </div>

                {/* Options */}
                <div className="space-y-3">
                  {["A", "B", "C", "D"].map((optKey) => {
                    const isSelected = selectedOpt === optKey;
                    return (
                      <button
                        key={optKey}
                        type="button"
                        onClick={() => selectOption(optKey)}
                        className={`w-full text-left p-4 rounded-2xl border transition flex items-start gap-4 cursor-pointer ${
                          isSelected
                            ? "bg-yellow-400/15 border-yellow-400 text-white shadow-lg shadow-yellow-400/10"
                            : "bg-zinc-900/70 border-zinc-800 text-gray-300 hover:border-zinc-600 hover:bg-zinc-900"
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 transition ${
                            isSelected
                              ? "bg-yellow-400 text-black"
                              : "bg-zinc-800 text-gray-300"
                          }`}
                        >
                          {optKey}
                        </span>
                        <span className="pt-1 text-sm sm:text-base">
                          <FormattedText text={activeQuestion.options[optKey]} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-6 mt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => goToQuestion(currentIndex - 1)}
                    disabled={currentIndex === 0}
                    className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-gray-300 hover:bg-zinc-800 text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer transition"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleClearResponse}
                    className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-gray-300 hover:text-red-300 hover:border-red-500/40 text-xs sm:text-sm font-semibold cursor-pointer transition"
                  >
                    Clear Response
                  </button>
                  <button
                    type="button"
                    onClick={handleMarkAndNext}
                    className="px-4 py-2.5 rounded-xl bg-purple-600/20 border border-purple-500/40 text-purple-300 hover:bg-purple-600/30 text-xs sm:text-sm font-semibold cursor-pointer transition"
                  >
                    Mark for Review &amp; Next
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSaveAndNext}
                  className="px-6 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black font-extrabold text-xs sm:text-sm cursor-pointer transition shadow-lg shadow-yellow-400/20"
                >
                  {currentIndex === questions.length - 1 ? "Save Response" : "Save & Next →"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Question Palette Sidebar */}
        <div
          className={`lg:col-span-4 ${
            paletteOpenMobile ? "block" : "hidden lg:block"
          }`}
        >
          <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sticky top-36 space-y-5">
            {/* Legend */}
            <div>
              <h3 className="text-sm font-bold text-white mb-3">Question Status</h3>
              <div className="grid grid-cols-2 gap-2 text-xs text-gray-300">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-emerald-600 inline-flex items-center justify-center text-[10px] font-bold">
                    {statsSummary.answered}
                  </span>
                  <span>Answered</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-red-600/80 inline-flex items-center justify-center text-[10px] font-bold">
                    {statsSummary.notAnswered}
                  </span>
                  <span>Not Answered</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-purple-600 inline-flex items-center justify-center text-[10px] font-bold">
                    {statsSummary.markedOnly}
                  </span>
                  <span>Marked Review</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded bg-zinc-800 border border-zinc-700 inline-flex items-center justify-center text-[10px] font-bold">
                    {statsSummary.notVisited}
                  </span>
                  <span>Not Visited</span>
                </div>
              </div>
            </div>

            {/* Active Section Grid */}
            <div className="pt-4 border-t border-white/10">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-yellow-400">
                  {currentSection?.name} Palette
                </h3>
                <span className="text-xs text-gray-400">
                  Total Answered: {statsSummary.answered}/75
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {currentSection?.items.map((q) => (
                  <button
                    key={q.number}
                    type="button"
                    onClick={() => goToQuestion(q.idx)}
                    className={`h-10 rounded-xl border text-xs font-bold transition cursor-pointer ${getPaletteButtonClass(
                      q,
                      q.idx
                    )}`}
                  >
                    {q.number}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-sm transition cursor-pointer"
            >
              Finish &amp; Submit Competition
            </button>
          </div>
        </div>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => !submitting && setShowSubmitModal(false)}
          />
          <div className="relative bg-zinc-900 border border-white/15 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl">
            <h3 className="text-xl font-extrabold text-white mb-2">
              Submit Competition Paper?
            </h3>
            <p className="text-gray-400 text-sm mb-5">
              Please review your attempt summary before final submission. You cannot modify answers after submitting.
            </p>

            <div className="bg-black/40 border border-white/10 rounded-2xl p-4 space-y-2.5 text-sm mb-6">
              {["Physics", "Chemistry", "Mathematics"].map((sec) => (
                <div key={sec} className="flex justify-between">
                  <span className="text-gray-300">{sec}</span>
                  <span className="font-bold text-white">
                    {statsSummary.bySection[sec]?.answered ?? 0} /{" "}
                    {statsSummary.bySection[sec]?.total ?? 25} answered
                  </span>
                </div>
              ))}
              <div className="pt-2.5 border-t border-white/10 flex justify-between font-bold">
                <span className="text-yellow-400">Total Answered</span>
                <span className="text-yellow-400">{statsSummary.answered} / 75</span>
              </div>
              <div className="flex justify-between text-xs text-gray-400">
                <span>Marked for Review (Unanswered)</span>
                <span>{statsSummary.markedOnly}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-400">
                <span>Time Remaining</span>
                <span>{formatTimer(secondsLeft)}</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSubmitModal(false)}
                className="flex-1 py-3 rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:bg-white/10 font-semibold text-sm cursor-pointer"
              >
                Resume Test
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitQuiz}
                className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-sm cursor-pointer disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Confirm Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default JeeQuiz;
