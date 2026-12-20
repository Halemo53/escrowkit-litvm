import { ethers } from 'ethers';
import { getCompiledArtifact, type EscrowConfigDraft, type EscrowTemplateId } from './contracts/templates';

export const LITVM_NETWORK = {
  name: 'LitVM LiteForge',
  chainId: 4441,
  chainIdHex: '0x1159',
  currencySymbol: 'zkLTC',
  currencyName: 'zkLTC',
  decimals: 18,
  rpcUrl: 'https://rpc.testnet.liteforge.zeeve.net/',
  explorerUrl: 'https://explorer.testnet.liteforge.zeeve.net',
  faucetUrl: 'https://faucet.testnet.liteforge.zeeve.net/',
} as const;

export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export type EscrowStateLabel =
  | 'Created'
  | 'Funded'
  | 'Disputed'
  | 'Completed'
  | 'Refunded'
  | 'Cancelled';

export const ESCROW_STATE_LABELS: EscrowStateLabel[] = [
  'Created',
  'Funded',
  'Disputed',
  'Completed',
  'Refunded',
  'Cancelled',
];

export interface StoredEscrow {
  id: string;
  address: string;
  txHash?: string;
  templateId: EscrowTemplateId;
  label: string;
  payer: string;
  payee: string;
  arbiter?: string;
  tokenAddress: string;
  feeRecipient: string;
  totalAmount: string;
  releasedAmount: string;
  protocolFeeBps: number;
  arbiterFeeBps: number;
  deadline: number; // unix seconds
  milestones: { percentage: number; condition: string; released: boolean }[];
  state: EscrowStateLabel;
  createdAt: number;
  isDemo: boolean;
}

export const STORAGE_KEY = 'escrowkit_deployed_escrows_v1';

export const SEED_DEMO_ESCROWS: StoredEscrow[] = [
  {
    id: 'demo-1',
    address: '0x7a4F91cE32dB8401C6e0E39A4f82B19d2038E4c1',
    txHash: '0x94d3b8a17e22c5f08d6c41a3e9f872b45d2c10a7f3e6b8914c5a2d0f7e81b203',
    templateId: 'dispute-safe',
    label: 'SDK Indexer Integration Grant',
    payer: '0x4E8a2F19cD7301b95A2e48c7B31D9E60F12a8C44',
    payee: '0x91bC03e7F54a28D106eB73c9A408f5E21d6C3B79',
    arbiter: '0x2F0d98A1eC457B3289dE01a4C67b3E58a9D12F06',
    tokenAddress: ZERO_ADDRESS,
    feeRecipient: '0x4E8a2F19cD7301b95A2e48c7B31D9E60F12a8C44',
    totalAmount: '12.5',
    releasedAmount: '6.25',
    protocolFeeBps: 100,
    arbiterFeeBps: 300,
    deadline: Math.floor(Date.now() / 1000) + 14 * 86400,
    milestones: [
      { percentage: 50, condition: 'Subgraph schema & testnet sync verified', released: true },
      { percentage: 50, condition: 'Production query benchmarks signed off', released: false },
    ],
    state: 'Funded',
    createdAt: Date.now() - 3 * 86400 * 1000,
    isDemo: true,
  },
  {
    id: 'demo-2',
    address: '0x3b8C20eA59F41d76E2b1C08A95d3E47f108A6D92',
    txHash: '0x4f71c2e9b8a30d516e28f9a4c7b310d8e6f2a549c1b8e307d4f6a29c1e5b8042',
    templateId: 'timeout-autorelease',
    label: 'Bridge Relayer Liquidity Retainer',
    payer: '0x82D14f0A9c36E5B217a8C94F03e6D25b1A7C8E30',
    payee: '0x5C7e91B4d20A83f61E9b40C2d7F83a51E6b2D408',
    arbiter: ZERO_ADDRESS,
    tokenAddress: ZERO_ADDRESS,
    feeRecipient: '0x82D14f0A9c36E5B217a8C94F03e6D25b1A7C8E30',
    totalAmount: '8.0',
    releasedAmount: '0',
    protocolFeeBps: 50,
    arbiterFeeBps: 0,
    deadline: Math.floor(Date.now() / 1000) + 5 * 86400,
    milestones: [
      { percentage: 100, condition: 'Auto-releases after 7-day verification window', released: false },
    ],
    state: 'Funded',
    createdAt: Date.now() - 2 * 86400 * 1000,
    isDemo: true,
  },
  {
    id: 'demo-3',
    address: '0x9e1A56dC83B20f47A1c9E34b85D60f21C7a4E8B5',
    txHash: '0x1c84a7d5e2f90b634a1e8c5d7f29b403e6a1c8d5f27b904e3a6c1d8f5b20e749',
    templateId: 'simple-milestone',
    label: 'ZK Proof Circuit Audit Tranche',
    payer: '0x6A3b80D2e91C47f50B2d83A6c1E49f70D5b2A814',
    payee: '0x1D9f42C8a50B73e61A4c90D2f8E53b17C6a4D920',
    tokenAddress: ZERO_ADDRESS,
    feeRecipient: '0x6A3b80D2e91C47f50B2d83A6c1E49f70D5b2A814',
    totalAmount: '25.0',
    releasedAmount: '25.0',
    protocolFeeBps: 150,
    arbiterFeeBps: 0,
    deadline: Math.floor(Date.now() / 1000) - 2 * 86400,
    milestones: [
      { percentage: 40, condition: 'Preliminary constraint audit report', released: true },
      { percentage: 60, condition: 'Final verification & mitigation sign-off', released: true },
    ],
    state: 'Completed',
    createdAt: Date.now() - 11 * 86400 * 1000,
    isDemo: true,
  },
];

