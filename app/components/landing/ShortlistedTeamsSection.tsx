"use client";

import { useMemo, useState } from "react";
import { Download, Search, Users } from "lucide-react";

interface TeamMember {
  name: string;
  usn: string;
}

interface ShortlistedTeam {
  slNo: number;
  teamName: string;
  members: TeamMember[];
}

const SHORTLISTED_TEAMS: ShortlistedTeam[] = [
  {
    slNo: 1,
    teamName: "4SIGHT",
    members: [
      { name: "VAISHNAVI", usn: "4MT24RI051" },
      { name: "MANYA AH", usn: "4MT24RI018" },
      { name: "SHREYAS", usn: "4MT24RI043" },
      { name: "POORVIKA", usn: "4MT24RI026" },
    ],
  },
  {
    slNo: 2,
    teamName: "ASTRA",
    members: [
      { name: "VAISHNAVI D RAO", usn: "4MT24AI056" },
      { name: "NISHA", usn: "4MT24AI030" },
      { name: "THRISHA", usn: "4MT24AI055" },
      { name: "ROCHANI", usn: "4MT24AI041" },
    ],
  },
  {
    slNo: 3,
    teamName: "BILLIONAIRES",
    members: [
      { name: "JEESHAN D SILVA", usn: "4MT24CS073" },
      { name: "SONIKHA D SHETTY", usn: "4MT24CS206" },
      { name: "RECHELLE D SOUZA", usn: "4MT24CS159" },
      { name: "KHALIFA FARAN", usn: "4MT24CS084" },
    ],
  },
  {
    slNo: 4,
    teamName: "BINARY BRIGADE",
    members: [
      { name: "B Y KISHAN", usn: "4MT25CS040" },
      { name: "DHANRAJ", usn: "4MT25CS062" },
      { name: "AMARJEET YADAV", usn: "4MT25CS011" },
      { name: "ASHISH", usn: "4MT25CS031" },
    ],
  },
  {
    slNo: 5,
    teamName: "CASCADING",
    members: [
      { name: "SRINIDHI S", usn: "4MT25CI054" },
      { name: "NISHITHA", usn: "4MT25EC068" },
      { name: "NAGESH PRABHU", usn: "4MT25CS081" },
      { name: "SEION PINTO", usn: "4MT25CS179" },
    ],
  },
  {
    slNo: 6,
    teamName: "CONNECT",
    members: [
      { name: "TRUPTHI PG", usn: "4MT25CS227" },
      { name: "SHRINIDHI", usn: "4MT25CS202" },
      { name: "RASMITHA", usn: "4MT25AI082" },
      { name: "VARSHINI", usn: "4MT25CS233" },
    ],
  },
  {
    slNo: 7,
    teamName: "CREATIVEX",
    members: [
      { name: "HARSHITH D ACHARYA", usn: "4MT24IS058" },
      { name: "ABHISHEK MENDON", usn: "4MT24IS003" },
      { name: "RAJATH N B", usn: "4MT24EC078" },
      { name: "DHYAN SHETTY", usn: "4MT24IS048" },
    ],
  },
  {
    slNo: 8,
    teamName: "CWAZYTECH",
    members: [
      { name: "MOHAMMED EHTISHAM", usn: "4MT25CI026" },
      { name: "ZIDAN", usn: "4MT25CI027" },
      { name: "NAFIH", usn: "4MT25CI028" },
      { name: "ROHIT", usn: "4MT25CI042" },
    ],
  },
  {
    slNo: 9,
    teamName: "DRAGONS",
    members: [
      { name: "NITISH", usn: "4MT25AI068" },
      { name: "RAGHAVENDRA S", usn: "4MT25CS142" },
      { name: "NISHITH", usn: "4MT25CS121" },
      { name: "SANCHAY", usn: "4MT25CS166" },
    ],
  },
  {
    slNo: 10,
    teamName: "GOODFELLAS",
    members: [
      { name: "ZIYA", usn: "4MT25CS250" },
      { name: "VIJETH", usn: "4MT25CS238" },
      { name: "THANUSH", usn: "4MT25CS223" },
      { name: "SRUJAN", usn: "4MT25CS208" },
    ],
  },
  {
    slNo: 11,
    teamName: "IDEAGIRLS",
    members: [
      { name: "SINCHANA HEGDE", usn: "4MT25AI104" },
      { name: "SINCHANA HITHESH KOTIAN", usn: "4MT25AI105" },
      { name: "REVATHI", usn: "4MT25AI083" },
    ],
  },
  {
    slNo: 12,
    teamName: "INFINITE LOOP",
    members: [
      { name: "KARTHIK", usn: "4MT24AI020" },
      { name: "SHREYAS H E", usn: "4MT24CS195" },
      { name: "TARUN GOGI", usn: "4MT24CS220" },
      { name: "SHEETHAL R JAIN", usn: "4MT24AI047" },
    ],
  },
  {
    slNo: 13,
    teamName: "INFINITY",
    members: [
      { name: "DIKSHITH", usn: "4MT25RI017" },
      { name: "SURAJ", usn: "4MT25RI054" },
      { name: "THEJAS", usn: "4MT25RI057" },
      { name: "KRISHNA", usn: "4MT25CS087" },
    ],
  },
  {
    slNo: 14,
    teamName: "INNOVATRIX",
    members: [
      { name: "APEKSHA T.M", usn: "4MT25CS027" },
      { name: "CHAITHANYA", usn: "4MT25CS050" },
      { name: "POORNIMA", usn: "4MT25CS126" },
      { name: "ATHMIKA RAI", usn: "4MT25CS034" },
    ],
  },
  {
    slNo: 15,
    teamName: "MITEZ",
    members: [
      { name: "PRATIK", usn: "MT26CS242" },
      { name: "SURYAKIRAN", usn: "MT26IS074" },
      { name: "PRATHAMESH", usn: "MT26IC049" },
    ],
  },
  {
    slNo: 16,
    teamName: "NEXORA",
    members: [
      { name: "HARSHITHA R", usn: "4MT25CS076" },
      { name: "MUSKAN SHEIKH", usn: "4MT25CS110" },
      { name: "IFFATH FATHIMAH", usn: "4MT25CS077" },
      { name: "CHAITHRA NAIK", usn: "4MT25CS051" },
    ],
  },
  {
    slNo: 17,
    teamName: "PHOENIX PROTOCOL",
    members: [
      { name: "VINUTHA", usn: "4MT25AI122" },
      { name: "NAMITHA REDDY K", usn: "4MT25IS075" },
      { name: "SAMRUDDHI JAIN", usn: "4MT25IS122" },
    ],
  },
  {
    slNo: 18,
    teamName: "POWER RANGERS",
    members: [
      { name: "DHRUV T SHETTY", usn: "4MT24IS047" },
      { name: "KEVAL R JAIN", usn: "4MT24IS069" },
      { name: "NITHESH", usn: "4MT24IS098" },
      { name: "AMOGHAVARSHA N HEGDE", usn: "4MT24IS016" },
    ],
  },
  {
    slNo: 19,
    teamName: "QUADCORE",
    members: [
      { name: "SAKSHI GOWDA", usn: "4MT25CS159" },
      { name: "SAMEEKSHA HEGDE", usn: "4MT25CS164" },
      { name: "SAMRUDDHI U SHETTY", usn: "4MT25CS165" },
      { name: "RASHMI", usn: "4MT25CS146" },
    ],
  },
  {
    slNo: 20,
    teamName: "ROBOSTACK",
    members: [
      { name: "NITHIN", usn: "4MT24RI025" },
      { name: "TEJAS", usn: "4MT24RI047" },
      { name: "SANDESH", usn: "4MT24RI037" },
      { name: "AKSHAY SHETTY", usn: "4MT24RI004" },
    ],
  },
  {
    slNo: 21,
    teamName: "SVS",
    members: [
      { name: "VRIJESH", usn: "4MT24CS245" },
      { name: "M SURESH", usn: "4MT24CS214" },
      { name: "SUSHANT PAWAR", usn: "4MT24CS216" },
      { name: "ARSHAD", usn: "4MT24CS099" },
    ],
  },
  {
    slNo: 22,
    teamName: "SYNAPSEX",
    members: [
      { name: "DHANUSH H", usn: "4MT24EC037" },
      { name: "MANVIKA", usn: "4MT24EC056" },
      { name: "ANANYA", usn: "4MT24EC013" },
      { name: "ANVITH", usn: "4MT24EC018" },
    ],
  },
  {
    slNo: 23,
    teamName: "TEAM DIAMOND",
    members: [
      { name: "SURAJ NAIK", usn: "4MT24CS213" },
      { name: "SUHAS", usn: "4MT24CS211" },
      { name: "VARUN", usn: "4MT24CS237" },
      { name: "MANOJ", usn: "4MT25CS096" },
    ],
  },
  {
    slNo: 24,
    teamName: "TEAM DOOM",
    members: [
      { name: "DHANYATH KUMAR U POOJARY", usn: "4MT24CS059" },
      { name: "AKSHAY ACHARI", usn: "4MT25CS401" },
      { name: "ADITHYA G", usn: "4MT24CS008" },
      { name: "ARADHYA H.S", usn: "4MT24CS036" },
    ],
  },
  {
    slNo: 25,
    teamName: "TEAM SLAYERS",
    members: [
      { name: "SAMYAK RAJ ALVA", usn: "4MT25IS124" },
      { name: "RAJAT B DEVADIGA", usn: "4MT25IS098" },
      { name: "SAMEEKSHA", usn: "4MT25IS121" },
      { name: "RANJITHA PRABHU", usn: "4MT25IS105" },
    ],
  },
  {
    slNo: 26,
    teamName: "TEAMZILLA",
    members: [
      { name: "DAMAN S SHETTY", usn: "4MT24CI014" },
      { name: "AMITH S", usn: "4MT24CS019" },
      { name: "ANAGHA SHETTY", usn: "4MT24CI003" },
    ],
  },
  {
    slNo: 27,
    teamName: "TECH TITANS",
    members: [
      { name: "ASHIKA", usn: "4MT24CS038" },
      { name: "ASHWINI", usn: "4MT24CS040" },
      { name: "ANANYA", usn: "4MT24CS020" },
      { name: "PRAJANYA", usn: "4MT24CS075" },
    ],
  },
  {
    slNo: 28,
    teamName: "VIBEXCODERS",
    members: [
      { name: "REEMA CRASTA", usn: "4MT24CS161" },
      { name: "SHAMANA", usn: "4MT24CS183" },
      { name: "RENEE HENIN NAZARETH", usn: "4MT24CS162" },
    ],
  },
  {
    slNo: 29,
    teamName: "VISION X",
    members: [
      { name: "TANISHA C KOTAIN", usn: "4MT24CS218" },
      { name: "SINCHANA", usn: "4MT24CS201" },
      { name: "SHARADHI HEBBAR", usn: "4MT24CS185" },
      { name: "PRAGATHI MEHTRY", usn: "4MT24CS124" },
    ],
  },
  {
    slNo: 30,
    teamName: "VOID MAIN",
    members: [
      { name: "KARTHIK SUDHIR PRABHU", usn: "4MT24CS078" },
      { name: "M SACHIN ACHARYA", usn: "4MT24CS093" },
      { name: "PAVAN M R", usn: "4MT24CS121" },
      { name: "KEERTHAN", usn: "4MT24CS081" },
    ],
  },
];

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

