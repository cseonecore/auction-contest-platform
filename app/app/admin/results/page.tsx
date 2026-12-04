'use client';

/**
 * Admin Bidding Results & Allocations — /admin/results
 * Bid2Build (Auction Contest Platform)
 *
 * Consolidated financial and problem allocation report:
 * Displays all registered teams, their captain, roster, valid balance,
 * total amount spent, every won problem with winning bid, and base/bonus/total dev time.
 * Reads directly from PostgreSQL RPC `public.get_bidding_results()`.
 */

import React, { useEffect, useState, useCallback, Suspense } from 'react';
import { AdminHeader } from '@/features/admin/components/AdminHeader';
import { AdminSubnav } from '@/features/admin/components/AdminSubnav';
import { AdminAuthGuard } from '@/features/admin/components/AdminAuthGuard';
import { useAdminAuth } from '@/features/admin/hooks/useAdminAuth';
import { UnifiedBiddingResultsTable } from '@/features/admin/components/auction/UnifiedBiddingResultsTable';
import {
  fetchBiddingResults,
  fetchAvailableProblemSlots,
  manualAssignProblemSlot,
  manualUnassignProblemSlot,
} from '@/features/admin/services/adminAuctionService';
import {
  fetchAdminDevTimeConfig,
  saveAdminDevAddonMinutes,
  saveTeamDevAddonMinutes,
} from '@/features/admin/services/contestFlowService';
import type {
  AdminDevTimeConfig,
  AvailableProblemSlot,
  BiddingResultTeam,
} from '@/features/admin/types/auctionAdmin';

/** Formats seconds as "1h 15m" style strings. */
function formatDevMinutes(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  if (minutes > 0) return `${minutes} min`;
  if (secs > 0) return `${secs}s`;
  return '0 min';
}