export function truncateAddress(addr: string, start = 6, end = 4): string {
  if (!addr) return '';
  if (addr.length <= start + end + 2) return addr;
  return `${addr.slice(0, start)}…${addr.slice(-end)}`;
}

export function explorerTxUrl(txHash: string): string {
  return `${LITVM_NETWORK.explorerUrl}/tx/${txHash}`;
}

export function explorerAddressUrl(address: string): string {
  return `${LITVM_NETWORK.explorerUrl}/address/${address}`;
}

export interface EthereumProvider {
  isMetaMask?: boolean;
  isRabby?: boolean;
  isCoinbaseWallet?: boolean;
  isPhantom?: boolean;
  providers?: EthereumProvider[];
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
}

export interface DetectedWallet {
  id: string;
  name: string;
  rdns: string;
  icon?: string;
  installed: boolean;
  provider?: EthereumProvider;
  kind: 'metamask' | 'rabby' | 'coinbase' | 'other';
}

interface EIP6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

interface EIP6963AnnounceProviderEvent extends Event {
  detail: {
    info: EIP6963ProviderInfo;
    provider: EthereumProvider;
  };
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

const eip6963Providers = new Map<string, { info: EIP6963ProviderInfo; provider: EthereumProvider }>();
let preferredWalletProvider: EthereumProvider | null = null;

export function setPreferredWalletProvider(provider: EthereumProvider | null): void {
  preferredWalletProvider = provider;
}

export function initWalletDiscovery(onChange?: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleAnnounce = (event: Event) => {
    const detail = (event as EIP6963AnnounceProviderEvent).detail;
    if (!detail?.info?.uuid || !detail?.provider) return;
    eip6963Providers.set(detail.info.uuid, detail);
    onChange?.();
  };

  window.addEventListener('eip6963:announceProvider', handleAnnounce);
  try {
    window.dispatchEvent(new Event('eip6963:requestProvider'));
  } catch {
    // Ignore extension dispatch issues
  }

  return () => {
    window.removeEventListener('eip6963:announceProvider', handleAnnounce);
  };
}

function classifyWallet(name: string, rdns: string, p?: EthereumProvider): DetectedWallet['kind'] {
  const lower = `${name} ${rdns}`.toLowerCase();
  if (p?.isRabby || lower.includes('rabby')) return 'rabby';
  if (p?.isCoinbaseWallet || lower.includes('coinbase')) return 'coinbase';
  if ((p?.isMetaMask && !p?.isPhantom) || lower.includes('metamask')) return 'metamask';
  return 'other';
}

export function listDetectedWallets(): DetectedWallet[] {
  const found: DetectedWallet[] = [];
  const seenKinds = new Set<string>();

  if (typeof window !== 'undefined') {
    // 1. EIP-6963 announced providers (cleanest multi-wallet detection)
    for (const entry of eip6963Providers.values()) {
      const kind = classifyWallet(entry.info.name, entry.info.rdns, entry.provider);
      found.push({
        id: entry.info.uuid,
        name: entry.info.name,
        rdns: entry.info.rdns,
        icon: entry.info.icon,
        installed: true,
        provider: entry.provider,
        kind,
      });
      seenKinds.add(kind);
    }

    // 2. Fallback to window.ethereum / window.ethereum.providers
    try {
      const injected = window.ethereum;
      const legacyList = injected
        ? Array.isArray(injected.providers) && injected.providers.length > 0
          ? injected.providers
          : [injected]
        : [];

      legacyList.forEach((p, idx) => {
        const kind = classifyWallet('', '', p);
        if (seenKinds.has(kind) && kind !== 'other') return;
        const name =
          kind === 'rabby'
            ? 'Rabby Wallet'
            : kind === 'coinbase'
              ? 'Coinbase Wallet'
              : kind === 'metamask'
                ? 'MetaMask'
                : p.isPhantom
                  ? 'Phantom'
                  : `Injected Wallet #${idx + 1}`;
        found.push({
          id: `legacy-${kind}-${idx}`,
          name,
          rdns: `legacy.${kind}`,
          installed: true,
          provider: p,
          kind,
        });
        seenKinds.add(kind);
      });
    } catch {
      // Ignore throwing extension getters
    }
  }

  // Ensure MetaMask, Rabby, and Coinbase Wallet always appear in the selector
  const defaults: { kind: DetectedWallet['kind']; name: string; rdns: string }[] = [
    { kind: 'metamask', name: 'MetaMask', rdns: 'io.metamask' },
    { kind: 'rabby', name: 'Rabby Wallet', rdns: 'io.rabby' },
    { kind: 'coinbase', name: 'Coinbase Wallet', rdns: 'com.coinbase.wallet' },
  ];

  for (const def of defaults) {
    if (!seenKinds.has(def.kind)) {
      found.push({
        id: `missing-${def.kind}`,
        name: def.name,
        rdns: def.rdns,
        installed: false,
        kind: def.kind,
      });
    }
  }

  return found;
}

export async function pingLitVMRpc(): Promise<{
  reachable: boolean;
  blockNumber: number | null;
  latencyMs: number;
}> {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(LITVM_NETWORK.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'eth_blockNumber', params: [], id: 1 }),
      signal: controller.signal,
    });
    window.clearTimeout(timeout);
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start)
    );
    if (!res.ok) return { reachable: false, blockNumber: null, latencyMs };
    const data = (await res.json()) as { result?: string };
    const blockNumber = data?.result ? parseInt(data.result, 16) : null;
    return {
      reachable: typeof blockNumber === 'number' && Number.isFinite(blockNumber),
      blockNumber,
      latencyMs,
    };
  } catch {
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start)
    );
    return { reachable: false, blockNumber: null, latencyMs };
  }
}

