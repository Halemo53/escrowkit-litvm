'use client';

import { useMemo, useState } from 'react';
import { ethers } from 'ethers';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Plus,
  Receipt,
  Rocket,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  ESCROW_TEMPLATES,
  generateEthersSnippet,
  getTemplateMeta,
  type EscrowConfigDraft,
  type EscrowTemplateId,
} from '@/lib/contracts/templates';
import { type StoredEscrow, ZERO_ADDRESS } from '@/lib/litvm';
import { CopyableAddress } from './CopyableAddress';
import { EscrowSlideOver } from './EscrowSlideOver';
import { FundFlowDiagram, type SimulationScenario } from './FundFlowDiagram';
import { MilestoneBuilder } from './MilestoneBuilder';
import { StatusBadge } from './StatusBadge';
import { useToast } from './ToastContext';

interface DashboardViewProps {
  draft: EscrowConfigDraft;
  onChangeDraft: (next: EscrowConfigDraft) => void;
  connectedAddress: string | null;
  escrows: StoredEscrow[];
  onOpenDeploy: () => void;
  onManageEscrow: (escrowId: string) => void;
  onOpenReceipt?: (escrow: StoredEscrow) => void;
}

const SAMPLE_PAYER = '0x4E8a2F19cD7301b95A2e48c7B31D9E60F12a8C44';
const SAMPLE_PAYEE = '0x91bC03e7F54a28D106eB73c9A408f5E21d6C3B79';
const SAMPLE_ARBITER = '0x2F0d98A1eC457B3289dE01a4C67b3E58a9D12F06';

