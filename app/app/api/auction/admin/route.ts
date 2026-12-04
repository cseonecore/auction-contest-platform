import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServiceDb } from "@/lib/serverDb";
import {
  isActionPermittedForRole,
  validateEvaluationScore,
} from "@/features/submission/utils/submissionRules";

interface AdminActionBody {
  action: string;
  slotId?: string;
  teamId?: string;
  submissionId?: string;
  reason?: string;
  rule?: string;
  score?: number;
  notes?: string;
  seconds?: number;
  startingBid?: number;
  grantBonus?: boolean;
  title?: string;
  description?: string;
  level?: string;
  criterion?: unknown;
  slotsCount?: number;
  bidAmount?: number;
}

/** Sentinel UUID used as a "match everything" filter on destructive queries. */
const NIL_UUID = "00000000-0000-0000-0000-000000000000";

interface DeleteAllTopicsResult {
  deleted: number;
  bids_deleted: number;
  submissions_deleted: number;
  slots_deleted: number;
}

/**
 * Deletes the entire question inventory — topics, their slots, and the bids
 * and submissions that reference those slots — then resets the live auction
 * state so the console starts from a clean slate.
 *
 * This MUST run with the service-role client: migration 018 revokes
 * INSERT/UPDATE/DELETE on `bids`, `slots` and `submissions` from the
 * `authenticated` role, so the browser cannot delete them no matter what
 * the admin's JWT says. The caller of this route has already been
 * authenticated and role-checked as an admin, which is the same trust
 * boundary used by every other admin action handled here.
 */
