'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, Shield, Wallet, X } from 'lucide-react';
import { type DetectedWallet, LITVM_NETWORK } from '@/lib/litvm';

interface WalletPickerModalProps {
  open: boolean;
  wallets: DetectedWallet[];
  connectingId: string | null;
  onClose: () => void;
  onSelectWallet: (wallet: DetectedWallet) => void;
}

const INSTALL_URLS: Record<DetectedWallet['kind'], string> = {
  metamask: 'https://metamask.io/download/',
  rabby: 'https://rabby.io/',
  coinbase: 'https://www.coinbase.com/wallet/downloads',
  other: 'https://ethereum.org/en/wallets/find-wallet/',
};

function WalletBadge({ kind }: { kind: DetectedWallet['kind'] }) {
  if (kind === 'metamask') {
    return (
      <span className="w-9 h-9 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] font-mono text-xs font-bold flex items-center justify-center shrink-0">
        MM
      </span>
    );
  }
  if (kind === 'rabby') {
    return (
      <span className="w-9 h-9 rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#A78BFA] font-mono text-xs font-bold flex items-center justify-center shrink-0">
        RB
      </span>
    );
  }
  if (kind === 'coinbase') {
    return (
      <span className="w-9 h-9 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] font-mono text-xs font-bold flex items-center justify-center shrink-0">
        CB
      </span>
    );
  }
  return (
    <span className="w-9 h-9 rounded-lg bg-[#1C1C1F] border border-white/[0.12] text-[#F5F5F7] flex items-center justify-center shrink-0">
      <Wallet className="w-4 h-4" />
    </span>
  );
}

export function WalletPickerModal({
  open,
  wallets,
  connectingId,
  onClose,
  onSelectWallet,
}: WalletPickerModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-picker-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md border border-white/[0.12] bg-[#141416] rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2
                  id="wallet-picker-title"
                  className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]"
                >
                  Connect Wallet
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Auto-configures {LITVM_NETWORK.name} (Chain {LITVM_NETWORK.chainId})
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close wallet selector"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#71717A] hover:text-[#F5F5F7] rounded-md hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-2.5">
              {wallets.map((w) => {
                const isBusy = connectingId === w.id;
                return w.installed ? (
                  <button
                    key={w.id}
                    type="button"
                    disabled={connectingId !== null}
                    onClick={() => onSelectWallet(w)}
                    className="w-full flex items-center justify-between gap-3 p-3.5 rounded-lg border border-white/[0.08] hover:border-[#C6F432]/45 bg-[#0A0A0B] hover:bg-[#1C1C1F] transition-all duration-150 cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <WalletBadge kind={w.kind} />
                      <div className="text-left min-w-0">
                        <div className="text-[14px] font-medium text-[#F5F5F7] truncate">
                          {w.name}
                        </div>
                        <div className="text-xs text-[#22C55E] font-mono">
                          {isBusy ? 'Requesting signature…' : 'Detected · EIP-6963'}
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded text-xs font-semibold bg-[#C6F432] text-[#0A0A0B] shrink-0">
                      {isBusy ? 'Opening…' : 'Connect'}
                    </span>
                  </button>
                ) : (
                  <a
                    key={w.id}
                    href={INSTALL_URLS[w.kind]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-between gap-3 p-3.5 rounded-lg border border-white/[0.06] bg-[#0A0A0B]/60 hover:border-white/[0.14] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <WalletBadge kind={w.kind} />
                      <div className="text-left min-w-0">
                        <div className="text-[14px] font-medium text-[#A1A1AA] truncate">
                          {w.name}
                        </div>
                        <div className="text-xs text-[#71717A]">Not detected</div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-[#A1A1AA] shrink-0">
                      Install
                      <ExternalLink className="w-3 h-3" />
                    </span>
                  </a>
                );
              })}
            </div>

            <div className="px-6 py-3.5 border-t border-white/[0.08] bg-[#0A0A0B] flex items-center gap-2 text-xs text-[#71717A]">
              <Shield className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
              <span>EscrowKit never requests seed phrases or private keys.</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
