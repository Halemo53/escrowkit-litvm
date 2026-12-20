'use client';

import { useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  FileCode2,
  FolderKanban,
  LayoutDashboard,
  Wallet,
  X,
} from 'lucide-react';
import { type ParsedEscrowTerms } from '@/lib/types';
import {
  getTemplateMeta,
  type EscrowConfigDraft,
  type EscrowTemplateId,
} from '@/lib/contracts/templates';
import {
  formatReadableError,
  getEthereumProvider,
  initWalletDiscovery,
  LITVM_NETWORK,
  loadStoredEscrows,
  saveStoredEscrows,
  SEED_DEMO_ESCROWS,
  switchOrAddLitVMNetwork,
  type StoredEscrow,
} from '@/lib/litvm';
import { AiAssistantView } from './AiAssistantView';
import { CopyableAddress } from './CopyableAddress';
import { DashboardView } from './DashboardView';
import { DeployModal } from './DeployModal';
import { EscrowGateLogo } from './EscrowGateLogo';
import { Identicon } from './Identicon';
import { MyEscrowsView } from './MyEscrowsView';
import { TemplatesView } from './TemplatesView';
import { ToastProvider, useToast } from './ToastContext';

type NavTab = 'templates' | 'dashboard' | 'assistant' | 'escrows';

function defaultDeadlineIso(daysFromNow = 14): string {
  const dt = new Date(Date.now() + daysFromNow * 86400 * 1000);
  return dt.toISOString().slice(0, 16);
}

const INITIAL_DRAFT: EscrowConfigDraft = {
  templateId: 'dispute-safe',
  payer: '0x4E8a2F19cD7301b95A2e48c7B31D9E60F12a8C44',
  payee: '0x91bC03e7F54a28D106eB73c9A408f5E21d6C3B79',
  arbiter: '0x2F0d98A1eC457B3289dE01a4C67b3E58a9D12F06',
  tokenAddress: '',
  feeRecipient: '0x4E8a2F19cD7301b95A2e48c7B31D9E60F12a8C44',
  amount: '5.0',
  protocolFeeBps: 100,
  arbiterFeeBps: 250,
  deadlineIso: defaultDeadlineIso(14),
  milestones: [
    { percentage: 50, condition: 'Initial deliverable verified' },
    { percentage: 50, condition: 'Final sign-off & handover' },
  ],
};

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: typeof FileCode2 }[] = [
  { id: 'templates', label: 'Templates', shortLabel: 'Templates', icon: FileCode2 },
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'assistant', label: 'AI Assistant', shortLabel: 'AI Terms', icon: Bot },
  { id: 'escrows', label: 'My Escrows', shortLabel: 'Escrows', icon: FolderKanban },
];