export function getEthereumProvider(): EthereumProvider | null {
  if (typeof window === 'undefined') return null;

  if (preferredWalletProvider) {
    return preferredWalletProvider;
  }

  // Prefer EIP-6963 announced providers to avoid window.ethereum collisions
  if (eip6963Providers.size > 0) {
    const entries = Array.from(eip6963Providers.values());
    const metaMask = entries.find(
      (e) => e.info.rdns === 'io.metamask' || (e.provider.isMetaMask && !e.provider.isPhantom)
    );
    if (metaMask) return metaMask.provider;
    return entries[0].provider;
  }

  // Safely inspect legacy window.ethereum (and multi-provider array)
  try {
    const injected = window.ethereum;
    if (!injected) return null;
    if (Array.isArray(injected.providers) && injected.providers.length > 0) {
      const metaMask = injected.providers.find((p) => p.isMetaMask && !p.isPhantom);
      return metaMask ?? injected.providers[0];
    }
    return injected;
  } catch {
    return null;
  }
}

export async function switchOrAddLitVMNetwork(eth: EthereumProvider): Promise<void> {
  try {
    await eth.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: LITVM_NETWORK.chainIdHex }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    // 4902 = Unrecognized chain, or wallet reports missing chain
    if (code === 4902 || String(err).includes('4902') || String(err).toLowerCase().includes('unrecognized')) {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: LITVM_NETWORK.chainIdHex,
            chainName: LITVM_NETWORK.name,
            nativeCurrency: {
              name: LITVM_NETWORK.currencyName,
              symbol: LITVM_NETWORK.currencySymbol,
              decimals: LITVM_NETWORK.decimals,
            },
            rpcUrls: [LITVM_NETWORK.rpcUrl],
            blockExplorerUrls: [LITVM_NETWORK.explorerUrl],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export function getReadOnlyProvider(): ethers.JsonRpcProvider {
  return new ethers.JsonRpcProvider(LITVM_NETWORK.rpcUrl, {
    chainId: LITVM_NETWORK.chainId,
    name: LITVM_NETWORK.name,
  });
}

export function buildConstructorArgs(draft: EscrowConfigDraft): unknown[] {
  const payer = draft.payer.trim();
  const payee = draft.payee.trim();
  const arbiter = draft.arbiter.trim() || ZERO_ADDRESS;
  const token = draft.tokenAddress.trim() || ZERO_ADDRESS;
  const feeRecipient = draft.feeRecipient.trim() || payer;
  const amountWei = ethers.parseEther(draft.amount.trim());
  const deadlineUnix = BigInt(Math.floor(new Date(draft.deadlineIso).getTime() / 1000));

  // Ensure milestone bps sum cleanly to 10000
  const bpsList = draft.milestones.map((m) => Math.round(m.percentage * 100));
  const sum = bpsList.reduce((acc, v) => acc + v, 0);
  if (bpsList.length > 0 && sum !== 10000) {
    bpsList[bpsList.length - 1] += 10000 - sum;
  }

  if (draft.templateId === 'simple-milestone') {
    return [payer, payee, token, feeRecipient, draft.protocolFeeBps, deadlineUnix, amountWei, bpsList];
  }
  if (draft.templateId === 'dispute-safe') {
    return [
      payer,
      payee,
      arbiter,
      token,
      feeRecipient,
      draft.protocolFeeBps,
      draft.arbiterFeeBps,
      deadlineUnix,
      amountWei,
      bpsList,
    ];
  }
  // timeout-autorelease
  return [payer, payee, arbiter, token, feeRecipient, draft.protocolFeeBps, deadlineUnix, amountWei, bpsList];
}

export interface DeployCallbacks {
  onStatus: (status: 'signing' | 'broadcasting' | 'confirming', txHash?: string) => void;
}

export async function deployEscrowContract(
  draft: EscrowConfigDraft,
  callbacks?: DeployCallbacks
): Promise<{ address: string; txHash: string }> {
  const eth = getEthereumProvider();
  if (!eth) {
    throw new Error('MetaMask not detected. Install MetaMask or an EVM-compatible wallet to deploy to LitVM.');
  }

  await switchOrAddLitVMNetwork(eth);
  const provider = new ethers.BrowserProvider(eth);
  const signer = await provider.getSigner();

  const artifact = getCompiledArtifact(draft.templateId);
  const factory = new ethers.ContractFactory(artifact.abi as ethers.InterfaceAbi, artifact.bytecode, signer);
  const args = buildConstructorArgs(draft);

  callbacks?.onStatus('signing');
  const contract = await factory.deploy(...args);
  const deployTx = contract.deploymentTransaction();
  const txHash = deployTx?.hash ?? '';
  callbacks?.onStatus('broadcasting', txHash);

  callbacks?.onStatus('confirming', txHash);
  await contract.waitForDeployment();
  const address = await contract.getAddress();

  return { address, txHash };
}

export async function readEscrowOnChain(
  address: string,
  templateId: EscrowTemplateId
): Promise<{
  state: EscrowStateLabel;
  totalAmount: string;
  releasedAmount: string;
  remainingAmount: string;
  deadline: number;
  protocolFeeBps: number;
  milestoneCount: number;
  milestoneStates: { bps: number; released: boolean }[];
}> {
  const provider = getReadOnlyProvider();
  const artifact = getCompiledArtifact(templateId);
  const contract = new ethers.Contract(address, artifact.abi as ethers.InterfaceAbi, provider);

  const summary = await contract.getSummary();
  const stateIdx = Number(summary[0]);
  const totalWei: bigint = summary[1];
  const releasedWei: bigint = summary[2];
  const remainingWei: bigint = summary[3];
  const deadline = Number(summary[4]);
  const feeBps = Number(summary[5]);
  const milestoneCount = Number(summary[6]);

  const milestoneStates: { bps: number; released: boolean }[] = [];
  for (let i = 0; i < milestoneCount; i++) {
    const [bps, rel] = await Promise.all([contract.milestoneBps(i), contract.milestoneReleased(i)]);
    milestoneStates.push({ bps: Number(bps), released: Boolean(rel) });
  }

  return {
    state: ESCROW_STATE_LABELS[stateIdx] ?? 'Created',
    totalAmount: ethers.formatEther(totalWei),
    releasedAmount: ethers.formatEther(releasedWei),
    remainingAmount: ethers.formatEther(remainingWei),
    deadline,
    protocolFeeBps: feeBps,
    milestoneCount,
    milestoneStates,
  };
}

export async function executeEscrowAction(
  escrow: StoredEscrow,
  action: 'fund' | 'release' | 'refund' | 'dispute' | 'resolve' | 'agreeCancel' | 'autoRelease',
  params?: { milestoneIndex?: number; payeeShareBps?: number }
): Promise<{ txHash: string }> {
  const eth = getEthereumProvider();
  if (!eth) {
    throw new Error('MetaMask not detected. Connect a wallet to execute on-chain actions.');
  }

  await switchOrAddLitVMNetwork(eth);
  const provider = new ethers.BrowserProvider(eth);
  const signer = await provider.getSigner();
  const artifact = getCompiledArtifact(escrow.templateId);
  const contract = new ethers.Contract(escrow.address, artifact.abi as ethers.InterfaceAbi, signer);

  let tx: ethers.TransactionResponse;
  switch (action) {
    case 'fund': {
      const isNative = !escrow.tokenAddress || escrow.tokenAddress === ZERO_ADDRESS;
      tx = isNative
        ? await contract.fund({ value: ethers.parseEther(escrow.totalAmount) })
        : await contract.fund();
      break;
    }
    case 'release': {
      tx = await contract.release(params?.milestoneIndex ?? 0);
      break;
    }
    case 'refund': {
      tx = await contract.refund();
      break;
    }
    case 'dispute': {
      tx = await contract.dispute();
      break;
    }
    case 'resolve': {
      tx = await contract.resolve(params?.payeeShareBps ?? 5000);
      break;
    }
    case 'agreeCancel': {
      tx = await contract.agreeCancel();
      break;
    }
    case 'autoRelease': {
      tx = await contract.autoRelease();
      break;
    }
  }

  await tx.wait();
  return { txHash: tx.hash };
}

export function loadStoredEscrows(): StoredEscrow[] {
  if (typeof window === 'undefined') return SEED_DEMO_ESCROWS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_DEMO_ESCROWS;
    const parsed = JSON.parse(raw) as StoredEscrow[];
    if (!Array.isArray(parsed)) return SEED_DEMO_ESCROWS;
    // Always merge user's real escrows + demo escrows (without duplicating demo ids)
    const userReal = parsed.filter((e) => !e.isDemo);
    const savedDemo = parsed.filter((e) => e.isDemo);
    const demoList = savedDemo.length > 0 ? savedDemo : SEED_DEMO_ESCROWS;
    return [...userReal, ...demoList];
  } catch {
    return SEED_DEMO_ESCROWS;
  }
}

export function saveStoredEscrows(escrows: StoredEscrow[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(escrows));
  } catch {
    // Ignore quota errors
  }
}

export function formatReadableError(err: unknown): string {
  if (!err) return 'Unknown error';
  const e = err as { shortMessage?: string; reason?: string; message?: string; code?: string | number };
  if (e.code === 4001 || e.code === 'ACTION_REJECTED') {
    return 'Transaction rejected in wallet.';
  }
  if (e.shortMessage) return e.shortMessage;
  if (e.reason) return e.reason;
  if (e.message) return e.message.slice(0, 180);
  return String(err);
}