async function deleteAllAuctionTopics(): Promise<NextResponse> {
  try {
    const db = getServiceDb();

    const fail = (message: string) =>
      NextResponse.json({ error: message }, { status: 500 });

    // 1. Bids reference slots WITHOUT ON DELETE CASCADE.
    const bids = await db.from("bids").delete({ count: "exact" }).neq("id", NIL_UUID);
    if (bids.error) return fail(`Failed to delete auction bids: ${bids.error.message}`);

    // 2. Submissions reference slots WITHOUT ON DELETE CASCADE.
    //    Evaluations, evaluation updates and bonus time cascade from submissions.
    const submissions = await db
      .from("submissions")
      .delete({ count: "exact" })
      .neq("id", NIL_UUID);
    if (submissions.error) {
      return fail(`Failed to delete submissions: ${submissions.error.message}`);
    }

    // 3. Slots reference topics WITHOUT ON DELETE CASCADE.
    const slots = await db.from("slots").delete({ count: "exact" }).neq("id", NIL_UUID);
    if (slots.error) return fail(`Failed to delete auction slots: ${slots.error.message}`);

    // 4. Topics last (challenge problems and round limits cascade from here).
    const topics = await db.from("topics").delete({ count: "exact" }).neq("id", NIL_UUID);
    if (topics.error) return fail(`Failed to delete auction topics: ${topics.error.message}`);

    // 5. Reset live state that pointed at the deleted slots so the console
    //    does not keep showing a stale "open" item after the purge.
    //    Completed/cancelled sessions are left untouched as history.
    const sessions = await db
      .from("auction_sessions")
      .update({
        active_slot_id: null,
        status: "draft",
        is_paused: false,
        timer_status: "idle",
        timer_started_at: null,
        timer_ends_at: null,
        timer_paused_at: null,
        paused_remaining_seconds: 0,
        updated_at: new Date().toISOString(),
      })
      .neq("id", NIL_UUID)
      .neq("status", "completed")
      .neq("status", "cancelled");
    if (sessions.error) {
      // The questions are already gone; a failed state cleanup must not turn
      // a successful purge into an error the admin would retry.
      console.warn(
        "[Admin Action] delete_all_topics: session reset failed:",
        sessions.error.message
      );
    }

    const progressions = await db
      .from("auction_slot_progressions")
      .update({
        transition_pending: false,
        last_completed_slot_id: null,
        round_complete: false,
        message: null,
        scheduled_transition_at: null,
        retry_count: 0,
        updated_at: new Date().toISOString(),
      })
      .gte("round", 1);
    if (progressions.error) {
      console.warn(
        "[Admin Action] delete_all_topics: progression reset failed:",
        progressions.error.message
      );
    }

    // Clear transient engine flags so a stale "advance in progress" lock
    // cannot block the first item of the fresh question set.
    const settings = await db
      .from("settings")
      .delete()
      .in("key", ["auction_advancing", "next_auction_open_at"]);
    if (settings.error) {
      console.warn(
        "[Admin Action] delete_all_topics: engine flag cleanup failed:",
        settings.error.message
      );
    }

    const result: DeleteAllTopicsResult = {
      deleted: topics.count ?? 0,
      bids_deleted: bids.count ?? 0,
      submissions_deleted: submissions.count ?? 0,
      slots_deleted: slots.count ?? 0,
    };

    return NextResponse.json({ success: true, data: result });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to delete all auction topics";
    console.error("[Admin Action] delete_all_topics failed:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Auction administration & judging actions.
 *
 * Enforces authenticated admin/judge identity via Bearer token or SSR session cookies.
 * Preserves the authentic caller JWT when invoking PostgreSQL RPCs so that
 * auth.jwt() and auth.uid() are populated inside the database transaction.
 *
 * Enforces role-based action authorization:
 * - Admin-only: auction lifecycle, timers, team elimination/restoration, topic creation.
 * - Admin & Judge: submission evaluation, approval, rejection, reopening, permitted bonus actions.
 *
 * Transactional database RPCs guarantee atomic execution and state consistency.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AdminActionBody;
    const { action } = body;

    if (!action) {
      return NextResponse.json({ error: "An action is required." }, { status: 400 });
    }

    // 1. Resolve user client carrying the authentic caller JWT (Bearer token or SSR cookies)
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
    const bearerToken =
      authHeader && authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.substring(7).trim()
        : null;

    let userClient: SupabaseClient;

    if (bearerToken) {
      const supabaseUrl =
        process.env.NEXT_PUBLIC_SUPABASE_URL ||
        "https://qqbuauryvhgssmmxiiuh.supabase.co";
      const anonKey =
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        "sb_publishable_nRvQFOW3SK82rWBY6VsDGw_yw5-3Itj";

      userClient = createSupabaseClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        },
      });
    } else {
      userClient = await createServerClient();
    }

    // 2. Authenticate the caller and verify cryptographic token validity
    const { data: authData, error: authError } = await (bearerToken
      ? userClient.auth.getUser(bearerToken)
      : userClient.auth.getUser());
    if (authError || !authData?.user) {
      return NextResponse.json(
        { error: "Admin authentication required." },
        { status: 401 }
      );
    }

    const user = authData.user;

    // 3. Application-level role authorization
    const role = user.app_metadata?.role as string | undefined;
    const roleCheck = isActionPermittedForRole(action, role);
    if (!roleCheck.allowed) {
      return NextResponse.json(
        { error: roleCheck.error || "Forbidden." },
        { status: 403 }
      );
    }

    // 4. Helper to invoke PostgreSQL RPCs carrying the user's authentic JWT context
    const call = async (fn: string, args: Record<string, unknown> = {}) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (userClient.rpc as any)(fn, args);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, data });
    };

    switch (action) {
      // ── Session lifecycle (Admin Only) ──────────────────────────
      case "start_auction":
        return call("start_auction", { p_round: 1 });
      case "select_question":
        return call("select_auction_question", { p_slot_id: body.slotId });
      case "open_bidding":
      case "open_slot":
        return call("open_bidding", { p_slot_id: body.slotId ?? null });
      case "close_bidding":
      case "close_slot":
        return call("close_bidding", { p_slot_id: body.slotId ?? null });
      case "finalize":
        return call("finalize_auction", { p_slot_id: body.slotId ?? null });
      case "end_auction":
        return call("end_auction_session");
      case "pause_auction":
        return call("pause_auction");
      case "resume_auction":
        return call("resume_auction");
      case "advance":
      case "next_slot":
        return call("advance_auction");
      case "skip_slot":
        return call("skip_slot", {
          p_slot_id: body.slotId,
        });
      case "reset_auction":
        return call("reset_auction");
      case "delete_all_topics":
        return deleteAllAuctionTopics();

      // ── Timer controls (Admin Only) ─────────────────────────────
      case "extend_timer":
        return call("adjust_bidding_timer", {
          p_seconds: Math.floor(Number(body.seconds ?? 15)),
          p_slot_id: body.slotId ?? null,
          p_reason: body.reason ?? "admin",
        });
      case "adjust_timer":
        return call("adjust_auction_timer", {
          p_seconds: Math.floor(Number(body.seconds ?? 15)),
          p_reason: body.reason ?? "admin",
        });

      // ── Teams (Admin Only) ──────────────────────────────────────
      case "eliminate_team":
        return call("eliminate_team", {
          p_team_id: body.teamId,
          p_reason: body.reason ?? "Manual elimination",
          p_rule: body.rule ?? "manual",
        });
      case "restore_team":
        return call("restore_team", {
          p_team_id: body.teamId,
          p_note: body.reason ?? null,
        });

      case "clear_team_dq":
        return call("clear_team_dq", {
          p_team_id: body.teamId,
        });

      // ── Judging & bonus (Admin & Judge) ─────────────────────────
      case "approve_solution": {
        if (!body.submissionId) {
          return NextResponse.json({ error: "submissionId is required." }, { status: 400 });
        }
        const scoreValidation = validateEvaluationScore(body.score ?? 0);
        if (!scoreValidation.valid || scoreValidation.score === undefined) {
          return NextResponse.json(
            { error: scoreValidation.error || "Invalid score." },
            { status: 400 }
          );
        }

        return call("approve_submission", {
          p_submission_id: body.submissionId,
          p_score: scoreValidation.score,
          p_notes: body.notes ?? null,
          p_grant_bonus: Boolean(body.grantBonus),
        });
      }

      case "reject_solution": {
        if (!body.submissionId) {
          return NextResponse.json({ error: "submissionId is required." }, { status: 400 });
        }
        const reason = (body.notes || body.reason || "Rejected by judges").trim();

        return call("reject_submission", {
          p_submission_id: body.submissionId,
          p_reason: reason,
        });
      }

      case "reopen_solution": {
        if (!body.submissionId) {
          return NextResponse.json({ error: "submissionId is required." }, { status: 400 });
        }
        const notes = (body.notes || body.reason || "Reopened for revisions").trim();

        return call("reopen_submission", {
          p_submission_id: body.submissionId,
          p_notes: notes,
        });
      }

      case "grant_bonus":
        return call("grant_bonus_time", {
          p_submission_id: body.submissionId,
          p_reason: body.reason ?? null,
        });

      // ── Topics (Admin Only) ─────────────────────────────────────
      case "create_topic":
        return call("create_auction_topic", {
          p_title: body.title,
          p_description: body.description ?? null,
          p_level: body.level ?? "easy",
          p_starting_bid:
            body.startingBid && Number(body.startingBid) > 0
              ? Math.floor(Number(body.startingBid))
              : null,
          p_criterion: (body.criterion ?? null) as never,
          p_slots_count: body.slotsCount ?? 1,
        });

      case "manual_assign_slot":
        if (!body.teamId || !body.slotId) {
          return NextResponse.json(
            { error: "teamId and slotId are required." },
            { status: 400 }
          );
        }
        return call("manual_assign_slot", {
          p_team_id: body.teamId,
          p_slot_id: body.slotId,
          p_bid_amount:
            body.bidAmount != null && Number.isFinite(Number(body.bidAmount))
              ? Math.max(0, Math.floor(Number(body.bidAmount)))
              : null,
        });

      case "manual_unassign_slot":
        if (!body.slotId) {
          return NextResponse.json({ error: "slotId is required." }, { status: 400 });
        }
        return call("manual_unassign_slot", {
          p_slot_id: body.slotId,
        });

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Admin action failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
