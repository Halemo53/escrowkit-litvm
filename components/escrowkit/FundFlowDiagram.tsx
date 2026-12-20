'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, RotateCcw, Scale, ShieldCheck, Timer } from 'lucide-react';
import { type EscrowTemplateId } from '@/lib/contracts/templates';
import { truncateAddress } from '@/lib/litvm';

export type SimulationScenario = 'happy' | 'dispute' | 'timeout';

interface FundFlowDiagramProps {
  templateId: EscrowTemplateId;
  payer: string;
  payee: string;
  arbiter: string;
  amount: number;
  protocolFeeBps: number;
  arbiterFeeBps: number;
  scenario: SimulationScenario;
  disputePayeeSharePct: number;
  tokenSymbol: string;
  onChangeScenario: (next: SimulationScenario) => void;
  onChangeDisputeShare: (pct: number) => void;
}

function fmt(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0.00';
  return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function FundFlowDiagram({
  templateId,
  payer,
  payee,
  arbiter,
  amount,
  protocolFeeBps,
  arbiterFeeBps,
  scenario,
  disputePayeeSharePct,
  tokenSymbol,
  onChangeScenario,
  onChangeDisputeShare,
}: FundFlowDiagramProps) {
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const effectiveProtocolBps = Math.min(1000, Math.max(0, protocolFeeBps));
  const effectiveArbiterBps =
    templateId === 'dispute-safe' ? Math.min(500, Math.max(0, arbiterFeeBps)) : 0;

  let payeeReceives = 0;
  let payerRefund = 0;
  let protocolFee = 0;
  let arbiterFee = 0;
  let summaryLine = '';
  let arrowChipText = '';

  if (scenario === 'happy') {
    protocolFee = (safeAmount * effectiveProtocolBps) / 10000;
    payeeReceives = safeAmount - protocolFee;
    arrowChipText = `-${(effectiveProtocolBps / 100).toFixed(2)}% fee`;
    summaryLine = `Payee receives ${fmt(payeeReceives)} ${tokenSymbol} (${(effectiveProtocolBps / 100).toFixed(2)}% protocol fee · ${fmt(protocolFee)} ${tokenSymbol})`;
  } else if (scenario === 'dispute') {
    arbiterFee = (safeAmount * effectiveArbiterBps) / 10000;
    const distributable = safeAmount - arbiterFee;
    const grossPayee = (distributable * disputePayeeSharePct) / 100;
    payerRefund = distributable - grossPayee;
    protocolFee = (grossPayee * effectiveProtocolBps) / 10000;
    payeeReceives = grossPayee - protocolFee;
    arrowChipText =
      effectiveArbiterBps > 0
        ? `-${(effectiveArbiterBps / 100).toFixed(2)}% arb · ${disputePayeeSharePct}/${100 - disputePayeeSharePct}`
        : `Split ${disputePayeeSharePct}/${100 - disputePayeeSharePct}`;
    summaryLine = `Payee receives ${fmt(payeeReceives)} ${tokenSymbol}, Payer refunded ${fmt(payerRefund)} ${tokenSymbol}${
      arbiterFee > 0 ? `, Arbiter fee ${fmt(arbiterFee)} ${tokenSymbol}` : ''
    }`;
  } else {
    if (templateId === 'timeout-autorelease') {
      protocolFee = (safeAmount * effectiveProtocolBps) / 10000;
      payeeReceives = safeAmount - protocolFee;
      arrowChipText = `Auto -${(effectiveProtocolBps / 100).toFixed(2)}%`;
      summaryLine = `Timeout auto-release: Payee receives ${fmt(payeeReceives)} ${tokenSymbol} (${(effectiveProtocolBps / 100).toFixed(2)}% protocol fee)`;
    } else {
      payerRefund = safeAmount;
      arrowChipText = `0% fee refund`;
      summaryLine = `Deadline elapsed: Payer refunds ${fmt(payerRefund)} ${tokenSymbol} (0% protocol fee)`;
    }
  }

  const isPayerRefundOnly = scenario === 'timeout' && templateId !== 'timeout-autorelease';

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-6 space-y-6">
      {/* Header + Segmented Scenario Simulator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
            Fund Flow Preview
          </h2>
          <p className="text-[13px] text-[#A1A1AA] mt-0.5">
            Live deterministic payout simulation on LitVM
          </p>
        </div>

        {/* 3 Segmented Scenario Buttons */}
        <div
          role="tablist"
          aria-label="Escrow simulation scenarios"
          className="inline-flex items-center p-1 rounded-lg bg-[#0A0A0B] border border-white/[0.08] self-start sm:self-auto"
        >
          {(
            [
              { id: 'happy', label: 'Happy path' },
              { id: 'dispute', label: 'Dispute path' },
              { id: 'timeout', label: 'Timeout path' },
            ] as const
          ).map((item) => {
            const active = scenario === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeScenario(item.id)}
                className={`px-3 min-h-[34px] text-xs font-medium rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#1C1C1F] text-[#F5F5F7] border border-white/[0.12]'
                    : 'text-[#A1A1AA] hover:text-[#F5F5F7] border border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal Flow Diagram: Payer -> Escrow Contract -> Payee with fee chip on arrow */}
      <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] p-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${scenario}-${templateId}`}
            initial={{ opacity: 0.7, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0.7, y: -3 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 md:grid-cols-[1fr_auto_1.15fr_auto_1fr] items-center gap-3"
          >
            {/* Node 1: Payer */}
            <div className="rounded-lg border border-white/[0.08] bg-[#141416] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#A1A1AA]">Payer</span>
                {payerRefund > 0 && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#F59E0B]">
                    <RotateCcw className="w-3 h-3" />+{fmt(payerRefund)}
                  </span>
                )}
              </div>
              <div className="font-mono text-[13px] text-[#F5F5F7] truncate" title={payer}>
                {payer ? truncateAddress(payer) : '0xPayer…'}
              </div>
              <div className="pt-2 border-t border-white/[0.08] flex items-baseline justify-between text-xs">
                <span className="text-[#71717A]">Locks</span>
                <span className="font-mono tabular-nums font-semibold text-[#F5F5F7]">
                  {fmt(safeAmount)} {tokenSymbol}
                </span>
              </div>
            </div>

            {/* Arrow 1: fund() */}
            <div className="flex md:flex-col items-center justify-center gap-1.5 py-1">
              <span className="px-2 py-0.5 rounded-full bg-[#1C1C1F] border border-white/[0.08] font-mono text-[11px] text-[#A1A1AA] whitespace-nowrap">
                fund()
              </span>
              <div className="hidden md:flex items-center">
                <div className="w-8 h-[1px] bg-white/[0.16]" />
                <ArrowRight className="w-3.5 h-3.5 text-[#C6F432] -ml-1" />
              </div>
              <ArrowRight className="w-4 h-4 text-[#C6F432] rotate-90 md:hidden" />
            </div>

            {/* Node 2: Escrow Contract */}
            <div className="rounded-lg border border-[#C6F432]/30 bg-[#141416] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#C6F432]">Escrow Contract</span>
                <ShieldCheck className="w-4 h-4 text-[#C6F432] shrink-0" />
              </div>
              <div className="font-mono text-[12px] text-[#A1A1AA]">
                {scenario === 'happy'
                  ? 'release(milestone)'
                  : scenario === 'dispute'
                    ? 'dispute() → resolve()'
                    : templateId === 'timeout-autorelease'
                      ? 'autoRelease()'
                      : 'refund()'}
              </div>
              <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-[#71717A]">Vault</span>
                <span className="text-[#F5F5F7]">
                  {fmt(safeAmount)} {tokenSymbol}
                </span>
              </div>
            </div>

            {/* Arrow 2 with Fee Chip directly on the arrow */}
            <div className="flex md:flex-col items-center justify-center gap-1.5 py-1">
              <span
                className={`px-2 py-0.5 rounded-full border font-mono text-[11px] whitespace-nowrap ${
                  scenario === 'dispute'
                    ? 'bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#F59E0B]'
                    : isPayerRefundOnly
                      ? 'bg-[#1C1C1F] border-white/[0.12] text-[#A1A1AA]'
                      : 'bg-[#C6F432]/10 border-[#C6F432]/30 text-[#C6F432]'
                }`}
              >
                {arrowChipText}
              </span>
              <div className="hidden md:flex items-center">
                <div className="w-10 h-[1px] bg-white/[0.16]" />
                {scenario === 'dispute' ? (
                  <Scale className="w-3.5 h-3.5 text-[#F59E0B] ml-1" />
                ) : scenario === 'timeout' ? (
                  <Timer className="w-3.5 h-3.5 text-[#F59E0B] ml-1" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5 text-[#22C55E] -ml-1" />
                )}
              </div>
              <ArrowRight
                className={`w-4 h-4 rotate-90 md:hidden ${
                  scenario === 'happy' ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                }`}
              />
            </div>

            {/* Node 3: Payee (or Refund state) */}
            <div
              className={`rounded-lg border p-4 space-y-2 ${
                payeeReceives > 0
                  ? 'border-[#22C55E]/30 bg-[#141416]'
                  : 'border-white/[0.08] bg-[#141416]/70'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#A1A1AA]">Payee</span>
                {isPayerRefundOnly && (
                  <span className="font-mono text-[11px] text-[#71717A]">Refunded</span>
                )}
              </div>
              <div className="font-mono text-[13px] text-[#F5F5F7] truncate" title={payee}>
                {payee ? truncateAddress(payee) : '0xPayee…'}
              </div>
              <div className="pt-2 border-t border-white/[0.08] flex items-baseline justify-between text-xs">
                <span className="text-[#71717A]">Receives</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    payeeReceives > 0 ? 'text-[#22C55E]' : 'text-[#71717A]'
                  }`}
                >
                  {fmt(payeeReceives)} {tokenSymbol}
                </span>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Secondary Deductions Row (Protocol / Arbiter / Refund breakdown) */}
        <div className="mt-4 pt-4 border-t border-white/[0.08] grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
          <div className="flex items-center justify-between sm:block">
            <span className="text-[#71717A]">Protocol fee</span>
            <div className="text-[#F5F5F7] sm:mt-0.5">
              {fmt(protocolFee)} {tokenSymbol}
            </div>
          </div>
          <div className="flex items-center justify-between sm:block">
            <span className="text-[#71717A]">
              Arbiter{arbiter ? ` (${truncateAddress(arbiter, 4, 3)})` : ''}
            </span>
            <div className={arbiterFee > 0 ? 'text-[#F59E0B] sm:mt-0.5' : 'text-[#71717A] sm:mt-0.5'}>
              {fmt(arbiterFee)} {tokenSymbol}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:block">
            <span className="text-[#71717A]">Payer refund</span>
            <div className={payerRefund > 0 ? 'text-[#C6F432] sm:mt-0.5' : 'text-[#71717A] sm:mt-0.5'}>
              {fmt(payerRefund)} {tokenSymbol}
            </div>
          </div>
        </div>
      </div>

      {/* Dispute Split Slider when Dispute Path is active */}
      {scenario === 'dispute' && (
        <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#A1A1AA]">Simulated arbiter resolution split</span>
            <span className="font-mono tabular-nums text-[#F5F5F7]">
              {disputePayeeSharePct}% Payee / {100 - disputePayeeSharePct}% Payer
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            aria-label="Simulated arbiter payee split percentage"
            value={disputePayeeSharePct}
            onChange={(e) => onChangeDisputeShare(Number(e.target.value))}
            className="w-full accent-[#C6F432] cursor-pointer"
          />
        </div>
      )}

      {/* Summary Line */}
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#1C1C1F] border border-white/[0.08] text-[13px] text-[#F5F5F7]">
        <span
          aria-hidden="true"
          className={`w-2 h-2 rounded-full shrink-0 ${
            scenario === 'happy'
              ? 'bg-[#22C55E]'
              : scenario === 'dispute'
                ? 'bg-[#F59E0B]'
                : 'bg-[#C6F432]'
          }`}
        />
        <span className="font-mono text-xs sm:text-[13px]">{summaryLine}</span>
      </div>
    </div>
  );
}
