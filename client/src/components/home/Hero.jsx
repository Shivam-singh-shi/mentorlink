import { Link } from "react-router-dom";
import { FaArrowRight, FaStar } from "react-icons/fa";
import { motion } from "framer-motion";
import hero from "../../assets/images/hero.jpeg";

const Hero = () => {
  return (
    <section className="relative overflow-hidden bg-black text-white min-h-[90vh] flex items-center py-12 sm:py-20 lg:py-24">
      {/* Background Glow */}
      <div className="absolute -top-40 -left-40 w-72 sm:w-96 h-72 sm:h-96 bg-yellow-500/20 rounded-full blur-[100px] sm:blur-[120px]" />
      <div className="absolute bottom-0 right-0 w-[300px] sm:w-[450px] h-[300px] sm:h-[450px] bg-yellow-400/10 rounded-full blur-[100px] sm:blur-[140px]" />

      <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 lg:gap-16 items-center px-4 sm:px-6 relative z-10 w-full">
        {/* Left */}
        <div>
          <Link
            to="/quiz"
            className="mb-4 inline-flex items-center gap-2.5 bg-gradient-to-r from-yellow-400/20 to-amber-500/15 border border-yellow-400/60 hover:border-yellow-300 rounded-full px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold text-yellow-300 hover:bg-yellow-400 hover:text-black transition shadow-[0_0_25px_rgba(250,204,21,0.25)]"
          >
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            🏆 LIVE: JEE Main 2027 Quiz Competition (75 Qs • ₹49 Entry • Prizes) → Join Now
          </Link>

          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 border border-yellow-500/30 bg-yellow-500/10 rounded-full px-4 sm:px-5 py-2 text-xs sm:text-sm text-yellow-400"
          >
            <FaStar />
            Learn from Someone Who Has Been Through the Journey
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, x: -80 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="mt-6 sm:mt-8 text-3xl sm:text-5xl lg:text-7xl font-extrabold leading-tight"
          >
            Satyam
            <span className="text-yellow-400"> Mentorship</span>
            <br />
            JEE & NEET Guidance
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="mt-6 sm:mt-8 text-base sm:text-lg text-gray-400 leading-relaxed max-w-xl"
          >
            Hi! I'm Satyam from Deogaon village. I prepared completely through
            online platforms without joining any offline coaching. Today, I am
            studying at IIT Kharagpur and helping JEE & NEET aspirants prepare
            smarter by sharing my experience, strategies, and personal guidance.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.6 }}
            className="flex flex-col sm:flex-row gap-4 sm:gap-5 mt-8 sm:mt-10"
          >
            <Link
              to="/contact"
              className="bg-yellow-400 text-black px-7 py-3.5 sm:py-4 rounded-xl font-semibold text-center hover:scale-105 hover:shadow-[0_0_40px_rgba(250,204,21,.5)] transition duration-300"
            >
              Book Free Mentorship
            </Link>

            <Link
              to="/pricing"
              className="border border-yellow-400 px-7 py-3.5 sm:py-4 rounded-xl flex items-center justify-center gap-3 hover:bg-yellow-400 hover:text-black transition duration-300 text-center font-semibold"
            >
              Buy Now
              <FaArrowRight />
            </Link>

            <Link
              to="/quiz"
              className="bg-white/10 border border-yellow-400/50 text-yellow-300 px-7 py-3.5 sm:py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-yellow-400 hover:text-black transition duration-300 text-center font-semibold"
            >
              🏆 JEE 2027 Quiz
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1 }}
            className="flex items-center gap-4 mt-8 sm:mt-12"
          >
            <div className="text-yellow-400 text-lg sm:text-xl">★★★★★</div>

            <span className="text-sm sm:text-base text-gray-400">
              First Mentorship Session
              <span className="text-white font-semibold"> FREE </span>
              for Every Student
            </span>
          </motion.div>
        </div>

        {/* Right */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1 }}
          className="relative flex justify-center mt-6 lg:mt-0"
        >
          <div className="w-full max-w-[320px] sm:max-w-[380px] h-[400px] sm:h-[500px] rounded-[30px] sm:rounded-[40px] overflow-hidden border-2 border-yellow-400 shadow-[0_0_60px_rgba(250,204,21,.25)]">
            <img
              src={hero}
              alt="Mentor"
              className="w-full h-full object-cover object-top"
            />
          </div>

          <motion.div
            animate={{
              y: [0, -10, 0],
            }}
            transition={{
              duration: 3,
              repeat: Infinity,
            }}
            className="absolute -left-2 sm:-left-8 top-10 sm:top-16 bg-zinc-900/90 backdrop-blur-md border border-zinc-700 rounded-2xl p-3 sm:p-5 shadow-xl text-xs sm:text-base max-w-[160px] sm:max-w-[200px]"
          >
            <h3 className="font-semibold text-xs sm:text-sm">🎓 JEE Main</h3>

            <p className="text-xs text-gray-400 mt-1 sm:mt-2">
              98.1 Percentile
            </p>
          </motion.div>

          <motion.div
            animate={{
              y: [0, 10, 0],
            }}
            transition={{
              duration: 4,
              repeat: Infinity,
            }}
            className="absolute -right-2 sm:-right-8 bottom-10 sm:bottom-16 bg-zinc-900/90 backdrop-blur-md border border-zinc-700 rounded-2xl p-3 sm:p-5 shadow-xl text-xs sm:text-base max-w-[160px] sm:max-w-[200px]"
          >
            <h3 className="font-semibold text-xs sm:text-sm">
              💬 Personal Guidance
            </h3>

            <p className="text-xs text-gray-400 mt-1 sm:mt-2">
              Study Plan • Doubts • Motivation
            </p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};

export default Hero;
