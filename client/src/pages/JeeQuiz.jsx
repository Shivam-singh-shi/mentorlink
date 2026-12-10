import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../services/api";
import { loadRazorpaySDK } from "../utils/payment";
import { downloadAdmitCardPNG } from "../utils/admitCard";
import FormattedText from "../components/quiz/FormattedText";
import prizePoster from "../assets/images/jeemain-prize.png";

const STORAGE_KEY = "mentorlink_jee2027_quiz_state_v1";
const ENTRY_PASS_KEY = "mentorlink_jee2027_entry_pass_v1";
const DEFAULT_EXAM_START_ISO = "2026-12-19T10:00:00+05:30";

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

const getCountdownParts = (msLeft) => {
  const safe = Math.max(0, msLeft);
  const days = Math.floor(safe / (1000 * 60 * 60 * 24));
  const hours = Math.floor((safe / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((safe / (1000 * 60)) % 60);
  const secs = Math.floor((safe / 1000) % 60);
  return { days, hours, mins, secs };
};

const JeeQuiz = () => {
  const [meta, setMeta] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loadingPaper, setLoadingPaper] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [unlockMsLeft, setUnlockMsLeft] = useState(0);
  const [registeredCount, setRegisteredCount] = useState(0);

  // Phases: "lobby" | "admit_card" | "exam" | "submitted"
  const [phase, setPhase] = useState("lobby");
  const [lobbyTab, setLobbyTab] = useState("register"); // "register" | "lookup"
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupPassword, setLookupPassword] = useState("");
  const [lookingUp, setLookingUp] = useState(false);

  // Candidate registration & ₹49 entry pass
  const [candidateName, setCandidateName] = useState("");
  const [rollOrPhone, setRollOrPhone] = useState("");
  const [email, setEmail] = useState("");
  const [agreedRules, setAgreedRules] = useState(false);
  const [entryPass, setEntryPass] = useState(null);
  const [payingEntry, setPayingEntry] = useState(false);
  const [unlockingPaper, setUnlockingPaper] = useState(false);
  const isAdminLoggedIn = Boolean(localStorage.getItem("adminToken"));

  // Exam state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [visited, setVisited] = useState({ 1: true });
  const [marked, setMarked] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(180 * 60);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [paletteOpenMobile, setPaletteOpenMobile] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fontScale, setFontScale] = useState(1); // 0: small, 1: normal, 2: large

  // Submission state
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const autoSubmittedRef = useRef(false);

  const unlockAndStartPaper = async (passToUse, savedExamState = null) => {
    setUnlockingPaper(true);
    try {
      const res = await api.post("/quiz/paper", {
        entryToken: passToUse.entryToken,
      });

      if (res.data?.success && Array.isArray(res.data.questions)) {
        setQuestions(res.data.questions);
        if (res.data.meta) setMeta(res.data.meta);

        if (savedExamState) {
          setAnswers(savedExamState.answers || {});
          setVisited(savedExamState.visited || { 1: true });
          setMarked(savedExamState.marked || {});
          setCurrentIndex(savedExamState.currentIndex || 0);
          setTabSwitchCount(savedExamState.tabSwitchCount || 0);
          const elapsed = Math.floor(
            (Date.now() - (savedExamState.lastSavedAt || Date.now())) / 1000
          );
          const remaining = Math.max(
            0,
            (savedExamState.secondsLeft ??
              (res.data.meta?.durationMinutes || 180) * 60) - elapsed
          );
          setSecondsLeft(remaining);
        } else {
          autoSubmittedRef.current = false;
          setCurrentIndex(0);
          setVisited({ 1: true });
          setTabSwitchCount(0);
          setSecondsLeft((res.data.meta?.durationMinutes || 180) * 60);
        }
        setPhase("exam");
      }
    } catch (err) {
      const errData = err.response?.data;
      if (errData?.locked) {
        setPhase("admit_card");
        toast(errData.message || "Test is not unlocked yet.", { icon: "🔒" });
      } else if (errData?.alreadySubmitted) {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(ENTRY_PASS_KEY);
        setEntryPass(null);
        toast.error(errData.message || "You have already submitted this test.");
        setPhase("lobby");
      } else {
        toast.error(errData?.message || "Failed to open competition paper.");
      }
    } finally {
      setUnlockingPaper(false);
    }
  };

  // Load competition metadata & restore saved seat/exam
  const fetchQuizMeta = async () => {
    setLoadingPaper(true);
    setLoadError("");
    try {
      const res = await api.get("/quiz");
      if (res.data?.success && res.data?.meta) {
        const quizMeta = res.data.meta;
        setMeta(quizMeta);
        if (typeof res.data.registeredCount === "number") {
          setRegisteredCount(res.data.registeredCount);
        }

        let offset = 0;
        if (res.data.serverNow) {
          offset = new Date(res.data.serverNow).getTime() - Date.now();
          setServerOffsetMs(offset);
        }

        const startMs = new Date(
          quizMeta.examStartIso || DEFAULT_EXAM_START_ISO
        ).getTime();
        const msRemaining = Math.max(0, startMs - (Date.now() + offset));
        setUnlockMsLeft(msRemaining);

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

        if (restoredPass) {
          const savedRaw = localStorage.getItem(STORAGE_KEY);
          let savedExam = null;
          if (savedRaw) {
            try {
              const parsed = JSON.parse(savedRaw);
              if (parsed?.phase === "exam") savedExam = parsed;
            } catch {
              localStorage.removeItem(STORAGE_KEY);
            }
          }

          if (savedExam && (restoredPass.isTestEntry || msRemaining === 0)) {
            await unlockAndStartPaper(restoredPass, savedExam);
          } else {
            setPhase("admit_card");
          }
        }
      } else {
        setLoadError("Unable to load competition details.");
      }
    } catch (err) {
      console.error("Fetch quiz error:", err);
      setLoadError(
        "Server se quiz load nahi ho pa raha. Please check connection and retry."
      );
    } finally {
      setLoadingPaper(false);
    }
  };

  useEffect(() => {
    fetchQuizMeta();
  }, []);

  // Live unlock countdown synced with server time
  useEffect(() => {
    const startMs = new Date(
      meta?.examStartIso || DEFAULT_EXAM_START_ISO
    ).getTime();

    const updateUnlockTimer = () => {
      const diff = Math.max(0, startMs - (Date.now() + serverOffsetMs));
      setUnlockMsLeft(diff);
    };

    updateUnlockTimer();
    const interval = setInterval(updateUnlockTimer, 1000);
    return () => clearInterval(interval);
  }, [meta, serverOffsetMs]);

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
        tabSwitchCount,
        lastSavedAt: Date.now(),
      })
    );
  }, [phase, candidateName, rollOrPhone, email, answers, visited, marked, currentIndex, secondsLeft, tabSwitchCount]);

  // Anti-cheating: detect tab switches during active exam
  useEffect(() => {
    if (phase !== "exam") return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setTabSwitchCount((prev) => {
          const next = prev + 1;
          toast.error(
            `⚠️ Warning: Tab switch #${next} recorded! Stay on the exam tab for prize eligibility.`
          );
          return next;
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [phase]);

  // Fullscreen sync
  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast.error("Fullscreen not supported in this browser");
    }
  };

  // Exam countdown timer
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

  // Auto-submit when exam timer hits 0
  useEffect(() => {
    if (phase === "exam" && secondsLeft === 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      toast("Time is up! Submitting your competition paper...", { icon: "⏱️" });
      handleSubmitQuiz();
    }
  }, [phase, secondsLeft]);

  const activeQuestion = questions[currentIndex] || null;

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
        toast.success("Admin Test Mode unlocked! Loading 75 questions...");
        await unlockAndStartPaper(testPass);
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

    if (entryPass?.entryToken) {
      if (entryPass.isTestEntry || unlockMsLeft === 0) {
        await unlockAndStartPaper(entryPass);
      } else {
        setPhase("admit_card");
      }
      return;
    }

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
                examId: verifyRes.data.examId || "",
                examPassword: verifyRes.data.examPassword || "",
                paymentId: verifyRes.data.paymentId,
                candidateName: verifyRes.data.candidateName || candidateName.trim(),
                rollOrPhone: verifyRes.data.rollOrPhone || rollOrPhone.trim(),
                email: verifyRes.data.email || email.trim(),
              };
              setEntryPass(verifiedPass);
              localStorage.setItem(ENTRY_PASS_KEY, JSON.stringify(verifiedPass));

              if (verifyRes.data.isUnlocked) {
                toast.success("₹49 Entry Fee Paid! Opening your test...");
                await unlockAndStartPaper(verifiedPass);
              } else {
                toast.success("₹49 Paid! Admit Card ID & Password generated.");
                setPhase("admit_card");
              }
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
      const errData = err.response?.data;
      if (errData?.alreadyRegistered) {
        toast(errData.message, { icon: "🎟️" });
        setLookupQuery(rollOrPhone.trim());
        setLobbyTab("lookup");
      } else {
        console.error("Quiz payment error:", err);
        toast.error(errData?.message || "Payment initialization failed.");
      }
      setPayingEntry(false);
    }
  };

  const handleLookupRegistration = async (e) => {
    e.preventDefault();
    if (!lookupQuery.trim()) {
      toast.error("Please enter your Admit Card ID or Mobile Number");
      return;
    }

    setLookingUp(true);
    try {
      const res = await api.post("/quiz/lookup-registration", {
        query: lookupQuery.trim(),
        password: lookupPassword.trim(),
      });

      if (res.data?.success) {
        if (res.data.alreadySubmitted) {
          if (res.data.receipt) {
            setReceipt(res.data.receipt);
            setPhase("submitted");
          } else {
            toast("You have already submitted your competition paper!", { icon: "✅" });
          }
          return;
        }

        const verifiedPass = {
          entryToken: res.data.entryToken,
          examId: res.data.examId || "",
          examPassword: res.data.examPassword || "",
          paymentId: res.data.paymentId,
          candidateName: res.data.candidateName,
          rollOrPhone: res.data.rollOrPhone,
          email: res.data.email || "",
        };
        setCandidateName(verifiedPass.candidateName);
        setRollOrPhone(verifiedPass.rollOrPhone);
        setEmail(verifiedPass.email);
        setEntryPass(verifiedPass);
        localStorage.setItem(ENTRY_PASS_KEY, JSON.stringify(verifiedPass));

        if (res.data.isUnlocked) {
          toast.success("Seat verified! Opening competition test...");
          await unlockAndStartPaper(verifiedPass);
        } else {
          toast.success("Seat verified! Here is your unlock countdown.");
          setPhase("admit_card");
        }
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || "No ₹49 registration found for this detail."
      );
    } finally {
      setLookingUp(false);
    }
  };

  const handleClearSavedPass = () => {
    localStorage.removeItem(ENTRY_PASS_KEY);
    localStorage.removeItem(STORAGE_KEY);
    setEntryPass(null);
    setCandidateName("");
    setRollOrPhone("");
    setEmail("");
    setPhase("lobby");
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
        tabSwitchCount,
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
      toast.error(
        err.response?.data?.message || "Server error while submitting. Please try again."
      );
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
          <p className="text-gray-400 font-medium">
            Loading JEE Main 2027 Quiz Competition...
          </p>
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
            onClick={fetchQuizMeta}
            className="bg-yellow-400 text-black font-bold px-6 py-3 rounded-xl hover:bg-yellow-300 transition cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const unlockParts = getCountdownParts(unlockMsLeft);
  const isExamUnlockedNow = unlockMsLeft === 0 || Boolean(entryPass?.isTestEntry);

  // ─────────────────────────────────────────────────────────────
  // ADMIT CARD & LIVE UNLOCK COUNTDOWN SCREEN (FOR PAID STUDENTS)
  // ─────────────────────────────────────────────────────────────
  if (phase === "admit_card" && entryPass) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] text-white py-12 px-4 sm:px-6 flex items-center justify-center relative overflow-hidden">
        <div className="fixed top-[-150px] left-[-100px] w-[420px] h-[420px] bg-yellow-400 opacity-10 rounded-full blur-[130px] pointer-events-none" />
        <div className="fixed bottom-[-120px] right-[-100px] w-[380px] h-[380px] bg-emerald-500 opacity-10 rounded-full blur-[130px] pointer-events-none" />

        <div className="max-w-2xl w-full bg-white/5 border-2 border-yellow-400/40 rounded-3xl p-6 sm:p-10 relative z-10 shadow-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold px-3.5 py-1.5 rounded-full">
              ✅ SEAT CONFIRMED • ₹49 ENTRY PAID
            </span>
            <span className="text-xs text-gray-400 font-mono">
              ID: {entryPass.paymentId}
            </span>
          </div>

          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              {meta?.title || "JEE Main 2027 Quiz Competition"}
            </h1>
            <p className="text-gray-400 text-sm mt-1">
              Official Competition Admit Card &amp; Exam Unlock Timer
            </p>
          </div>

          {/* Candidate Info */}
          <div className="bg-zinc-900/80 border border-white/10 rounded-2xl p-5 grid sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-gray-400">Candidate Name</p>
              <p className="font-bold text-white mt-0.5">{entryPass.candidateName}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Roll / Mobile</p>
              <p className="font-bold text-yellow-400 font-mono mt-0.5">
                {entryPass.rollOrPhone}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Exam Schedule</p>
              <p className="font-bold text-emerald-300 mt-0.5">
                {meta?.examDate || "19 December 2026"} • {meta?.examTime || "10:00 AM IST"}
              </p>
            </div>
          </div>

          {/* Generated Admit Card ID & Password */}
          {(entryPass.examId || entryPass.examPassword) && (
            <div className="bg-blue-500/10 border border-blue-400/35 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs uppercase tracking-widest text-blue-300 font-bold">
                  🔑 Official Login Credentials (Download Admit Card)
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadAdmitCardPNG({
                        candidateName: entryPass.candidateName,
                        rollOrPhone: entryPass.rollOrPhone,
                        examId: entryPass.examId,
                        examPassword: entryPass.examPassword,
                        paymentId: entryPass.paymentId,
                        examDate: meta?.examDate,
                        examTime: meta?.examTime,
                      });
                      toast.success("Admit Card downloaded!");
                    }}
                    className="text-xs bg-yellow-400 hover:bg-yellow-300 text-black px-3.5 py-1.5 rounded-lg font-extrabold cursor-pointer transition"
                  >
                    ⬇️ Download Admit Card (PNG)
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="text-xs bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition"
                  >
                    🖨️ Print
                  </button>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="bg-black/60 border border-white/10 rounded-xl p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-gray-400">Admit Card ID</p>
                    <p className="text-lg font-extrabold text-yellow-400 font-mono">
                      {entryPass.examId || "—"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(entryPass.examId || "");
                      toast.success("Admit Card ID copied!");
                    }}
                    className="text-xs bg-yellow-400/15 text-yellow-300 hover:bg-yellow-400/25 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
                <div className="bg-black/60 border border-white/10 rounded-xl p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-gray-400">Password / PIN</p>
                    <p className="text-lg font-extrabold text-emerald-300 font-mono">
                      {entryPass.examPassword || "—"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(entryPass.examPassword || "");
                      toast.success("Password copied!");
                    }}
                    className="text-xs bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-gray-400">
                19 Dec ko kisi bhi phone/laptop se login karne ke liye yeh ID &amp; Password use
                karke seedha exam khol sakte ho.
              </p>
            </div>
          )}

          {/* Live Unlock Countdown Box */}
          {!isExamUnlockedNow ? (
            <div className="bg-gradient-to-br from-yellow-400/15 via-amber-500/10 to-zinc-900 border border-yellow-400/40 rounded-3xl p-6 text-center space-y-4">
              <p className="text-xs uppercase tracking-widest text-yellow-300 font-bold">
                ⏳ Test Unlocks In
              </p>
              <div className="grid grid-cols-4 gap-3 max-w-md mx-auto font-mono">
                {[
                  { label: "Days", val: unlockParts.days },
                  { label: "Hours", val: unlockParts.hours },
                  { label: "Minutes", val: unlockParts.mins },
                  { label: "Seconds", val: unlockParts.secs },
                ].map((u) => (
                  <div
                    key={u.label}
                    className="bg-black/75 border border-yellow-400/35 rounded-2xl py-3 px-2"
                  >
                    <span className="text-2xl sm:text-3xl font-extrabold text-yellow-400 block leading-none">
                      {String(u.val).padStart(2, "0")}
                    </span>
                    <span className="text-[11px] text-gray-400 mt-1 block">{u.label}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs sm:text-sm text-gray-300 leading-relaxed max-w-lg mx-auto">
                Aapki seat book ho chuki hai!{" "}
                <strong className="text-white">19 December, 10:00 AM IST</strong> par yeh page
                khud unlock ho jayega — bas{" "}
                <strong className="text-yellow-300">Start Test</strong> par click karke exam
                shuru kar lena.
              </p>
            </div>
          ) : (
            <div className="bg-emerald-500/15 border border-emerald-400/40 rounded-3xl p-6 text-center space-y-2">
              <p className="text-lg font-extrabold text-emerald-300">
                🟢 Competition Is LIVE Now!
              </p>
              <p className="text-xs sm:text-sm text-gray-300">
                Your seat is verified. Click below to open the 75-question paper immediately.
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3">
            <button
              type="button"
              disabled={!isExamUnlockedNow || unlockingPaper}
              onClick={() => unlockAndStartPaper(entryPass)}
              className={`w-full py-4 rounded-2xl font-extrabold text-base transition ${
                isExamUnlockedNow
                  ? "bg-yellow-400 hover:bg-yellow-300 text-black cursor-pointer shadow-lg shadow-yellow-400/25 hover:scale-[1.01]"
                  : "bg-zinc-800 border border-zinc-700 text-gray-400 cursor-not-allowed"
              }`}
            >
              {unlockingPaper
                ? "Opening Competition Paper..."
                : isExamUnlockedNow
                ? "🚀 Start Competition Now →"
                : `🔒 Test Unlocks on 19 Dec at 10:00 AM`}
            </button>

            {isAdminLoggedIn && !isExamUnlockedNow && (
              <button
                type="button"
                disabled={payingEntry}
                onClick={handleAdminTestStart}
                className="w-full bg-purple-600/20 hover:bg-purple-600/35 border border-purple-400/40 text-purple-200 font-bold py-3 rounded-xl transition cursor-pointer text-sm"
              >
                🧪 Admin Test Mode (Unlock &amp; Test 75 Questions Now)
              </button>
            )}

            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                "🏆 Maine *JEE Main 2027 Quiz Competition* (Satyam Mentorship) mein seat book kar li hai!\n📅 19 December 2026 • 10:00 AM IST\n🎟️ ₹49 Entry • Top 3 Rankers Win Oswaal JEE Main 2027 Books!\n\nTum bhi join karo:\nhttps://satyamiit.vercel.app/quiz"
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full text-center bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 font-bold py-3 rounded-xl transition text-sm"
            >
              📲 Invite Friends on WhatsApp
            </a>

            <div className="flex items-center justify-between pt-2 text-xs text-gray-400">
              <Link to="/" className="hover:text-yellow-400 transition">
                ← Back to Home
              </Link>
              <button
                type="button"
                onClick={handleClearSavedPass}
                className="hover:text-red-300 underline cursor-pointer"
              >
                Use another Roll / Mobile
              </button>
            </div>
          </div>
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
              {registeredCount > 0 && (
                <span className="inline-flex items-center gap-1.5 bg-orange-500/15 border border-orange-400/40 text-orange-300 text-xs font-extrabold px-4 py-1.5 rounded-full">
                  🔥 {registeredCount} Seat{registeredCount > 1 ? "s" : ""} Booked
                </span>
              )}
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
                          <td className="py-3.5 px-3 text-gray-300">
                            {sec.range} ({sec.count})
                          </td>
                          <td className="py-3.5 px-3 text-blue-300">{sec.pyqCount}</td>
                          <td className="py-3.5 px-3 text-gray-300">{sec.coreCount}</td>
                          <td className="py-3.5 px-3 text-purple-300">{sec.advCount}</td>
                          <td className="py-3.5 pl-3 text-right font-bold text-yellow-400">
                            {sec.maxMarks}
                          </td>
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
                      Pay ₹{meta?.entryFee || 49} now to book your seat. Test unlocks live on{" "}
                      <strong className="text-emerald-300">
                        {meta?.examDate || "19 December 2026"} at {meta?.examTime || "10:00 AM IST"}
                      </strong>{" "}
                      (Duration: 180 Minutes).
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-yellow-400 font-bold">2.</span>
                    <span>
                      Marking Scheme: <strong className="text-emerald-400">+4 marks</strong> for each
                      correct response, <strong className="text-red-400">−1 mark</strong> for an
                      incorrect response, and <strong>0 marks</strong> for unattempted questions.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-yellow-400 font-bold">3.</span>
                    <span>
                      <strong>Prize &amp; Tie-Breaker Rule:</strong> Top 3 scorers win competition
                      prizes. In case of a tie in total score, higher score in{" "}
                      <span className="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 text-xs font-semibold">
                        JEE Adv
                      </span>{" "}
                      tagged questions breaks the tie.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-yellow-400 font-bold">4.</span>
                    <span>
                      Registered students can click{" "}
                      <strong className="text-white">&ldquo;Already Paid? Open Seat&rdquo;</strong>{" "}
                      anytime using their Mobile / Roll Number to see the live countdown or start the
                      test at 10:00 AM on 19 Dec.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Right: Candidate Registration / Seat Lookup Card */}
            <div className="lg:col-span-5">
              <div className="bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
                {/* Mode Toggle Tabs */}
                <div className="grid grid-cols-2 gap-2 bg-zinc-900/90 p-1.5 rounded-2xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setLobbyTab("register")}
                    className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                      lobbyTab === "register"
                        ? "bg-yellow-400 text-black"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    New Entry (₹{meta?.entryFee || 49})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLobbyTab("lookup")}
                    className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                      lobbyTab === "lookup"
                        ? "bg-emerald-400 text-black"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    Already Paid? Open Seat
                  </button>
                </div>

                {lobbyTab === "register" ? (
                  <form onSubmit={handleStartCompetition} className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h2 className="text-xl font-extrabold text-white">
                          Book Competition Seat
                        </h2>
                        <span className="bg-yellow-400 text-black text-xs font-extrabold px-3 py-1 rounded-full shrink-0">
                          ₹{meta?.entryFee || 49} Entry
                        </span>
                      </div>
                      <p className="text-gray-400 text-xs sm:text-sm">
                        Pay ₹{meta?.entryFee || 49} now — test opens on 19 Dec at 10:00 AM IST.
                      </p>
                    </div>

                    <div className="bg-yellow-400/10 border border-yellow-400/30 rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-gray-300 font-medium">
                          Competition Entry Fee
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          UPI (GPay, PhonePe, Paytm) • Card • NetBanking
                        </p>
                      </div>
                      <span className="text-2xl font-extrabold text-yellow-400">
                        ₹{meta?.entryFee || 49}
                      </span>
                    </div>

                    <div>
                      <label className="block text-sm text-gray-300 font-medium mb-1.5">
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
                      <label className="block text-sm text-gray-300 font-medium mb-1.5">
                        Roll No. / Mobile Number <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={rollOrPhone}
                        onChange={(e) => setRollOrPhone(e.target.value)}
                        placeholder="e.g. 9876543210"
                        required
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-yellow-400 transition"
                      />
                    </div>

                    <div>
                      <label className="block text-sm text-gray-300 font-medium mb-1.5">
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
                        I have read and understood all competition rules, marking scheme (+4 / −1),
                        and tie-breaker policy.
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={payingEntry}
                      className="w-full bg-yellow-400 hover:bg-yellow-300 text-black font-extrabold py-3.5 rounded-xl transition hover:scale-[1.01] shadow-lg shadow-yellow-400/20 cursor-pointer text-base disabled:opacity-60"
                    >
                      {payingEntry
                        ? "Processing ₹49 Payment..."
                        : `Pay ₹${meta?.entryFee || 49} & Book Seat →`}
                    </button>

                    {isAdminLoggedIn && (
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
                ) : (
                  <form onSubmit={handleLookupRegistration} className="space-y-4">
                    <div>
                      <h2 className="text-xl font-extrabold text-white">
                        Open Your Admit Card / Test
                      </h2>
                      <p className="text-gray-400 text-xs sm:text-sm mt-1">
                        ₹49 pay karne ke baad mila apna <strong className="text-white">Admit Card ID</strong> (ya Mobile No.) aur{" "}
                        <strong className="text-white">Password</strong> daalo.
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm text-gray-300 font-medium mb-1.5">
                        Admit Card ID (ML27-...) or Mobile Number
                      </label>
                      <input
                        type="text"
                        value={lookupQuery}
                        onChange={(e) => setLookupQuery(e.target.value)}
                        placeholder="e.g. ML27-1001 or 9876543210"
                        required
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-emerald-400 transition"
                      />
                    </div>

                    <div>
                      <label className="block text-sm text-gray-300 font-medium mb-1.5">
                        Admit Card Password / PIN
                      </label>
                      <input
                        type="text"
                        value={lookupPassword}
                        onChange={(e) => setLookupPassword(e.target.value)}
                        placeholder="e.g. 482915"
                        required
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-emerald-400 transition font-mono"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={lookingUp}
                      className="w-full bg-emerald-400 hover:bg-emerald-300 text-black font-extrabold py-3.5 rounded-xl transition cursor-pointer text-base disabled:opacity-60"
                    >
                      {lookingUp
                        ? "Checking Registration..."
                        : isExamUnlockedNow
                        ? "🚀 Verify & Start Test Now →"
                        : "⏳ Verify & View Countdown →"}
                    </button>

                    {isAdminLoggedIn && (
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
                )}
              </div>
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
                  ₹{receipt.entryFeePaid ?? 49} ({receipt.paymentId})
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
                <p className="font-bold text-white">
                  {receipt.sectionAttempted?.Mathematics ?? 0}/25
                </p>
              </div>
            </div>
          </div>

          <div className="bg-yellow-400/10 border border-yellow-400/25 rounded-2xl p-4 text-xs sm:text-sm text-yellow-200 mb-8 leading-relaxed">
            🔒 Official Answer Key, detailed evaluation &amp; Top 3 Prize Rankings will be announced
            by the Organizer.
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
            {tabSwitchCount > 0 && (
              <div
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/35 text-red-300 text-xs font-bold"
                title="Tab switches are logged for fair competition review"
              >
                ⚠️ Switches: {tabSwitchCount}
              </div>
            )}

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

            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden sm:inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 border border-white/15 text-gray-200 text-xs font-semibold px-3 py-2 rounded-xl cursor-pointer transition"
              title="Toggle Fullscreen Exam Mode"
            >
              {isFullscreen ? "✕ Exit Full" : "⛶ Fullscreen"}
            </button>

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
        <div
          className="lg:col-span-8 flex flex-col select-none"
          onCopy={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
        >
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
                      {activeQuestion.section} • Question {activeQuestion.number} of{" "}
                      {questions.length}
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
                    <div className="flex items-center bg-zinc-900 border border-white/10 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setFontScale((s) => Math.max(0, s - 1))}
                        disabled={fontScale === 0}
                        className="px-2 py-1 text-gray-300 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                        title="Decrease text size"
                      >
                        A−
                      </button>
                      <button
                        type="button"
                        onClick={() => setFontScale((s) => Math.min(2, s + 1))}
                        disabled={fontScale === 2}
                        className="px-2 py-1 text-gray-300 hover:bg-white/10 border-l border-white/10 disabled:opacity-40 cursor-pointer"
                        title="Increase text size"
                      >
                        A+
                      </button>
                    </div>
                    <span className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                      +4
                    </span>
                    <span className="bg-red-500/15 text-red-300 border border-red-500/30 px-2.5 py-1 rounded-lg">
                      −1
                    </span>
                  </div>
                </div>

                {/* Question Prompt */}
                <div
                  className={`text-gray-100 leading-relaxed font-medium mb-8 ${
                    fontScale === 0
                      ? "text-sm sm:text-base"
                      : fontScale === 2
                      ? "text-lg sm:text-xl"
                      : "text-base sm:text-lg"
                  }`}
                >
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
        <div className={`lg:col-span-4 ${paletteOpenMobile ? "block" : "hidden lg:block"}`}>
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
              Please review your attempt summary before final submission. You cannot modify answers
              after submitting.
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
