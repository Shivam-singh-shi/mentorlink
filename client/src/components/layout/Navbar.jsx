import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { FaBars, FaTimes, FaTrophy } from "react-icons/fa";

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  const token = localStorage.getItem("token");

  const handleLogout = () => {
    localStorage.removeItem("token");
    setIsOpen(false);
    navigate("/login");
  };

  const navLinkClass = ({ isActive }) =>
    isActive
      ? "text-yellow-400 font-semibold"
      : "text-gray-300 hover:text-yellow-400 transition";

  const closeMenu = () => setIsOpen(false);

  return (
    <header className="sticky top-0 z-50">
      {/* Top Competition Announcement Strip */}
      <Link
        to="/quiz"
        onClick={closeMenu}
        className="block bg-gradient-to-r from-yellow-400 via-amber-300 to-yellow-400 text-black text-center px-3 py-1.5 text-[11px] sm:text-xs font-extrabold tracking-wide hover:brightness-105 transition"
      >
        🏆 LIVE REGISTRATION: JEE Main 2027 Quiz Competition • 19 Dec, 10:00 AM IST • ₹49 Entry • Top 3 Win Oswaal Books →{" "}
        <span className="underline ml-1">Book Seat Now</span>
      </Link>

      {/* Main Dark-Glass Navbar */}
      <nav className="bg-zinc-950/90 backdrop-blur-xl border-b border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.65)]">
        <div className="max-w-7xl mx-auto flex justify-between items-center px-4 sm:px-6 py-3.5">
          {/* Brand Logo */}
          <NavLink
            to="/"
            onClick={closeMenu}
            className="flex items-center gap-3 group"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-400 to-amber-500 flex items-center justify-center text-black font-black text-base shadow-lg shadow-yellow-400/20 group-hover:scale-105 transition">
              S
            </div>
            <div className="leading-tight">
              <span className="block text-base sm:text-lg font-extrabold tracking-wide text-white">
                SATYAM <span className="text-yellow-400">SINGH</span>
              </span>
              <span className="block text-[10px] uppercase tracking-widest text-gray-400 font-semibold">
                IIT Kharagpur • MentorLink
              </span>
            </div>
          </NavLink>

          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center gap-5 text-sm">
            <NavLink to="/" className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              About
            </NavLink>
            <NavLink to="/mentors" className={navLinkClass}>
              Mentors
            </NavLink>
            <NavLink to="/programs" className={navLinkClass}>
              Programs
            </NavLink>
            <NavLink to="/pricing" className={navLinkClass}>
              Pricing
            </NavLink>
            <NavLink to="/contact" className={navLinkClass}>
              Contact
            </NavLink>
            <NavLink to="/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>
            <NavLink to="/profile" className={navLinkClass}>
              Profile
            </NavLink>

            <NavLink
              to="/quiz"
              className={({ isActive }) =>
                isActive
                  ? "inline-flex items-center gap-1.5 bg-yellow-400 text-black font-extrabold px-3.5 py-2 rounded-xl shadow-lg shadow-yellow-400/25"
                  : "inline-flex items-center gap-1.5 bg-yellow-400/15 border border-yellow-400/50 text-yellow-300 hover:bg-yellow-400 hover:text-black font-bold px-3.5 py-2 rounded-xl transition"
              }
            >
              <FaTrophy className="text-xs" />
              JEE Quiz
            </NavLink>

            {token ? (
              <button
                onClick={handleLogout}
                className="bg-red-500/15 border border-red-500/40 text-red-300 px-4 py-2 rounded-xl hover:bg-red-500 hover:text-white font-semibold transition cursor-pointer"
              >
                Logout
              </button>
            ) : (
              <div className="flex items-center gap-2.5">
                <NavLink
                  to="/login"
                  className="border border-white/20 text-gray-200 px-4 py-2 rounded-xl hover:border-yellow-400 hover:text-yellow-400 font-semibold transition"
                >
                  Login
                </NavLink>

                <NavLink
                  to="/register"
                  className="bg-yellow-400 text-black px-4 py-2 rounded-xl hover:bg-yellow-300 font-extrabold transition shadow-md shadow-yellow-400/20"
                >
                  Register
                </NavLink>
              </div>
            )}
          </div>

          {/* Mobile Right Quick CTA + Hamburger */}
          <div className="lg:hidden flex items-center gap-2.5">
            <NavLink
              to="/quiz"
              onClick={closeMenu}
              className="inline-flex items-center gap-1 bg-yellow-400 text-black text-xs font-extrabold px-3 py-1.5 rounded-lg"
            >
              <FaTrophy className="text-[10px]" />
              Quiz
            </NavLink>
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="text-gray-200 hover:text-yellow-400 focus:outline-none p-2 text-2xl cursor-pointer"
              aria-label="Toggle Navigation Menu"
            >
              {isOpen ? <FaTimes /> : <FaBars />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {isOpen && (
          <div className="lg:hidden bg-zinc-950 border-t border-white/10 px-6 pt-4 pb-6 space-y-4 shadow-2xl">
            <div className="flex flex-col gap-3 text-base">
              <NavLink to="/" onClick={closeMenu} className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/about" onClick={closeMenu} className={navLinkClass}>
                About
              </NavLink>
              <NavLink to="/mentors" onClick={closeMenu} className={navLinkClass}>
                Mentors
              </NavLink>
              <NavLink to="/programs" onClick={closeMenu} className={navLinkClass}>
                Programs
              </NavLink>
              <NavLink to="/pricing" onClick={closeMenu} className={navLinkClass}>
                Pricing
              </NavLink>
              <NavLink
                to="/quiz"
                onClick={closeMenu}
                className="text-yellow-400 font-extrabold flex items-center gap-2"
              >
                <FaTrophy /> JEE Main 2027 Quiz Competition
              </NavLink>
              <NavLink to="/contact" onClick={closeMenu} className={navLinkClass}>
                Contact
              </NavLink>
              <NavLink to="/dashboard" onClick={closeMenu} className={navLinkClass}>
                Dashboard
              </NavLink>
              <NavLink to="/profile" onClick={closeMenu} className={navLinkClass}>
                Profile
              </NavLink>
            </div>

            <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
              {token ? (
                <button
                  onClick={handleLogout}
                  className="w-full bg-red-600 text-white px-4 py-2.5 rounded-xl hover:bg-red-700 font-semibold transition text-center cursor-pointer"
                >
                  Logout
                </button>
              ) : (
                <>
                  <NavLink
                    to="/login"
                    onClick={closeMenu}
                    className="w-full border border-white/20 text-white px-4 py-2.5 rounded-xl text-center hover:border-yellow-400 hover:text-yellow-400 font-semibold transition"
                  >
                    Login
                  </NavLink>

                  <NavLink
                    to="/register"
                    onClick={closeMenu}
                    className="w-full bg-yellow-400 text-black px-4 py-2.5 rounded-xl text-center hover:bg-yellow-300 font-extrabold transition"
                  >
                    Register
                  </NavLink>
                </>
              )}
            </div>
          </div>
        )}
      </nav>
    </header>
  );
};

export default Navbar;