function downloadShortlistCsv() {
  const header = ["Sl No", "Team Name", "Team Member", "USN"].join(",");
  const lines = SHORTLISTED_TEAMS.flatMap((team) =>
    team.members.map((member, idx) =>
      [
        idx === 0 ? String(team.slNo) : "",
        idx === 0 ? escapeCsvCell(team.teamName) : "",
        escapeCsvCell(member.name),
        escapeCsvCell(member.usn),
      ].join(",")
    )
  );
  const csvContent = [header, ...lines].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "bid2build-team-shortlist.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const ShortlistedTeamsSection = () => {
  const [query, setQuery] = useState("");

  const filteredTeams = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SHORTLISTED_TEAMS;
    return SHORTLISTED_TEAMS.filter(
      (team) =>
        team.teamName.toLowerCase().includes(q) ||
        String(team.slNo) === q ||
        team.members.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.usn.toLowerCase().includes(q)
        )
    );
  }, [query]);

  return (
    <section
      id="shortlist"
      className="py-20 sm:py-24 px-4 sm:px-6 bg-[#111216] border-t border-white/[0.06]"
    >
      <div className="max-w-6xl mx-auto">
        {/* Section header + Download CTA */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-[#fe5102] mb-3">
              <Users className="w-3.5 h-3.5" />
              <span>Department of Computer Science &amp; Engineering</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Shortlisted Teams ({SHORTLISTED_TEAMS.length})
            </h2>
            <p className="text-sm sm:text-base text-[#9a9a9a] mt-2 max-w-2xl">
              Official list of 30 teams shortlisted for Bid2Build. Search by team name, member, or USN, or download the complete shortlist.
            </p>
          </div>

          <button
            type="button"
            onClick={downloadShortlistCsv}
            className="btn-shine inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#fe5102] text-white font-bold text-sm tracking-wide hover:bg-[#e54700] transition-all shadow-lg shadow-[#fe5102]/25 hover:shadow-[#fe5102]/40 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download Team Shortlist</span>
          </button>
        </div>

        {/* Search bar */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team name, member, or USN..."
              aria-label="Search shortlisted teams"
              className="w-full bg-[#18191f] border border-white/10 focus:border-[#fe5102] text-sm text-white placeholder:text-slate-500 pl-10 pr-4 py-2.5 rounded-xl outline-none transition-colors"
            />
          </div>
          <span className="text-xs text-slate-400">
            Showing {filteredTeams.length} of {SHORTLISTED_TEAMS.length} teams
          </span>
        </div>

        {/* Shortlist table */}
        <div className="bg-[#18191f] border border-white/10 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#1e2028] border-b border-white/10 text-[11px] uppercase tracking-wider text-[#fe5102]">
                <tr>
                  <th className="py-3.5 px-4 font-bold w-20">Sl No</th>
                  <th className="py-3.5 px-4 font-bold">Team Name</th>
                  <th className="py-3.5 px-4 font-bold">Team Members</th>
                  <th className="py-3.5 px-4 font-bold">USN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filteredTeams.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 px-4 text-center text-slate-400 text-sm">
                      No teams match &ldquo;{query}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredTeams.map((team) => (
                    <tr
                      key={team.slNo}
                      className="hover:bg-white/[0.02] transition-colors align-top"
                    >
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-400">
                        {team.slNo}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-white whitespace-nowrap">
                        {team.teamName}
                      </td>
                      <td className="py-3.5 px-4 text-slate-200">
                        <ul className="space-y-1 text-xs sm:text-sm">
                          {team.members.map((m) => (
                            <li key={`${team.slNo}-${m.usn}`}>{m.name}</li>
                          ))}
                        </ul>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-300">
                        <ul className="space-y-1 text-xs sm:text-sm">
                          {team.members.map((m) => (
                            <li key={`${team.slNo}-${m.usn}-id`}>{m.usn}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
