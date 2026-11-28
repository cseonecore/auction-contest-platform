"use client";

import Image from "next/image";
import Link from "next/link";

export const Footer = () => {
  const navLinks = [
    { label: "Home", href: "/" },
    { label: "About", href: "#about" },
    { label: "How It Works", href: "#how-it-works" },
    { label: "Rules", href: "#rules" },
    { label: "FAQ", href: "#faq" },
    { label: "Register", href: "/register" },
    { label: "Login", href: "/login" },
  ];

  const contacts = [
    {
      name: "Anush",
      phone: "+91 81520 76287",
      email: "4MT24CS032@mite.ac.in",
    },
    {
      name: "Dhanush U Billava",
      phone: "+91 94495 58810",
      email: "4MT24CS057@mite.ac.in",
    },
    {
      name: "Ananya Shetty",
      phone: "+91 72040 33497",
      email: "4MT24CS025@mite.ac.in",
    },
  ];

  return (
    <footer className="bg-[#0a0a0a] border-t border-white/[0.07]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Main footer grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 py-14">
          {/* Left — Branding */}
          <div className="space-y-6">
            {/* Bid2Build primary logo — original colors preserved */}
            <div>
              <Image
                src="/new_bid2build_logo.png"
                alt="Bid2Build"
                width={170}
                height={52}
                className="object-contain h-13 w-auto transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.03]"
                style={{ maxHeight: 52 }}
              />
            </div>

            {/* Institution partner logos — NO background, scaled in Golden Ratio */}
            <div className="flex items-center gap-5 flex-wrap pt-1">
              {/* MITE logo — clean, pure white, transparent background, no box */}
              <div className="flex items-center">
                <Image
                  src="/logos/mite-logo-white.png"
                  alt="MITE - Mangalore Institute of Technology and Engineering"
                  width={130}
                  height={46}
                  className="h-10 sm:h-11 w-auto object-contain"
                />
              </div>

              {/* Dev Studio logo — increased size for balanced golden ratio presence */}
              <div className="flex items-center">
                <Image
                  src="/logos/dev-studio-logo.png"
                  alt="Dev Studio"
                  width={48}
                  height={48}
                  className="object-contain h-11 w-11 rounded-full"
                />
              </div>
            </div>

            {/* Dept text */}
            <div className="space-y-1 pt-1">
              <p className="text-xs text-[#8a8a8a] leading-relaxed">
                Department of Computer Science and Engineering
              </p>
              <p className="text-xs text-[#8a8a8a] leading-relaxed">
                Mangalore Institute of Technology and Engineering (MITE)
              </p>
              <p className="text-xs text-[#5a5a5a] mt-2">
                Organized by MITE 5CSE1 in collaboration with Dev Studio.
              </p>
            </div>
          </div>

          {/* Middle — Quick Links */}
          <div>
            <h4 className="text-xs font-bold tracking-[0.15em] uppercase text-white mb-5">
              Quick Links
            </h4>
            <ul className="space-y-3">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-block text-sm text-[#6b6b6d] hover:text-[#fe5102] transition-[color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Right — Contact */}
          <div>
            <h4 className="text-xs font-bold tracking-[0.15em] uppercase text-white mb-5">
              Contact
            </h4>
            <div className="space-y-5">
              {contacts.map((c) => (
                <div key={c.name} className="group space-y-1">
                  <p className="text-sm font-semibold text-[#fe5102] transition-colors duration-300 group-hover:text-[#ff7a3d]">{c.name}</p>
                  <p className="text-sm text-[#6b6b6d] transition-colors duration-300 group-hover:text-[#8a8a8a]">{c.phone}</p>
                  <a
                    href={`mailto:${c.email}`}
                    className="text-sm text-[#6b6b6d] hover:text-[#fe5102] transition-colors duration-300 block"
                  >
                    {c.email}
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-white/[0.07] py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#4a4a4a]">
          <div className="flex items-center gap-2">
            <span>© 2026 Bid2Build. All rights reserved.</span>
          </div>
          <span className="text-center">
            CORE · Department of Computer Science and Engineering, MITE
          </span>
          <span>Developed by Anush and Team</span>
        </div>
      </div>
    </footer>
  );
};
