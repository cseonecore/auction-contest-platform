"use client";

import React, { useState, useEffect, useId, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Send,
  Loader2,
  ArrowLeft,
  ExternalLink,
  Code2,
  Globe,
  Clock,
  Lock,
  AlertTriangle,
  Info,
  Download,
  Ban,
} from "lucide-react";
import { B2BLogo } from "@/components/shared/B2BLogo";
import { supabase } from "@/lib/supabase";
import {
  buildSubmissionCsvRows,
  downloadSubmissionCsv,
  type SubmissionCsvRow,
} from "@/features/submission/utils/submissionCsv";

interface AssignedProblem {
  id: string;
  number: number;
  round: number;
  title: string;
  statement: string;
  description: string;
  winningBid?: number;
  soldAt?: string | null;
  submission: {
    id: string;
    repository_url: string | null;
    live_url: string | null;
    status: string;
    submitted_at: string;
    approved_at: string | null;
    judge_notes?: string | null;
    // Which problem statement this submission is for (for single-submission tracking)
    problemStatementId: string;
  } | null;
}

interface TeamData {
  id: string;
  name: string;
  balance: number;
  assignedProblems: AssignedProblem[];
  // Per-team development timer state (migration 028, from /api/team/profile).
  dev_timer_window_open?: boolean;
  dev_deadline?: string | null;
  submission_opens_at?: string | null;
  dq_at?: string | null;
  // Single final submission tracking: which problem the team has submitted for final evaluation
  finalSubmissionProblemId?: string;
  // Whether the team has a locked (approved/evaluated) submission
  hasFinalSubmission: boolean;
}

/**
 * Submission portal.
 *
 * A solution belongs to the question the team won in the auction.
 * The team selects the assigned question and submits public GitHub and deployment URLs.
 * Once approved by judges in the admin console, the submission is permanently locked against changes.
 */
