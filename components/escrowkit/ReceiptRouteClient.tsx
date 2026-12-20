'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, Download, ExternalLink, Link2 } from 'lucide-react';
import { getTemplateMeta } from '@/lib/contracts/templates';
import {
  explorerAddressUrl,
  explorerTxUrl,
  LITVM_NETWORK,
  loadStoredEscrows,
  readEscrowOnChain,
  type StoredEscrow,
  ZERO_ADDRESS,
} from '@/lib/litvm';
import { CopyableAddress } from '@/components/escrowkit/CopyableAddress';
import { EscrowGateLogo } from '@/components/escrowkit/EscrowGateLogo';
import { buildReceiptHtml } from '@/components/escrowkit/EscrowReceiptModal';
import { StatusBadge } from '@/components/escrowkit/StatusBadge';
import { ToastProvider, useToast } from '@/components/escrowkit/ToastContext';

function ReceiptContent({ address }: { address: string }) {
  const { pushToast } = useToast();
  const [escrow, setEscrow] = useState<StoredEscrow | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const stored = loadStoredEscrows().find(
        (e) => e.address.toLowerCase() === address.toLowerCase()
      );
      if (stored) {
        if (active) {
          setEscrow(stored);
          setLoading(false);
        }
        return;
      }

      // Attempt read-only RPC lookup across the 3 base contract ABIs
      for (const tplId of ['simple-milestone', 'dispute-safe', 'timeout-autorelease'] as const) {
        try {
          const live = await readEscrowOnChain(address, tplId);
          if (!active) return;
          setEscrow({
            id: `chain-${address}`,
            address,
            templateId: tplId,
            label: `${getTemplateMeta(tplId).name} Receipt`,
            payer: ZERO_ADDRESS,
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
              condition: `Milestone #${i + 1}`,
              released: ms.released,
            })),
            state: live.state,
            createdAt: Date.now(),
            isDemo: false,
          });
          setLoading(false);
          return;
        } catch {
          // Try next ABI
        }
      }
      if (active) setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [address]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      pushToast({ variant: 'success', title: 'Receipt link copied', durationMs: 2200 });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      pushToast({ variant: 'error', title: 'Clipboard unavailable' });
    }
  };

  const handleDownload = () => {
    if (!escrow) return;
    const blob = new Blob([buildReceiptHtml(escrow)], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `escrowkit-receipt-${escrow.address.slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#F5F5F7] px-4 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to EscrowKit
          </Link>
          <div className="flex items-center gap-2">
            <EscrowGateLogo className="w-5 h-5" />
            <span className="font-semibold text-sm">EscrowKit</span>
          </div>
        </div>

        {loading ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-8 space-y-3 animate-pulse">
            <div className="h-5 w-48 rounded bg-white/[0.08]" />
            <div className="h-4 w-72 rounded bg-white/[0.06]" />
            <div className="h-28 w-full rounded bg-white/[0.05] mt-4" />
          </div>
        ) : escrow ? (
          <div className="rounded-xl border border-white/[0.12] bg-[#141416] overflow-hidden">
            <div className="p-6 border-b border-white/[0.08] flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-mono text-[#71717A]">
                  Shareable Escrow Proof · {LITVM_NETWORK.name}
                </div>
                <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#F5F5F7]">
                  {escrow.label}
                </h1>
              </div>
              <StatusBadge escrow={escrow} />
            </div>

            <div className="p-6 space-y-5">
              <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] divide-y divide-white/[0.08] text-[13px]">
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Escrow Address</span>
                  <CopyableAddress value={escrow.address} showExplorer={!escrow.isDemo} />
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Payer</span>
                  <CopyableAddress value={escrow.payer} />
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Payee</span>
                  <CopyableAddress value={escrow.payee} />
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Amount</span>
                  <span className="font-mono tabular-nums font-semibold text-[#C6F432]">
                    {escrow.totalAmount} zkLTC
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[#71717A]">Released</span>
                  <span className="font-mono tabular-nums text-[#22C55E]">
                    {escrow.releasedAmount} zkLTC
                  </span>
                </div>
                {escrow.txHash && (
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <span className="text-[#71717A]">Transaction Hash</span>
                    <CopyableAddress value={escrow.txHash} type="tx" showExplorer={!escrow.isDemo} />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-[#A1A1AA]">Milestone Breakdown</div>
                <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] divide-y divide-white/[0.06] text-xs">
                  {escrow.milestones.map((m, i) => (
                    <div key={i} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span>
                        #{i + 1} · {m.condition}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {m.percentage}% · {m.released ? 'Released' : 'Locked'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <a
                  href={escrow.txHash ? explorerTxUrl(escrow.txHash) : explorerAddressUrl(escrow.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C6F432] hover:underline"
                >
                  Open in LitVM Explorer
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#1C1C1F] border border-white/[0.08] rounded-md cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Link2 className="w-3.5 h-3.5" />}
                    Copy Share Link
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#C6F432] text-[#0A0A0B] rounded-md cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Receipt
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-3 bg-[#F59E0B]/[0.08] border-t border-[#F59E0B]/20 flex items-center gap-2 text-xs text-[#F59E0B]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>LitVM Testnet — zkLTC has no real value</span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-10 text-center space-y-3">
            <h1 className="text-lg font-semibold">Escrow Receipt Not Found</h1>
            <p className="text-sm text-[#A1A1AA]">
              No matching record was found locally or on LitVM LiteForge for{' '}
              <span className="font-mono">{address}</span>.
            </p>
            <Link
              href="/"
              className="inline-flex px-4 py-2 text-xs font-semibold bg-[#C6F432] text-[#0A0A0B] rounded-md"
            >
              Return to Dashboard
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReceiptRouteClient({ address }: { address: string }) {
  return (
    <ToastProvider>
      <ReceiptContent address={address} />
    </ToastProvider>
  );
}
