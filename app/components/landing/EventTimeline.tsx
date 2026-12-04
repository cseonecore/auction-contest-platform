"use client";

export const EventTimeline = () => {
  return (
    <section className="py-24 md:py-32 border-b border-white/5">
      <div className="max-w-7xl mx-auto px-6">
        <div className="hidden md:block mb-8">
          <div className="flex items-center gap-2 text-[#fe5102] text-xs font-medium tracking-widest uppercase">
            <span>EVENT TIMELINE</span>
          </div>
        </div>

        <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white mb-6">
          COMPETITION PHASES
        </h2>

        <p className="text-lg text-[#6b6b6d] max-w-2xl mb-10">
          Actual event-day competition flow.
        </p>

        <div className="relative space-y-8">
          {/* Timeline line */}
          <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-1.5 bg-[#fe5102]"></div>

          {/* Stage 1: Inauguration & Briefing */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              1
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Inauguration & Briefing</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                Opening ceremony and participant briefing. Organizers introduce the competition rules, auction platform, and schedule.
              </p>
            </div>
          </div>

          {/* Stage 2: Round 1 */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              2
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Round 1</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                The first live auction round, where teams compete to acquire a problem statement through bidding.
              </p>
            </div>
          </div>

          {/* Stage 3: Round 2 */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              3
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Round 2</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                The second auction round, giving teams another opportunity to secure a problem statement through strategic bidding.
              </p>
            </div>
          </div>

          {/* Stage 4: Round 3 — Final Bidding */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              4
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Round 3 — Final Bidding</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                The final bidding opportunity for teams still needing a problem statement. At least one win by the end of this round qualifies a team.
              </p>
            </div>
          </div>

          {/* Stage 5: Development Phase */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              5
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Development Phase</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                Teams develop the problem statement(s) they won into working web applications during the allotted development window.
              </p>
            </div>
          </div>

          {/* Stage 6: Hardcode Challenge */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              6
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Hardcode Challenge</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                An optional challenge conducted during the development phase. Participating members can earn bonus development time and an extended submission deadline in accordance with the event rules.
              </p>
            </div>
          </div>

          {/* Stage 7: Final Submission */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              7
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Final Submission</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                Teams select ONE of their developed applications and submit it with the required repository, README, and deployment information.
              </p>
            </div>
          </div>

          {/* Stage 8: Evaluation */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              8
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Evaluation</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                The selected final submission is evaluated against the established judging criteria.
              </p>
            </div>
          </div>

          {/* Stage 9: Results */}
          <div className="relative flex items-start gap-4 md:w-1/3">
            <div className="absolute left-1/2 -translate-x-1/2 -top-4 w-8 h-8 rounded-full bg-[#0d0d0d] border border-white/5 flex items-center justify-center text-[#fe5102] font-bold text-sm z-10">
              9
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Results</h3>
              <p className="text-sm text-[#6b6b6d] line-clamp-2">
                Results and winners are announced by the organizers, followed by recognition and prize distribution.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};