export function DashboardView({
  draft,
  onChangeDraft,
  connectedAddress,
  escrows,
  onOpenDeploy,
  onManageEscrow,
  onOpenReceipt,
}: DashboardViewProps) {
  const { pushToast } = useToast();
  const [scenario, setScenario] = useState<SimulationScenario>('happy');
  const [disputePayeeShare, setDisputePayeeShare] = useState<number>(60);
  const [copiedSdk, setCopiedSdk] = useState(false);
  const [slideOverEscrow, setSlideOverEscrow] = useState<StoredEscrow | null>(null);
  const [mountNowMs] = useState<number>(() => Date.now());

  const templateMeta = getTemplateMeta(draft.templateId);
  const numericAmount = parseFloat(draft.amount) || 0;
  const isNative = !draft.tokenAddress.trim() || draft.tokenAddress.trim() === ZERO_ADDRESS;
  const tokenSymbol = isNative ? 'zkLTC' : 'ERC20';
  const sdkSnippet = generateEthersSnippet(draft);

  // Dashboard Top KPI Metrics
  const metrics = useMemo(() => {
    const totalCount = escrows.length;
    const liveCount = escrows.filter((e) => !e.isDemo).length;
    const tvl = escrows.reduce((sum, e) => {
      if (e.state === 'Funded' || e.state === 'Disputed') {
        const total = parseFloat(e.totalAmount) || 0;
        const released = parseFloat(e.releasedAmount) || 0;
        return sum + Math.max(0, total - released);
      }
      return sum;
    }, 0);
    const activeDisputes = escrows.filter((e) => e.state === 'Disputed').length;
    return { totalCount, liveCount, tvl, activeDisputes };
  }, [escrows]);

  // Inline Form Validation
  const validation = useMemo(() => {
    const payerTrim = draft.payer.trim();
    const payeeTrim = draft.payee.trim();
    const arbiterTrim = draft.arbiter.trim();
    const tokenTrim = draft.tokenAddress.trim();

    const payerValid = payerTrim.length > 0 && ethers.isAddress(payerTrim);
    const payeeValid = payeeTrim.length > 0 && ethers.isAddress(payeeTrim);
    const distinctParties =
      !payerValid || !payeeValid || payerTrim.toLowerCase() !== payeeTrim.toLowerCase();

    const arbiterError = templateMeta.requiresArbiter
      ? !arbiterTrim || !ethers.isAddress(arbiterTrim)
        ? 'Valid neutral arbiter address required'
        : arbiterTrim.toLowerCase() === payerTrim.toLowerCase() ||
            arbiterTrim.toLowerCase() === payeeTrim.toLowerCase()
          ? 'Arbiter must differ from payer and payee'
          : null
      : arbiterTrim && !ethers.isAddress(arbiterTrim)
        ? 'Invalid optional arbiter address'
        : null;

    const tokenError =
      tokenTrim && !ethers.isAddress(tokenTrim) ? 'Enter a valid ERC-20 address or leave blank' : null;
    const amountError = !Number.isFinite(numericAmount) || numericAmount <= 0 ? 'Amount must be > 0' : null;
    const deadlineMs = new Date(draft.deadlineIso).getTime();
    const deadlineError =
      !Number.isFinite(deadlineMs) || deadlineMs <= mountNowMs + 60_000
        ? 'Choose a future deadline'
        : null;
    const milestoneSum = draft.milestones.reduce((acc, m) => acc + (Number(m.percentage) || 0), 0);
    const milestoneError =
      Math.abs(milestoneSum - 100) > 0.01 ? `Milestones must total 100% (currently ${milestoneSum}%)` : null;

    return {
      payerError: !payerTrim ? 'Payer address required' : !payerValid ? 'Invalid 0x address' : null,
      payeeError: !payeeTrim
        ? 'Payee address required'
        : !payeeValid
          ? 'Invalid 0x address'
          : !distinctParties
            ? 'Payee must differ from payer'
            : null,
      arbiterError,
      tokenError,
      amountError,
      deadlineError,
      milestoneSum,
      milestoneError,
      hasErrors: Boolean(
        !payerValid ||
          !payeeValid ||
          !distinctParties ||
          arbiterError ||
          tokenError ||
          amountError ||
          deadlineError ||
          milestoneError
      ),
    };
  }, [draft, mountNowMs, numericAmount, templateMeta.requiresArbiter]);

  const handleTemplateSelect = (templateId: EscrowTemplateId) => {
    const nextMeta = getTemplateMeta(templateId);
    onChangeDraft({
      ...draft,
      templateId,
      arbiterFeeBps: nextMeta.requiresArbiter
        ? draft.arbiterFeeBps > 0
          ? Math.min(draft.arbiterFeeBps, 500)
          : nextMeta.defaultArbiterFeeBps
        : 0,
    });
  };

  const handleAddMilestone = () => {
    if (draft.milestones.length >= 10) return;
    const count = draft.milestones.length + 1;
    const even = Math.floor(100 / count);
    const updated = Array.from({ length: count }, (_, idx) => ({
      percentage: idx === count - 1 ? 100 - even * (count - 1) : even,
      condition: draft.milestones[idx]?.condition || `Milestone ${idx + 1} deliverable sign-off`,
    }));
    onChangeDraft({ ...draft, milestones: updated });
  };

  const handleRemoveMilestone = (index: number) => {
    if (draft.milestones.length <= 1) return;
    const remaining = draft.milestones.filter((_, i) => i !== index);
    const sum = remaining.reduce((acc, m) => acc + m.percentage, 0);
    if (sum !== 100 && remaining.length > 0) {
      remaining[remaining.length - 1] = {
        ...remaining[remaining.length - 1],
        percentage: Math.max(1, remaining[remaining.length - 1].percentage + (100 - sum)),
      };
    }
    onChangeDraft({ ...draft, milestones: remaining });
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(sdkSnippet);
      setCopiedSdk(true);
      pushToast({
        variant: 'success',
        title: 'SDK snippet copied',
        description: 'ethers.js v6 deployment code copied to clipboard.',
        durationMs: 2200,
      });
      window.setTimeout(() => setCopiedSdk(false), 1600);
    } catch {
      pushToast({
        variant: 'error',
        title: 'Copy failed',
      });
    }
  };

  const fillSampleAddresses = () => {
    onChangeDraft({
      ...draft,
      payer: connectedAddress || SAMPLE_PAYER,
      payee: SAMPLE_PAYEE,
      arbiter: templateMeta.supportsArbiter ? SAMPLE_ARBITER : '',
      feeRecipient: connectedAddress || SAMPLE_PAYER,
    });
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
            Developer Dashboard
          </h1>
          <p className="text-[15px] text-[#A1A1AA]">
            Configure contract parameters, simulate settlement paths, and deploy directly to LitVM.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fillSampleAddresses}
            className="px-3.5 min-h-[40px] text-[13px] font-medium text-[#F5F5F7] bg-[#141416] hover:bg-[#1C1C1F] border border-white/[0.08] hover:border-white/[0.16] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            Fill Test Addresses
          </button>
          <button
            type="button"
            onClick={() => {
              if (validation.milestoneError) {
                pushToast({
                  variant: 'error',
                  title: 'Invalid milestone split',
                  description: validation.milestoneError,
                });
                return;
              }
              onOpenDeploy();
            }}
            className={`inline-flex items-center gap-2 px-4 min-h-[40px] text-[13px] font-semibold rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer ${
              validation.milestoneError
                ? 'bg-[#C6F432]/40 text-[#0A0A0B]/70'
                : 'text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] active:scale-[0.99]'
            }`}
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy to LitVM
          </button>
        </div>
      </div>

      {/* Top Row: Three Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {/* Stat 1: Total Escrows */}
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 flex items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#A1A1AA]">Total Escrows</div>
            <div className="text-3xl font-semibold tracking-[-0.02em] font-mono tabular-nums text-[#F5F5F7]">
              {metrics.totalCount}
            </div>
            <div className="inline-flex items-center gap-1 text-xs text-[#22C55E]">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{metrics.liveCount} live on-chain</span>
            </div>
          </div>
          <svg width="72" height="32" viewBox="0 0 72 32" aria-hidden="true" className="shrink-0">
            <polyline
              fill="none"
              stroke="#C6F432"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points="2,26 16,22 28,24 42,14 56,16 70,6"
            />
          </svg>
        </div>

        {/* Stat 2: Total Value Locked */}
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 flex items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#A1A1AA]">Total Value Locked</div>
            <div className="text-3xl font-semibold tracking-[-0.02em] font-mono tabular-nums text-[#F5F5F7]">
              {metrics.tvl.toFixed(2)}
              <span className="text-sm font-normal text-[#A1A1AA] ml-1.5">zkLTC</span>
            </div>
            <div className="inline-flex items-center gap-1 text-xs text-[#A1A1AA]">
              <ArrowUpRight className="w-3.5 h-3.5 text-[#C6F432]" />
              <span>Active escrow vaults</span>
            </div>
          </div>
          <svg width="72" height="32" viewBox="0 0 72 32" aria-hidden="true" className="shrink-0">
            <polyline
              fill="none"
              stroke="#22C55E"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points="2,24 14,18 28,20 44,12 58,9 70,5"
            />
          </svg>
        </div>

        {/* Stat 3: Active Disputes */}
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 flex items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#A1A1AA]">Active Disputes</div>
            <div className="text-3xl font-semibold tracking-[-0.02em] font-mono tabular-nums text-[#F5F5F7]">
              {metrics.activeDisputes}
            </div>
            <div
              className={`inline-flex items-center gap-1 text-xs ${
                metrics.activeDisputes > 0 ? 'text-[#EF4444]' : 'text-[#22C55E]'
              }`}
            >
              <span>
                {metrics.activeDisputes > 0 ? 'Requires arbiter action' : 'All contracts nominal'}
              </span>
            </div>
          </div>
          <svg width="72" height="32" viewBox="0 0 72 32" aria-hidden="true" className="shrink-0">
            <polyline
              fill="none"
              stroke={metrics.activeDisputes > 0 ? '#EF4444' : '#71717A'}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={
                metrics.activeDisputes > 0
                  ? '2,26 18,24 34,26 50,16 70,10'
                  : '2,22 18,22 36,22 54,22 70,22'
              }
            />
          </svg>
        </div>
      </div>

      {/* Interactive Milestone Builder */}
      <MilestoneBuilder draft={draft} onChangeDraft={onChangeDraft} />

      {/* Main Two-Column Area: Left Config Form | Right Fund Flow + SDK Snippet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Escrow Configuration Form */}
        <section className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#141416] p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
                Escrow Configuration
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5 font-mono">{templateMeta.contractName}</p>
            </div>
            {validation.hasErrors ? (
              <span className="inline-flex items-center gap-1 text-xs text-[#F59E0B]">
                <AlertCircle className="w-3.5 h-3.5" />
                Check fields
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-[#22C55E]">
                <Check className="w-3.5 h-3.5" />
                Valid
              </span>
            )}
          </div>

          {/* Template Selector */}
          <div>
            <label htmlFor="dash-template" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Template
            </label>
            <select
              id="dash-template"
              value={draft.templateId}
              onChange={(e) => handleTemplateSelect(e.target.value as EscrowTemplateId)}
              className="w-full px-3 py-2.5 bg-[#0A0A0B] border border-white/[0.08] hover:border-white/[0.16] rounded-md text-[13px] text-[#F5F5F7] transition-colors"
            >
              {ESCROW_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </div>

          {/* Payer */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="payer-input" className="text-xs font-medium text-[#A1A1AA]">
                Payer Address
              </label>
              {connectedAddress && (
                <button
                  type="button"
                  onClick={() => onChangeDraft({ ...draft, payer: connectedAddress })}
                  className="text-xs text-[#C6F432] hover:underline cursor-pointer"
                >
                  Use wallet
                </button>
              )}
            </div>
            <input
              id="payer-input"
              type="text"
              value={draft.payer}
              onChange={(e) => onChangeDraft({ ...draft, payer: e.target.value })}
              placeholder="0x..."
              aria-invalid={Boolean(validation.payerError)}
              className={`w-full px-3 py-2 bg-[#0A0A0B] border rounded-md font-mono text-[13px] text-[#F5F5F7] placeholder:text-[#71717A] transition-colors ${
                validation.payerError
                  ? 'border-[#EF4444]/60'
                  : 'border-white/[0.08] hover:border-white/[0.16]'
              }`}
            />
            {validation.payerError && (
              <p className="mt-1 text-xs text-[#EF4444]">{validation.payerError}</p>
            )}
          </div>

          {/* Payee */}
          <div>
            <label htmlFor="payee-input" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Payee Address
            </label>
            <input
              id="payee-input"
              type="text"
              value={draft.payee}
              onChange={(e) => onChangeDraft({ ...draft, payee: e.target.value })}
              placeholder="0x..."
              aria-invalid={Boolean(validation.payeeError)}
              className={`w-full px-3 py-2 bg-[#0A0A0B] border rounded-md font-mono text-[13px] text-[#F5F5F7] placeholder:text-[#71717A] transition-colors ${
                validation.payeeError
                  ? 'border-[#EF4444]/60'
                  : 'border-white/[0.08] hover:border-white/[0.16]'
              }`}
            />
            {validation.payeeError && (
              <p className="mt-1 text-xs text-[#EF4444]">{validation.payeeError}</p>
            )}
          </div>

          {/* Arbiter */}
          {templateMeta.supportsArbiter && (
            <div>
              <label htmlFor="arbiter-input" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Arbiter Address {templateMeta.requiresArbiter ? '(Required)' : '(Optional)'}
              </label>
              <input
                id="arbiter-input"
                type="text"
                value={draft.arbiter}
                onChange={(e) => onChangeDraft({ ...draft, arbiter: e.target.value })}
                placeholder={templateMeta.requiresArbiter ? '0x...' : '0x0000... (optional)'}
                aria-invalid={Boolean(validation.arbiterError)}
                className={`w-full px-3 py-2 bg-[#0A0A0B] border rounded-md font-mono text-[13px] text-[#F5F5F7] placeholder:text-[#71717A] transition-colors ${
                  validation.arbiterError
                    ? 'border-[#EF4444]/60'
                    : 'border-white/[0.08] hover:border-white/[0.16]'
                }`}
              />
              {validation.arbiterError && (
                <p className="mt-1 text-xs text-[#EF4444]">{validation.arbiterError}</p>
              )}
            </div>
          )}

          {/* Amount & Deadline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="amount-input" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Amount ({tokenSymbol})
              </label>
              <input
                id="amount-input"
                type="number"
                min="0"
                step="0.01"
                value={draft.amount}
                onChange={(e) => onChangeDraft({ ...draft, amount: e.target.value })}
                aria-invalid={Boolean(validation.amountError)}
                className={`w-full px-3 py-2 bg-[#0A0A0B] border rounded-md font-mono tabular-nums text-[13px] text-[#F5F5F7] ${
                  validation.amountError ? 'border-[#EF4444]/60' : 'border-white/[0.08]'
                }`}
              />
              {validation.amountError && (
                <p className="mt-1 text-xs text-[#EF4444]">{validation.amountError}</p>
              )}
            </div>

            <div>
              <label htmlFor="deadline-input" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                {templateMeta.supportsAutoRelease ? 'Auto-Release' : 'Refund Deadline'}
              </label>
              <input
                id="deadline-input"
                type="datetime-local"
                value={draft.deadlineIso}
                onChange={(e) => onChangeDraft({ ...draft, deadlineIso: e.target.value })}
                aria-invalid={Boolean(validation.deadlineError)}
                className={`w-full px-3 py-2 bg-[#0A0A0B] border rounded-md font-mono tabular-nums text-[13px] text-[#F5F5F7] ${
                  validation.deadlineError ? 'border-[#EF4444]/60' : 'border-white/[0.08]'
                }`}
              />
              {validation.deadlineError && (
                <p className="mt-1 text-xs text-[#EF4444]">{validation.deadlineError}</p>
              )}
            </div>
          </div>

          {/* Token Address (optional) */}
          <div>
            <label htmlFor="token-input" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              ERC-20 Token Address (blank = native zkLTC)
            </label>
            <input
              id="token-input"
              type="text"
              value={draft.tokenAddress}
              onChange={(e) => onChangeDraft({ ...draft, tokenAddress: e.target.value })}
              placeholder="Native zkLTC"
              className={`w-full px-3 py-2 bg-[#0A0A0B] border rounded-md font-mono text-[13px] text-[#F5F5F7] placeholder:text-[#71717A] ${
                validation.tokenError ? 'border-[#EF4444]/60' : 'border-white/[0.08]'
              }`}
            />
            {validation.tokenError && (
              <p className="mt-1 text-xs text-[#EF4444]">{validation.tokenError}</p>
            )}
          </div>

          {/* Fee Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#A1A1AA]">Protocol Fee</span>
                <span className="font-mono tabular-nums text-[#F5F5F7]">
                  {(draft.protocolFeeBps / 100).toFixed(2)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1000}
                step={25}
                aria-label="Protocol fee basis points"
                value={draft.protocolFeeBps}
                onChange={(e) => onChangeDraft({ ...draft, protocolFeeBps: Number(e.target.value) })}
                className="w-full accent-[#C6F432] cursor-pointer"
              />
            </div>

            {templateMeta.requiresArbiter && (
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-[#A1A1AA]">Arbiter Fee</span>
                  <span className="font-mono tabular-nums text-[#F5F5F7]">
                    {(draft.arbiterFeeBps / 100).toFixed(2)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={500}
                  step={25}
                  aria-label="Arbiter fee basis points"
                  value={draft.arbiterFeeBps}
                  onChange={(e) => onChangeDraft({ ...draft, arbiterFeeBps: Number(e.target.value) })}
                  className="w-full accent-[#C6F432] cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Milestones */}
          <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-medium text-[#A1A1AA]">
                Milestones{' '}
                <span
                  className={`font-mono tabular-nums ml-1 ${
                    validation.milestoneError ? 'text-[#EF4444]' : 'text-[#22C55E]'
                  }`}
                >
                  ({validation.milestoneSum}%)
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddMilestone}
                disabled={draft.milestones.length >= 10}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#C6F432] hover:underline disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Tranche
              </button>
            </div>

            <div className="space-y-2">
              {draft.milestones.map((m, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <div className="w-20 shrink-0 relative">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      aria-label={`Milestone ${idx + 1} percentage`}
                      value={m.percentage}
                      onChange={(e) => {
                        const updated = draft.milestones.map((item, i) =>
                          i === idx ? { ...item, percentage: Number(e.target.value) || 0 } : item
                        );
                        onChangeDraft({ ...draft, milestones: updated });
                      }}
                      className="w-full pl-2.5 pr-6 py-1.5 bg-[#0A0A0B] border border-white/[0.08] rounded text-[13px] font-mono tabular-nums text-[#F5F5F7]"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-[#71717A]">
                      %
                    </span>
                  </div>
                  <input
                    type="text"
                    aria-label={`Milestone ${idx + 1} condition`}
                    value={m.condition}
                    onChange={(e) => {
                      const updated = draft.milestones.map((item, i) =>
                        i === idx ? { ...item, condition: e.target.value } : item
                      );
                      onChangeDraft({ ...draft, milestones: updated });
                    }}
                    placeholder="Release condition"
                    className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#0A0A0B] border border-white/[0.08] rounded text-[13px] text-[#F5F5F7] placeholder:text-[#71717A]"
                  />
                  {draft.milestones.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMilestone(idx)}
                      aria-label={`Remove milestone ${idx + 1}`}
                      className="p-1.5 text-[#71717A] hover:text-[#EF4444] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {validation.milestoneError && (
              <p className="text-xs text-[#EF4444]">{validation.milestoneError}</p>
            )}
          </div>
        </section>

        {/* Right: Live Fund Flow Preview + SDK Snippet */}
        <div className="lg:col-span-7 space-y-6">
          <FundFlowDiagram
            templateId={draft.templateId}
            payer={draft.payer}
            payee={draft.payee}
            arbiter={draft.arbiter}
            amount={numericAmount}
            protocolFeeBps={draft.protocolFeeBps}
            arbiterFeeBps={draft.arbiterFeeBps}
            scenario={scenario}
            disputePayeeSharePct={disputePayeeShare}
            tokenSymbol={tokenSymbol}
            onChangeScenario={setScenario}
            onChangeDisputeShare={setDisputePayeeShare}
          />

          {/* Live ethers.js v6 SDK Snippet */}
          <div className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-[#A1A1AA]" />
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#F5F5F7]">
                  ethers.js v6 SDK Snippet
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void handleCopySnippet()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] hover:border-white/[0.16] rounded-md transition-colors cursor-pointer"
              >
                {copiedSdk ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <div className="bg-[#0A0A0B] p-4 overflow-x-auto">
              <pre className="font-mono text-[13px] leading-[1.6] text-[#E4E4E7]">
                <code>{sdkSnippet}</code>
              </pre>
            </div>
          </div>
        </div>
      </div>

      {/* Deployed Escrows Table with Sticky Header & Slide-Over View */}
      <section className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
              Deployed Escrows
            </h2>
            <p className="text-[13px] text-[#A1A1AA] mt-0.5">
              Seeded Demo Data alongside your live LitVM LiteForge contracts.
            </p>
          </div>
          <span className="font-mono text-xs text-[#71717A] tabular-nums">
            {escrows.length} total
          </span>
        </div>

        <div className="overflow-x-auto max-h-[380px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#141416] border-b border-white/[0.08] text-xs font-medium text-[#71717A]">
              <tr>
                <th className="py-3 px-6">Escrow</th>
                <th className="py-3 px-4">Template</th>
                <th className="py-3 px-4">Contract</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[13px]">
              {escrows.map((escrow) => (
                <tr
                  key={escrow.id}
                  className="even:bg-white/[0.015] hover:bg-[#1C1C1F] transition-colors duration-150"
                >
                  <td className="py-3.5 px-6">
                    <div className="font-medium text-[#F5F5F7]">{escrow.label}</div>
                    <div className="text-xs text-[#71717A] font-mono mt-0.5">
                      {escrow.isDemo ? 'Demo Data' : 'On-Chain · LitVM'}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-[#A1A1AA] whitespace-nowrap">
                    {getTemplateMeta(escrow.templateId).name}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <CopyableAddress value={escrow.address} showExplorer={!escrow.isDemo} />
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <div className="text-[#F5F5F7]">{escrow.totalAmount} zkLTC</div>
                    <div className="text-xs text-[#71717A]">{escrow.releasedAmount} released</div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusBadge escrow={escrow} />
                  </td>
                  <td className="py-3.5 px-6 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {onOpenReceipt && (
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(escrow)}
                          aria-label={`View receipt for ${escrow.label}`}
                          className="p-1.5 text-[#A1A1AA] hover:text-[#C6F432] bg-[#1C1C1F] hover:bg-white/[0.12] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSlideOverEscrow(escrow)}
                        className="px-3 py-1.5 text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.12] border border-white/[0.08] hover:border-white/[0.16] rounded-md transition-colors cursor-pointer"
                      >
                        View
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Slide-Over Detail Panel */}
      <EscrowSlideOver
        escrow={slideOverEscrow}
        onClose={() => setSlideOverEscrow(null)}
        onOpenInMyEscrows={onManageEscrow}
        onViewReceipt={onOpenReceipt}
      />
    </div>
  );
}
