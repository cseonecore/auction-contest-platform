"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect } from "react";

const navLinks = [
  { label: "Home", href: "/" },
  { label: "About", href: "#about" },
  { label: "Shortlist", href: "#shortlist" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Rules", href: "#rules" },
  { label: "FAQ", href: "#faq" },
];

export const LandingHeader = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Lock page scroll and allow Escape to dismiss the mobile menu
  useEffect(() => {
    if (!isMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };

    // If the viewport grows to desktop, drop the overlay and unlock scroll
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    const handleDesktop = () => {
      if (desktopQuery.matches) setIsMenuOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    desktopQuery.addEventListener("change", handleDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      desktopQuery.removeEventListener("change", handleDesktop);
    };
  }, [isMenuOpen]);

  // Close mobile menu on route change
  const closeMenu = () => setIsMenuOpen(false);

  return (
    <>
      <header
        className={`sticky top-0 z-50 transition-[background-color,border-color,box-shadow,backdrop-filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          scrolled
            ? "border-b border-white/10 bg-[#0d0d0d]/95 backdrop-blur-md shadow-xl shadow-black/20"
            : "border-b border-white/5 bg-[#0d0d0d]/90 backdrop-blur-sm"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Logo — B2BLogo owns its own Link; we do NOT wrap it again */}
          <Link href="/" className="flex items-center gap-2 shrink-0 group" aria-label="Bid2Build Home">
            <Image
              src="/new_bid2build_logo.png"
              alt="Bid2Build"
              width={130}
              height={36}
              className="object-contain h-9 w-auto transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
              priority
            />
          </Link>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8" aria-label="Main navigation">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-[#b3b3b3] hover:text-white transition-colors duration-300 relative group py-1"
              >
                {link.label}
                <span className="absolute -bottom-1 left-0 w-full h-px bg-[#fe5102] origin-left scale-x-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100" />
              </Link>
            ))}
          </nav>

          {/* Desktop CTA buttons */}
          <div className="hidden md:flex items-center gap-3 shrink-0">
            <Link
              href="/login"
              className="px-4 py-2 text-sm text-white border border-white/20 rounded-full hover:border-white/50 hover:bg-white/5 transition-[border-color,background-color,transform] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
            >
              Login
            </Link>
            <Link
              href="/register"
              className="btn-shine px-5 py-2 text-sm font-semibold rounded-full bg-[#fe5102] text-white hover:bg-[#e54700] transition-[background-color,box-shadow,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-lg shadow-[#fe5102]/20 hover:shadow-[#fe5102]/40 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
            >
              Register
            </Link>
          </div>

          {/* Mobile hamburger */}
          <button
            aria-label={isMenuOpen ? "Close menu" : "Open menu"}
            aria-controls="mobile-menu"
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="md:hidden p-2 rounded-lg hover:bg-white/5 transition-colors text-white"
          >
            <span className="relative block w-6 h-6" aria-hidden="true">
              <svg
                className={`absolute inset-0 w-6 h-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isMenuOpen ? "opacity-0 rotate-90 scale-75" : "opacity-100 rotate-0 scale-100"
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
              <svg
                className={`absolute inset-0 w-6 h-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isMenuOpen ? "opacity-100 rotate-0 scale-100" : "opacity-0 -rotate-90 scale-75"
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </span>
          </button>
        </div>
      </header>

      {/* Mobile menu — kept mounted so open/close stays smooth */}
      <div
        id="mobile-menu"
        aria-hidden={!isMenuOpen}
        inert={!isMenuOpen}
        className={`md:hidden fixed inset-0 z-40 bg-[#0d0d0d]/98 backdrop-blur-md flex flex-col pt-16 transition-[opacity,transform] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isMenuOpen
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 -translate-y-2 pointer-events-none"
        }`}
        onClick={(e) => {
          if (e.target === e.currentTarget) closeMenu();
        }}
      >
        {/* Nav links — staggered in as the menu opens */}
        <nav className="flex flex-col px-6 py-8 gap-1" aria-label="Mobile navigation">
          {navLinks.map((link, i) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={closeMenu}
              style={{ transitionDelay: isMenuOpen ? `${80 + i * 40}ms` : "0ms" }}
              className={`text-lg font-medium text-white px-4 py-3 rounded-xl hover:bg-white/5 hover:text-[#fe5102] transition-[opacity,transform,color,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isMenuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-3 px-6 pb-10">
          <Link
            href="/register"
            onClick={closeMenu}
            style={{ transitionDelay: isMenuOpen ? `${80 + navLinks.length * 40}ms` : "0ms" }}
            className={`btn-shine flex items-center justify-center px-6 py-4 rounded-full bg-[#fe5102] text-white font-bold text-base hover:bg-[#e54700] transition-[opacity,transform,background-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-lg shadow-[#fe5102]/25 active:scale-[0.99] ${
              isMenuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
            }`}
          >
            Register Your Team
          </Link>
          <Link
            href="/login"
            onClick={closeMenu}
            style={{ transitionDelay: isMenuOpen ? `${120 + navLinks.length * 40}ms` : "0ms" }}
            className={`flex items-center justify-center px-6 py-4 rounded-full border border-white/20 text-white font-medium text-base hover:bg-white/5 transition-[opacity,transform,background-color,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] ${
              isMenuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
            }`}
          >
            Team Login
          </Link>
        </div>
      </div>
    </>
  );
};
