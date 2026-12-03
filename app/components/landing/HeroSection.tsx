"use client";

import Image from "next/image";
import Link from "next/link";

const SHORTLISTED_TEAMS = [
  { slNo: 1, teamName: "4SIGHT", members: [["VAISHNAVI", "4MT24RI051"], ["MANYA AH", "4MT24RI018"], ["SHREYAS", "4MT24RI043"], ["POORVIKA", "4MT24RI026"]] },
  { slNo: 2, teamName: "ASTRA", members: [["VAISHNAVI D RAO", "4MT24AI056"], ["NISHA", "4MT24AI030"], ["THRISHA", "4MT24AI055"], ["ROCHANI", "4MT24AI041"]] },
  { slNo: 3, teamName: "BILLIONAIRES", members: [["JEESHAN D SILVA", "4MT24CS073"], ["SONIKHA D SHETTY", "4MT24CS206"], ["RECHELLE D SOUZA", "4MT24CS159"], ["KHALIFA FARAN", "4MT24CS084"]] },
  { slNo: 4, teamName: "BINARY BRIGADE", members: [["B Y KISHAN", "4MT25CS040"], ["DHANRAJ", "4MT25CS062"], ["AMARJEET YADAV", "4MT25CS011"], ["ASHISH", "4MT25CS031"]] },
  { slNo: 5, teamName: "CASCADING", members: [["SRINIDHI S", "4MT25CI054"], ["NISHITHA", "4MT25EC068"], ["NAGESH PRABHU", "4MT25CS081"], ["SEION PINTO", "4MT25CS179"]] },
  { slNo: 6, teamName: "CONNECT", members: [["TRUPTHI PG", "4MT25CS227"], ["SHRINIDHI", "4MT25CS202"], ["RASMITHA", "4MT25AI082"], ["VARSHINI", "4MT25CS233"]] },
  { slNo: 7, teamName: "CREATIVEX", members: [["HARSHITH D ACHARYA", "4MT24IS058"], ["ABHISHEK MENDON", "4MT24IS003"], ["RAJATH N B", "4MT24EC078"], ["DHYAN SHETTY", "4MT24IS048"]] },
  { slNo: 8, teamName: "CWAZYTECH", members: [["MOHAMMED EHTISHAM", "4MT25CI026"], ["ZIDAN", "4MT25CI027"], ["NAFIH", "4MT25CI028"], ["ROHIT", "4MT25CI042"]] },
  { slNo: 9, teamName: "DRAGONS", members: [["NITISH", "4MT25AI068"], ["RAGHAVENDRA S", "4MT25CS142"], ["NISHITH", "4MT25CS121"], ["SANCHAY", "4MT25CS166"]] },
  { slNo: 10, teamName: "GOODFELLAS", members: [["ZIYA", "4MT25CS250"], ["VIJETH", "4MT25CS238"], ["THANUSH", "4MT25CS223"], ["SRUJAN", "4MT25CS208"]] },
  { slNo: 11, teamName: "IDEAGIRLS", members: [["SINCHANA HEGDE", "4MT25AI104"], ["SINCHANA HITHESH KOTIAN", "4MT25AI105"], ["REVATHI", "4MT25AI083"]] },
  { slNo: 12, teamName: "INFINITE LOOP", members: [["KARTHIK", "4MT24AI020"], ["SHREYAS H E", "4MT24CS195"], ["TARUN GOGI", "4MT24CS220"], ["SHEETHAL R JAIN", "4MT24AI047"]] },
  { slNo: 13, teamName: "INFINITY", members: [["DIKSHITH", "4MT25RI017"], ["SURAJ", "4MT25RI054"], ["THEJAS", "4MT25RI057"], ["KRISHNA", "4MT25CS087"]] },
  { slNo: 14, teamName: "INNOVATRIX", members: [["APEKSHA T.M", "4MT25CS027"], ["CHAITHANYA", "4MT25CS050"], ["POORNIMA", "4MT25CS126"], ["ATHMIKA RAI", "4MT25CS034"]] },
  { slNo: 15, teamName: "MITEZ", members: [["PRATIK", "MT26CS242"], ["SURYAKIRAN", "MT26IS074"], ["PRATHAMESH", "MT26IC049"]] },
  { slNo: 16, teamName: "NEXORA", members: [["HARSHITHA R", "4MT25CS076"], ["MUSKAN SHEIKH", "4MT25CS110"], ["IFFATH FATHIMAH", "4MT25CS077"], ["CHAITHRA NAIK", "4MT25CS051"]] },
  { slNo: 17, teamName: "PHOENIX PROTOCOL", members: [["VINUTHA", "4MT25AI122"], ["NAMITHA REDDY K", "4MT25IS075"], ["SAMRUDDHI JAIN", "4MT25IS122"]] },
  { slNo: 18, teamName: "POWER RANGERS", members: [["DHRUV T SHETTY", "4MT24IS047"], ["KEVAL R JAIN", "4MT24IS069"], ["NITHESH", "4MT24IS098"], ["AMOGHAVARSHA N HEGDE", "4MT24IS016"]] },
  { slNo: 19, teamName: "QUADCORE", members: [["SAKSHI GOWDA", "4MT25CS159"], ["SAMEEKSHA HEGDE", "4MT25CS164"], ["SAMRUDDHI U SHETTY", "4MT25CS165"], ["RASHMI", "4MT25CS146"]] },
  { slNo: 20, teamName: "ROBOSTACK", members: [["NITHIN", "4MT24RI025"], ["TEJAS", "4MT24RI047"], ["SANDESH", "4MT24RI037"], ["AKSHAY SHETTY", "4MT24RI004"]] },
  { slNo: 21, teamName: "SVS", members: [["VRIJESH", "4MT24CS245"], ["M SURESH", "4MT24CS214"], ["SUSHANT PAWAR", "4MT24CS216"], ["ARSHAD", "4MT24CS099"]] },
  { slNo: 22, teamName: "SYNAPSEX", members: [["DHANUSH H", "4MT24EC037"], ["MANVIKA", "4MT24EC056"], ["ANANYA", "4MT24EC013"], ["ANVITH", "4MT24EC018"]] },
  { slNo: 23, teamName: "TEAM DIAMOND", members: [["SURAJ NAIK", "4MT24CS213"], ["SUHAS", "4MT24CS211"], ["VARUN", "4MT24CS237"], ["MANOJ", "4MT25CS096"]] },
  { slNo: 24, teamName: "TEAM DOOM", members: [["DHANYATH KUMAR U POOJARY", "4MT24CS059"], ["AKSHAY ACHARI", "4MT25CS401"], ["ADITHYA G", "4MT24CS008"], ["ARADHYA H.S", "4MT24CS036"]] },
  { slNo: 25, teamName: "TEAM SLAYERS", members: [["SAMYAK RAJ ALVA", "4MT25IS124"], ["RAJAT B DEVADIGA", "4MT25IS098"], ["SAMEEKSHA", "4MT25IS121"], ["RANJITHA PRABHU", "4MT25IS105"]] },
  { slNo: 26, teamName: "TEAMZILLA", members: [["DAMAN S SHETTY", "4MT24CI014"], ["AMITH S", "4MT24CS019"], ["ANAGHA SHETTY", "4MT24CI003"]] },
  { slNo: 27, teamName: "TECH TITANS", members: [["ASHIKA", "4MT24CS038"], ["ASHWINI", "4MT24CS040"], ["ANANYA", "4MT24CS020"], ["PRAJANYA", "4MT24CS075"]] },
  { slNo: 28, teamName: "VIBEXCODERS", members: [["REEMA CRASTA", "4MT24CS161"], ["SHAMANA", "4MT24CS183"], ["RENEE HENIN NAZARETH", "4MT24CS162"]] },
  { slNo: 29, teamName: "VISION X", members: [["TANISHA C KOTAIN", "4MT24CS218"], ["SINCHANA", "4MT24CS201"], ["SHARADHI HEBBAR", "4MT24CS185"], ["PRAGATHI MEHTRY", "4MT24CS124"]] },
  { slNo: 30, teamName: "VOID MAIN", members: [["KARTHIK SUDHIR PRABHU", "4MT24CS078"], ["M SACHIN ACHARYA", "4MT24CS093"], ["PAVAN M R", "4MT24CS121"], ["KEERTHAN", "4MT24CS081"]] },
];