function EscrowKitWorkspace() {
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<NavTab>('templates');
  const [bannerVisible, setBannerVisible] = useState(true);

  // Wallet state
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [walletBalance, setWalletBalance] = useState<string | null>(null);
  const [walletConnecting, setWalletConnecting] = useState(false);

  // Shared draft, deploy modal & escrows store
  const [draft, setDraft] = useState<EscrowConfigDraft>(INITIAL_DRAFT);
  const [deployOpen, setDeployOpen] = useState(false);
  const [escrows, setEscrows] = useState<StoredEscrow[]>(SEED_DEMO_ESCROWS);
  const [selectedEscrowId, setSelectedEscrowId] = useState<string | null>(SEED_DEMO_ESCROWS[0].id);

  // Load persisted escrows on client mount asynchronously
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const loaded = loadStoredEscrows();
      setEscrows(loaded);
      if (loaded.length > 0) {
        setSelectedEscrowId(loaded[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let boundProvider: ReturnType<typeof getEthereumProvider> = null;

    const sync = async (providerOverride?: ReturnType<typeof getEthereumProvider>) => {
      const eth = providerOverride ?? getEthereumProvider();
      if (!eth) return;
      try {
        const accounts = (await eth.request({ method: 'eth_accounts' })) as string[];
        if (cancelled) return;
        if (!accounts || accounts.length === 0) {
          setWalletAddress(null);
          setWalletBalance(null);
          return;
        }
        const addr = ethers.getAddress(accounts[0]);
        const chainHex = (await eth.request({ method: 'eth_chainId' })) as string;
        const chainNum = parseInt(chainHex, 16);
        const provider = new ethers.BrowserProvider(eth);
        const bal = await provider.getBalance(addr);
        if (cancelled) return;
        setWalletAddress(addr);
        setWalletChainId(chainNum);
        setWalletBalance(Number(ethers.formatEther(bal)).toFixed(4));
      } catch {
        // Silent background sync error
      }
    };

    const handleAccounts = () => {
      void sync();
    };
    const handleChain = () => {
      void sync();
    };

    const attachListeners = () => {
      const next = getEthereumProvider();
      if (!next || next === boundProvider) return;
      if (boundProvider?.removeListener) {
        boundProvider.removeListener('accountsChanged', handleAccounts);
        boundProvider.removeListener('chainChanged', handleChain);
      }
      boundProvider = next;
      if (boundProvider.on) {
        boundProvider.on('accountsChanged', handleAccounts);
        boundProvider.on('chainChanged', handleChain);
      }
      void sync(boundProvider);
    };

    const stopDiscovery = initWalletDiscovery(() => {
      if (!cancelled) attachListeners();
    });

    attachListeners();

    return () => {
      cancelled = true;
      stopDiscovery();
      boundProvider?.removeListener?.('accountsChanged', handleAccounts);
      boundProvider?.removeListener?.('chainChanged', handleChain);
    };
  }, []);

  const handleConnectWallet = async (): Promise<string | null> => {
    const eth = getEthereumProvider();
    if (!eth) {
      pushToast({
        variant: 'error',
        title: 'MetaMask not detected',
        description: 'Install MetaMask or an EVM wallet to connect on LitVM LiteForge.',
      });
      return null;
    }

    setWalletConnecting(true);
    try {
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
      if (!accounts || accounts.length === 0) {
        throw new Error('No wallet account returned.');
      }
      await switchOrAddLitVMNetwork(eth);
      const addr = ethers.getAddress(accounts[0]);
      setWalletAddress(addr);
      setWalletChainId(LITVM_NETWORK.chainId);

      const provider = new ethers.BrowserProvider(eth);
      const bal = await provider.getBalance(addr);
      setWalletBalance(Number(ethers.formatEther(bal)).toFixed(4));

      setDraft((prev) =>
        prev.payer === INITIAL_DRAFT.payer ? { ...prev, payer: addr, feeRecipient: addr } : prev
      );
      pushToast({
        variant: 'success',
        title: 'Connected to LitVM LiteForge',
        description: `Chain ${LITVM_NETWORK.chainId} · ${addr.slice(0, 6)}…${addr.slice(-4)}`,
      });
      return addr;
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        title: 'Wallet connection failed',
        description: formatReadableError(err),
      });
      return null;
    } finally {
      setWalletConnecting(false);
    }
  };

  const handleSwitchNetwork = async () => {
    const eth = getEthereumProvider();
    if (!eth) return;
    try {
      await switchOrAddLitVMNetwork(eth);
      const chainHex = (await eth.request({ method: 'eth_chainId' })) as string;
      setWalletChainId(parseInt(chainHex, 16));
      pushToast({
        variant: 'success',
        title: 'Switched to LitVM LiteForge',
        description: `Active chain ID: ${LITVM_NETWORK.chainId}`,
      });
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        title: 'Network switch failed',
        description: formatReadableError(err),
      });
    }
  };

  const handleDeployTemplate = (templateId: EscrowTemplateId) => {
    const meta = getTemplateMeta(templateId);
    setDraft((prev) => ({
      ...prev,
      templateId,
      payer: walletAddress || prev.payer,
      arbiterFeeBps: meta.requiresArbiter
        ? prev.arbiterFeeBps || meta.defaultArbiterFeeBps
        : 0,
    }));
    setDeployOpen(true);
  };

  const handlePreviewTemplate = (templateId: EscrowTemplateId) => {
    const meta = getTemplateMeta(templateId);
    setDraft((prev) => ({
      ...prev,
      templateId,
      arbiterFeeBps: meta.requiresArbiter
        ? prev.arbiterFeeBps || meta.defaultArbiterFeeBps
        : 0,
    }));
    setActiveTab('dashboard');
  };

  const handleApplyParsedTerms = (parsed: ParsedEscrowTerms, openDeployImmediately: boolean) => {
    const deadlineIso = new Date(parsed.refundDeadline * 1000).toISOString().slice(0, 16);
    setDraft((prev) => ({
      ...prev,
      templateId: parsed.recommendedTemplate,
      payer: walletAddress || prev.payer,
      amount: parsed.suggestedAmountZkLtc || prev.amount,
      protocolFeeBps: parsed.protocolFeeBps,
      arbiterFeeBps: parsed.arbiterEnabled ? parsed.arbiterFeeBps : 0,
      deadlineIso,
      milestones: parsed.milestones.map((m) => ({
        percentage: m.percentage,
        condition: m.condition,
        deadline: m.deadline,
      })),
    }));

    if (openDeployImmediately) {
      setDeployOpen(true);
    } else {
      setActiveTab('dashboard');
    }
  };

  const handleAddEscrow = (newEscrow: StoredEscrow) => {
    setEscrows((prev) => {
      const next = [newEscrow, ...prev];
      saveStoredEscrows(next);
      return next;
    });
    setSelectedEscrowId(newEscrow.id);
    setActiveTab('escrows');
  };

  const handleUpdateEscrow = (updated: StoredEscrow) => {
    setEscrows((prev) => {
      const next = prev.map((e) => (e.id === updated.id ? updated : e));
      saveStoredEscrows(next);
      return next;
    });
  };

  const handleRemoveEscrow = (id: string) => {
    setEscrows((prev) => {
      const next = prev.filter((e) => e.id !== id);
      saveStoredEscrows(next);
      return next;
    });
    pushToast({
      variant: 'info',
      title: 'Removed from local list',
      description: 'On-chain contract state remains unaffected.',
      durationMs: 2500,
    });
  };

  const isConnectedLitVM =
    walletAddress !== null && walletChainId === LITVM_NETWORK.chainId;
  const isWrongNetwork =
    walletAddress !== null && walletChainId !== null && walletChainId !== LITVM_NETWORK.chainId;

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0B] text-[#F5F5F7]">
      {/* Dismissible Testnet Banner at Very Top */}
      {bannerVisible && (
        <div className="bg-[#F59E0B]/[0.08] border-b border-[#F59E0B]/20 px-4 py-1.5 text-xs">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[#F59E0B]/90 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" />
              <span className="truncate font-medium">
                LitVM Testnet — zkLTC has no real value
              </span>
              <span className="hidden sm:inline text-[#F59E0B]/40" aria-hidden="true">
                ·
              </span>
              <a
                href={LITVM_NETWORK.faucetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1 text-[#F59E0B] hover:text-[#FDE68A] transition-colors whitespace-nowrap"
              >
                Get test zkLTC
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <button
              type="button"
              onClick={() => setBannerVisible(false)}
              aria-label="Dismiss testnet warning banner"
              className="p-1 text-[#F59E0B]/70 hover:text-[#F59E0B] rounded transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Workspace Body */}
      <div className="flex-1 flex min-h-0">
        {/* Persistent Desktop Sidebar (240px) */}
        <aside className="hidden md:flex md:flex-col w-[240px] shrink-0 border-r border-white/[0.08] bg-[#0A0A0B]">
          {/* Logo Lockup */}
          <div className="h-16 px-5 flex items-center gap-2.5 border-b border-white/[0.08]">
            <button
              type="button"
              onClick={() => setActiveTab('templates')}
              className="flex items-center gap-2.5 text-left cursor-pointer group"
            >
              <EscrowGateLogo className="w-7 h-7 shrink-0" />
              <span className="font-semibold text-[16px] tracking-[-0.02em] text-[#F5F5F7]">
                EscrowKit
              </span>
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider rounded bg-[#1C1C1F] text-[#C6F432] border border-[#C6F432]/25">
                LitVM
              </span>
            </button>
          </div>

          {/* Nav Links */}
          <nav className="flex-1 py-4 px-3 space-y-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-md text-[14px] font-medium transition-all duration-150 cursor-pointer ${
                    active
                      ? 'bg-[#141416] text-[#F5F5F7]'
                      : 'text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#141416]/60'
                  }`}
                >
                  {/* Electric lime left-border active indicator */}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#C6F432]"
                    />
                  )}
                  <span className="flex items-center gap-2.5 pl-1 whitespace-nowrap">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active
                          ? item.id === 'assistant'
                            ? 'text-[#8B5CF6]'
                            : 'text-[#C6F432]'
                          : 'text-[#71717A]'
                      }`}
                    />
                    {item.label}
                  </span>
                  {item.id === 'escrows' && (
                    <span className="font-mono tabular-nums text-[12px] text-[#71717A]">
                      {escrows.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Subtle Network Footer Links */}
          <div className="p-4 border-t border-white/[0.08] space-y-2 text-xs">
            <div className="flex items-center justify-between text-[#71717A]">
              <span>Explorer</span>
              <a
                href={LITVM_NETWORK.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors"
              >
                liteforge
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center justify-between text-[#71717A]">
              <span>Faucet</span>
              <a
                href={LITVM_NETWORK.faucetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors"
              >
                zkLTC
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Bar */}
          <header className="h-16 px-4 md:px-8 border-b border-white/[0.08] bg-[#0A0A0B]/95 backdrop-blur-xs sticky top-0 z-30 flex items-center justify-between gap-4">
            {/* Left: Mobile Logo + Network Indicator Pill */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex md:hidden items-center gap-2 shrink-0">
                <EscrowGateLogo className="w-6 h-6 shrink-0" />
                <span className="font-semibold text-[15px] tracking-[-0.02em] text-[#F5F5F7]">
                  EscrowKit
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#1C1C1F] text-[#C6F432] border border-[#C6F432]/25">
                  LitVM
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isWrongNetwork) void handleSwitchNetwork();
                }}
                disabled={!isWrongNetwork}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono border transition-colors whitespace-nowrap ${
                  isWrongNetwork
                    ? 'bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#F59E0B] hover:bg-[#F59E0B]/15 cursor-pointer'
                    : 'bg-[#141416] border-white/[0.08] text-[#A1A1AA] cursor-default'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isConnectedLitVM
                      ? 'bg-[#22C55E]'
                      : isWrongNetwork
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#71717A]'
                  }`}
                />
                <span className="hidden sm:inline">
                  {isWrongNetwork
                    ? `Wrong Network · Switch to Chain ${LITVM_NETWORK.chainId}`
                    : `${LITVM_NETWORK.name} · Chain ${LITVM_NETWORK.chainId}`}
                </span>
                <span className="sm:hidden">
                  {isWrongNetwork ? `Switch 4441` : `Chain 4441`}
                </span>
              </button>
            </div>

            {/* Right: Connected Wallet with Identicon or Connect CTA */}
            <div className="flex items-center gap-3 shrink-0">
              {walletAddress ? (
                <div className="flex items-center gap-2.5 pl-2.5 pr-3 py-1.5 rounded-full bg-[#141416] border border-white/[0.08] hover:border-white/[0.16] transition-colors duration-150">
                  <Identicon address={walletAddress} size={22} />
                  {walletBalance !== null && (
                    <span className="hidden sm:inline font-mono tabular-nums text-[13px] text-[#A1A1AA] whitespace-nowrap">
                      {walletBalance} {LITVM_NETWORK.currencySymbol}
                    </span>
                  )}
                  <span
                    className="hidden sm:inline text-white/[0.12]"
                    aria-hidden="true"
                  >
                    |
                  </span>
                  <CopyableAddress value={walletAddress} showExplorer />
                </div>
              ) : (
                <button
                  type="button"
                  disabled={walletConnecting}
                  onClick={() => void handleConnectWallet()}
                  className="inline-flex items-center gap-2 px-4 min-h-[40px] md:min-h-[36px] text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] active:scale-[0.99] disabled:opacity-50 rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  {walletConnecting ? 'Connecting…' : 'Connect Wallet'}
                </button>
              )}
            </div>
          </header>

          {/* Centered Content Container (max-w-1200px, 32px desktop padding, extra bottom pad for mobile tab bar) */}
          <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 md:py-8 pb-24 md:pb-12">
            <div className="max-w-[1200px] mx-auto">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                >
                  {activeTab === 'templates' && (
                    <TemplatesView
                      onDeployTemplate={handleDeployTemplate}
                      onPreviewTemplate={handlePreviewTemplate}
                    />
                  )}
                  {activeTab === 'dashboard' && (
                    <DashboardView
                      draft={draft}
                      onChangeDraft={setDraft}
                      connectedAddress={walletAddress}
                      escrows={escrows}
                      onOpenDeploy={() => setDeployOpen(true)}
                      onManageEscrow={(id) => {
                        setSelectedEscrowId(id);
                        setActiveTab('escrows');
                      }}
                    />
                  )}
                  {activeTab === 'assistant' && (
                    <AiAssistantView onApplyParsedTerms={handleApplyParsedTerms} />
                  )}
                  {activeTab === 'escrows' && (
                    <MyEscrowsView
                      escrows={escrows}
                      selectedEscrowId={selectedEscrowId}
                      onSelectEscrow={setSelectedEscrowId}
                      onUpdateEscrow={handleUpdateEscrow}
                      onAddEscrow={handleAddEscrow}
                      onRemoveEscrow={handleRemoveEscrow}
                      onOpenDeploy={() => setDeployOpen(true)}
                      onBrowseTemplates={() => setActiveTab('templates')}
                      connectedAddress={walletAddress}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar (<768px) — min 44px touch targets */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0A0A0B]/95 backdrop-blur-md border-t border-white/[0.08] px-2 py-1"
      >
        <div className="grid grid-cols-4 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#C6F432] bg-[#141416]' : 'text-[#A1A1AA]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    active && item.id === 'assistant' ? 'text-[#8B5CF6]' : ''
                  }`}
                />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* LitVM Contract Deployment Modal */}
      <DeployModal
        open={deployOpen}
        onClose={() => setDeployOpen(false)}
        draft={draft}
        onChangeDraft={setDraft}
        connectedAddress={walletAddress}
        onConnectWallet={handleConnectWallet}
        onDeployed={handleAddEscrow}
      />
    </div>
  );
}

export function EscrowKitApp() {
  return (
    <ToastProvider>
      <EscrowKitWorkspace />
    </ToastProvider>
  );
}
