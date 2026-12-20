'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, CheckCircle2, Clock, ExternalLink, Receipt, X } from 'lucide-react';
import { getTemplateMeta } from '@/lib/contracts/templates';
import { explorerAddressUrl, explorerTxUrl, type StoredEscrow, ZERO_ADDRESS } from '@/lib/litvm';
import { CopyableAddress } from './CopyableAddress';
import { StatusBadge } from './StatusBadge';

interface EscrowSlideOverProps {
  escrow: StoredEscrow | null;
  onClose: () => void;
  onOpenInMyEscrows: (id: string) => void;
  onViewReceipt?: (escrow: StoredEscrow) => void;
}

export function EscrowSlideOver({
  escrow,
  onClose,
  onOpenInMyEscrows,
  onViewReceipt,
}: EscrowSlideOverProps) {
  return (
    <AnimatePresence>
      {escrow && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="slideover-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            aria-hidden="true"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-[#141416] border-l border-white/[0.12] h-full flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-white/[0.08] flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <StatusBadge escrow={escrow} />
                  {escrow.isDemo && (
                    <span className="font-mono text-[11px] text-[#71717A]">Demo Data</span>
                  )}
                </div>
                <h2
                  id="slideover-title"
                  className="text-[18px] font-semibold tracking-[-0.02em] text-[#F5F5F7] truncate"
                >
                  {escrow.label}
                </h2>
                <div className="text-xs text-[#A1A1AA]">
                  {getTemplateMeta(escrow.templateId).name}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close details panel"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-[#71717A] hover:text-[#F5F5F7] hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Key Amounts */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] p-3.5">
                  <div className="text-xs text-[#71717A]">Total Value</div>
                  <div className="font-mono tabular-nums text-[18px] font-semibold text-[#F5F5F7] mt-1">
                    {escrow.totalAmount} zkLTC
                  </div>
                </div>
                <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] p-3.5">
                  <div className="text-xs text-[#71717A]">Released</div>
                  <div className="font-mono tabular-nums text-[18px] font-semibold text-[#22C55E] mt-1">
                    {escrow.releasedAmount} zkLTC
                  </div>
                </div>
              </div>

              {/* Addresses & Metadata */}
              <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] divide-y divide-white/[0.08] text-[13px]">
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Contract</span>
                  <CopyableAddress
                    value={escrow.address}
                    showExplorer={!escrow.isDemo}
                    startChars={8}
                    endChars={6}
                  />
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Payer</span>
                  <CopyableAddress value={escrow.payer} showExplorer={!escrow.isDemo} />
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Payee</span>
                  <CopyableAddress value={escrow.payee} showExplorer={!escrow.isDemo} />
                </div>
                {escrow.arbiter && escrow.arbiter !== ZERO_ADDRESS && (
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <span className="text-[#71717A]">Arbiter</span>
                    <CopyableAddress value={escrow.arbiter} showExplorer={!escrow.isDemo} />
                  </div>
                )}
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Fees</span>
                  <span className="font-mono tabular-nums text-[#F5F5F7]">
                    {(escrow.protocolFeeBps / 100).toFixed(2)}% protocol
                    {escrow.arbiterFeeBps > 0
                      ? ` · ${(escrow.arbiterFeeBps / 100).toFixed(2)}% arbiter`
                      : ''}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Deadline</span>
                  <span className="font-mono tabular-nums text-[#F5F5F7]">
                    {new Date(escrow.deadline * 1000).toISOString().slice(0, 10)}
                  </span>
                </div>
              </div>

              {/* Milestones */}
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-[#A1A1AA]">Milestones</div>
                <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] divide-y divide-white/[0.08]">
                  {escrow.milestones.map((m, i) => (
                    <div key={i} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-mono text-[#C6F432] font-medium">{m.percentage}%</div>
                        <div className="text-[#F5F5F7] leading-relaxed">{m.condition}</div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 font-mono shrink-0 ${
                          m.released ? 'text-[#22C55E]' : 'text-[#71717A]'
                        }`}
                      >
                        {m.released ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Released
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            Pending
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Explorer Links */}
              <div className="space-y-2">
                <a
                  href={explorerAddressUrl(escrow.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-lg bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] text-[13px] font-medium text-[#F5F5F7] transition-colors"
                >
                  <span>Inspect contract on LitVM Explorer</span>
                  <ExternalLink className="w-4 h-4 text-[#A1A1AA]" />
                </a>
                {escrow.txHash && (
                  <a
                    href={explorerTxUrl(escrow.txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-lg bg-[#0A0A0B] hover:bg-[#1C1C1F] border border-white/[0.08] text-[13px] text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors"
                  >
                    <span className="font-mono">
                      Deploy tx {escrow.txHash.slice(0, 10)}…{escrow.txHash.slice(-6)}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-5 border-t border-white/[0.08] bg-[#0A0A0B] flex flex-wrap items-center justify-between gap-2.5">
              {onViewReceipt ? (
                <button
                  type="button"
                  onClick={() => {
                    onViewReceipt(escrow);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5 text-[#C6F432]" />
                  Receipt
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-[13px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenInMyEscrows(escrow.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] rounded-md transition-colors cursor-pointer"
                >
                  Manage Actions
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
