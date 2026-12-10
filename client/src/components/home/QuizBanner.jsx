import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { FaTrophy, FaClock, FaCheckCircle, FaArrowRight } from "react-icons/fa";

const QuizBanner = () => {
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
              <div className="inline-flex items-center gap-2.5 bg-yellow-400/15 border border-yellow-400/40 text-yellow-300 text-xs sm:text-sm font-bold px-4 py-1.5 rounded-full uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                Live Competition • Prize Edition (Ranks 1, 2 &amp; 3)
              </div>

              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white leading-tight">
                JEE Main 2027{" "}
                <span className="text-yellow-400">Quiz Competition</span>
              </h2>

              <p className="text-gray-300 text-sm sm:text-base leading-relaxed max-w-2xl">
                Test your All-India preparation in a real NTA-style online competition!
                Attempt <strong className="text-white">75 full-syllabus MCQs</strong> across{" "}
                <strong className="text-yellow-300">Physics, Chemistry &amp; Mathematics</strong>{" "}
                with official <strong className="text-white">+4 / −1</strong> marking and compete
                for the <strong className="text-yellow-400">Top 3 Winner Ranks</strong>.
              </p>

              {/* Quick Stats Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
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
                  Pay ₹49 &amp; Participate Now
                  <FaArrowRight />
                </Link>

                <span className="text-xs sm:text-sm text-gray-400 flex items-center gap-2">
                  <FaCheckCircle className="text-emerald-400" />
                  Entry Fee ₹49 Only • Instant Seat Confirmation
                </span>
              </div>
            </div>

            {/* Right Subject Breakdown Card */}
            <div className="lg:col-span-5">
              <div className="bg-black/60 border border-white/15 rounded-3xl p-6 space-y-4 backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="font-bold text-white text-base sm:text-lg flex items-center gap-2">
                    📝 Competition Structure
                  </h3>
                  <span className="text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-full font-semibold flex items-center gap-1">
                    <FaClock className="text-[10px]" /> 3 Hours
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
