'use client';

import { Fragment, useState } from 'react';
import { ethers } from 'ethers';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ExternalLink,
  Plus,
  Receipt,
  RefreshCw,
  Rocket,
  Trash2,
} from 'lucide-react';
import {
  ESCROW_TEMPLATES,
  getTemplateMeta,
  type EscrowTemplateId,
} from '@/lib/contracts/templates';
import {
  executeEscrowAction,
  explorerAddressUrl,
  explorerTxUrl,
  formatReadableError,
  readEscrowOnChain,
  type StoredEscrow,
  ZERO_ADDRESS,
} from '@/lib/litvm';
import { CopyableAddress } from './CopyableAddress';
import { EscrowReceiptModal } from './EscrowReceiptModal';
import { getDisplayStatus, StatusBadge, type DisplayEscrowStatus } from './StatusBadge';
import { useToast } from './ToastContext';

interface MyEscrowsViewProps {
  escrows: StoredEscrow[];
  selectedEscrowId: string | null;
  onSelectEscrow: (id: string) => void;
  onUpdateEscrow: (updated: StoredEscrow) => void;
  onAddEscrow: (escrow: StoredEscrow) => void;
  onRemoveEscrow: (id: string) => void;
  onOpenDeploy: () => void;
  onBrowseTemplates: () => void;
  connectedAddress: string | null;
}

type FilterTab = 'All' | DisplayEscrowStatus;

const FILTER_TABS: FilterTab[] = [
  'All',
  'Funded',
  'In Progress',
  'Released',
  'Refunded',
  'Disputed',
];