function AdminResultsContent() {
  const { user, role, signOut } = useAdminAuth();
  const [teams, setTeams] = useState<BiddingResultTeam[]>([]);
  const [availableSlots, setAvailableSlots] = useState<AvailableProblemSlot[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Development time add-on configuration
  const [devConfig, setDevConfig] = useState<AdminDevTimeConfig | null>(null);
  const [addonInput, setAddonInput] = useState('0');
  const [isSavingAddon, setIsSavingAddon] = useState(false);
  const [addonFeedback, setAddonFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setError(null);
    try {
      const [res, slotsRes] = await Promise.all([
        fetchBiddingResults(),
        fetchAvailableProblemSlots(),
      ]);
      if (res.success && res.data) {
        const raw = res.data;
        const list = Array.isArray(raw)
          ? raw
          : Array.isArray((raw as { teams?: BiddingResultTeam[] }).teams)
          ? (raw as { teams: BiddingResultTeam[] }).teams
          : [];
        setTeams(list);
      } else {
        setError(res.error || 'Failed to load bidding results from database.');
      }
      if (slotsRes.success && slotsRes.data) {
        setAvailableSlots(slotsRes.data);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Network error loading results');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();

    // Auto-refresh periodically while page is open
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadData(true);
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [loadData]);

  // Development time add-on: load the authoritative config once on mount.
  const loadDevConfig = useCallback(async () => {
    const res = await fetchAdminDevTimeConfig();
    if (res.success && res.data) {
      setDevConfig(res.data);
      setAddonInput(String(Math.max(0, Math.round(res.data.addon_dev_seconds / 60))));
    }
  }, []);

  useEffect(() => {
    void loadDevConfig();
  }, [loadDevConfig]);

  // Save the admin add-on (minutes). The 75-minute base time is never touched.
  const handleSaveAddon = useCallback(async () => {
    const minutes = Math.floor(Number(addonInput));
    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 600) {
      setAddonFeedback({
        type: 'error',
        message: 'Add-on time must be a whole number of minutes between 0 and 600.',
      });
      return;
    }

    setIsSavingAddon(true);
    setAddonFeedback(null);

    const res = await saveAdminDevAddonMinutes(minutes);

    if (res.success && res.data) {
      setDevConfig(res.data);
      setAddonInput(String(Math.max(0, Math.round(res.data.addon_dev_seconds / 60))));
      setAddonFeedback({
        type: 'success',
        message: `Development add-on saved: ${Math.round(res.data.addon_dev_seconds / 60)} min. Total development time = ${formatDevMinutes(res.data.total_dev_seconds)}.`,
      });
      // Refresh the results table so team totals include the new add-on.
      await loadData(true);
    } else {
      setAddonFeedback({
        type: 'error',
        message: res.error || 'Failed to save development time add-on.',
      });
    }

    setIsSavingAddon(false);
  }, [addonInput, loadData]);

  // Per-team add-on written inline from the results table (minutes; null = default).
  const handleSaveTeamAddon = useCallback(
    async (teamId: string, minutes: number | null) => {
      const res = await saveTeamDevAddonMinutes(teamId, minutes);
      if (res.success) {
        await loadData(true);
        return { success: true };
      }
      return { success: false, error: res.error || 'Failed to save the team add-on.' };
    },
    [loadData]
  );

  // Manual problem statement assignment / unassignment
  const handleAssignProblem = useCallback(
    async (teamId: string, slotId: string, bidAmount?: number) => {
      const res = await manualAssignProblemSlot(teamId, slotId, bidAmount);
      if (res.success) {
        await loadData(true);
        return { success: true };
      }
      return { success: false, error: res.error || 'Failed to assign problem statement.' };
    },
    [loadData]
  );

  const handleUnassignProblem = useCallback(
    async (slotId: string) => {
      const res = await manualUnassignProblemSlot(slotId);
      if (res.success) {
        await loadData(true);
        return { success: true };
      }
      return { success: false, error: res.error || 'Failed to unassign problem statement.' };
    },
    [loadData]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#0d0d0d] font-sans text-white select-none">
      <AdminHeader
        userEmail={user?.email}
        role={role}
        onSignOut={user ? signOut : undefined}
        currentPage="Bidding Results"
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <AdminSubnav currentSection="results" />

        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Bidding Results &amp; Financial Consolidation
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Authoritative records of team problem acquisitions, winning amounts, wallet debits, and development time.
            </p>
          </div>
        </div>

        {/* Development Time Configuration — Base (75 min) + Admin Add-on */}
        {devConfig && (
          <div className="mb-6 p-5 rounded-xl border border-white/10 bg-[#16171b] shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <h2 className="text-sm font-bold text-white tracking-tight">
                  Default Development Add-on
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  This default applies only to teams without an individual override. Set it to 0 if
                  only selected teams should receive extra time, then type minutes in the{' '}
                  <span className="text-zinc-300 font-semibold">Team Add-on</span> column below.
                </p>
              </div>
              <span className="text-[11px] text-zinc-400 font-mono text-right">
                Current default total: {formatDevMinutes(devConfig.total_dev_seconds)} (base {formatDevMinutes(devConfig.base_dev_seconds)} + default add-on {Math.round(devConfig.addon_dev_seconds / 60)} min)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block mb-1.5">
                  Default Add-on Time (minutes)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={600}
                    step={1}
                    value={addonInput}
                    onChange={(e) => setAddonInput(e.target.value)}
                    disabled={isSavingAddon}
                    className="w-36 px-3 py-2 text-xs font-mono rounded-lg border border-zinc-700 bg-zinc-900 text-white focus:outline-none focus:ring-2 focus:ring-[#fe5102] disabled:opacity-50"
                    placeholder="0"
                  />
                  <button
                    type="button"
                    disabled={isSavingAddon}
                    onClick={() => void handleSaveAddon()}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#fe5102] hover:bg-[#d94502] text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                  >
                    {isSavingAddon ? 'Saving…' : 'Save Add-on'}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 mt-1.5">
                  Saved default: {Math.round(devConfig.addon_dev_seconds / 60)} minutes. The base
                  development time of {formatDevMinutes(devConfig.base_dev_seconds)} is never changed
                  by saving the add-on. Teams with their own value keep it.
                </p>
                {addonFeedback && (
                  <p
                    className={`text-xs font-semibold mt-1.5 ${
                      addonFeedback.type === 'success' ? 'text-emerald-400' : 'text-rose-300'
                    }`}
                  >
                    {addonFeedback.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col justify-center">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black font-mono text-white">
                    {formatDevMinutes(devConfig.total_dev_seconds)}
                  </span>
                  <span className="text-[11px] text-zinc-400 uppercase tracking-wider font-bold">Total Dev Time</span>
                </div>
                <div className="mt-1 text-[11px] font-mono text-zinc-500">
                  = Base {formatDevMinutes(devConfig.base_dev_seconds)} + default add-on{' '}
                  {Math.round(devConfig.addon_dev_seconds / 60)} min
                </div>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold">
            {error}
          </div>
        )}

        <UnifiedBiddingResultsTable
          teams={teams}
          isLoading={isLoading}
          onRefresh={() => loadData(false)}
          defaultAddonSeconds={devConfig?.addon_dev_seconds ?? 0}
          onSaveTeamAddon={handleSaveTeamAddon}
          availableSlots={availableSlots}
          onAssignProblem={handleAssignProblem}
          onUnassignProblem={handleUnassignProblem}
        />
      </main>
    </div>
  );
}

export default function AdminResultsPage() {
  return (
    <AdminAuthGuard>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#0d0d0d] text-xs text-zinc-400">
            <span className="mr-2 inline-block h-5 w-5 animate-spin rounded-full border-2 border-[#fe5102] border-t-transparent" />
            Loading Bidding Results...
          </div>
        }
      >
        <AdminResultsContent />
      </Suspense>
    </AdminAuthGuard>
  );
}
