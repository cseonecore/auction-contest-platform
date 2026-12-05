"use client";

/**
 * AdminAuctionRoom — the live auction controller.
 *
 * A compact, dark, three-section surface (per the original auction design):
 *   1. Session controls   — Upload Slots + Start/Stop Session
 *   2. Main container     — five slot buttons + problem statement card
 *   3. Live leaderboard   — one "Lead board" grid + one Project button
 *
 * Everything is wired to the secure backend: the authoritative live state
 * (`get_live_auction_state`) drives the timer and session flags, and every
 * button calls an existing SECURITY DEFINER RPC through the admin service
 * layer. No placeholder handlers, no mock data.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuction } from "../hooks/useAuction";
import { useAuctionTimer } from "../hooks/useAuctionTimer";
import { useAdminAuction } from "@/features/admin/hooks/useAdminAuction";
import { useAdminAuctionActions } from "@/features/admin/hooks/useAdminAuctionActions";
import { createAuctionTopic, deleteAllTopics } from "@/features/admin/services/auctionAdminService";
import { AddTopicModal } from "@/features/admin/components/auction/AddTopicModal";
import { LeaderboardCapsule } from "./LeaderboardCapsule";
import { rankTeamsByBid } from "../utils/leaderboard";
import type { AuctionItem } from "../types/auction.types";
import type {
  AdminSlotWithDetails,
  CreateTopicFormValues,
} from "@/features/admin/types/auctionAdmin";

// ─────────────────────────────────────────────────────────────
// Small helpers
// ─────────────────────────────────────────────────────────────

/** Formats remaining seconds as "00m 10s" (reference clock style). */
function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

/** Zero-padded two-digit display for progress counts. */
function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, "0");
}

/**
 * Minimal RFC-4180 CSV parser: quoted fields, embedded commas, newlines
 * and escaped double quotes are supported.
 */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

interface CsvProblemRow {
  title: string;
  description: string;
  level: "easy" | "hard";
  startingBid: number;
  round: 1 | 2 | 3;
}

/** Maximum number of problem statements (slots) the auction can hold. */
const MAX_SLOTS = 60;

// ─────────────────────────────────────────────────────────────
// Shared button styles
// ─────────────────────────────────────────────────────────────

const BTN_BASE =
  "px-4 py-2 rounded-lg text-xs font-bold text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap";
const BTN_GREEN = `${BTN_BASE} bg-emerald-600 hover:bg-emerald-500`;
const BTN_NEUTRAL = `${BTN_BASE} bg-zinc-700 hover:bg-zinc-600`;
const BTN_RED = `${BTN_BASE} bg-rose-600 hover:bg-rose-500`;
const BTN_ORANGE = `${BTN_BASE} bg-[#fe5102] hover:bg-[#d94502]`;
const BTN_BLUE = `${BTN_BASE} bg-blue-600 hover:bg-blue-500`;
const BTN_PURPLE = `${BTN_BASE} bg-purple-600 hover:bg-purple-500`;

// ─────────────────────────────────────────────────────────────
// Confirmation dialog
// ─────────────────────────────────────────────────────────────

interface ConfirmRequest {
  title: string;
  body: string;
  confirmLabel: string;
  tone: "danger" | "neutral";
  run: () => Promise<unknown>;
}