function ActionButtonWithTooltip({
  label,
  disabled,
  disabledReason,
  variant = 'secondary',
  onClick,
}: {
  label: string;
  disabled: boolean;
  disabledReason?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  onClick: () => void;
}) {
  const base =
    variant === 'primary'
      ? 'bg-[#C6F432] text-[#0A0A0B] font-semibold hover:bg-[#d4fa55]'
      : variant === 'danger'
        ? 'bg-[#EF4444]/12 text-[#EF4444] border border-[#EF4444]/30 hover:bg-[#EF4444]/20 font-medium'
        : 'bg-[#1C1C1F] text-[#F5F5F7] border border-white/[0.08] hover:border-white/[0.16] hover:bg-white/[0.1] font-medium';

  return (
    <div className="relative group inline-flex">
      <button
        type="button"
        disabled={disabled}
        title={disabled ? disabledReason : label}
        onClick={onClick}
        className={`px-3 min-h-[36px] text-xs rounded-md transition-all duration-150 whitespace-nowrap ${
          disabled
            ? 'bg-[#1C1C1F]/60 text-[#71717A] border border-white/[0.06] cursor-not-allowed'
            : `${base} cursor-pointer active:scale-[0.99]`
        }`}
      >
        {label}
      </button>
      {disabled && disabledReason && (
        <span
          role="tooltip"
          className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 rounded-md bg-[#0A0A0B] border border-white/[0.16] text-[11px] text-[#F5F5F7] whitespace-nowrap shadow-xl z-20"
        >
          {disabledReason}
        </span>
      )}
    </div>
  );
}

export function MyEscrowsView({
  escrows,
  selectedEscrowId,
  onSelectEscrow,
  onUpdateEscrow,
  onAddEscrow,
  onRemoveEscrow,
  onOpenDeploy,
  onBrowseTemplates,
  connectedAddress,
}: MyEscrowsViewProps) {
  const { pushToast, updateToast } = useToast();
  const [filter, setFilter] = useState<FilterTab>('All');
  const [expandedId, setExpandedId] = useState<string | null>(selectedEscrowId);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resolveBpsMap, setResolveBpsMap] = useState<Record<string, number>>({});
  const [receiptEscrow, setReceiptEscrow] = useState<StoredEscrow | null>(null);

  // Import existing contract
  const [showImport, setShowImport] = useState(false);
  const [importAddr, setImportAddr] = useState('');
  const [importTpl, setImportTpl] = useState<EscrowTemplateId>('simple-milestone');
  const [importLabel, setImportLabel] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const filteredEscrows = escrows.filter((e) => {
    if (filter === 'All') return true;
    return getDisplayStatus(e) === filter;
  });

  const toggleRow = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
    onSelectEscrow(id);
  };

  const handleSyncOnChain = async (escrow: StoredEscrow) => {
    if (escrow.isDemo) return;
    setSyncingId(escrow.id);
    try {
      const live = await readEscrowOnChain(escrow.address, escrow.templateId);
      const updatedMilestones = live.milestoneStates.map((ms, i) => ({
        percentage: ms.bps / 100,
        condition: escrow.milestones[i]?.condition || `Milestone ${i + 1}`,
        released: ms.released,
      }));
      onUpdateEscrow({
        ...escrow,
        state: live.state,
        totalAmount: live.totalAmount,
        releasedAmount: live.releasedAmount,
        deadline: live.deadline,
        protocolFeeBps: live.protocolFeeBps,
        milestones: updatedMilestones.length > 0 ? updatedMilestones : escrow.milestones,
      });
      pushToast({
        variant: 'success',
        title: 'Synced with LitVM RPC',
        description: `State: ${live.state} · Released ${live.releasedAmount} / ${live.totalAmount} zkLTC`,
      });
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        title: 'RPC sync failed',
        description: formatReadableError(err),
      });
    } finally {
      setSyncingId(null);
    }
  };

  const handleAction = async (
    escrow: StoredEscrow,
    action: 'fund' | 'release' | 'refund' | 'dispute' | 'resolve' | 'agreeCancel' | 'autoRelease',
    params?: { milestoneIndex?: number; payeeShareBps?: number }
  ) => {
    if (escrow.isDemo) {
      const total = parseFloat(escrow.totalAmount) || 0;
      const released = parseFloat(escrow.releasedAmount) || 0;
      let next = { ...escrow };

      if (action === 'fund') {
        next.state = 'Funded';
      } else if (action === 'release') {
        const idx = params?.milestoneIndex ?? escrow.milestones.findIndex((m) => !m.released);
        if (idx >= 0 && idx < escrow.milestones.length) {
          const updatedMilestones = escrow.milestones.map((m, i) =>
            i === idx ? { ...m, released: true } : m
          );
          const tranche = (total * escrow.milestones[idx].percentage) / 100;
          const nextReleased = Math.min(total, released + tranche);
          next = {
            ...next,
            milestones: updatedMilestones,
            releasedAmount: nextReleased.toFixed(2).replace(/\.00$/, ''),
            state: nextReleased >= total - 0.0001 ? 'Completed' : 'Funded',
          };
        }
      } else if (action === 'refund') {
        next.state = 'Refunded';
      } else if (action === 'dispute') {
        next.state = 'Disputed';
      } else if (action === 'resolve' || action === 'autoRelease') {
        next.state = 'Completed';
        next.releasedAmount = escrow.totalAmount;
        next.milestones = escrow.milestones.map((m) => ({ ...m, released: true }));
      } else if (action === 'agreeCancel') {
        next.state = 'Cancelled';
      }

      onUpdateEscrow(next);
      pushToast({
        variant: 'success',
        title: `Demo simulation: ${action}()`,
        description: 'Updated local demo contract state. Deploy on-chain for live LitVM execution.',
      });
      return;
    }

    setBusyId(escrow.id);
    const toastId = pushToast({
      variant: 'pending',
      title: `Submitting ${action}()…`,
      description: 'Confirm the transaction in MetaMask.',
    });

    try {
      const { txHash } = await executeEscrowAction(escrow, action, params);
      updateToast(toastId, {
        variant: 'success',
        title: `${action}() confirmed on LitVM`,
        description: 'Refreshing contract state from Chain 4441.',
        txHash,
      });
      await handleSyncOnChain(escrow);
    } catch (err: unknown) {
      updateToast(toastId, {
        variant: 'error',
        title: `${action}() failed`,
        description: formatReadableError(err),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleImportContract = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    const cleaned = importAddr.trim();
    if (!ethers.isAddress(cleaned)) {
      setImportError('Enter a valid LitVM 0x contract address.');
      return;
    }
    setImporting(true);
    try {
      const live = await readEscrowOnChain(cleaned, importTpl);
      const imported: StoredEscrow = {
        id: `live-${Date.now()}`,
        address: cleaned,
        templateId: importTpl,
        label: importLabel.trim() || `${getTemplateMeta(importTpl).name} (Imported)`,
        payer: connectedAddress || ZERO_ADDRESS,
        payee: ZERO_ADDRESS,
        tokenAddress: ZERO_ADDRESS,
        feeRecipient: ZERO_ADDRESS,
        totalAmount: live.totalAmount,
        releasedAmount: live.releasedAmount,
        protocolFeeBps: live.protocolFeeBps,
        arbiterFeeBps: 0,
        deadline: live.deadline,
        milestones: live.milestoneStates.map((ms, i) => ({
          percentage: ms.bps / 100,
          condition: `Milestone ${i + 1}`,
          released: ms.released,
        })),
        state: live.state,
        createdAt: Date.now(),
        isDemo: false,
      };
      onAddEscrow(imported);
      setExpandedId(imported.id);
      setShowImport(false);
      setImportAddr('');
      setImportLabel('');
      pushToast({
        variant: 'success',
        title: 'Contract tracked',
        description: `Loaded ${cleaned.slice(0, 8)}…${cleaned.slice(-6)} from LitVM.`,
      });
    } catch (err: unknown) {
      setImportError(`Could not read contract on LitVM: ${formatReadableError(err)}`);
    } finally {
      setImporting(false);
    }
  };

  const getTabCount = (tab: FilterTab) =>
    tab === 'All' ? escrows.length : escrows.filter((e) => getDisplayStatus(e) === tab).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
            My Escrows
          </h1>
          <p className="text-[15px] text-[#A1A1AA]">
            Expand any contract row to inspect milestones, sync LitVM RPC state, and trigger
            on-chain actions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-[13px] font-medium text-[#F5F5F7] bg-[#141416] hover:bg-[#1C1C1F] border border-white/[0.08] hover:border-white/[0.16] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Track Address
          </button>
          <button
            type="button"
            onClick={onOpenDeploy}
            className="inline-flex items-center gap-2 px-4 min-h-[40px] text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] active:scale-[0.99] rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy Escrow
          </button>
        </div>
      </div>

      {/* Optional Track Address Panel */}
      <AnimatePresence>
        {showImport && (
          <motion.form
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleImportContract}
            className="rounded-xl border border-white/[0.08] bg-[#141416] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#F5F5F7]">
                Track Deployed LitVM Contract
              </h2>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="text-xs text-[#71717A] hover:text-[#F5F5F7] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={importAddr}
                onChange={(e) => setImportAddr(e.target.value)}
                placeholder="Contract address (0x...)"
                className="px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md font-mono text-[13px] text-[#F5F5F7] placeholder:text-[#71717A]"
              />
              <select
                value={importTpl}
                onChange={(e) => setImportTpl(e.target.value as EscrowTemplateId)}
                className="px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md text-[13px] text-[#F5F5F7]"
              >
                {ESCROW_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={importLabel}
                onChange={(e) => setImportLabel(e.target.value)}
                placeholder="Optional label"
                className="px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md text-[13px] text-[#F5F5F7] placeholder:text-[#71717A]"
              />
            </div>
            {importError && <div className="text-xs text-[#EF4444]">{importError}</div>}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={importing}
                className="px-4 min-h-[36px] text-xs font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] disabled:opacity-50 rounded-md cursor-pointer"
              >
                {importing ? 'Reading LitVM RPC…' : 'Track Contract'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter escrows by status"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {FILTER_TABS.map((tab) => {
          const active = filter === tab;
          const count = getTabCount(tab);
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab)}
              className={`inline-flex items-center gap-2 px-3.5 min-h-[38px] text-[13px] font-medium rounded-lg border transition-all duration-150 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#1C1C1F] border-white/[0.16] text-[#F5F5F7]'
                  : 'bg-[#141416] border-white/[0.08] text-[#A1A1AA] hover:text-[#F5F5F7] hover:border-white/[0.14]'
              }`}
            >
              <span>{tab}</span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  active ? 'text-[#C6F432]' : 'text-[#71717A]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filterable Table with Inline Expanding Rows or Geometric Empty State */}
      <div className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
        {filteredEscrows.length === 0 ? (
          /* Centered Geometric Empty State */
          <div className="py-16 px-6 flex flex-col items-center text-center space-y-4">
            <svg
              width="76"
              height="76"
              viewBox="0 0 76 76"
              fill="none"
              aria-hidden="true"
              className="text-[#71717A]"
            >
              <rect
                x="10"
                y="14"
                width="56"
                height="48"
                rx="8"
                stroke="currentColor"
                strokeOpacity="0.35"
                strokeWidth="1.5"
              />
              <path
                d="M22 30H54M22 40H42M22 50H34"
                stroke="currentColor"
                strokeOpacity="0.45"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <circle cx="52" cy="48" r="10" fill="#141416" stroke="#C6F432" strokeWidth="1.5" />
              <path
                d="M52 44V52M48 48H56"
                stroke="#C6F432"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
                No escrows yet
              </h2>
              <p className="text-[13px] text-[#A1A1AA] max-w-sm">
                {filter === 'All'
                  ? 'Deploy a trust-minimized zkLTC escrow template to LitVM LiteForge to manage it here.'
                  : `No contracts currently match the "${filter}" status filter.`}
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              {filter !== 'All' && (
                <button
                  type="button"
                  onClick={() => setFilter('All')}
                  className="px-3.5 min-h-[40px] text-[13px] font-medium text-[#F5F5F7] bg-[#1C1C1F] border border-white/[0.08] rounded-md cursor-pointer"
                >
                  Show All
                </button>
              )}
              <button
                type="button"
                onClick={onBrowseTemplates}
                className="px-4 min-h-[40px] text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] rounded-md transition-colors cursor-pointer"
              >
                Browse Templates
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#141416] border-b border-white/[0.08] text-xs font-medium text-[#71717A]">
                <tr>
                  <th className="py-3.5 pl-5 pr-3 w-10" aria-label="Expand" />
                  <th className="py-3.5 px-3">Escrow</th>
                  <th className="py-3.5 px-4">Contract</th>
                  <th className="py-3.5 px-4 text-right">Locked / Released</th>
                  <th className="py-3.5 px-4">Deadline</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-[13px]">
                {filteredEscrows.map((escrow) => {
                  const isExpanded = expandedId === escrow.id;
                  const isSyncing = syncingId === escrow.id;
                  const isBusy = busyId === escrow.id;
                  const nextUnreleasedIdx = escrow.milestones.findIndex((m) => !m.released);
                  const resolveBps = resolveBpsMap[escrow.id] ?? 6000;

                  // Determine disabled states & clear explanations
                  const canFund = escrow.state === 'Created' && !isBusy;
                  const fundDisabledReason =
                    escrow.state !== 'Created'
                      ? `Cannot fund while status is ${escrow.state}`
                      : 'Transaction in progress';

                  const canRelease =
                    escrow.state === 'Funded' && nextUnreleasedIdx >= 0 && !isBusy;
                  const releaseDisabledReason =
                    escrow.state === 'Created'
                      ? 'Escrow must be funded before releasing milestones'
                      : escrow.state !== 'Funded'
                        ? `Release unavailable while status is ${escrow.state}`
                        : 'All milestones are already released';

                  const canRefund = escrow.state === 'Funded' && !isBusy;
                  const refundDisabledReason =
                    escrow.state === 'Created'
                      ? 'No funds locked to refund yet'
                      : `Refund unavailable while status is ${escrow.state}`;

                  const canDispute = escrow.state === 'Funded' && !isBusy;
                  const disputeDisabledReason =
                    escrow.state === 'Disputed'
                      ? 'Dispute is already open'
                      : escrow.state !== 'Funded'
                        ? `Dispute only available on funded escrows`
                        : 'Transaction in progress';

                  return (
                    <Fragment key={escrow.id}>
                      <tr
                        onClick={() => toggleRow(escrow.id)}
                        className={`cursor-pointer transition-colors duration-150 ${
                          isExpanded ? 'bg-[#1C1C1F]/70' : 'hover:bg-[#1C1C1F]/50'
                        }`}
                      >
                        <td className="py-4 pl-5 pr-3">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? 'Collapse escrow row' : 'Expand escrow row'}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleRow(escrow.id);
                            }}
                            className="p-1 text-[#A1A1AA] hover:text-[#F5F5F7] rounded cursor-pointer"
                          >
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180 text-[#C6F432]' : ''
                              }`}
                            />
                          </button>
                        </td>
                        <td className="py-4 px-3">
                          <div className="font-medium text-[#F5F5F7]">{escrow.label}</div>
                          <div className="text-xs text-[#71717A] mt-0.5">
                            {getTemplateMeta(escrow.templateId).name}
                            {escrow.isDemo ? ' · Demo Data' : ' · Live'}
                          </div>
                        </td>
                        <td
                          className="py-4 px-4 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <CopyableAddress value={escrow.address} showExplorer={!escrow.isDemo} />
                        </td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-[#F5F5F7]">{escrow.totalAmount} zkLTC</div>
                          <div className="text-xs text-[#71717A]">
                            {escrow.releasedAmount} released
                          </div>
                        </td>
                        <td className="py-4 px-4 font-mono tabular-nums text-[#A1A1AA] whitespace-nowrap">
                          {new Date(escrow.deadline * 1000).toISOString().slice(0, 10)}
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <StatusBadge escrow={escrow} />
                        </td>
                        <td
                          className="py-4 pl-3 pr-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => toggleRow(escrow.id)}
                            className="px-3 py-1.5 text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
                          >
                            {isExpanded ? 'Hide' : 'Manage'}
                          </button>
                        </td>
                      </tr>

                      {/* Inline Expanded Details & Actions */}
                      {isExpanded && (
                        <tr className="bg-[#0A0A0B]">
                          <td colSpan={7} className="p-0">
                            <motion.div
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.2 }}
                              className="p-6 border-t border-white/[0.08] space-y-5"
                            >
                              {isSyncing ? (
                                /* Skeleton screen while reading LitVM RPC */
                                <div className="space-y-3 animate-pulse">
                                  <div className="h-4 w-52 rounded bg-white/[0.08]" />
                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div className="h-14 rounded-lg bg-white/[0.06]" />
                                    <div className="h-14 rounded-lg bg-white/[0.06]" />
                                    <div className="h-14 rounded-lg bg-white/[0.06]" />
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {/* Row Metadata + Sync/Explorer Controls */}
                                  <div className="flex flex-wrap items-center justify-between gap-4">
                                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                                      <div className="flex items-center gap-2">
                                        <span className="text-[#71717A]">Payer</span>
                                        <CopyableAddress value={escrow.payer} />
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-[#71717A]">Payee</span>
                                        <CopyableAddress value={escrow.payee} />
                                      </div>
                                      {escrow.arbiter && escrow.arbiter !== ZERO_ADDRESS && (
                                        <div className="flex items-center gap-2">
                                          <span className="text-[#71717A]">Arbiter</span>
                                          <CopyableAddress value={escrow.arbiter} />
                                        </div>
                                      )}
                                      <div className="font-mono text-[#A1A1AA]">
                                        Fee {(escrow.protocolFeeBps / 100).toFixed(2)}%
                                        {escrow.arbiterFeeBps > 0
                                          ? ` · Arb ${(escrow.arbiterFeeBps / 100).toFixed(2)}%`
                                          : ''}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setReceiptEscrow(escrow)}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#F5F5F7] hover:text-[#C6F432] bg-[#141416] border border-white/[0.08] hover:border-white/[0.16] rounded-md transition-colors cursor-pointer"
                                      >
                                        <Receipt className="w-3.5 h-3.5 text-[#C6F432]" />
                                        Receipt
                                      </button>
                                      {!escrow.isDemo && (
                                        <button
                                          type="button"
                                          onClick={() => void handleSyncOnChain(escrow)}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] bg-[#141416] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
                                        >
                                          <RefreshCw className="w-3.5 h-3.5" />
                                          Sync RPC
                                        </button>
                                      )}
                                      <a
                                        href={
                                          escrow.txHash
                                            ? explorerTxUrl(escrow.txHash)
                                            : explorerAddressUrl(escrow.address)
                                        }
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] bg-[#141416] border border-white/[0.08] rounded-md transition-colors"
                                      >
                                        Explorer
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => onRemoveEscrow(escrow.id)}
                                        aria-label="Remove escrow from local storage"
                                        className="p-1.5 text-[#71717A] hover:text-[#EF4444] rounded-md hover:bg-white/[0.04] transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Milestones Inline Strip */}
                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {escrow.milestones.map((m, idx) => (
                                      <div
                                        key={idx}
                                        className="rounded-lg border border-white/[0.08] bg-[#141416] p-3.5 flex items-center justify-between gap-3"
                                      >
                                        <div className="min-w-0 space-y-0.5">
                                          <div className="flex items-center gap-2 font-mono text-xs">
                                            <span className="text-[#C6F432] font-semibold">
                                              {m.percentage}%
                                            </span>
                                            <span className="text-[#71717A]">
                                              Milestone #{idx + 1}
                                            </span>
                                          </div>
                                          <div className="text-xs text-[#F5F5F7] truncate">
                                            {m.condition}
                                          </div>
                                        </div>

                                        {m.released ? (
                                          <span className="font-mono text-[11px] text-[#22C55E] shrink-0">
                                            Released
                                          </span>
                                        ) : escrow.state === 'Funded' ? (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                              void handleAction(escrow, 'release', {
                                                milestoneIndex: idx,
                                              })
                                            }
                                            className="px-2.5 py-1 text-xs font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] rounded transition-colors shrink-0 cursor-pointer"
                                          >
                                            Release
                                          </button>
                                        ) : (
                                          <span className="font-mono text-[11px] text-[#71717A] shrink-0">
                                            Locked
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>

                                  {/* Compact Contract Action Bar with Disabled Tooltips */}
                                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <ActionButtonWithTooltip
                                        label={`Fund (${escrow.totalAmount} zkLTC)`}
                                        disabled={!canFund}
                                        disabledReason={fundDisabledReason}
                                        variant="primary"
                                        onClick={() => void handleAction(escrow, 'fund')}
                                      />
                                      <ActionButtonWithTooltip
                                        label={
                                          nextUnreleasedIdx >= 0
                                            ? `Release #${nextUnreleasedIdx + 1}`
                                            : 'Release'
                                        }
                                        disabled={!canRelease}
                                        disabledReason={releaseDisabledReason}
                                        variant="secondary"
                                        onClick={() =>
                                          void handleAction(escrow, 'release', {
                                            milestoneIndex: Math.max(0, nextUnreleasedIdx),
                                          })
                                        }
                                      />
                                      <ActionButtonWithTooltip
                                        label="Refund"
                                        disabled={!canRefund}
                                        disabledReason={refundDisabledReason}
                                        variant="secondary"
                                        onClick={() => void handleAction(escrow, 'refund')}
                                      />
                                      <ActionButtonWithTooltip
                                        label="Dispute"
                                        disabled={!canDispute}
                                        disabledReason={disputeDisabledReason}
                                        variant="danger"
                                        onClick={() => void handleAction(escrow, 'dispute')}
                                      />
                                      {escrow.templateId === 'timeout-autorelease' && (
                                        <ActionButtonWithTooltip
                                          label="Auto-Release"
                                          disabled={escrow.state !== 'Funded' || isBusy}
                                          disabledReason={
                                            escrow.state !== 'Funded'
                                              ? `Only available when Funded`
                                              : 'Transaction in progress'
                                          }
                                          variant="secondary"
                                          onClick={() => void handleAction(escrow, 'autoRelease')}
                                        />
                                      )}
                                      <ActionButtonWithTooltip
                                        label="Agree Cancel"
                                        disabled={
                                          (escrow.state !== 'Funded' &&
                                            escrow.state !== 'Disputed') ||
                                          isBusy
                                        }
                                        disabledReason="Mutual cancellation is only available on Funded or Disputed escrows"
                                        variant="secondary"
                                        onClick={() => void handleAction(escrow, 'agreeCancel')}
                                      />
                                    </div>

                                    {escrow.isDemo && (
                                      <span className="text-xs font-mono text-[#71717A]">
                                        Demo Data · Actions simulate locally
                                      </span>
                                    )}
                                  </div>

                                  {/* Arbiter Resolution Controls if Disputed */}
                                  {escrow.state === 'Disputed' && (
                                    <div className="rounded-lg bg-[#141416] border border-[#EF4444]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                      <div className="flex-1 space-y-1.5">
                                        <div className="flex items-center justify-between text-xs">
                                          <span className="text-[#F5F5F7] font-medium">
                                            Arbiter Resolution Split
                                          </span>
                                          <span className="font-mono tabular-nums text-[#C6F432]">
                                            {(resolveBps / 100).toFixed(0)}% Payee /{' '}
                                            {(100 - resolveBps / 100).toFixed(0)}% Payer
                                          </span>
                                        </div>
                                        <input
                                          type="range"
                                          min={0}
                                          max={10000}
                                          step={500}
                                          aria-label="Arbiter resolution payee split"
                                          value={resolveBps}
                                          onChange={(e) =>
                                            setResolveBpsMap((prev) => ({
                                              ...prev,
                                              [escrow.id]: Number(e.target.value),
                                            }))
                                          }
                                          className="w-full accent-[#C6F432] cursor-pointer"
                                        />
                                      </div>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleAction(escrow, 'resolve', {
                                            payeeShareBps: resolveBps,
                                          })
                                        }
                                        className="px-4 min-h-[38px] text-xs font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] rounded-md whitespace-nowrap cursor-pointer"
                                      >
                                        Resolve ({resolveBps} bps)
                                      </button>
                                    </div>
                                  )}
                                </>
                              )}
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Shareable Receipt Modal */}
      <EscrowReceiptModal escrow={receiptEscrow} onClose={() => setReceiptEscrow(null)} />
    </div>
  );
}