export default function SubmitPage() {
  const router = useRouter();

  const [team, setTeam] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingMap, setSubmittingMap] = useState<Record<number, boolean>>({});
  const [repoUrls, setRepoUrls] = useState<Record<number, string>>({ 0: "", 1: "" });
  const [liveUrls, setLiveUrls] = useState<Record<number, string>>({ 0: "", 1: "" });
  const [errorMsgs, setErrorMsgs] = useState<Record<number, string | null>>({});
  const [successMsgs, setSuccessMsgs] = useState<Record<number, string | null>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submissionsEnabled, setSubmissionsEnabled] = useState(false);
  const [manualEnabled, setManualEnabled] = useState(false);

  const baseInputId = useId();

  const loadTeamAndSubmission = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);

      let storedTeam: { id?: string; name?: string } | null = null;
      if (typeof window !== "undefined") {
        const raw = localStorage.getItem("b2b_logged_in_team");
        if (raw) {
          try {
            storedTeam = JSON.parse(raw);
          } catch {
            // ignore JSON parse error
          }
        }
      }

      // Check current session token from Supabase Auth
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      if (!storedTeam?.id && !storedTeam?.name && !token) {
        router.replace("/login");
        return;
      }

      const idParam = storedTeam?.id
        ? `id=${storedTeam.id}`
        : storedTeam?.name
        ? `name=${encodeURIComponent(storedTeam.name)}`
        : "";

      const res = await fetch(`/api/team/profile?${idParam}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();

      if (!res.ok || !data.team) {
        router.replace("/login");
        return;
      }

      setTeam(data.team);

      // Fetch the central submissions-enabled state (public.settings).
      // When disabled, the submission portal is closed for teams.
      const { data: flowData } = await supabase.rpc("get_contest_flow_state");
      const flow = flowData as {
        submissions_enabled?: boolean;
        submissions_manually_enabled?: boolean;
      } | null;
      setSubmissionsEnabled(Boolean(flow?.submissions_enabled));
      setManualEnabled(Boolean(flow?.submissions_manually_enabled));

      const problems: AssignedProblem[] = data.team.assignedProblems ?? [];
      setRepoUrls({
        0: problems[0]?.submission?.repository_url ?? "",
        1: problems[1]?.submission?.repository_url ?? "",
      });
      setLiveUrls({
        0: problems[0]?.submission?.live_url ?? "",
        1: problems[1]?.submission?.live_url ?? "",
      });
    } catch {
      setLoadError("Failed to load team data. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadTeamAndSubmission();
  }, [loadTeamAndSubmission]);

  // Team dev-timer gate (migration 028, from /api/team/profile):
  //  - DQ'd teams are locked out;
  //  - late submissions (after the personal deadline) are rejected;
  //  - new submissions require the final 20-minute window, unless an admin
  //    manually enabled the submission portal.
  const devDeadline = team?.dev_deadline ? new Date(team.dev_deadline) : null;
  // Auto-DQ and automatic deadline lockout are disabled; admins manually
  // disable the submission portal when the contest closes.
  const lateBlocked = false;
  const anySubmitted = Boolean(team?.assignedProblems?.some((p) => p.submission));
  const anyApproved = Boolean(
    team?.assignedProblems?.some((p) => p.submission?.status === "approved")
  );
  const windowClosedEarly =
    !team?.dq_at &&
    team?.dev_timer_window_open !== true &&
    !anySubmitted &&
    !manualEnabled;

  // CSV export of this team's recorded submissions (8-field shared util).
  const myCsvRows: SubmissionCsvRow[] = useMemo(() => {
    if (!team) return [];
    return buildSubmissionCsvRows(
      (team.assignedProblems ?? [])
        .filter((p) => p.submission)
        .map((p) => ({
          team_name: team.name,
          slot_id: p.id,
          round: p.round,
          topic_title: p.title,
          repository_url: p.submission?.repository_url ?? "",
          live_url: p.submission?.live_url ?? "",
          status: p.submission?.status ?? "",
          submitted_at: p.submission?.submitted_at ?? "",
        }))
    );
  }, [team]);

  const handleSubmitRepo = async (e: React.FormEvent, slotIndex: number) => {
    e.preventDefault();
    if (!team) return;

    const problem = team.assignedProblems?.[slotIndex];
    const repoUrl = repoUrls[slotIndex] ?? "";
    const liveUrl = liveUrls[slotIndex] ?? "";
    const existingSubmission = problem?.submission ?? null;
    const isApproved = existingSubmission?.status === "approved";
    const isRejected = existingSubmission?.status === "rejected";
    const isLocked = isApproved || isRejected;
    const slotWindowClosedEarly =
      !team.dq_at &&
      team.dev_timer_window_open !== true &&
      !existingSubmission &&
      !manualEnabled;

    const setSlotError = (msg: string | null) =>
      setErrorMsgs((prev) => ({ ...prev, [slotIndex]: msg }));
    const setSlotSuccess = (msg: string | null) =>
      setSuccessMsgs((prev) => ({ ...prev, [slotIndex]: msg }));

    if (!submissionsEnabled) {
      setSlotError(
        "Submissions are currently closed. The submission portal will open once enabled by contest organizers."
      );
      return;
    }

    if (team.dq_at) {
      setSlotError("Team has been disqualified and cannot submit.");
      return;
    }

    if (lateBlocked) {
      setSlotError("Submission deadline has passed; late submissions are rejected.");
      return;
    }

    if (slotWindowClosedEarly) {
      if (!devDeadline) {
        setSlotError("Development timer has not started yet; submission unavailable.");
      } else if (team.submission_opens_at && new Date() < new Date(team.submission_opens_at)) {
        setSlotError(`Submission window opens at ${new Date(team.submission_opens_at).toLocaleString()}.`);
      } else {
        setSlotError("Submission window is closed.");
      }
      return;
    }

    if (!problem?.id) {
      setSlotError(`Problem statement #${slotIndex + 1} is not assigned to your team.`);
      return;
    }

    if (!repoUrl.trim()) {
      setSlotError(`GitHub repository URL for Repo ${slotIndex + 1} is required.`);
      return;
    }

    // Client-side URL format check
    try {
      const parsed = new URL(repoUrl.trim());
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        setSlotError("GitHub URL must start with http:// or https://");
        return;
      }
    } catch {
      setSlotError("Please enter a valid GitHub repository URL.");
      return;
    }

    if (liveUrl.trim()) {
      try {
        const parsed = new URL(liveUrl.trim());
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          setSlotError("Live URL must start with http:// or https://");
          return;
        }
      } catch {
        setSlotError("Please enter a valid live deployment URL.");
        return;
      }
    }

    if (isLocked) {
      setSlotError(
        isApproved
          ? "This submission has been approved by judges and is locked against modifications."
          : "This submission was rejected by judges. Resubmission requires judge authorization."
      );
      return;
    }

    setSubmittingMap((prev) => ({ ...prev, [slotIndex]: true }));
    setSlotError(null);
    setSlotSuccess(null);

    try {
      // Pass Bearer token so server route can verify the session cryptographically
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      const res = await fetch("/api/submission", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          slotId: problem.id,
          repoUrl: repoUrl.trim(),
          liveUrl: liveUrl.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setSlotSuccess(
          data.isUpdate
            ? `Repo ${slotIndex + 1} updated successfully!`
            : `Repo ${slotIndex + 1} submitted successfully!`
        );
        void loadTeamAndSubmission();
      } else {
        setSlotError(data.error || "Failed to submit. Please check your links and try again.");
      }
    } catch {
      setSlotError("Network error. Please try again.");
    } finally {
      setSubmittingMap((prev) => ({ ...prev, [slotIndex]: false }));
    }
  };

  const handleLogout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("b2b_logged_in_team");
    }
    void supabase.auth.signOut();
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#141518] text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#fe5102]" />
          <p className="text-xs text-slate-400">Loading submission portal...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#141518] text-white flex flex-col justify-between p-4 sm:p-8 md:p-12 font-sans select-none">
      <div className="max-w-3xl w-full mx-auto space-y-8">
        {/* Navigation */}
        <header className="flex items-center justify-between pt-2 pb-4">
          <B2BLogo variant="dark" height={30} />
          <div className="flex items-center gap-6 text-sm">
            <Link
              href="/profile"
              className="text-white/90 hover:text-white transition-colors cursor-pointer font-medium flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Profile</span>
            </Link>
            {myCsvRows.length > 0 && (
              <button
                type="button"
                onClick={() => downloadSubmissionCsv("my-submissions.csv", myCsvRows)}
                className="text-white/90 hover:text-[#fe5102] transition-colors cursor-pointer font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Download Submissions CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="text-white/90 hover:text-red-400 transition-colors cursor-pointer font-medium"
            >
              Log out
            </button>
          </div>
        </header>

        {/* Header */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Submit Your Solutions
            </h1>
          </div>
          <p className="text-sm text-slate-400">
            Submitting for Team: <span className="text-white font-bold">{team?.name}</span>
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            Your final solution is evaluated out of <strong className="text-slate-300">100 points</strong>.
            You can only submit a solution for a problem statement your team won. Winning just one
            problem statement is enough to qualify.
          </p>
        </div>

        {loadError && (
          <div className="p-4 rounded-xl bg-red-950/80 text-red-300 border border-red-500/30 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {/* Submissions-portal notice (when disabled) */}
        {!submissionsEnabled && !anyApproved && (
          <div className="bg-[#22242a] border border-white/10 rounded-2xl p-5 space-y-2 shadow-lg">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-white mb-1">Submission Portal Closed</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Submissions are currently disabled. The portal will open automatically when the
                  contest reaches the final 20 minutes of the development window.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Per-team dev-timer gate notices (migration 028) */}
        {team?.dq_at && (
          <div className="p-4 rounded-xl bg-rose-950/80 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-start gap-2">
            <Ban className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>Team has been disqualified; submissions are locked.</span>
          </div>
        )}
        {windowClosedEarly && (
          <div className="p-4 rounded-xl bg-amber-950/80 text-amber-300 border border-amber-500/30 text-xs font-semibold">
            {!devDeadline
              ? "Development timer has not started yet; submission unavailable."
              : team?.submission_opens_at && new Date() < new Date(team.submission_opens_at)
              ? `Submission window opens at ${new Date(team.submission_opens_at).toLocaleString()}.`
              : "Submission window is closed."}
          </div>
        )}
        {lateBlocked && !team?.dq_at && (
          <div className="p-4 rounded-xl bg-rose-950/80 text-rose-300 border border-rose-500/30 text-xs font-semibold">
            Submission deadline has passed; late submissions are rejected.
          </div>
        )}

        {/* Two Repo Submission Forms (Repo 1 & Repo 2) */}
        {team && team.assignedProblems.length > 0 ? (
          <div className="space-y-6">
            {[0, 1].map((slotIndex) => {
              const problem = team.assignedProblems[slotIndex] ?? null;
              const existingSubmission = problem?.submission ?? null;
              const isApproved = existingSubmission?.status === "approved";
              const isRejected = existingSubmission?.status === "rejected";
              const isLocked = isApproved || isRejected;
              const submitting = Boolean(submittingMap[slotIndex]);
              const repoUrl = repoUrls[slotIndex] ?? "";
              const liveUrl = liveUrls[slotIndex] ?? "";
              const errorMsg = errorMsgs[slotIndex] ?? null;
              const successMsg = successMsgs[slotIndex] ?? null;
              const slotWindowClosedEarly =
                !team.dq_at &&
                team.dev_timer_window_open !== true &&
                !existingSubmission &&
                !manualEnabled;
              const repoInputId = `${baseInputId}-repo-${slotIndex}`;
              const liveInputId = `${baseInputId}-live-${slotIndex}`;
              const inputDisabled =
                !problem ||
                isLocked ||
                submitting ||
                !submissionsEnabled ||
                Boolean(existingSubmission);
              const submitDisabled =
                inputDisabled ||
                Boolean(team?.dq_at) ||
                slotWindowClosedEarly ||
                lateBlocked;

              return (
                <div
                  key={problem?.id ?? `repo-slot-${slotIndex}`}
                  className="bg-[#22242a] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6"
                >
                  <div className="border-b border-white/10 pb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] uppercase font-mono font-bold text-[#fe5102]">
                        {problem
                          ? `Repo ${slotIndex + 1} · Round ${problem.round} · Problem #${problem.number}`
                          : `Repo ${slotIndex + 1} · Problem Statement Not Assigned`}
                      </span>
                      <h2 className="text-lg font-bold text-white mt-1">
                        {problem ? problem.title : `Repository ${slotIndex + 1}`}
                      </h2>
                      {problem?.description && (
                        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                          {problem.description}
                        </p>
                      )}
                    </div>

                    {existingSubmission && (
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full border flex items-center gap-1.5 shrink-0 ${
                          existingSubmission.status === "approved"
                            ? "bg-emerald-950 text-emerald-300 border-emerald-500/40"
                            : existingSubmission.status === "rejected"
                            ? "bg-rose-950 text-rose-300 border-rose-500/40"
                            : "bg-amber-950 text-amber-300 border-amber-500/40"
                        }`}
                      >
                        {existingSubmission.status === "approved" ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Approved</span>
                          </>
                        ) : existingSubmission.status === "rejected" ? (
                          <>
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                            <span>Rejected</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                            <span>Submitted (In Review)</span>
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  {!problem && (
                    <div className="p-4 rounded-xl bg-[#18191c] border border-white/10 text-slate-400 text-xs flex items-start gap-3">
                      <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        You have not won a second problem statement. A second slot is optional —
                        one won problem statement is enough to qualify. You can only submit a
                        solution for a problem statement your team won.
                      </span>
                    </div>
                  )}

                  {/* Locked alert for approved solution */}
                  {isApproved && (
                    <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-3">
                      <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold">Submission Approved and Locked</p>
                        <p className="text-emerald-300/80 leading-relaxed">
                          This solution has been evaluated and approved by the judges. Links are now
                          read-only and cannot be modified.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Alert for rejected solution */}
                  {isRejected && (
                    <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-3">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold">Submission Rejected</p>
                        <p className="text-rose-300/90 leading-relaxed">
                          {existingSubmission?.judge_notes
                            ? `Judge Feedback: "${existingSubmission.judge_notes}"`
                            : "This solution was marked rejected by contest judges."}
                        </p>
                        <p className="text-[11px] text-rose-400/80 pt-1">
                          Contact the organizers if you believe this was an error. Resubmission
                          requires judge authorization.
                        </p>
                      </div>
                    </div>
                  )}

                  <form onSubmit={(e) => void handleSubmitRepo(e, slotIndex)} className="space-y-5">
                    <div>
                      <label
                        htmlFor={repoInputId}
                        className="text-xs font-bold text-slate-200 mb-1.5 flex items-center gap-1.5"
                      >
                        <Code2 className="w-4 h-4 text-slate-400" />
                        <span>GitHub Repository URL (Repo {slotIndex + 1})</span>
                        <span className="text-[#fe5102]">*</span>
                      </label>
                      <input
                        id={repoInputId}
                        type="url"
                        required
                        disabled={inputDisabled}
                        placeholder={`https://github.com/username/project-${slotIndex + 1}`}
                        value={repoUrl}
                        onChange={(e) =>
                          setRepoUrls((prev) => ({ ...prev, [slotIndex]: e.target.value }))
                        }
                        className="w-full bg-[#18191c] border border-white/15 text-white text-sm px-4 py-3 rounded-xl outline-none focus:border-[#fe5102] transition-colors font-mono disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        Ensure the repository is public or accessible to the judging panel.
                      </span>
                    </div>

                    <div>
                      <label
                        htmlFor={liveInputId}
                        className="text-xs font-bold text-slate-200 mb-1.5 flex items-center gap-1.5"
                      >
                        <Globe className="w-4 h-4 text-slate-400" />
                        <span>Live Deployment URL (Repo {slotIndex + 1})</span>
                        <span className="text-slate-500 font-normal">(Optional)</span>
                      </label>
                      <input
                        id={liveInputId}
                        type="url"
                        disabled={inputDisabled}
                        placeholder="https://your-project.vercel.app"
                        value={liveUrl}
                        onChange={(e) =>
                          setLiveUrls((prev) => ({ ...prev, [slotIndex]: e.target.value }))
                        }
                        className="w-full bg-[#18191c] border border-white/15 text-white text-sm px-4 py-3 rounded-xl outline-none focus:border-[#fe5102] transition-colors font-mono disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        A deployed web preview on Vercel, Netlify, or another cloud host.
                      </span>
                    </div>

                    {errorMsg && (
                      <div className="p-3.5 rounded-xl bg-red-950/80 text-red-300 border border-red-500/30 text-xs font-semibold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {successMsg && (
                      <div className="p-3.5 rounded-xl bg-emerald-950/80 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{successMsg}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-3">
                      <Link
                        href="/profile"
                        className="text-xs text-slate-400 hover:text-white transition-colors"
                      >
                        Cancel
                      </Link>

                      <button
                        type="submit"
                        disabled={submitDisabled}
                        className="bg-[#fe5102] hover:bg-[#d94502] text-white font-bold text-sm px-8 py-3 rounded-full transition-all cursor-pointer shadow-lg shadow-orange-500/25 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Submitting Repo {slotIndex + 1}...</span>
                          </>
                        ) : isApproved ? (
                          <>
                            <Lock className="w-4 h-4" />
                            <span>Approved (Locked)</span>
                          </>
                        ) : isRejected ? (
                          <>
                            <Lock className="w-4 h-4" />
                            <span>Rejected (Locked)</span>
                          </>
                        ) : existingSubmission ? (
                          <>
                            <Send className="w-4 h-4" />
                            <span>Repo {slotIndex + 1} Submitted</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            <span>Submit Repo {slotIndex + 1}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  {/* Recorded Submission Card */}
                  {existingSubmission && (
                    <div className="bg-[#18191c] border border-white/10 rounded-2xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                          <Info className="w-3.5 h-3.5 text-[#fe5102]" />
                          <span>Recorded Repo {slotIndex + 1} Details</span>
                        </h3>
                        <span className="text-[11px] text-slate-500 font-mono">
                          Status: {existingSubmission.status}
                        </span>
                      </div>

                      <div className="text-xs text-slate-300 space-y-1.5 font-mono">
                        <p className="flex items-center gap-2 truncate">
                          <span className="text-slate-500 font-sans">Repository:</span>
                          <a
                            href={existingSubmission.repository_url ?? "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#fe5102] hover:underline flex items-center gap-1 truncate"
                          >
                            {existingSubmission.repository_url}
                            <ExternalLink className="w-3 h-3 inline shrink-0" />
                          </a>
                        </p>
                        {existingSubmission.live_url && (
                          <p className="flex items-center gap-2 truncate">
                            <span className="text-slate-500 font-sans">Live Demo:</span>
                            <a
                              href={existingSubmission.live_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#fe5102] hover:underline flex items-center gap-1 truncate"
                            >
                              {existingSubmission.live_url}
                              <ExternalLink className="w-3 h-3 inline shrink-0" />
                            </a>
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 font-sans pt-1">
                          Submitted on:{" "}
                          {new Date(existingSubmission.submitted_at).toLocaleString()}
                        </p>
                        {existingSubmission.judge_notes && (
                          <div className="font-sans text-[11px] bg-white/5 p-3 rounded-xl border border-white/5 mt-2">
                            <span className="text-slate-400 font-bold block mb-1">Judge Notes:</span>
                            <p className="text-slate-200">{existingSubmission.judge_notes}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#22242a] border border-amber-500/20 rounded-2xl p-6 flex items-start gap-3.5 shadow-lg">
            <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-white mb-1">No Problem Statements Assigned</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Your team does not own a problem statement yet. Problem statements are awarded
                when you win an auction item in the arena. Check back after winning your slot.
              </p>
              <div className="pt-3">
                <Link
                  href="/profile"
                  className="text-xs text-[#fe5102] hover:underline font-semibold"
                >
                  Return to Profile &rarr;
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>

      <footer className="text-center text-[11px] text-slate-700 pt-8 max-w-3xl mx-auto w-full">
        © 2026 Bid2Build · CSEONECORE
      </footer>
    </div>
  );
}
