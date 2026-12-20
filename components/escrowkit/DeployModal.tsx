'use client';

import { useState } from 'react';
import { ethers } from 'ethers';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Rocket,
  Wallet,
  X,
} from 'lucide-react';
import {
  ESCROW_TEMPLATES,
  getTemplateMeta,
  type EscrowConfigDraft,
  type EscrowTemplateId,
} from '@/lib/contracts/templates';
import {
  deployEscrowContract,
  explorerAddressUrl,
  explorerTxUrl,
  formatReadableError,
  LITVM_NETWORK,
  type StoredEscrow,
  ZERO_ADDRESS,
} from '@/lib/litvm';
import { CopyableAddress } from './CopyableAddress';
import { useToast } from './ToastContext';

interface DeployModalProps {
  open: boolean;
  onClose: () => void;
  draft: EscrowConfigDraft;
  onChangeDraft: (next: EscrowConfigDraft) => void;
  connectedAddress: string | null;
  onConnectWallet: () => Promise<string | null>;
  onDeployed: (escrow: StoredEscrow) => void;
}

type DeployStage = 'idle' | 'signing' | 'broadcasting' | 'confirming' | 'success' | 'error';

export function DeployModal({
  open,
  onClose,
  draft,
  onChangeDraft,
  connectedAddress,
  onConnectWallet,
  onDeployed,
}: DeployModalProps) {
  const { pushToast, updateToast } = useToast();
  const [stage, setStage] = useState<DeployStage>('idle');
  const [txHash, setTxHash] = useState<string>('');
  const [deployedAddress, setDeployedAddress] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [label, setLabel] = useState<string>(draft.label || '');
  const [prevOpen, setPrevOpen] = useState<boolean>(open);
  const [prevDraftLabel, setPrevDraftLabel] = useState<string>(draft.label || '');

  if (open !== prevOpen || (draft.label || '') !== prevDraftLabel) {
    setPrevOpen(open);
    setPrevDraftLabel(draft.label || '');
    if (open) {
      setLabel(draft.label || '');
    }
  }

  const meta = getTemplateMeta(draft.templateId);

  const validate = (): string | null => {
    if (!ethers.isAddress(draft.payer.trim())) return 'Enter a valid Payer 0x address.';
    if (!ethers.isAddress(draft.payee.trim())) return 'Enter a valid Payee 0x address.';
    if (draft.payer.trim().toLowerCase() === draft.payee.trim().toLowerCase()) {
      return 'Payer and Payee must be distinct addresses.';
    }
    if (meta.requiresArbiter) {
      if (!ethers.isAddress(draft.arbiter.trim())) {
        return 'Dispute-Safe Escrow requires a valid neutral Arbiter 0x address.';
      }
      const arbLower = draft.arbiter.trim().toLowerCase();
      if (
        arbLower === draft.payer.trim().toLowerCase() ||
        arbLower === draft.payee.trim().toLowerCase()
      ) {
        return 'Arbiter address must differ from both Payer and Payee.';
      }
    } else if (draft.arbiter.trim() && !ethers.isAddress(draft.arbiter.trim())) {
      return 'Optional Arbiter address is not a valid 0x address.';
    }
    if (draft.tokenAddress.trim() && !ethers.isAddress(draft.tokenAddress.trim())) {
      return 'Token address must be blank (native zkLTC) or a valid ERC-20 address.';
    }
    const amt = parseFloat(draft.amount);
    if (!Number.isFinite(amt) || amt <= 0) return 'Escrow amount must be greater than 0.';
    const deadlineUnix = Math.floor(new Date(draft.deadlineIso).getTime() / 1000);
    if (!Number.isFinite(deadlineUnix) || deadlineUnix <= Math.floor(Date.now() / 1000) + 60) {
      return 'Deadline must be in the future.';
    }
    if (draft.protocolFeeBps < 0 || draft.protocolFeeBps > 1000) {
      return 'Protocol fee cannot exceed 10% (1000 bps).';
    }
    if (meta.requiresArbiter && (draft.arbiterFeeBps < 0 || draft.arbiterFeeBps > 500)) {
      return 'Arbiter fee cannot exceed 5% (500 bps).';
    }
    const pctSum = draft.milestones.reduce((acc, m) => acc + (Number(m.percentage) || 0), 0);
    if (Math.abs(pctSum - 100) > 0.1) {
      return `Milestones must sum to 100% (currently ${pctSum}%).`;
    }
    return null;
  };

  const handleDeploy = async () => {
    setErrorMsg('');
    const validationErr = validate();
    if (validationErr) {
      setStage('error');
      setErrorMsg(validationErr);
      return;
    }

    let toastId = '';
    try {
      let activeAddr = connectedAddress;
      if (!activeAddr) {
        activeAddr = await onConnectWallet();
        if (!activeAddr) {
          setStage('error');
          setErrorMsg('Wallet connection is required to deploy to LitVM LiteForge.');
          return;
        }
      }

      setStage('signing');
      toastId = pushToast({
        variant: 'pending',
        title: `Deploying ${meta.contractName}…`,
        description: 'Confirm deployment in MetaMask.',
      });

      const result = await deployEscrowContract(draft, {
        onStatus: (nextStage, hash) => {
          setStage(nextStage);
          if (hash) {
            setTxHash(hash);
            updateToast(toastId, {
              variant: 'pending',
              title: 'Waiting for LitVM confirmation…',
              description: 'Transaction broadcast to Chain 4441.',
              txHash: hash,
            });
          }
        },
      });

      setTxHash(result.txHash);
      setDeployedAddress(result.address);
      setStage('success');

      updateToast(toastId, {
        variant: 'success',
        title: `${meta.contractName} deployed`,
        description: `Contract live at ${result.address.slice(0, 8)}…${result.address.slice(-6)}`,
        txHash: result.txHash,
      });

      const deadlineUnix = Math.floor(new Date(draft.deadlineIso).getTime() / 1000);
      const newEscrow: StoredEscrow = {
        id: `live-${Date.now()}`,
        address: result.address,
        txHash: result.txHash,
        templateId: draft.templateId,
        label: label.trim() || `${meta.name} (${draft.amount} zkLTC)`,
        payer: draft.payer.trim(),
        payee: draft.payee.trim(),
        arbiter: draft.arbiter.trim() || ZERO_ADDRESS,
        tokenAddress: draft.tokenAddress.trim() || ZERO_ADDRESS,
        feeRecipient: draft.feeRecipient.trim() || draft.payer.trim(),
        totalAmount: draft.amount.trim(),
        releasedAmount: '0',
        protocolFeeBps: draft.protocolFeeBps,
        arbiterFeeBps: meta.requiresArbiter ? draft.arbiterFeeBps : 0,
        deadline: deadlineUnix,
        milestones: draft.milestones.map((m) => ({
          percentage: m.percentage,
          condition: m.condition,
          released: false,
        })),
        state: 'Created',
        createdAt: Date.now(),
        isDemo: false,
      };
      onDeployed(newEscrow);
    } catch (err: unknown) {
      const readable = formatReadableError(err);
      setStage('error');
      setErrorMsg(readable);
      if (toastId) {
        updateToast(toastId, {
          variant: 'error',
          title: 'Deployment failed',
          description: readable,
        });
      } else {
        pushToast({
          variant: 'error',
          title: 'Deployment failed',
          description: readable,
        });
      }
    }
  };

  const resetAndClose = () => {
    setStage('idle');
    setErrorMsg('');
    setTxHash('');
    setDeployedAddress('');
    onClose();
  };

  const isDeploying = stage === 'signing' || stage === 'broadcasting' || stage === 'confirming';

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
          aria-labelledby="deploy-modal-title"
          onClick={resetAndClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl border border-white/[0.12] bg-[#141416] rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <h2
                  id="deploy-modal-title"
                  className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]"
                >
                  Deploy Escrow to {LITVM_NETWORK.name}
                </h2>
                <p className="text-[13px] text-[#A1A1AA] mt-0.5 font-mono">
                  Chain {LITVM_NETWORK.chainId} · {meta.contractName}.sol
                </p>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Close deploy modal"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#71717A] hover:text-[#F5F5F7] rounded-md hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              {stage === 'success' ? (
                <div className="space-y-4 py-1">
                  <div className="flex items-start gap-3 p-4 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/25">
                    <CheckCircle2 className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
                    <div className="space-y-1 text-[13px]">
                      <div className="font-semibold text-[#F5F5F7]">
                        Contract deployed on LitVM LiteForge
                      </div>
                      <p className="text-[#A1A1AA]">
                        Saved locally in your browser. You can now fund the escrow and trigger
                        milestone releases in My Escrows.
                      </p>
                    </div>
                  </div>

                  <div className="border border-white/[0.08] bg-[#0A0A0B] rounded-lg divide-y divide-white/[0.08] text-[13px]">
                    <div className="px-4 py-3 flex items-center justify-between gap-2">
                      <span className="text-[#71717A]">Contract Address</span>
                      <CopyableAddress
                        value={deployedAddress}
                        showExplorer
                        startChars={10}
                        endChars={8}
                      />
                    </div>
                    {txHash && (
                      <div className="px-4 py-3 flex items-center justify-between gap-2">
                        <span className="text-[#71717A]">Transaction Hash</span>
                        <CopyableAddress
                          value={txHash}
                          type="tx"
                          showExplorer
                          startChars={10}
                          endChars={8}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <a
                      href={explorerAddressUrl(deployedAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#C6F432] hover:underline"
                    >
                      View on LitVM Explorer
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={resetAndClose}
                      className="px-4 py-2 text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] rounded-md transition-colors cursor-pointer"
                    >
                      Open in My Escrows
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                        Template
                      </label>
                      <select
                        value={draft.templateId}
                        onChange={(e) => {
                          const nextId = e.target.value as EscrowTemplateId;
                          const nextMeta = getTemplateMeta(nextId);
                          onChangeDraft({
                            ...draft,
                            templateId: nextId,
                            arbiterFeeBps: nextMeta.requiresArbiter
                              ? draft.arbiterFeeBps || nextMeta.defaultArbiterFeeBps
                              : 0,
                          });
                        }}
                        className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] hover:border-white/[0.16] rounded-md text-[13px] text-[#F5F5F7] transition-colors"
                      >
                        {ESCROW_TEMPLATES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                        Escrow Label
                      </label>
                      <input
                        type="text"
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                        placeholder={`${meta.name} deployment`}
                        className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] hover:border-white/[0.16] rounded-md text-[13px] text-[#F5F5F7] placeholder:text-[#71717A] transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-medium text-[#A1A1AA]">Payer Address</label>
                        {connectedAddress && (
                          <button
                            type="button"
                            onClick={() =>
                              onChangeDraft({
                                ...draft,
                                payer: connectedAddress,
                                feeRecipient: draft.feeRecipient || connectedAddress,
                              })
                            }
                            className="text-xs text-[#C6F432] hover:underline cursor-pointer"
                          >
                            Use connected wallet
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={draft.payer}
                        onChange={(e) => onChangeDraft({ ...draft, payer: e.target.value })}
                        placeholder="0x..."
                        className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] hover:border-white/[0.16] rounded-md font-mono text-[13px] text-[#F5F5F7] transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                        Payee Address
                      </label>
                      <input
                        type="text"
                        value={draft.payee}
                        onChange={(e) => onChangeDraft({ ...draft, payee: e.target.value })}
                        placeholder="0x..."
                        className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] hover:border-white/[0.16] rounded-md font-mono text-[13px] text-[#F5F5F7] transition-colors"
                      />
                    </div>

                    {meta.supportsArbiter && (
                      <div>
                        <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                          Arbiter Address {meta.requiresArbiter ? '(Required)' : '(Optional)'}
                        </label>
                        <input
                          type="text"
                          value={draft.arbiter}
                          onChange={(e) => onChangeDraft({ ...draft, arbiter: e.target.value })}
                          placeholder={meta.requiresArbiter ? '0x...' : '0x0000... (optional)'}
                          className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] hover:border-white/[0.16] rounded-md font-mono text-[13px] text-[#F5F5F7] transition-colors"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                        Amount (zkLTC)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.amount}
                        onChange={(e) => onChangeDraft({ ...draft, amount: e.target.value })}
                        className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md font-mono tabular-nums text-[13px] text-[#F5F5F7]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                        Protocol Fee (bps)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        value={draft.protocolFeeBps}
                        onChange={(e) =>
                          onChangeDraft({
                            ...draft,
                            protocolFeeBps: Math.min(1000, Math.max(0, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md font-mono tabular-nums text-[13px] text-[#F5F5F7]"
                      />
                    </div>
                    {meta.requiresArbiter ? (
                      <div>
                        <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                          Arbiter Fee (bps)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={draft.arbiterFeeBps}
                          onChange={(e) =>
                            onChangeDraft({
                              ...draft,
                              arbiterFeeBps: Math.min(500, Math.max(0, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md font-mono tabular-nums text-[13px] text-[#F5F5F7]"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                          Milestones
                        </label>
                        <div className="px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md font-mono text-[13px] text-[#A1A1AA] truncate">
                          {draft.milestones.map((m) => `${m.percentage}%`).join(' / ')}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                      {meta.supportsAutoRelease ? 'Auto-Release Deadline' : 'Refund Deadline'}
                    </label>
                    <input
                      type="datetime-local"
                      value={draft.deadlineIso}
                      onChange={(e) => onChangeDraft({ ...draft, deadlineIso: e.target.value })}
                      className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md font-mono tabular-nums text-[13px] text-[#F5F5F7]"
                    />
                  </div>

                  {isDeploying && (
                    <div className="p-3.5 rounded-lg bg-[#C6F432]/[0.08] border border-[#C6F432]/25 flex items-start gap-3 text-[13px] text-[#F5F5F7]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#C6F432] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="font-medium">
                          {stage === 'signing'
                            ? 'Awaiting MetaMask signature…'
                            : stage === 'broadcasting'
                              ? 'Broadcasting bytecode to LitVM LiteForge…'
                              : 'Waiting for block confirmation…'}
                        </div>
                        {txHash && (
                          <a
                            href={explorerTxUrl(txHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-[#C6F432] hover:underline"
                          >
                            Tx {txHash.slice(0, 10)}…{txHash.slice(-8)}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {stage === 'error' && errorMsg && (
                    <div className="p-3.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-start gap-2.5 text-[13px] text-[#FCA5A5]">
                      <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            {stage !== 'success' && (
              <div className="px-6 py-4 border-t border-white/[0.08] bg-[#0A0A0B] flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-mono text-[#71717A]">
                  {connectedAddress
                    ? `Signer: ${connectedAddress.slice(0, 6)}…${connectedAddress.slice(-4)}`
                    : 'Auto-switches MetaMask to Chain 4441'}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="px-3.5 py-2 text-[13px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] rounded-md transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeploying}
                    onClick={() => void handleDeploy()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] active:scale-[0.99] disabled:opacity-50 rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
                  >
                    {isDeploying ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Deploying…
                      </>
                    ) : connectedAddress ? (
                      <>
                        <Rocket className="w-3.5 h-3.5" />
                        Deploy Contract
                      </>
                    ) : (
                      <>
                        <Wallet className="w-3.5 h-3.5" />
                        Connect & Deploy
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
