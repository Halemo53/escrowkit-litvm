'use client';

import { useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw, Trophy } from 'lucide-react';
import { LITVM_NETWORK, pingLitVMRpc, type StoredEscrow } from '@/lib/litvm';
import { CopyableAddress } from './CopyableAddress';

interface AnalyticsViewProps {
  escrows: StoredEscrow[];
}

const VOLUME_7D = [
  { day: 'Mon', zkLtc: 14.5 },
  { day: 'Tue', zkLtc: 28.0 },
  { day: 'Wed', zkLtc: 19.2 },
  { day: 'Thu', zkLtc: 42.5 },
  { day: 'Fri', zkLtc: 31.8 },
  { day: 'Sat', zkLtc: 22.0 },
  { day: 'Sun', zkLtc: 45.5 },
];

const DEMO_CREATORS = [
  { address: '0x4E8a2F19cD7301b95A2e48c7B31D9E60F12a8C44', count: 14, volume: '128.5' },
  { address: '0x6A3b80D2e91C47f50B2d83A6c1E49f70D5b2A814', count: 9, volume: '84.0' },
  { address: '0x82D14f0A9c36E5B217a8C94F03e6D25b1A7C8E30', count: 6, volume: '51.2' },
];

const DEMO_PAYEES = [
  { address: '0x1D9f42C8a50B73e61A4c90D2f8E53b17C6a4D920', count: 11, volume: '96.4' },
  { address: '0x91bC03e7F54a28D106eB73c9A408f5E21d6C3B79', count: 8, volume: '72.5' },
  { address: '0x5C7e91B4d20A83f61E9b40C2d7F83a51E6b2D408', count: 5, volume: '39.0' },
];