function ConfirmDialog({
  request,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  request: ConfirmRequest | null;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!request) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="bg-[#1b1c21] border border-white/10 rounded-2xl p-6 max-w-md w-full shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-black text-white">{request.title}</h3>
        <p className="mt-2 text-xs text-zinc-400 leading-relaxed">{request.body}</p>
        {error && (
          <p className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] leading-relaxed text-rose-300">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={`${BTN_BASE} border border-white/15 bg-transparent hover:bg-white/5 text-zinc-300`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={request.tone === "danger" ? BTN_RED : BTN_GREEN}
          >
            {busy ? "Working…" : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Upload Slots modal (CSV import → create_auction_topic RPCs)
// ─────────────────────────────────────────────────────────────

interface UploadState {
  open: boolean;
  fileName: string | null;
  rows: CsvProblemRow[];
  error: string | null;
  notice: string | null;
  importing: boolean;
  progress: { done: number; total: number } | null;
  result: { imported: number; failed: number; errors: string[]; perRound?: Record<number, number> } | null;
}

const EMPTY_UPLOAD: UploadState = {
  open: false,
  fileName: null,
  rows: [],
  error: null,
  notice: null,
  importing: false,
  progress: null,
  result: null,
};

function UploadSlotsModal({
  state,
  capacity,
  onClose,
  onFile,
  onImport,
}: {
  state: UploadState;
  capacity: number;
  onClose: () => void;
  onFile: (file: File) => void;
  onImport: (rows: CsvProblemRow[]) => void;
}) {
  if (!state.open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onClick={() => {
        if (!state.importing) onClose();
      }}
    >
      <div
        className="bg-[#1b1c21] border border-white/10 rounded-2xl p-6 max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-black text-white">Upload Slots</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Import problem statements from a CSV file. Required columns:
              <span className="font-mono text-zinc-200"> title</span>,
              <span className="font-mono text-zinc-200"> description</span>,
              <span className="font-mono text-zinc-200"> round</span>.
              Optional: <span className="font-mono text-zinc-200">level</span>{" "}
              (easy/hard), <span className="font-mono text-zinc-200">starting_bid</span>.
            </p>
            <p className="mt-1 text-[10px] text-zinc-500">
              Tip: If a title or description contains a comma, wrap that field in
              double quotes (e.g. <span className="font-mono">"Buy, sell, or rent"</span>).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={state.importing}
            className="text-zinc-500 hover:text-white text-xl leading-none"
          >
            &times;
          </button>
        </div>

        {state.error && (
          <div className="mt-4 rounded-lg border border-rose-900/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
            {state.error}
          </div>
        )}
        {state.notice && !state.error && (
          <div className="mt-4 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-zinc-300">
            {state.notice}
          </div>
        )}

        {!state.result && (
          <label className="mt-4 block cursor-pointer rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-6 text-center hover:border-white/30">
            <input
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={state.importing}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) onFile(file);
              }}
            />
            <span className="text-xs font-bold text-zinc-200">
              {state.fileName ? state.fileName : "Choose a CSV file"}
            </span>
            <span className="mt-1 block text-[11px] text-zinc-500">
              Supports .csv and .xlsx (.xls) files.
            </span>
          </label>
        )}

        {state.rows.length > 0 && !state.result && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>
                <span className="font-black text-white">{state.rows.length}</span>{" "}
                problem statement{state.rows.length === 1 ? "" : "s"} ready
              </span>
              <span>
                Capacity remaining: <span className="text-zinc-200">{capacity}</span>
              </span>
            </div>
            <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-white/10">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-white/5 text-zinc-500">
                  <tr>
                    <th className="px-3 py-1.5 font-bold">#</th>
                    <th className="px-3 py-1.5 font-bold">Title</th>
                    <th className="px-3 py-1.5 font-bold">Level</th>
                    <th className="px-3 py-1.5 font-bold">Round</th>
                    <th className="px-3 py-1.5 font-bold">Start</th>
                  </tr>
                </thead>
                <tbody className="text-zinc-300">
                  {state.rows.slice(0, 8).map((r, i) => (
                    <tr key={i} className="border-t border-white/5">
                      <td className="px-3 py-1.5 text-zinc-500">{i + 1}</td>
                      <td className="px-3 py-1.5 truncate max-w-[240px]">{r.title}</td>
                      <td className="px-3 py-1.5 capitalize">{r.level}</td>
                      <td className="px-3 py-1.5 font-mono">{r.round}</td>
                      <td className="px-3 py-1.5 font-mono">{r.startingBid}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {state.rows.length > 8 && (
              <p className="mt-1 text-[11px] text-zinc-500">
                and {state.rows.length - 8} more…
              </p>
            )}
          </div>
        )}

        {state.progress && (
          <p className="mt-4 text-xs font-bold text-sky-300">
            Importing {state.progress.done} / {state.progress.total}…
          </p>
        )}

        {state.result && (
          <div className="mt-4 rounded-lg border border-white/10 bg-white/[0.04] p-3 text-xs">
            <p className="font-bold text-emerald-400">
              {state.result.imported} imported
              {state.result.failed > 0 ? `, ${state.result.failed} failed` : ""}
            </p>
            {state.result.perRound && (
              <p className="mt-1 text-[11px] text-zinc-400">
                Round 1: {state.result.perRound[1] ?? 0} · Round 2: {state.result.perRound[2] ?? 0} · Round 3: {state.result.perRound[3] ?? 0}
              </p>
            )}
            {state.result.errors.length > 0 && (
              <ul className="mt-2 space-y-1 text-rose-300 list-disc list-inside max-h-32 overflow-y-auto">
                {state.result.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={state.importing}
            className={`${BTN_BASE} border border-white/15 bg-transparent hover:bg-white/5 text-zinc-300`}
          >
            {state.result ? "Done" : "Cancel"}
          </button>
          {!state.result && (
            <button
              type="button"
              onClick={() => onImport(state.rows)}
              disabled={state.importing || state.rows.length === 0 || capacity <= 0}
              className={BTN_GREEN}
            >
              {state.importing
                ? `Importing ${state.progress?.done ?? 0}…`
                : `Import ${state.rows.length} slot${state.rows.length === 1 ? "" : "s"}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// The room
// ─────────────────────────────────────────────────────────────

export function AdminAuctionRoom() {
  // ── Authoritative live state (session, timer fields, teams) ──
  const {
    state,
    error: liveError,
    refreshing: liveRefreshing,
    refresh: refreshLive,
  } = useAuction();

  // ── Admin slot queue + slot-scoped actions ──
  const {
    slots,
    activeSlot,
    teamAllocations,
    isLoading,
    error: loadError,
    actionInProgress,
    actionFeedback,
    handleSkipSlot,
    handleResetAuction,
    handleCreateTopic,
    clearFeedback,
    refreshAll,
  } = useAdminAuction({ autoSubscribeRealtime: true, pollIntervalMs: 15000 });

  // ── Session-scoped actions (start / pause / resume / end / advance) ──
  const onActionsRefresh = useCallback(() => {
    refreshAll();
    void refreshLive();
  }, [refreshAll, refreshLive]);

  const actions = useAdminAuctionActions({
    onRefresh: onActionsRefresh,
    activeSlotId: state.active_slot?.id ?? null,
  });

  // ── Derived: session ────────────────────────────────────────
  const session = state.session;
  const sessionActive =
    (!!session &&
      [
        "ready",
        "question_selection",
        "bidding_open",
        "bidding_closed",
        "finalizing",
        "question_assigned",
        "solving",
      ].includes(session.status)) ||
    !!activeSlot;
  const auctionPaused = !!session?.is_paused || activeSlot?.timer_status === "paused";

  // ── Derived: live item (state first, slot queue as fallback) ──
  const liveItem: AuctionItem | null = useMemo(() => {
    if (state.active_slot && state.active_slot.status === "open") {
      return state.active_slot;
    }
    if (!activeSlot) return null;
    return {
      id: activeSlot.id,
      status: "open",
      round: activeSlot.round,
      current_bid: activeSlot.current_bid,
      min_bid: activeSlot.min_bid,
      min_next_bid: activeSlot.current_bid,
      leader_team_id: activeSlot.leader_team_id,
      leader_team_name: activeSlot.leader_team?.name ?? null,
      winner_team_id: null,
      winner_team_name: null,
      end_time: activeSlot.end_time,
      timer_status: activeSlot.timer_status ?? "running",
      paused_remaining_seconds: activeSlot.paused_remaining_seconds ?? 0,
      question_number: activeSlot.question_number ?? null,
      topic: activeSlot.topic
        ? {
            id: activeSlot.topic.id,
            level: activeSlot.topic.level,
            title: activeSlot.topic.title,
            description: activeSlot.topic.description,
            criterion: activeSlot.topic.criterion,
          }
        : null,
    };
  }, [state.active_slot, activeSlot]);

  const currentRound = (session?.round ?? 1) as 1 | 2 | 3;
  const [queueRoundFilter, setQueueRoundFilter] = useState<number | "all">("all");
  const [teamStatusFilter, setTeamStatusFilter] = useState<
    "all" | "eligible" | "qualified" | "completed" | "needing" | "eliminated"
  >("all");

  // ── Derived: ordered slots & pending queue + browsing pointer ───────────────
  const orderedSlots = useMemo(
    () =>
      [...slots].sort(
        (a, b) =>
          a.round - b.round ||
          (a.question_number ?? MAX_SLOTS + 1) - (b.question_number ?? MAX_SLOTS + 1) ||
          a.id.localeCompare(b.id)
      ),
    [slots]
  );

  const pendingQueue = useMemo(
    () =>
      orderedSlots.filter((s) => {
        const topicSold = orderedSlots.some(
          (k) => k.topic_id === s.topic_id && k.status === "sold"
        );
        if (topicSold) return false;

        const isPending = s.status === "pending";
        const isRecoveryEligible =
          currentRound === 3 && (s.status === "skipped" || s.status === "unsold");

        if (!isPending && !isRecoveryEligible) return false;

        if (queueRoundFilter !== "all") {
          return s.round === queueRoundFilter;
        }
        return true;
      }),
    [orderedSlots, currentRound, queueRoundFilter]
  );

  const [viewedId, setViewedId] = useState<string | null>(null);

  useEffect(() => {
    if (viewedId && pendingQueue.some((s) => s.id === viewedId)) return;
    setViewedId(pendingQueue[0]?.id ?? null);
  }, [viewedId, pendingQueue]);

  const viewedSlot = useMemo(
    () => pendingQueue.find((s) => s.id === viewedId) ?? null,
    [pendingQueue, viewedId]
  );

  const totalCount = orderedSlots.filter((s) => s.round === currentRound).length;

  const orderedPosition = useCallback(
    (slotId: string): number | null => {
      const roundSlots = orderedSlots.filter((s) => s.round === currentRound);
      const idx = roundSlots.findIndex((s) => s.id === slotId);
      return idx >= 0 ? idx + 1 : null;
    },
    [orderedSlots, currentRound]
  );

  // ── Timer (server-authoritative, frozen while paused) ───────
  const countdown = useAuctionTimer({
    endTime: liveItem?.end_time ?? null,
    serverTime: state.server_time,
    running: liveItem?.timer_status === "running",
    paused: liveItem?.timer_status === "paused",
    pausedRemainingSeconds: liveItem?.paused_remaining_seconds ?? 0,
    onExpire: () => void refreshLive(),
  });

  // ── Automatic slot progression (backend-scheduled, display only) ──
  // The database opens the next slot 5 seconds after the previous one
  // was finalized. Everything below only RENDERS that schedule: the
  // countdown is derived from `scheduled_transition_at` vs the backend
  // `server_time`, and the only action taken is re-reading the
  // authoritative state once the scheduled time is due — the read is
  // what lets the backend run the transition. No frontend timer ever
  // decides that a slot opens.
  const progression = state.auto_progression ?? null;
  const pendingTransition =
    progression?.transition_pending === true && !!progression.scheduled_transition_at;

  const [progressionTick, setProgressionTick] = useState(() => Date.now());
  const [stateReadAt, setStateReadAt] = useState(() => Date.now());

  // Local wall-clock time of the latest authoritative read, so the
  // countdown can be projected forward on the backend clock.
  useEffect(() => {
    setStateReadAt(Date.now());
  }, [state.server_time]);

  // Display-only tick while a transition is scheduled.
  useEffect(() => {
    if (!pendingTransition) return;
    const id = window.setInterval(() => setProgressionTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [pendingTransition]);

  const progressionScheduledMs = progression?.scheduled_transition_at
    ? Date.parse(progression.scheduled_transition_at)
    : Number.NaN;
  const serverNowMs = state.server_time ? Date.parse(state.server_time) : Number.NaN;
  const progressionMsLeft =
    pendingTransition &&
    !Number.isNaN(progressionScheduledMs) &&
    !Number.isNaN(serverNowMs)
      ? // Estimate "now" on the backend clock from the last read.
        progressionScheduledMs -
        (serverNowMs + Math.max(0, progressionTick - stateReadAt))
      : null;

  const progressionSecondsLeft =
    progressionMsLeft === null ? null : Math.max(0, Math.ceil(progressionMsLeft / 1000));

  // Once the backend-scheduled time is due, re-read the authoritative
  // state. That read runs the backend transition (exactly once, guarded
  // there) and picks up the newly opened slot.
  const progressionDueRef = useRef<string | null>(null);
  useEffect(() => {
    if (progressionMsLeft === null || progressionMsLeft > 0) return;
    const key = progression?.scheduled_transition_at ?? null;
    if (!key || progressionDueRef.current === key) return;
    progressionDueRef.current = key;
    void refreshLive();
  }, [progressionMsLeft, progression?.scheduled_transition_at, refreshLive]);

  // ── Feedback (combined + auto-dismiss successes) ────────────
  const feedback = actions.feedback ?? actionFeedback;

  useEffect(() => {
    if (!feedback || feedback.type !== "success") return;
    const timer = setTimeout(() => {
      actions.clearFeedback();
      clearFeedback();
    }, 6000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback]);

  const busy = !!actions.pending || !!actionInProgress;

  // ── Modals ──────────────────────────────────────────────────
  const [addOpen, setAddOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // Drop a stale failure message whenever a confirmation opens or closes.
  useEffect(() => {
    setConfirmError(null);
  }, [confirm]);
  const [upload, setUpload] = useState<UploadState>(EMPTY_UPLOAD);

  // ── Transition state & auto-advance ────────────────────────
  const [transitionState, setTransitionState] = useState<'idle' | 'advancing' | 'completed'>(
    'idle'
  );
  const [transitionStartTime, setTransitionStartTime] = useState<number | null>(null);
  // Use a ref (not state) for the timeout so rescheduling it does not
  // trigger re-renders / effect re-runs that would restart the timer.
  const transitionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // ── Derived: display number ────────────────────────────────
  const viewedNumber = viewedSlot
    ? orderedPosition(viewedSlot.id) ?? viewedSlot.question_number ?? 1
    : 0;
  const displayNumber = liveItem
    ? orderedPosition(liveItem.id) ?? liveItem.question_number ?? 1
    : viewedNumber;
  const cardItem = liveItem ?? viewedSlot;
  const isLive = !!liveItem;

  // ── Auto-advance / auto-progression ────────────────────────
  // True when the last successful feedback was an advance action.
  // We key off this instead of `session.status === 'advancing'` because
  // the backend `advance_auction()` returns session_status 'advancing'
  // in its JSON result but does NOT persist it to the sessions table,
  // so `get_live_auction_state()` never reports 'advancing'. Using the
  // feedback makes auto-open work reliably for all rounds (1, 2, and 3).
  const isAdvanceFeedback = useMemo(
    () =>
      feedback?.type === 'success' &&
      /Advanced to the next auction item/i.test(feedback.message ?? ''),
    [feedback]
  );

  // True when the last successful feedback was a slot close / sold /
  // skipped / finalized action — meaning a slot was just settled and the
  // next one can be advanced to automatically.
  const isFinalizedFeedback = useMemo(
    () =>
      feedback?.type === 'success' &&
      /(closed|sold|skipped|finalized)/i.test(feedback.message ?? ''),
    [feedback]
  );

  // True when the last successful feedback was a round switch — meaning
  // the session moved to Round 2 or Round 3 and the first pending slot
  // in that round should be auto-opened.
  const isRoundSwitchFeedback = useMemo(
    () =>
      feedback?.type === 'success' &&
      /Auction transitioned to Round/i.test(feedback.message ?? ''),
    [feedback]
  );

  // Auto-complete the transition after an advance: open the next slot
  // after the 3-second backend delay. Works for all rounds.
  useEffect(() => {
    if (!isAdvanceFeedback) return;

    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
    }
    setTransitionStartTime(Date.now());
    transitionTimeoutRef.current = setTimeout(async () => {
      setTransitionState('completed');
      void actions.completeNextTransition();
      setTransitionState('idle');
      setTransitionStartTime(null);
      transitionTimeoutRef.current = null;
    }, 3500);
  }, [isAdvanceFeedback, actions.completeNextTransition]);

  // Auto-progression: once a slot is finalized (closed / sold / skipped)
  // and the live slot has cleared, automatically advance to the next slot
  // and open it after the delay. Works for all rounds (1, 2, and 3).
  //
  // `liveItem` is a dependency so the effect re-runs when the live slot
  // clears after `refreshLive()` — this covers the timing gap where the
  // feedback arrives while `isLive` is still true from the previous state.
  useEffect(() => {
    if (transitionState !== 'idle') return;
    // Allow auto-progression in rounds 2/3 even when the session status is
    // "completed" (round 1 finished) as long as there is still work to do.
    if (!sessionActive && pendingQueue.length === 0 && !activeSlot) return;
    if (pendingQueue.length === 0) return;
    if (!isFinalizedFeedback) return;
    if (isLive) return; // wait for the current live slot to fully clear

    setTransitionStartTime(Date.now());
    setTransitionState('advancing');
    transitionTimeoutRef.current = setTimeout(async () => {
      const advanced = await actions.advance();
      if (advanced) {
        await new Promise((resolve) => setTimeout(resolve, 3500));
        void actions.completeNextTransition();
      }
      setTransitionState('idle');
      setTransitionStartTime(null);
      transitionTimeoutRef.current = null;
    }, 500);
  }, [
    isFinalizedFeedback,
    isLive,
    transitionState,
    sessionActive,
    pendingQueue.length,
    activeSlot,
    liveItem, // re-run when the live slot clears after refresh
    actions.advance,
    actions.completeNextTransition,
  ]);

  // Auto-open the first pending slot after switching rounds (1 → 2 → 3).
  // Without this the admin is left staring at "Round X complete" with no
  // active slot and must click manually.
  useEffect(() => {
    if (!isRoundSwitchFeedback) return;
    // Allow auto-open after switching rounds even when the previous round
    // left the session in "completed" status.
    if (!sessionActive && pendingQueue.length === 0 && !activeSlot) return;
    if (pendingQueue.length === 0) return;
    if (isLive) return;
    if (transitionState !== 'idle') return;
    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
    }

    setTransitionStartTime(Date.now());
    setTransitionState('advancing');
    transitionTimeoutRef.current = setTimeout(async () => {
      const firstPending = pendingQueue[0];
      if (firstPending) {
        const ok = await actions.openBidding(firstPending.id);
        if (ok) {
          setTransitionState('idle');
          setTransitionStartTime(null);
          transitionTimeoutRef.current = null;
          void refreshLive();
        }
      }
    }, 1000);
  }, [
    isRoundSwitchFeedback,
    isLive,
    transitionState,
    sessionActive,
    pendingQueue.length,
    activeSlot,
    actions.openBidding,
    refreshLive,
  ]);

  // Clean up timeout on unmount.
  useEffect(() => {
    return () => {
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }
    };
  }, []);

  const viewedIndex = pendingQueue.findIndex((s) => s.id === viewedId);
  const canPrevious = !isLive && viewedIndex > 0;
  const canNextBrowse = !isLive && viewedIndex >= 0 && viewedIndex < pendingQueue.length - 1;
  const canNextLive = isLive && sessionActive;

  /** Open Slot — publishes the viewed pending item and starts its 10s window. */
  const handleOpenSlot = useCallback(async () => {
    if (!viewedSlot) return;
    const ok = await actions.openBidding(viewedSlot.id);
    if (ok) void refreshLive();
  }, [actions, viewedSlot, refreshLive]);

  /** Close Slot — settles the live item (sold to leader or skipped). */
  const handleCloseSlot = useCallback(async () => {
    if (!liveItem) return;
    const ok = await actions.closeBidding(liveItem.id);
    if (ok) void refreshLive();
  }, [actions, liveItem, refreshLive]);

  /** Skip — removes the current item from play via the backend RPC. */
  const handleSkip = useCallback(async () => {
    if (!cardItem) return;
    const ok = await handleSkipSlot(cardItem.id);
    if (ok) void refreshLive();
  }, [handleSkipSlot, cardItem, refreshLive]);

  const requestStop = useCallback(() => {
    setConfirm({
      title: "Stop session?",
      body: "The auction session will be completed. If an item is live, it is settled now (sold to the leading team, or skipped when it has no bids). Bidding is disabled afterwards.",
      confirmLabel: "Stop Session",
      tone: "danger",
      run: () => actions.end(),
    });
  }, [actions]);

  const requestReset = useCallback(() => {
    setConfirm({
      title: "Reset auction?",
      body: "This is a full auction reset. Every slot returns to Pending, all bids are cleared, every wallet is restored to its starting balance, and all submissions — with their scores, evaluations and bonus time — are erased from the Bidding Results and Submission pages. This cannot be undone.",
      confirmLabel: "Full reset",
      tone: "danger",
      run: async () => {
        const ok = await handleResetAuction();
        if (ok) void refreshLive();
        return ok;
      },
    });
  }, [handleResetAuction, refreshLive]);

  const requestDelete = useCallback(() => {
    if (!cardItem) return;
    const label = cardItem.topic?.title
      ? `"${cardItem.topic.title}"`
      : "this problem statement";
    setConfirm({
      title: "Delete slot?",
      body: `${label} will be removed from the auction queue (marked skipped) via the skip RPC. The secure backend does not expose permanent row deletion. Only this slot is affected — no wallets or other slots.`,
      confirmLabel: "Delete slot",
      tone: "danger",
      run: async () => {
        const ok = await handleSkipSlot(cardItem.id);
        if (ok) void refreshLive();
        return ok;
      },
    });
  }, [cardItem, handleSkipSlot, refreshLive]);

  const runConfirm = useCallback(async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      await confirm.run();
      setConfirm(null);
    } catch (err) {
      // Keep the dialog open and show why the action failed instead of
      // closing silently (e.g. a server-side permission or FK error).
      setConfirmError(
        err instanceof Error ? err.message : "The action could not be completed."
      );
    } finally {
      setConfirmBusy(false);
    }
  }, [confirm]);

  // ── CSV import ──────────────────────────────────────────────
  const openUpload = useCallback(() => {
    setUpload(EMPTY_UPLOAD);
    setUpload((prev) => ({ ...prev, open: true }));
  }, []);

  const closeUpload = useCallback(() => {
    setUpload(EMPTY_UPLOAD);
  }, []);

  const handleCsvFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx") && !lower.endsWith(".xls")) {
        setUpload((prev) => ({
          ...prev,
          error: "Unsupported file type. Upload a .csv or .xlsx file.",
          rows: [],
        }));
        return;
      }

      try {
        let table: string[][] = [];
        if (lower.endsWith(".csv")) {
          const text = await file.text();
          table = parseCsv(text);
        } else {
          const ExcelJS = await import("exceljs");
          const wb = new ExcelJS.Workbook();
          const buf = await file.arrayBuffer();
          await wb.xlsx.load(buf);
          const ws = wb.worksheets[0];
          if (!ws) throw new Error("no sheet");
          ws.eachRow((row) => {
            const cells = row.values as any[];
            // row.values is 1-indexed; drop leading empty
            const arr = Array.isArray(cells) ? cells.slice(1).map((c) => (c == null ? "" : String(c))) : [];
            table.push(arr);
          });
        }

        if (table.length < 2) {
          setUpload((prev) => ({
            ...prev,
            error: "The file has no data rows.",
            rows: [],
          }));
          return;
        }

        const header = table[0].map((h) => h.trim().toLowerCase());
        const titleIdx = header.indexOf("title");
        const descIdx = header.indexOf("description");
        const levelIdx = header.indexOf("level");
        const bidIdx = header.indexOf("starting_bid");
        const roundIdx = header.indexOf("round");

        if (titleIdx === -1 || descIdx === -1 || roundIdx === -1) {
          setUpload((prev) => ({
            ...prev,
            error:
              "File must contain 'title', 'description', and 'round' columns. Optional: 'level', 'starting_bid'. If any field contains a comma, wrap it in double quotes.",
            rows: [],
          }));
          return;
        }

        const existingTitles = new Set(
          slots.map((s) => s.topic?.title?.toLowerCase()).filter(Boolean) as string[]
        );
        const totalCapacity = Math.max(0, MAX_SLOTS - slots.length);

        const rows: CsvProblemRow[] = [];
        const rowErrors: string[] = [];

        for (let i = 1; i < table.length && rows.length < totalCapacity; i++) {
          const cells = table[i];
          const title = (cells[titleIdx] ?? "").trim();
          const description = (cells[descIdx] ?? "").trim();
          if (!title) {
            rowErrors.push(`Row ${i + 1}: missing title.`);
            continue;
          }
          if (existingTitles.has(title.toLowerCase())) {
            rowErrors.push(`Row ${i + 1}: duplicate title "${title}".`);
            continue;
          }
          const levelRaw = (levelIdx >= 0 ? (cells[levelIdx] ?? "easy") : "easy").trim().toLowerCase();
          const level: "easy" | "hard" = levelRaw === "hard" ? "hard" : "easy";
          const bidRaw = parseInt((bidIdx >= 0 ? (cells[bidIdx] ?? "10") : "10").trim(), 10);
          const startingBid = Number.isFinite(bidRaw) && bidRaw > 0 ? bidRaw : NaN;
          if (!Number.isFinite(startingBid)) {
            rowErrors.push(`Row ${i + 1}: invalid starting_bid.`);
            continue;
          }
          const roundRaw = parseInt((cells[roundIdx] ?? "").trim(), 10);
          if (![1, 2, 3].includes(roundRaw)) {
            rowErrors.push(`Row ${i + 1}: invalid round (must be 1, 2, or 3).`);
            continue;
          }
          const round = roundRaw as 1 | 2 | 3;

          existingTitles.add(title.toLowerCase());
          rows.push({ title, description, level, startingBid, round });
        }

        setUpload((prev) => ({
          ...prev,
          fileName: file.name,
          rows,
          error: rowErrors.length > 0 && rows.length === 0 ? rowErrors[0] ?? null : null,
          notice:
            rowErrors.length > 0 && rows.length > 0
              ? `${rowErrors.length} row(s) will be skipped.`
              : null,
        }));
      } catch {
        setUpload((prev) => ({
          ...prev,
          error: "Failed to read the file.",
          rows: [],
        }));
      }
    },
    [slots]
  );

  const handleImport = useCallback(
    async (rows: CsvProblemRow[]) => {
      if (rows.length === 0) return;
      setUpload((prev) => ({
        ...prev,
        importing: true,
        progress: { done: 0, total: rows.length },
      }));

      let imported = 0;
      const errors: string[] = [];
      const perRound: Record<number, number> = { 1: 0, 2: 0, 3: 0 };

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const res = await createAuctionTopic({
          title: row.title,
          description: row.description,
          level: row.level,
          starting_bid: row.startingBid,
          round: row.round,
          slots_count: 1,
        });
        if (res.success) {
          imported++;
          perRound[row.round] = (perRound[row.round] ?? 0) + 1;
        } else {
          errors.push(`"${row.title}": ${res.error ?? "failed"}`);
        }
        setUpload((prev) => ({
          ...prev,
          progress: { done: i + 1, total: rows.length },
        }));
      }

      setUpload((prev) => ({
        ...prev,
        importing: false,
        progress: null,
        result: { imported, failed: errors.length, errors, perRound },
      }));

      refreshAll();
      void refreshLive();
    },
    [refreshAll, refreshLive]
  );

  // ── Download All Problem Statements (PDF) ────────────────────────
  const handleDownloadAllProblems = useCallback(() => {
    if (orderedSlots.length === 0) return;

    // Sanitize text to printable ASCII and escape PDF string literals
    const pdfSafe = (value: unknown): string =>
      String(value ?? "")
        .replace(/[\r\n\t]+/g, " ")
        .replace(/[^\x20-\x7E]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const pdfEscape = (str: string): string =>
      str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

    const wrapText = (text: string, maxChars: number): string[] => {
      const clean = pdfSafe(text);
      if (!clean) return [];
      const words = clean.split(" ");
      const lines: string[] = [];
      let current = "";
      for (const word of words) {
        if (!current) {
          current = word.length > maxChars ? word.slice(0, maxChars) : word;
          if (word.length > maxChars) {
            let rest = word.slice(maxChars);
            while (rest.length > 0) {
              lines.push(current);
              current = rest.slice(0, maxChars);
              rest = rest.slice(maxChars);
            }
          }
        } else if (current.length + 1 + word.length <= maxChars) {
          current += " " + word;
        } else {
          lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
      return lines;
    };

    const PAGE_W = 595.28;
    const PAGE_H = 841.89;
    const MARGIN_X = 44;
    const TOP_Y = PAGE_H - 48;
    const BOTTOM_Y = 48;

    const pages: string[][] = [[]];
    let y = TOP_Y;

    const pushLine = (cmd: string, lineHeight: number) => {
      if (y - lineHeight < BOTTOM_Y) {
        pages.push([]);
        y = TOP_Y;
      }
      pages[pages.length - 1].push(cmd.replace("__Y__", y.toFixed(2)));
      y -= lineHeight;
    };

    const drawText = (
      text: string,
      x: number,
      font: "F1" | "F2",
      size: number,
      lineHeight: number,
      rgb: [number, number, number] = [0.1, 0.1, 0.1]
    ) => {
      const safe = pdfEscape(text);
      pushLine(
        `BT /${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x} __Y__ Td (${safe}) Tj ET`,
        lineHeight
      );
    };

    // Document Header
    drawText("Bid2Build - Problem Statements", MARGIN_X, "F2", 16, 22, [0.99, 0.32, 0.01]);
    drawText(
      `Total Questions: ${orderedSlots.length}   |   Exported: ${new Date().toLocaleString()}`,
      MARGIN_X,
      "F1",
      9,
      18,
      [0.4, 0.4, 0.45]
    );

    orderedSlots.forEach((s, idx) => {
      const qNum = String(s.question_number ?? idx + 1).padStart(2, "0");
      const round = s.round ?? 1;
      const level = (s.topic?.level ?? "easy").toUpperCase();
      const title = s.topic?.title ?? `Problem ${idx + 1}`;
      const desc = s.topic?.description ?? "";
      const minBid = s.min_bid ?? 0;
      const status = s.status ?? "pending";
      const winner =
        s.status === "sold" && s.winner_team?.name
          ? ` | Won by: ${s.winner_team.name} (${s.current_bid ?? 0} pts)`
          : "";

      // Ensure at least ~56pt space before starting a new question block
      if (y - 56 < BOTTOM_Y) {
        pages.push([]);
        y = TOP_Y;
      }

      y -= 6;
      const titleLines = wrapText(`#${qNum} [Round ${round} - ${level}] ${title}`, 82);
      for (const line of titleLines) {
        drawText(line, MARGIN_X, "F2", 11, 14, [0.08, 0.08, 0.1]);
      }

      drawText(
        `Starting Bid: ${minBid} pts | Status: ${status.toUpperCase()}${winner}`,
        MARGIN_X,
        "F1",
        8.5,
        12,
        [0.42, 0.42, 0.48]
      );

      if (desc) {
        const descLines = wrapText(desc, 96);
        for (const line of descLines) {
          drawText(line, MARGIN_X + 6, "F1", 9.5, 12.5, [0.22, 0.22, 0.25]);
        }
      }

      y -= 6;
    });

    // Build PDF 1.4 binary
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];
    let byteLength = 0;
    const pushStr = (s: string) => {
      const bytes = encoder.encode(s);
      parts.push(bytes);
      byteLength += bytes.length;
    };

    const offsets: number[] = [0]; // index 0 is free object
    const pageObjIds: number[] = [];

    pushStr("%PDF-1.4\n");

    const startObj = (id: number, body: string) => {
      offsets[id] = byteLength;
      pushStr(`${id} 0 obj\n${body}\nendobj\n`);
    };

    // Reserve 1 (Catalog) and 2 (Pages); write Fonts 3 & 4
    // Actually write in order 1..N so offsets array is sequential
    const totalPageCount = pages.length;
    for (let p = 0; p < totalPageCount; p++) {
      pageObjIds.push(6 + p * 2);
    }

    startObj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    startObj(
      2,
      `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${totalPageCount} >>`
    );
    startObj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    startObj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

    pages.forEach((cmds, p) => {
      const contentObjId = 5 + p * 2;
      const pageObjId = 6 + p * 2;
      const streamData = cmds.join("\n");
      const streamBytesLen = encoder.encode(streamData).length;

      startObj(
        contentObjId,
        `<< /Length ${streamBytesLen} >>\nstream\n${streamData}\nendstream`
      );
      startObj(
        pageObjId,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`
      );
    });

    const xrefOffset = byteLength;
    const totalObjs = offsets.length;
    let xref = `xref\n0 ${totalObjs}\n0000000000 65535 f \n`;
    for (let i = 1; i < totalObjs; i++) {
      xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    pushStr(xref);

    const blob = new Blob(parts as BlobPart[], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bid2build_problem_statements_${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [orderedSlots]);

  // ── Delete All Topics ─────────────────────────────────────────
  const handleDeleteAllTopics = useCallback(() => {
    setConfirm({
      title: 'Delete All Problem Statements',
      body:
        'This will permanently delete ALL auction questions (topics and slots) ' +
        'and their bids/submissions, and reset the live auction session. ' +
        'Teams, registrations, wallets, and audit history will NOT be affected. ' +
        'You can then upload your final question set from scratch via CSV/Excel. ' +
        'This action cannot be undone.',
      confirmLabel: 'Delete All Questions',
      tone: 'danger',
      run: async () => {
        const res = await deleteAllTopics();
        if (res.success) {
          void refreshAll();
          void refreshLive();
          return true;
        }
        throw new Error(res.error || 'Failed to delete all topics');
      },
    });
  }, [deleteAllTopics, refreshAll, refreshLive]);

  // ── Wins per team — drives the round/qualification analysis ──
  const winsByTeam = useMemo(() => {
    const winsMap = new Map<string, number>();
    for (const s of slots) {
      if (s.status === "sold" && s.winner_team_id) {
        winsMap.set(s.winner_team_id, (winsMap.get(s.winner_team_id) ?? 0) + 1);
      }
    }
    return winsMap;
  }, [slots]);

  // Roster: authoritative live state first, admin allocations as
  // fallback (e.g. while the live-state RPC is briefly unavailable).
  const roster = useMemo(() => {
    if (state.teams.length > 0) {
      return state.teams.map((t) => ({
        id: t.id,
        name: t.name,
        balance: t.balance,
        currentBid: t.current_bid,
        eliminated: t.eliminated,
        character_index: t.character_index ?? null,
      }));
    }
    return teamAllocations.map((t) => ({
      id: t.team_id,
      name: t.team_name,
      balance: t.wallet_balance,
      currentBid: 0,
      eliminated: false,
      character_index: null,
    }));
  }, [state.teams, teamAllocations]);

  // ── Leaderboard (highest accepted bid in the live item) ─────
  // `state.teams[].current_bid` is the authoritative maximum bid each
  // team placed on the currently active item. No wallet balance ever
  // drives this ranking.
  const leaderTeamId =
    state.active_slot?.leader_team_id ?? liveItem?.leader_team_id ?? null;

  const boardRows = useMemo(() => {
    return rankTeamsByBid(
      roster.map((team, index) => ({
        ...team,
        winsCount: winsByTeam.get(team.id) ?? 0,
        // Prefer the DB character_index (same source as the /profile page).
        characterIndex: team.character_index ?? (index % 10) + 1,
      })),
      { leaderTeamId }
    );
  }, [roster, winsByTeam, leaderTeamId]);

  // ── 3-Round Allocation & Qualification Analysis ───────────────
  const roundMetrics = useMemo(() => {
    const qualifiedTeams: typeof roster = [];
    const completedTeams: typeof roster = [];
    const inProgressTeams: typeof roster = [];
    const needBothTeams: typeof roster = [];
    const eliminatedTeams: typeof roster = [];

    roster.forEach((team) => {
      const won = winsByTeam.get(team.id) ?? 0;
      if (team.eliminated) {
        eliminatedTeams.push(team);
      } else {
        // At least one won problem statement is enough to qualify. Wins
        // beyond the first only change how much choice the team has.
        if (won >= 1) qualifiedTeams.push(team);
        if (won >= 2) {
          completedTeams.push(team);
        } else if (won === 1) {
          inProgressTeams.push(team);
        } else {
          needBothTeams.push(team);
        }
      }
    });

    const activeNeedingQuestions = [...inProgressTeams, ...needBothTeams];
    const round1Eligible = roster.filter(
      (t) => !t.eliminated && (winsByTeam.get(t.id) ?? 0) === 0
    );
    const round2Eligible = activeNeedingQuestions;
    const round3Eligible = activeNeedingQuestions;

    const currentEligible =
      currentRound === 1
        ? round1Eligible
        : currentRound === 2
          ? round2Eligible
          : round3Eligible;

    return {
      totalTeams: roster.length,
      qualifiedTeams,
      completedTeams,
      inProgressTeams,
      needBothTeams,
      eliminatedTeams,
      activeNeedingQuestions,
      currentEligible,
      isRound3: currentRound === 3,
    };
  }, [roster, winsByTeam, currentRound]);

  const filteredTeams = useMemo(() => {
    switch (teamStatusFilter) {
      case "eligible":
        return roundMetrics.currentEligible;
      case "qualified":
        return roundMetrics.qualifiedTeams;
      case "completed":
        return roundMetrics.completedTeams;
      case "needing":
        return roundMetrics.activeNeedingQuestions;
      case "eliminated":
        return roundMetrics.eliminatedTeams;
      default:
        return roster;
    }
  }, [teamStatusFilter, roundMetrics, roster]);

  const requestSetRound = useCallback(
    (targetRound: 1 | 2 | 3) => {
      // If session is already active in this round, simply filter the queue without re-triggering transition
      if (currentRound === targetRound && sessionActive) {
        setQueueRoundFilter(targetRound);
        return;
      }

      const labels: Record<number, string> = {
        1: "Round 1 (First Question Allocation)",
        2: "Round 2 (Second Question Allocation)",
        3: "Round 3 (Recovery Auction)",
      };
      setConfirm({
        title: `Transition to ${labels[targetRound]}?`,
        body: `The active contest session will switch to Round ${targetRound}. All participants and projector screens will update to Round ${targetRound} in real time.`,
        confirmLabel: `Switch to Round ${targetRound}`,
        tone: "neutral",
        run: async () => {
          const ok = await actions.setRound(targetRound);
          if (ok) {
            setQueueRoundFilter(targetRound);
            refreshAll();
            void refreshLive();
          }
          return ok;
        },
      });
    },
    [actions, refreshAll, refreshLive, currentRound, sessionActive]
  );

  const requestFinalizeEliminations = useCallback(() => {
    setConfirm({
      title: "Finalize Contest Qualifications & Eliminations?",
      body: "This evaluates all teams against the updated qualification rule: at least 1 acquired problem statement is required. Teams with 1 or 2 questions qualify to continue and are not disqualified; teams with 1 question are evaluated on their single won solution out of 100 points. Only teams with 0 questions are permanently marked eliminated and barred from further bidding.",
      confirmLabel: "Finalize & Eliminate",
      tone: "danger",
      run: async () => {
        const ok = await actions.finalizeEliminations();
        if (ok) {
          refreshAll();
          void refreshLive();
        }
        return ok;
      },
    });
  }, [actions, refreshAll, refreshLive]);

  // ── Card content pieces ─────────────────────────────────────
  const topic = cardItem?.topic ?? null;

  const timerLabel = !liveItem
    ? "Awaiting open"
    : liveItem.timer_status === "paused"
      ? `${formatClock(countdown.secondsLeft)} · Paused`
      : countdown.isExpired
        ? "Time expired — close to settle"
        : `Time Left: ${formatClock(countdown.secondsLeft)}`;

  const pillTone = !liveItem
    ? "bg-zinc-700 text-zinc-200"
    : countdown.isExpired
      ? "bg-rose-600 text-white"
      : countdown.isUrgent
        ? "bg-amber-500 text-amber-950"
        : "bg-emerald-600 text-white";
  const pillBadgeTone =
    pillTone === "bg-emerald-600 text-white"
      ? "bg-sky-200 text-emerald-950"
      : pillTone === "bg-amber-500 text-amber-950"
        ? "bg-amber-100 text-amber-900"
        : "bg-white/20 text-white";

  // ── Render ──────────────────────────────────────────────────
  const r1Count = orderedSlots.filter((s) => s.round === 1).length;
  const r2Count = orderedSlots.filter((s) => s.round === 2).length;
  const r3Count = orderedSlots.filter(
    (s) => s.round === 3 || s.status === "skipped" || s.status === "unsold"
  ).length;

  return (
    <div className="w-full space-y-6">
      {liveError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold text-rose-300">
                Live auction state could not be loaded
              </p>
              <p className="mt-1 font-medium break-words text-rose-200/80">
                {liveError}
              </p>
              <p className="mt-1 text-rose-200/60">
                Session controls (Start / Stop, timers, items) cannot reflect
                changes until this succeeds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshLive()}
              disabled={liveRefreshing}
              className="shrink-0 rounded-lg border border-rose-400/40 px-3 py-1.5 text-[11px] font-bold text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
            >
              {liveRefreshing ? "Retrying…" : "Retry"}
            </button>
          </div>
        </div>
      )}

      {/* 1 ─ Top-level session & round quick controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openUpload}
            disabled={busy}
            className={BTN_ORANGE}
          >
            Upload Slots
          </button>

          <button
            type="button"
            onClick={handleDownloadAllProblems}
            disabled={orderedSlots.length === 0}
            className={BTN_BLUE}
            title={
              orderedSlots.length === 0
                ? "No problem statements to download"
                : "Download all problem statements as PDF"
            }
          >
            Download All Problems PDF ({orderedSlots.length})
          </button>

          {sessionActive ? (
            <button
              type="button"
              onClick={requestStop}
              disabled={busy}
              className={BTN_GREEN}
            >
              Stop Session
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void actions.start()}
              disabled={busy}
              className={BTN_GREEN}
            >
              Start Session
            </button>
          )}
        </div>

        {/* Round Switcher Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#16171b] p-1.5">
          <span className="text-[11px] font-bold text-zinc-400 px-2 uppercase tracking-wider">
            Round:
          </span>
          <button
            type="button"
            onClick={() => requestSetRound(1)}
            disabled={busy}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              currentRound === 1
                ? "bg-[#fe5102] text-white shadow-md"
                : "text-zinc-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Round 1
          </button>
          <button
            type="button"
            onClick={() => requestSetRound(2)}
            disabled={busy}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              currentRound === 2
                ? "bg-[#fe5102] text-white shadow-md"
                : "text-zinc-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Round 2
          </button>
          <button
            type="button"
            onClick={() => requestSetRound(3)}
            disabled={busy}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              currentRound === 3
                ? "bg-purple-600 text-white shadow-md animate-pulse"
                : "text-zinc-400 hover:text-white hover:bg-white/5"
            }`}
          >
            Round 3 (Recovery)
          </button>
        </div>
      </div>

      {/* Action feedback — kept next to the controls that trigger it */}
      {feedback && (
        <p
          className={`text-xs font-semibold ${
            feedback.type === "success" ? "text-emerald-400" : "text-rose-400"
          }`}
        >
          {feedback.message}
        </p>
      )}

      {/* 1.5 ─ 3-Round Allocation & Qualification Management Panel */}
      <section className="rounded-2xl border border-white/10 bg-[#17181c] p-5 sm:p-6 shadow-xl space-y-5">
        {/* Banner Header with Round Objective */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2.5">
              <span
                className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full ${
                  currentRound === 3
                    ? "bg-purple-950/80 border border-purple-500/40 text-purple-300"
                    : "bg-[#fe5102]/20 border border-[#fe5102]/40 text-[#fe5102]"
                }`}
              >
                {currentRound === 1
                  ? "Round 1 Active"
                  : currentRound === 2
                    ? "Round 2 Active"
                    : "Round 3 Recovery Active"}
              </span>
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                {currentRound === 1
                  ? "First Question Allocation"
                  : currentRound === 2
                    ? "Second Question Allocation"
                    : "Recovery Auction for Remaining Teams"}
              </h2>
            </div>
            <p className="mt-1 text-xs text-zinc-400 leading-relaxed max-w-3xl">
              {currentRound === 1 &&
                "Objective: Every team gets an opportunity to acquire one problem statement. Teams that do not acquire a question in Round 1 remain eligible for subsequent rounds."}
              {currentRound === 2 &&
                "Objective: Teams get another opportunity to acquire a question. One question is already enough to qualify; teams with 1 may still add a 2nd, and teams with 0 remain eligible."}
              {currentRound === 3 &&
                "Objective: Teams with fewer than 2 acquired questions may participate, but 1 question is already enough to qualify. Teams with 1 may try for a second; teams with 0 must win at least 1 here. Teams with 2 questions are strictly excluded."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestFinalizeEliminations}
              disabled={busy}
              className={BTN_RED}
              title="Check qualification requirement (>= 1 problem statement) and permanently eliminate only teams with 0 problem statements"
            >
              Finalize Eliminations
            </button>
          </div>
        </div>

        {/* 4 Allocation Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-950/20">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 block">
              Qualified Teams
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-white">
                {roundMetrics.qualifiedTeams.length}
              </span>
              <span className="text-[11px] text-emerald-300 font-semibold">
                At least 1 Q
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-950/20">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400 block">
              Completed (2/2 Qs)
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-white">
                {roundMetrics.completedTeams.length}
              </span>
              <span className="text-[11px] text-blue-300 font-semibold">
                Full set
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-950/20">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 block">
              Needs First Q (0/2)
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-white">
                {roundMetrics.needBothTeams.length}
              </span>
              <span className="text-[11px] text-amber-300 font-semibold">
                Not yet qualified
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-950/20">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-400 block">
              Eliminated
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-white">
                {roundMetrics.eliminatedTeams.length}
              </span>
              <span className="text-[11px] text-rose-300 font-semibold">
                Barred
              </span>
            </div>
          </div>
        </div>

        {/* Participating Teams in Current Round — Filter Tabs & Badges */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTeamStatusFilter("all")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  teamStatusFilter === "all"
                    ? "bg-white/15 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                All Teams ({roundMetrics.totalTeams})
              </button>
              <button
                type="button"
                onClick={() => setTeamStatusFilter("eligible")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  teamStatusFilter === "eligible"
                    ? "bg-[#fe5102]/20 border border-[#fe5102]/40 text-[#fe5102]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Participating in Round {currentRound} ({roundMetrics.currentEligible.length})
              </button>
              <button
                type="button"
                onClick={() => setTeamStatusFilter("qualified")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  teamStatusFilter === "qualified"
                    ? "bg-emerald-950/60 border border-emerald-500/40 text-emerald-300"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Qualified ({roundMetrics.qualifiedTeams.length})
              </button>
              <button
                type="button"
                onClick={() => setTeamStatusFilter("completed")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  teamStatusFilter === "completed"
                    ? "bg-emerald-950/60 border border-emerald-500/40 text-emerald-300"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Completed 2/2 ({roundMetrics.completedTeams.length})
              </button>
              <button
                type="button"
                onClick={() => setTeamStatusFilter("needing")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  teamStatusFilter === "needing"
                    ? "bg-amber-950/60 border border-amber-500/40 text-amber-300"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Needs Questions ({roundMetrics.activeNeedingQuestions.length})
              </button>
              {roundMetrics.eliminatedTeams.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTeamStatusFilter("eliminated")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    teamStatusFilter === "eliminated"
                      ? "bg-rose-950/60 border border-rose-500/40 text-rose-300"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Eliminated ({roundMetrics.eliminatedTeams.length})
                </button>
              )}
            </div>
            <span className="text-[11px] text-zinc-500 font-medium">
              Showing {filteredTeams.length} of {roster.length} teams
            </span>
          </div>

          {/* Teams Badges Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-56 overflow-y-auto p-1 rounded-xl border border-white/5 bg-black/20">
            {filteredTeams.map((team) => {
              const wonCount = winsByTeam.get(team.id) ?? 0;
              const isComplete = wonCount >= 2;
              const isQualified = wonCount >= 1;
              const isEliminated = team.eliminated;
              const isRound3Excluded = currentRound === 3 && isComplete;

              return (
                <div
                  key={team.id}
                  className={`p-2.5 rounded-xl border transition-all text-xs flex flex-col justify-between gap-1.5 ${
                    isEliminated
                      ? "border-rose-900/40 bg-rose-950/20 text-rose-300"
                      : isQualified
                        ? "border-emerald-500/30 bg-emerald-950/15 text-white"
                        : "border-white/10 bg-white/[0.02] text-zinc-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="font-bold truncate" title={team.name}>
                      {team.name}
                    </span>
                    <span
                      className={`shrink-0 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        isEliminated
                          ? "bg-rose-900/60 text-rose-200"
                          : isQualified
                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                            : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {wonCount}/2 Qs
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Balance: {team.balance} pts</span>
                    {isEliminated ? (
                      <span className="text-rose-400 font-bold uppercase text-[9px]">Eliminated</span>
                    ) : isRound3Excluded ? (
                      <span className="text-zinc-400 font-semibold text-[9px] uppercase">R3 Excluded</span>
                    ) : isQualified ? (
                      <span className="text-emerald-400 font-bold uppercase text-[9px]">
                        Qualified{wonCount === 1 ? " · 1/2" : ""}
                      </span>
                    ) : (
                      <span className="text-amber-400 font-semibold text-[9px] uppercase">Needs 1st Q</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Post-Round 3 Final Qualification & Elimination Summary */}
        {(currentRound === 3 || roundMetrics.eliminatedTeams.length > 0) && (
          <div className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-zinc-300 flex items-center justify-between">
              <span>Qualification &amp; Elimination Summary</span>
              <span className="text-[11px] font-mono font-normal text-zinc-400">
                Rule: At Least 1 Question Required
              </span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-emerald-500/20 bg-emerald-950/20">
                <div className="font-bold text-emerald-400 flex items-center gap-1.5 mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Qualified Teams ({roundMetrics.qualifiedTeams.length})
                </div>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {roundMetrics.qualifiedTeams.length === 0 ? (
                    <span className="text-[11px] text-zinc-500">No teams have qualified yet.</span>
                  ) : (
                    roundMetrics.qualifiedTeams.map((t) => (
                      <span
                        key={t.id}
                        className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-medium"
                      >
                        {t.name} ({winsByTeam.get(t.id) ?? 0}/2)
                        {(winsByTeam.get(t.id) ?? 0) === 1 ? " · 100 pts" : ""}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-rose-500/20 bg-rose-950/20">
                <div className="font-bold text-rose-400 flex items-center gap-1.5 mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-400" />
                  {currentRound === 3 ? "At Risk / Eliminated" : "Eliminated Teams"} (
                  {currentRound === 3
                    ? roundMetrics.needBothTeams.length + roundMetrics.eliminatedTeams.length
                    : roundMetrics.eliminatedTeams.length}
                  )
                </div>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {currentRound === 3 && roundMetrics.needBothTeams.length > 0 && (
                    roundMetrics.needBothTeams.map((t) => (
                      <span
                        key={t.id}
                        className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-medium"
                      >
                        {t.name} ({winsByTeam.get(t.id) ?? 0}/2 - At Risk)
                      </span>
                    ))
                  )}
                  {roundMetrics.eliminatedTeams.map((t) => (
                    <span
                      key={t.id}
                      className="px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] font-medium"
                    >
                      {t.name} (Eliminated)
                    </span>
                  ))}
                  {currentRound !== 3 && roundMetrics.eliminatedTeams.length === 0 && (
                    <span className="text-[11px] text-zinc-500">No teams eliminated.</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Automatic slot progression — backend-scheduled, rendered read-only */}
      {!pendingTransition && progression?.message ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs ${
            progression.round_complete
              ? "border-emerald-500/30 bg-emerald-950/30 text-emerald-200"
              : "border-amber-500/40 bg-amber-950/30 text-amber-200"
          }`}
        >
          <p className="font-bold">{progression.message}</p>
          <p className="mt-1 opacity-70">
            {progression.round_complete
              ? "Open a slot manually to start a new sequence."
              : "Open a slot manually to restart the sequence."}
          </p>
        </div>
      ) : pendingTransition ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-[#fe5102]/40 bg-[#fe5102]/10 px-4 py-3 text-xs"
        >
          <span
            aria-hidden
            className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-orange-300/30 border-t-orange-200"
          />
          <span className="font-bold text-white">
            Round {progression?.round ?? currentRound}: next slot opens in{" "}
            <span className="font-mono text-sm text-[#fe5102]">
              {progressionSecondsLeft ?? 0}s
            </span>
          </span>
          <span className="text-orange-200/80">
            Automatic progression runs on the server — it continues even if this page is closed.
          </span>
        </div>
      ) : progression?.active && progression.round ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs text-zinc-300">
          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
          <span>
            Automatic progression active for Round {progression.round} — the next slot opens
            5 seconds after each result.
          </span>
        </div>
      ) : null}

      {/* 2 ─ Main auction container */}
      <div className="rounded-2xl border border-white/10 bg-[#17181c] p-5 sm:p-6">
        {/* Queue Round Filter Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider mr-1">
              Queue Filter:
            </span>
            <button
              type="button"
              onClick={() => setQueueRoundFilter("all")}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                queueRoundFilter === "all"
                  ? "bg-white/20 text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              All Items ({orderedSlots.length})
            </button>
            <button
              type="button"
              onClick={() => setQueueRoundFilter(1)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                queueRoundFilter === 1
                  ? "bg-[#fe5102] text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Round 1 ({r1Count})
            </button>
            <button
              type="button"
              onClick={() => setQueueRoundFilter(2)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                queueRoundFilter === 2
                  ? "bg-[#fe5102] text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Round 2 ({r2Count})
            </button>
            <button
              type="button"
              onClick={() => setQueueRoundFilter(3)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                queueRoundFilter === 3
                  ? "bg-purple-600 text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Round 3 / Recovery ({r3Count})
            </button>
          </div>

          <span className="text-xs text-zinc-400 font-medium">
            Active Round: <strong className="text-white">Round {currentRound}</strong>
          </span>
        </div>

        {/* Five slot controls — one row */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isLive ? (
            <button
              type="button"
              onClick={() => void handleCloseSlot()}
              disabled={busy}
              className={BTN_GREEN}
            >
              Close Slot
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleOpenSlot()}
              disabled={busy || !viewedSlot || !sessionActive}
              title={
                !sessionActive
                  ? "Start the session before opening a slot"
                  : "Open the selected problem statement for bidding"
              }
              className={BTN_GREEN}
            >
              Open Slot
            </button>
          )}

          {auctionPaused ? (
            <button
              type="button"
              onClick={() => void actions.resume()}
              disabled={busy || !sessionActive}
              className={BTN_GREEN}
            >
              Resume Slot
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void actions.pause()}
              disabled={busy || !sessionActive}
              className={BTN_GREEN}
            >
              Pause Slot
            </button>
          )}

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            disabled={busy}
            className={BTN_GREEN}
          >
            Add Slot
          </button>

          <button
            type="button"
            onClick={handleDeleteAllTopics}
            disabled={busy}
            className={BTN_RED}
          >
            Delete All Topics
          </button>

          <button
            type="button"
            onClick={requestReset}
            disabled={busy}
            className={BTN_NEUTRAL}
          >
            Reset Slot
          </button>

          <button
            type="button"
            onClick={requestDelete}
            disabled={busy || !cardItem}
            className={BTN_RED}
          >
            Delete Slot
          </button>
        </div>

        {/* Problem statement card */}
        <section className="relative mt-5 min-h-[280px] rounded-2xl border border-white/10 bg-[#1b1c21] p-5 sm:p-7">
          {cardItem && topic ? (
            <>
              {/* Header + status pill */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-500">
                    Problem Statement
                  </p>
                  <h2 className="mt-1 text-xl font-black text-white sm:text-2xl">
                    Problem Statement {pad2(displayNumber)}
                  </h2>
                  <h3 className="mt-1 truncate text-sm font-semibold text-zinc-300">
                    {topic.title}
                  </h3>
                </div>

                <div
                  className={`inline-flex shrink-0 items-center gap-2 self-start rounded-full py-1.5 pl-1.5 pr-3.5 ${pillTone}`}
                >
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-black ${pillBadgeTone}`}
                  >
                    {pad2(displayNumber)} / {pad2(totalCount)}
                  </span>
                  <span className="text-[11px] font-bold">{timerLabel}</span>
                </div>
              </div>

              {/* Full problem statement description — single paragraph */}
              {topic?.description && (
                <p className="mt-5 text-sm leading-relaxed text-zinc-300 whitespace-pre-line">
                  {topic.description}
                </p>
              )}
              {!topic.description && (
                <p className="mt-5 text-sm italic text-zinc-600">
                  No description was provided for this problem statement.
                </p>
              )}

              {/* Live bidding status */}
              {isLive && liveItem && (
                <p className="mt-4 text-xs text-zinc-500">
                  {liveItem.leader_team_name
                    ? `Current bid ${liveItem.current_bid} pts · Leader: ${liveItem.leader_team_name}`
                    : `Current bid ${liveItem.current_bid} pts · No bids yet`}
                </p>
              )}
              {!isLive && viewedSlot && (
                <p className="mt-4 text-xs text-zinc-500">
                  In queue — open this slot to start the 10s bidding window.
                </p>
              )}

              {/* Navigation */}
              <div className="mt-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (viewedIndex > 0) setViewedId(pendingQueue[viewedIndex - 1]?.id ?? null);
                  }}
                  disabled={!canPrevious || busy}
                  className={BTN_GREEN}
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isLive) {
                      void actions.advance();
                    } else if (canNextBrowse) {
                      setViewedId(pendingQueue[viewedIndex + 1]?.id ?? null);
                    }
                  }}
                  disabled={busy || transitionState !== 'idle'}
                  className={BTN_GREEN}
                >
                  {transitionState === 'advancing'
                    ? transitionStartTime !== null
                      ? `Advancing${formatClock(Math.max(0, 3 - Math.floor((Date.now() - transitionStartTime) / 1000)))}...`
                      : 'Advancing...'
                    : 'Next'}
                </button>
                {isLive && transitionState === 'advancing' && (
                  <span className="text-xs text-zinc-400">
                    Auto-advancing in...
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleSkip()}
                  disabled={busy || !cardItem}
                  className={BTN_ORANGE}
                >
                  Skip
                </button>
              </div>
            </>
          ) : (
            /* Compact empty state — stays inside the card */
            <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
              <p className="text-sm font-bold text-zinc-300">
                {isLoading
                  ? "Loading auction data…"
                  : loadError && slots.length === 0
                    ? "Could not load the auction queue"
                    : slots.length === 0
                      ? "No problem statements in the queue"
                      : "Queue empty — every problem statement has been played"}
              </p>
              {!isLoading && (
                <>
                  <p className="mt-1 max-w-sm text-xs text-zinc-500">
                    {loadError && slots.length === 0
                      ? loadError
                      : "Use Add Slot or Upload Slots to create problem statements, then start the session and open a slot for bidding."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setAddOpen(true)}
                    disabled={busy}
                    className={`${BTN_GREEN} mt-4`}
                  >
                    Add Slot
                  </button>
                </>
              )}
            </div>
          )}
        </section>

        {/* 2.5 ─ Uploaded questions (admin view only) — kept after a round,
           labeled Complete; Reset Slot clears the labels so the same set can
           be reused without re-uploading the CSV. */}
       <section className="mt-7 rounded-2xl border border-white/10 bg-[#17181c] p-5 sm:p-6">
         <div className="mb-4 flex items-center justify-between">
           <h2 className="text-lg font-black tracking-tight text-white sm:text-xl">
             Uploaded Questions
           </h2>
           <span className="text-[11px] font-medium text-zinc-500">
             {orderedSlots.length} total ·{" "}
             {
               orderedSlots.filter((s) =>
                 ["sold", "skipped", "unsold", "closed"].includes(s.status)
               ).length
             }{" "}
             complete
           </span>
         </div>
         {orderedSlots.length === 0 ? (
           <p className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-6 text-center text-xs text-zinc-500">
             No questions uploaded yet. Use Upload Slots to import a CSV.
           </p>
         ) : (
           <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
             {orderedSlots.map((s) => {
               const isComplete = ["sold", "skipped", "unsold", "closed"].includes(
                 s.status
               );
               return (
                 <div
                   key={s.id}
                   className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                     isComplete
                       ? "border-emerald-500/30 bg-emerald-950/20"
                       : "border-white/10 bg-white/[0.02]"
                   }`}
                 >
                   <span className="truncate font-medium text-zinc-200">
                     {s.topic?.title ?? `Slot ${s.id.slice(0, 6)}`}
                   </span>
                   <span
                     className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                       isComplete
                         ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                         : "bg-zinc-800 text-zinc-400"
                     }`}
                   >
                     {isComplete ? "Complete" : s.status}
                   </span>
                 </div>
               );
             })}
           </div>
         )}
       </section>

       {/* 3 ─ Live leaderboard */}
        <div className="mt-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-black tracking-tight text-white sm:text-xl">
              Lead board
            </h2>
            <a
              href="/projector/auction"
              target="_blank"
              rel="noopener noreferrer"
              className={BTN_BLUE}
            >
              Project
            </a>
          </div>

          {boardRows.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-6 text-center text-xs text-zinc-500">
              No teams have registered yet.
            </p>
          ) : (
            <div className="relative">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {boardRows.map((team) => (
                  <LeaderboardCapsule
                    key={team.id}
                    team={team}
                    rank={team.rank}
                    totalTeams={boardRows.length}
                    isLeading={team.isLeading}
                  />
                ))}
              </div>
              {boardRows.length > 8 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 rounded-b-xl bg-gradient-to-t from-[#17181c] to-transparent" />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <AddTopicModal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        onConfirm={async (values: CreateTopicFormValues) => {
          const ok = await handleCreateTopic(values);
          if (ok) void refreshLive();
          return ok;
        }}
        existingSlots={slots as AdminSlotWithDetails[]}
        isExecuting={actionInProgress?.action === "add_topic"}
      />

      <UploadSlotsModal
        state={upload}
        capacity={Math.max(0, MAX_SLOTS - slots.length)}
        onClose={closeUpload}
        onFile={handleCsvFile}
        onImport={handleImport}
      />

      <ConfirmDialog
        request={confirm}
        busy={confirmBusy}
        error={confirmError}
        onCancel={() => {
          setConfirm(null);
          setConfirmError(null);
        }}
        onConfirm={() => void runConfirm()}
      />
    </div>
  );
}
