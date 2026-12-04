"use client";

import { useState } from "react";

interface FaqItem {
  question: string;
  answer: string;
}

const faqItems: FaqItem[] = [
  {
    question: "Who can participate?",
    answer:
      "Currently enrolled students of Mangalore Institute Of Technology and Engineering. Teams must contain 3–4 members. Teams of 1 or 2 members are not allowed.",
  },
  {
    question: "Can we use AI tools?",
    answer:
      "AI coding tools are permitted. However, participants must understand and be able to explain how their code works.",
  },
  {
    question: "Which technologies are allowed?",
    answer:
      "Any suitable web development framework or language is allowed. The application must be browser-based.",
  },
  {
    question: "What do we need to submit?",
    answer:
      "Teams must develop the problem statement(s) they won. A team may only submit a solution for a problem statement it won, and the final solution is evaluated out of 100 points. Include a GitHub repository link containing the project source code, a README with project details, instructions, and screenshots, and a deployed Vercel application link.",
  },
  {
    question: "Is Vercel deployment mandatory?",
    answer:
      "Yes, a deployed Vercel application link is mandatory for all submissions.",
  },
  {
    question: "Can we use existing templates or libraries?",
    answer:
      "Yes, participants may use existing templates or libraries. However, they must understand and explain all code used in their submission.",
  },
  {
    question: "Who can access the team's account?",
    answer:
      "Only the designated team captain can log in and bid for the team. Teammates cannot log in, and no unauthorized sharing or multiple-device login is permitted.",
  },
  {
    question: "How are submissions evaluated?",
    answer:
      "Submissions are evaluated based on design and approach, functionality, topic-specific requirements, innovation, and code quality including README documentation. Only the selected final submission is evaluated.",
  },
  {
    question: "When will results be announced?",
    answer:
      "Results are announced after the event concludes. Exact timing will be communicated to all registered participants.",
  },
  {
    question: "How does the auction work?",
    answer:
      "The auction is a competitive bidding process where teams bid on acquired problem statements using their allocated budget. Teams strategically allocate their resources to secure the problems they will solve.",
  },
  {
    question: "How many rounds are in the auction?",
    answer:
      "The auction consists of 3 rounds: Round 1 (Easy problem), Round 2 (Hard problem), and Round 3 (final opportunity for teams still needing a problem statement). Winning at least 1 problem statement by the end of all 3 rounds qualifies a team.",
  },
  {
    question: "Do we have to develop both acquired problem statements?",
    answer:
      "If your team wins 2 problem statements, you may develop both and choose one for final submission. If you win only 1, that single solution is enough — one win qualifies your team and it is evaluated out of 100 points.",
  },
  {
    question: "Can we submit both applications?",
    answer:
      "No, only one final solution is submitted for evaluation and it must be for a problem statement your team won. Teams choose their strongest solution; a team with only one won problem statement submits that solution and is evaluated out of 100 points.",
  },
  {
    question: "Is the Hardcode Challenge compulsory?",
    answer:
      "No, the Hardcode Challenge is optional. Teams may choose to participate for a chance to earn bonus development time. Bonus development time earned through the Hardcode Challenge also extends the team's submission deadline.",
  },
];

export const FaqAccordion = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section id="faq" className="py-20 md:py-28 border-b border-white/5 scroll-mt-20">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center gap-2 text-[#fe5102] text-xs font-semibold tracking-[0.2em] uppercase mb-4">
            <div className="h-px w-6 bg-[#fe5102]" />
            <span>FAQ</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
            Frequently Asked Questions
          </h2>
        </div>

        {/* Accordion items */}
        <div className="space-y-2">
          {faqItems.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <div
                key={index}
                className={`rounded-xl overflow-hidden border transition-[border-color,background-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${isOpen
                  ? "border-[#fe5102]/30 bg-[#141414] shadow-[0_16px_40px_-30px_rgba(254,81,2,0.55)]"
                  : "border-white/[0.07] bg-[#0f0f0f] hover:border-white/15 hover:bg-[#111111]"
                  }`}
              >
                <button
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  className="group w-full text-left flex items-center justify-between gap-4 py-4 px-5 text-white font-medium text-sm sm:text-base transition-colors duration-300"
                  aria-controls={`faq-answer-${index}`}
                  aria-expanded={isOpen}
                >
                  <span className="flex-1 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5">{item.question}</span>
                  <span
                    className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-[background-color,transform] duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${isOpen ? "bg-[#fe5102] rotate-45" : "bg-white/10 group-hover:bg-white/15"
                      }`}
                    aria-hidden="true"
                  >
                    <svg
                      className="w-3 h-3 text-white"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={3}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                  </span>
                </button>

                <div
                  id={`faq-answer-${index}`}
                  role="region"
                  aria-hidden={!isOpen}
                  className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    }`}
                >
                  <div className="overflow-hidden">
                    <p className={`px-5 pb-4 pt-0 text-sm text-[#8a8a8a] leading-relaxed transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${isOpen ? "translate-y-0" : "-translate-y-1"}`}>
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