export function AnalyticsView({ escrows }: AnalyticsViewProps) {
  const [rpcLoading, setRpcLoading] = useState(true);
  const [rpcStatus, setRpcStatus] = useState<{
    reachable: boolean;
    blockNumber: number | null;
    latencyMs: number;
  } | null>(null);

  const checkRpc = async () => {
    setRpcLoading(true);
    const result = await pingLitVMRpc();
    setRpcStatus(result);
    setRpcLoading(false);
  };

  useEffect(() => {
    let active = true;
    void pingLitVMRpc().then((res) => {
      if (!active) return;
      setRpcStatus(res);
      setRpcLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const totals = useMemo(() => {
    let locked = 0;
    let released = 0;
    let disputed = 0;
    for (const e of escrows) {
      const total = parseFloat(e.totalAmount) || 0;
      const rel = parseFloat(e.releasedAmount) || 0;
      if (e.state === 'Funded' || e.state === 'Disputed') {
        locked += Math.max(0, total - rel);
      }
      released += rel;
      if (e.state === 'Disputed') disputed += 1;
    }
    return { count: escrows.length, locked, released, disputed };
  }, [escrows]);

  const maxBar = Math.max(...VOLUME_7D.map((d) => d.zkLtc), 1);

  return (
    <div className="space-y-6">
      {/* Header + Live RPC Network Status Pill */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
            Escrow Analytics & Leaderboard
          </h1>
          <p className="text-[15px] text-[#A1A1AA]">
            Real-time LitVM LiteForge RPC health alongside volume metrics and tracked escrow stats.
          </p>
        </div>

        {/* Network Status Pill */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-white/[0.08] bg-[#141416] text-xs font-mono">
            {rpcLoading ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[#F59E0B] animate-pulse" aria-hidden="true" />
                <span className="text-[#A1A1AA]">Pinging LiteForge RPC…</span>
              </>
            ) : rpcStatus?.reachable ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
                <span className="text-[#22C55E]">RPC Reachable</span>
                <span className="text-[#71717A]">·</span>
                <span className="text-[#F5F5F7] tabular-nums">
                  #{rpcStatus.blockNumber?.toLocaleString()}
                </span>
                <span className="text-[#71717A] tabular-nums">({rpcStatus.latencyMs}ms)</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-[#EF4444]" aria-hidden="true" />
                <span className="text-[#EF4444]">RPC Unreachable</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => void checkRpc()}
            aria-label="Refresh RPC status"
            className="p-2 rounded-full bg-[#141416] border border-white/[0.08] hover:border-white/[0.16] text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rpcLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 space-y-1">
          <div className="text-xs text-[#A1A1AA]">Escrows Created</div>
          <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#F5F5F7]">
            {totals.count}
          </div>
          <div className="text-xs text-[#71717A]">Tracked locally + on-chain</div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 space-y-1">
          <div className="text-xs text-[#A1A1AA]">Total zkLTC Locked</div>
          <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#C6F432]">
            {totals.locked.toFixed(2)}
          </div>
          <div className="text-xs text-[#71717A]">Across active vaults</div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 space-y-1">
          <div className="text-xs text-[#A1A1AA]">Total Released</div>
          <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#22C55E]">
            {totals.released.toFixed(2)}
          </div>
          <div className="text-xs text-[#71717A]">zkLTC settled to payees</div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 space-y-1">
          <div className="text-xs text-[#A1A1AA]">Total Disputed</div>
          <div
            className={`font-mono tabular-nums text-2xl sm:text-3xl font-semibold ${
              totals.disputed > 0 ? 'text-[#EF4444]' : 'text-[#F5F5F7]'
            }`}
          >
            {totals.disputed}
          </div>
          <div className="text-xs text-[#71717A]">Open arbiter splits</div>
        </div>
      </div>

      {/* 7-Day Escrow Volume Lightweight CSS/SVG Bar Chart */}
      <section className="rounded-xl border border-white/[0.08] bg-[#141416] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#C6F432]" />
            <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
              Escrow Volume (Last 7 Days)
            </h2>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#1C1C1F] text-[#A1A1AA] border border-white/[0.08]">
            Demo Data · {LITVM_NETWORK.currencySymbol}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-48 pt-4">
          {VOLUME_7D.map((bar) => {
            const heightPct = Math.round((bar.zkLtc / maxBar) * 100);
            return (
              <div key={bar.day} className="flex flex-col items-center gap-2 h-full justify-end">
                <span className="font-mono tabular-nums text-[11px] text-[#A1A1AA]">
                  {bar.zkLtc}
                </span>
                <div className="w-full max-w-[48px] bg-[#0A0A0B] border border-white/[0.06] rounded-t-md h-[132px] flex items-end overflow-hidden">
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="w-full bg-[#C6F432]/85 hover:bg-[#C6F432] transition-all duration-300 rounded-t-sm"
                    title={`${bar.day}: ${bar.zkLtc} zkLTC`}
                  />
                </div>
                <span className="font-mono text-xs text-[#71717A]">{bar.day}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Leaderboards: Top Creators & Top Payees */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#C6F432]" />
              <h2 className="text-[15px] font-semibold text-[#F5F5F7]">Top Escrow Creators</h2>
            </div>
            <span className="text-[11px] font-mono text-[#71717A]">Demo Data</span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {DEMO_CREATORS.map((row, idx) => (
              <div
                key={row.address}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-[13px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono tabular-nums text-xs text-[#71717A] w-5">
                    #{idx + 1}
                  </span>
                  <CopyableAddress value={row.address} />
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-[#F5F5F7]">{row.volume} zkLTC</div>
                  <div className="text-[11px] text-[#71717A]">{row.count} escrows</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#8B5CF6]" />
              <h2 className="text-[15px] font-semibold text-[#F5F5F7]">Top Payees</h2>
            </div>
            <span className="text-[11px] font-mono text-[#71717A]">Demo Data</span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {DEMO_PAYEES.map((row, idx) => (
              <div
                key={row.address}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-[13px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono tabular-nums text-xs text-[#71717A] w-5">
                    #{idx + 1}
                  </span>
                  <CopyableAddress value={row.address} />
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-[#22C55E]">{row.volume} zkLTC</div>
                  <div className="text-[11px] text-[#71717A]">{row.count} payouts</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