function downloadShortlistCsv() {
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const header = ["Sl No", "Team Name", "Team Member", "USN"].join(",");
  const rows = SHORTLISTED_TEAMS.flatMap((t) =>
    t.members.map(([name, usn], idx) =>
      [idx === 0 ? String(t.slNo) : "", idx === 0 ? escape(t.teamName) : "", escape(name), escape(usn)].join(",")
    )
  );
  const blob = new Blob([[header, ...rows].join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "bid2build-team-shortlist.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const HeroSection = () => {
  return (
    <section className="relative hero-section flex min-h-[92vh] flex-col justify-center overflow-hidden bg-[#0d0d0d]">
      {/* Background visual elements */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        {/* Large orange glow — top left */}
        <div className="absolute -top-32 -left-32 w-[600px] h-[600px] bg-[#fe5102] rounded-full opacity-[0.07] blur-[120px] animate-glow" />
        {/* Smaller peach glow — bottom right */}
        <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-[#fbcfb5] rounded-full opacity-[0.05] blur-[100px] animate-glow glow-peach" style={{ animationDelay: "3s", animationDuration: "11s" }} />

        {/* Subtle grid overlay */}
        <div
          className="absolute inset-0 opacity-[0.03] hero-grid-mask"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.3) 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />

        {/* Decorative auction-inspired elements */}
        <div className="absolute top-20 right-10 md:right-20 opacity-10">
          <svg width="300" height="300" viewBox="0 0 300 300" fill="none" aria-hidden="true" className="animate-spin-slow">
            <circle cx="150" cy="150" r="140" stroke="#fe5102" strokeWidth="1" strokeDasharray="8 6" />
            <circle cx="150" cy="150" r="100" stroke="#fe5102" strokeWidth="0.5" strokeDasharray="4 8" />
            <circle cx="150" cy="150" r="60" stroke="#fe5102" strokeWidth="1" />
            <text x="150" y="155" textAnchor="middle" fill="#fe5102" fontSize="11" fontFamily="monospace">BID • BUILD • WIN</text>
          </svg>
        </div>

        <div className="absolute bottom-20 left-10 md:left-20 opacity-[0.07] animate-float-slow">
          <svg width="200" height="200" viewBox="0 0 200 200" fill="none" aria-hidden="true">
            <rect x="10" y="10" width="180" height="180" rx="4" stroke="#fe5102" strokeWidth="1" />
            <rect x="30" y="80" width="20" height="90" fill="#fe5102" />
            <rect x="60" y="50" width="20" height="120" fill="#fe5102" />
            <rect x="90" y="100" width="20" height="70" fill="#fe5102" />
            <rect x="120" y="30" width="20" height="140" fill="#fe5102" />
            <rect x="150" y="70" width="20" height="100" fill="#fe5102" />
          </svg>
        </div>
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 text-center">
        {/* Presenter label */}
        <div className="inline-flex items-center gap-2 mb-8 animate-fade-up">
          <div className="h-px w-8 bg-[#fe5102]" />
          <span className="text-xs font-semibold tracking-[0.2em] uppercase text-[#fe5102]">
            MITE 5CSE1 × DEV STUDIO PRESENTS
          </span>
          <div className="h-px w-8 bg-[#fe5102]" />
        </div>

        {/* Official Bid2Build logo — the actual asset, not text */}
        <div className="flex justify-center mb-8 animate-scale-in" style={{ animationDelay: "100ms" }}>
          <Image
            src="/new_bid2build_logo.png"
            alt="Bid2Build"
            width={480}
            height={160}
            className="object-contain w-auto transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.02]"
            style={{ maxHeight: "160px", maxWidth: "min(480px, 85vw)" }}
            priority
          />
        </div>

        {/* Tagline */}
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white mb-5 leading-tight animate-fade-up" style={{ animationDelay: "180ms" }}>
          Bid Smart.{" "}
          <span className="text-[#fe5102]">Build Fast.</span>{" "}
          Prove Your Skills.
        </h1>

        {/* Description */}
        <p className="text-base sm:text-lg text-[#9a9a9a] max-w-2xl mx-auto mb-10 leading-relaxed animate-fade-up" style={{ animationDelay: "270ms" }}>
          Teams compete in a strategic web development auction: bid to acquire problem statements,
          develop both, then submit ONE final application. The competition combines timed bidding
          with focused creation.
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-14 animate-fade-up" style={{ animationDelay: "360ms" }}>
          <Link
            href="/register"
            className="btn-shine group inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#fe5102] text-white font-bold text-sm tracking-wide hover:bg-[#e54700] transition-[background-color,box-shadow,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-lg shadow-[#fe5102]/30 hover:shadow-[#fe5102]/50 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
          >
            <svg className="w-4 h-4 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Register Your Team
          </Link>
          <Link
            href="#how-it-works"
            className="group inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full border border-white/20 text-white font-medium text-sm hover:border-white/50 hover:bg-white/5 transition-[border-color,background-color,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
          >
            Explore the Competition
            <svg className="w-4 h-4 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </Link>
          <button
            type="button"
            onClick={downloadShortlistCsv}
            className="btn-shine group inline-flex items-center justify-center gap-2 px-6 py-4 rounded-full bg-[#fe5102] text-white font-semibold text-sm hover:bg-[#e54700] transition-[background-color,box-shadow,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-lg shadow-[#fe5102]/25 hover:-translate-y-0.5 hover:shadow-[#fe5102]/40 active:translate-y-0 active:scale-[0.98] cursor-pointer"
          >
            <svg className="w-4 h-4 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Download Team Shortlist
          </button>
        </div>

        {/* Event details bar */}
        <div
          data-spotlight
          className="inline-flex flex-col sm:flex-row gap-5 sm:gap-8 items-center justify-center px-6 py-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] backdrop-blur-sm transition-[border-color,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-white/[0.16] hover:bg-white/[0.06] animate-fade-up"
          style={{ animationDelay: "450ms" }}
        >
          <div className="flex items-center gap-2 text-sm text-[#9a9a9a] transition-colors duration-300 hover:text-white">
            <svg className="w-4 h-4 text-[#fe5102] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span className="font-medium text-white">4 December 2026</span>
          </div>
          <div className="hidden sm:block h-4 w-px bg-white/10" />
          <div className="flex items-center gap-2 text-sm text-[#9a9a9a] transition-colors duration-300 hover:text-white">
            <svg className="w-4 h-4 text-[#fe5102] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span>Innovation Center,MITE</span>
          </div>
          <div className="hidden sm:block h-4 w-px bg-white/10" />
          <div className="flex items-center gap-2 text-sm text-[#9a9a9a] transition-colors duration-300 hover:text-white">
            <svg className="w-4 h-4 text-[#fe5102] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span>Teams of 3–4</span>
          </div>
          <div className="hidden sm:block h-4 w-px bg-white/10" />
          <div className="flex items-center gap-2 text-sm text-[#9a9a9a] transition-colors duration-300 hover:text-white">
            <svg className="w-4 h-4 text-[#fe5102] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            <span>Max 25 Teams</span>
          </div>
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 animate-scroll-hint">
        <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </section>
  );
};
