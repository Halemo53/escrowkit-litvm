'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Link2,
  X,
} from 'lucide-react';
import { getTemplateMeta } from '@/lib/contracts/templates';
import { explorerAddressUrl, explorerTxUrl, LITVM_NETWORK, type StoredEscrow } from '@/lib/litvm';
import { CopyableAddress } from './CopyableAddress';
import { EscrowGateLogo } from './EscrowGateLogo';
import { StatusBadge } from './StatusBadge';
import { useToast } from './ToastContext';

interface EscrowReceiptModalProps {
  escrow: StoredEscrow | null;
  onClose: () => void;
}

export function buildReceiptHtml(escrow: StoredEscrow): string {
  const tplName = getTemplateMeta(escrow.templateId).name;
  const rows = escrow.milestones
    .map(
      (m, i) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #27272a;color:#a1a1aa">#${i + 1} ${m.condition}</td><td style="padding:8px 0;border-bottom:1px solid #27272a;text-align:right;font-family:monospace;color:#f5f5f7">${m.percentage}%</td><td style="padding:8px 0;border-bottom:1px solid #27272a;text-align:right;font-family:monospace;color:${m.released ? '#22c55e' : '#a1a1aa'}">${m.released ? 'Released' : 'Locked'}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>EscrowKit Receipt — ${escrow.address}</title>
</head>
<body style="background:#0a0a0b;color:#f5f5f7;font-family:Inter,system-ui,sans-serif;padding:40px;max-width:720px;margin:0 auto;">
  <div style="border:1px solid rgba(255,255,255,0.12);border-radius:12px;background:#141416;padding:32px;">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,0.08);padding-bottom:16px;margin-bottom:24px;">
      <div>
        <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">EscrowKit Receipt</div>
        <div style="font-size:12px;color:#a1a1aa;margin-top:4px;">${tplName} · ${LITVM_NETWORK.name} (Chain ${LITVM_NETWORK.chainId})</div>
      </div>
      <div style="font-size:12px;font-family:monospace;color:#c6f432;border:1px solid rgba(198,244,50,0.3);padding:4px 10px;border-radius:999px;">${escrow.state}</div>
    </div>
    <table style="width:100%;font-size:13px;border-collapse:collapse;margin-bottom:24px;">
      <tr><td style="padding:6px 0;color:#71717a;">Escrow ID / Address</td><td style="padding:6px 0;text-align:right;font-family:monospace;">${escrow.address}</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Payer</td><td style="padding:6px 0;text-align:right;font-family:monospace;">${escrow.payer}</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Payee</td><td style="padding:6px 0;text-align:right;font-family:monospace;">${escrow.payee}</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Total Amount</td><td style="padding:6px 0;text-align:right;font-family:monospace;color:#c6f432;font-weight:600;">${escrow.totalAmount} zkLTC</td></tr>
      <tr><td style="padding:6px 0;color:#71717a;">Released</td><td style="padding:6px 0;text-align:right;font-family:monospace;color:#22c55e;">${escrow.releasedAmount} zkLTC</td></tr>
      ${escrow.txHash ? `<tr><td style="padding:6px 0;color:#71717a;">Transaction Hash</td><td style="padding:6px 0;text-align:right;font-family:monospace;">${escrow.txHash}</td></tr>` : ''}
    </table>
    <div style="font-size:12px;font-weight:600;color:#a1a1aa;margin-bottom:8px;">Milestone Breakdown</div>
    <table style="width:100%;font-size:13px;border-collapse:collapse;margin-bottom:24px;">${rows}</table>
    <div style="font-size:11px;color:#f59e0b;border-top:1px solid rgba(255,255,255,0.08);padding-top:16px;">
      LitVM Testnet — zkLTC has no real value · Explorer: ${explorerAddressUrl(escrow.address)}
    </div>
  </div>
</body>
</html>`;
}

export function EscrowReceiptModal({ escrow, onClose }: EscrowReceiptModalProps) {
  const { pushToast } = useToast();
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyLink = async () => {
    if (!escrow) return;
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/escrow/${escrow.address}`
        : `/escrow/${escrow.address}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      pushToast({
        variant: 'success',
        title: 'Share link copied',
        description: `/escrow/${escrow.address.slice(0, 8)}…${escrow.address.slice(-6)}`,
        durationMs: 2600,
      });
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      pushToast({ variant: 'error', title: 'Clipboard unavailable' });
    }
  };

  const handleDownloadReceipt = () => {
    if (!escrow) return;
    const html = buildReceiptHtml(escrow);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `escrowkit-receipt-${escrow.address.slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      variant: 'success',
      title: 'Receipt downloaded',
      description: 'Printable HTML proof saved to your device.',
      durationMs: 2600,
    });
  };

  return (
    <AnimatePresence>
      {escrow && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg border border-white/[0.12] bg-[#141416] rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <EscrowGateLogo className="w-6 h-6 shrink-0" />
                <div>
                  <h2
                    id="receipt-modal-title"
                    className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]"
                  >
                    Escrow Receipt & Proof
                  </h2>
                  <div className="text-xs text-[#A1A1AA]">
                    {getTemplateMeta(escrow.templateId).name}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt modal"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#71717A] hover:text-[#F5F5F7] rounded-md hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[15px] font-semibold text-[#F5F5F7]">{escrow.label}</div>
                  {escrow.isDemo && (
                    <div className="text-xs font-mono text-[#71717A]">Demo Data Record</div>
                  )}
                </div>
                <StatusBadge escrow={escrow} />
              </div>

              <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] divide-y divide-white/[0.08] text-[13px]">
                <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Escrow ID</span>
                  <CopyableAddress value={escrow.address} showExplorer={!escrow.isDemo} />
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Payer</span>
                  <CopyableAddress value={escrow.payer} />
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Payee</span>
                  <CopyableAddress value={escrow.payee} />
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Amount</span>
                  <span className="font-mono tabular-nums font-semibold text-[#C6F432]">
                    {escrow.totalAmount} zkLTC
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Released</span>
                  <span className="font-mono tabular-nums text-[#22C55E]">
                    {escrow.releasedAmount} zkLTC
                  </span>
                </div>
                {escrow.txHash && (
                  <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#71717A]">Tx Hash</span>
                    <CopyableAddress value={escrow.txHash} type="tx" showExplorer={!escrow.isDemo} />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-[#A1A1AA]">Milestone Breakdown</div>
                <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] divide-y divide-white/[0.06] text-xs">
                  {escrow.milestones.map((m, i) => (
                    <div key={i} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-[#F5F5F7] truncate">
                        #{i + 1} · {m.condition}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#A1A1AA]">
                        {m.percentage}% ·{' '}
                        <span className={m.released ? 'text-[#22C55E]' : 'text-[#71717A]'}>
                          {m.released ? 'Released' : 'Locked'}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <a
                href={escrow.txHash ? explorerTxUrl(escrow.txHash) : explorerAddressUrl(escrow.address)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-lg bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#F5F5F7] transition-colors"
              >
                <span>Verify on LitVM Explorer</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#C6F432]" />
              </a>

              {/* Mandatory Testnet Statement */}
              <div className="flex items-center gap-2 text-xs text-[#F59E0B] bg-[#F59E0B]/[0.08] border border-[#F59E0B]/20 rounded-md px-3 py-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>LitVM Testnet — zkLTC has no real value</span>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 border-t border-white/[0.08] bg-[#0A0A0B] flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    Copy Share Link
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="inline-flex items-center gap-1.5 px-4 min-h-[38px] text-xs font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] rounded-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Receipt
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
