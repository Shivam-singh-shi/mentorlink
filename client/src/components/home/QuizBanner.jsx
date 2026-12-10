import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { FaTrophy, FaClock, FaCheckCircle, FaArrowRight, FaCalendarAlt, FaWhatsapp, FaFire } from "react-icons/fa";
import api from "../../services/api";
import prizePoster from "../../assets/images/jeemain-prize.png";

const EXAM_START_TIMESTAMP = new Date("2026-12-19T10:00:00+05:30").getTime();

const getTimeLeft = () => {
  const diff = Math.max(0, EXAM_START_TIMESTAMP - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);
  return { diff, days, hours, mins, secs };
};

const QuizBanner = () => {
  const [countdown, setCountdown] = useState(getTimeLeft);
  const [hasBookedSeat, setHasBookedSeat] = useState(false);
  const [registeredCount, setRegisteredCount] = useState(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("mentorlink_jee2027_entry_pass_v1");
      if (saved && JSON.parse(saved)?.entryToken) {
        setHasBookedSeat(true);
      }
    } catch {
      // ignore invalid storage
    }

    api
      .get("/quiz")
      .then((res) => {
        if (typeof res.data?.registeredCount === "number") {
          setRegisteredCount(res.data.registeredCount);
        }
      })
      .catch(() => {});

    const timer = setInterval(() => setCountdown(getTimeLeft()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="bg-black py-10 sm:py-16 px-4 sm:px-6 relative overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          viewport={{ once: true }}
          className="relative rounded-3xl border-2 border-yellow-400/50 bg-gradient-to-br from-zinc-900 via-zinc-950 to-black p-6 sm:p-10 lg:p-12 overflow-hidden shadow-[0_0_80px_rgba(250,204,21,0.15)]"
        >
          {/* Ambient Glows */}
          <div className="absolute -top-24 -right-24 w-72 h-72 bg-yellow-400/20 rounded-full blur-[110px] pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-purple-600/15 rounded-full blur-[110px] pointer-events-none" />

          <div className="relative z-10 grid lg:grid-cols-12 gap-8 items-center">
            {/* Left Info */}
            <div className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2.5 bg-yellow-400/15 border border-yellow-400/40 text-yellow-300 text-xs sm:text-sm font-bold px-4 py-1.5 rounded-full uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                  Registration Open • Prize Edition
                </div>

                <div className="inline-flex items-center gap-2 bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs sm:text-sm font-extrabold px-4 py-1.5 rounded-full">
                  <FaCalendarAlt />
                  19 December 2026 • 10:00 AM IST
                </div>

                {registeredCount > 0 && (
                  <div className="inline-flex items-center gap-1.5 bg-orange-500/15 border border-orange-400/40 text-orange-300 text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-full">
                    <FaFire className="text-orange-400" />
                    {registeredCount} Seat{registeredCount > 1 ? "s" : ""} Booked
                  </div>
                )}
              </div>

              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white leading-tight">
                JEE Main 2027{" "}
                <span className="text-yellow-400">Quiz Competition</span>
              </h2>

              <p className="text-gray-300 text-sm sm:text-base leading-relaxed max-w-2xl">
                Test your All-India preparation in a real NTA-style online competition on{" "}
                <strong className="text-yellow-300">19 December at 10:00 AM</strong>!
                Attempt <strong className="text-white">75 full-syllabus MCQs</strong> across{" "}
                <strong className="text-yellow-300">Physics, Chemistry &amp; Mathematics</strong>{" "}
                with official <strong className="text-white">+4 / −1</strong> marking and compete
                for the <strong className="text-yellow-400">Top 3 Winner Ranks</strong>.
              </p>

              {/* Prominent Date & Live Countdown Strip */}
              <div className="bg-gradient-to-r from-yellow-400/15 via-amber-500/10 to-transparent border border-yellow-400/35 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-yellow-300 font-bold">
                    📅 Competition Schedule
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-white mt-0.5">
                    19 December 2026 • Starts 10:00 AM Sharp
                  </p>
                </div>

                {countdown.diff > 0 ? (
                  <div className="flex items-center gap-2 font-mono">
                    {[
                      { label: "D", val: countdown.days },
                      { label: "H", val: countdown.hours },
                      { label: "M", val: countdown.mins },
                      { label: "S", val: countdown.secs },
                    ].map((unit) => (
                      <div
                        key={unit.label}
                        className="bg-black/70 border border-yellow-400/30 rounded-xl px-2.5 py-1.5 text-center min-w-[46px]"
                      >
                        <span className="text-sm sm:text-base font-extrabold text-yellow-400 block leading-none">
                          {String(unit.val).padStart(2, "0")}
                        </span>
                        <span className="text-[10px] text-gray-400">{unit.label}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="bg-red-500/20 border border-red-400/40 text-red-300 text-xs font-extrabold px-3.5 py-2 rounded-xl uppercase">
                    🔴 Competition Live Now
                  </span>
                )}
              </div>

              {/* Quick Stats Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {[
                  { label: "Entry Fee", value: "₹49 Only" },
                  { label: "Questions", value: "75 MCQs" },
                  { label: "Total Marks", value: "300 Marks" },
                  { label: "Duration", value: "180 Mins" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3"
                  >
                    <p className="text-[11px] text-gray-400 uppercase tracking-wide">
                      {stat.label}
                    </p>
                    <p className="text-base sm:text-lg font-extrabold text-yellow-400 mt-0.5">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  to="/quiz"
                  className="inline-flex items-center gap-3 bg-yellow-400 hover:bg-yellow-300 text-black font-extrabold px-8 py-4 rounded-2xl text-base sm:text-lg transition hover:scale-[1.03] shadow-[0_0_40px_rgba(250,204,21,0.4)]"
                >
                  <FaTrophy />
                  {hasBookedSeat
                    ? countdown.diff === 0
                      ? "Start Competition Test Now"
                      : "Seat Booked • View Countdown"
                    : "Pay ₹49 & Participate Now"}
                  <FaArrowRight />
                </Link>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    "🏆 *JEE Main 2027 Quiz Competition* (Satyam Mentorship)\n📅 Date: 19 December 2026 • 10:00 AM IST\n📝 75 MCQs (Physics, Chemistry, Maths) • 300 Marks\n🎁 Top 3 Winners Get Oswaal JEE Main 2027 Books!\n🎟️ Entry Fee: ₹49 Only\n\nRegister & get your Admit Card now:\nhttps://satyamiit.vercel.app/quiz"
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 font-bold px-5 py-4 rounded-2xl text-sm sm:text-base transition"
                >
                  <FaWhatsapp className="text-lg" />
                  Share on WhatsApp
                </a>

                <span className="text-xs sm:text-sm text-gray-400 flex items-center gap-2">
                  <FaCheckCircle className="text-emerald-400" />
                  {hasBookedSeat
                    ? "Your ₹49 Seat is Confirmed for 19 Dec, 10 AM"
                    : "Entry Fee ₹49 Only • Instant Seat Confirmation"}
                </span>
              </div>
            </div>

                {/* Right Subject Breakdown Card */}
            <div className="lg:col-span-5 space-y-5">
              {/* Official Prize Poster */}
              <Link
                to="/quiz"
                className="block group relative rounded-3xl overflow-hidden border-2 border-yellow-400/50 bg-black shadow-[0_0_50px_rgba(250,204,21,0.2)] hover:border-yellow-300 transition"
              >
                <img
                  src={prizePoster}
                  alt="JEE Main 2027 Quiz Competition Prizes Poster"
                  className="w-full h-auto object-contain group-hover:scale-[1.02] transition duration-300"
                />
                <div className="bg-gradient-to-t from-black/90 via-black/40 to-transparent px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-bold text-yellow-300">🏆 Official Competition Prizes</span>
                  <span className="text-white font-semibold group-hover:text-yellow-300 transition">
                    Click to Join →
                  </span>
                </div>
              </Link>

              <div className="bg-black/60 border border-white/15 rounded-3xl p-6 space-y-4 backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="font-bold text-white text-base sm:text-lg flex items-center gap-2">
                    📝 Competition Structure
                  </h3>
                  <span className="text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-full font-semibold flex items-center gap-1">
                    <FaClock className="text-[10px]" /> 19 Dec • 10 AM
                  </span>
                </div>

                {[
                  {
                    section: "Section I: Physics",
                    range: "Q1 – Q25",
                    marks: "100 Marks",
                    color: "text-blue-400",
                    bg: "bg-blue-500/10 border-blue-500/25",
                  },
                  {
                    section: "Section II: Chemistry",
                    range: "Q26 – Q50",
                    marks: "100 Marks",
                    color: "text-emerald-400",
                    bg: "bg-emerald-500/10 border-emerald-500/25",
                  },
                  {
                    section: "Section III: Mathematics",
                    range: "Q51 – Q75",
                    marks: "100 Marks",
                    color: "text-purple-400",
                    bg: "bg-purple-500/10 border-purple-500/25",
                  },
                ].map((item) => (
                  <div
                    key={item.section}
                    className={`flex items-center justify-between p-4 rounded-2xl border ${item.bg}`}
                  >
                    <div>
                      <p className={`font-bold text-sm sm:text-base ${item.color}`}>
                        {item.section}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {item.range} • 25 Multiple-Choice Questions
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-white">
                      {item.marks}
                    </span>
                  </div>
                ))}

                <div className="bg-yellow-400/10 border border-yellow-400/25 rounded-2xl p-3.5 text-xs text-yellow-200 leading-relaxed">
                  🏆 <strong>Tie-Breaker Rule:</strong> Top 3 scorers win prizes. Ties are
                  resolved by higher score in <strong>[JEE Adv]</strong> tagged questions.
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default QuizBanner;
