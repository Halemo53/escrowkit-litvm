import { COMPILED_CONTRACTS, type EscrowTemplateId } from './compiled';

export type { EscrowTemplateId };

export interface EscrowTemplateMeta {
  id: EscrowTemplateId;
  name: string;
  contractName: string;
  tagline: string;
  description: string;
  features: string[];
  guarantees: string[];
  supportsArbiter: boolean;
  requiresArbiter: boolean;
  supportsAutoRelease: boolean;
  defaultProtocolFeeBps: number;
  defaultArbiterFeeBps: number;
  maxProtocolFeeBps: number;
  maxArbiterFeeBps: number;
  functions: string[];
  bytecodeBytes: number;
}

export const ESCROW_TEMPLATES: EscrowTemplateMeta[] = [
  {
    id: 'simple-milestone',
    name: 'Simple Milestone Escrow',
    contractName: COMPILED_CONTRACTS['simple-milestone'].contractName,
    tagline: 'Staged tranche releases with post-deadline payer refund',
    description:
      'Payer locks zkLTC or ERC-20 liquidity and releases funds across up to 10 predefined percentage milestones as deliverables are verified off-chain. Unreleased funds become refundable to the payer after the refund deadline.',
    features: [
      'Milestone tranche release',
      'Post-deadline refund',
      '10% protocol fee cap',
      'Mutual zero-fee cancellation',
    ],
    guarantees: [
      'No admin withdraw or owner role',
      'No pause-and-seize backdoor',
      'Reentrancy mutex on all payouts',
      'Immutable parties & fee caps',
    ],
    supportsArbiter: false,
    requiresArbiter: false,
    supportsAutoRelease: false,
    defaultProtocolFeeBps: 100, // 1.0%
    defaultArbiterFeeBps: 0,
    maxProtocolFeeBps: 1000, // 10%
    maxArbiterFeeBps: 0,
    functions: ['fund()', 'release(index)', 'refund()', 'dispute()', 'resolve(bps)', 'agreeCancel()'],
    bytecodeBytes: (COMPILED_CONTRACTS['simple-milestone'].bytecode.length - 2) / 2,
  },
  {
    id: 'dispute-safe',
    name: 'Dispute-Safe Escrow',
    contractName: COMPILED_CONTRACTS['dispute-safe'].contractName,
    tagline: 'Neutral arbiter resolution with 5% hard-capped fee',
    description:
      'Extends milestone escrow with an immutable third-party arbiter. If either party flags a dispute, the arbiter can split the remaining locked balance by basis points while earning a strictly bounded fee (max 5%).',
    features: [
      'Milestone tranche release',
      'Neutral arbiter split',
      '5% arbiter fee cap',
      '10% protocol fee cap',
      'Mutual cancellation',
    ],
    guarantees: [
      'Arbiter can only split on active dispute',
      'Arbiter fee hard-capped at 500 bps',
      'No admin withdraw or upgrade proxy',
      'Reentrancy guard on resolve & payout',
    ],
    supportsArbiter: true,
    requiresArbiter: true,
    supportsAutoRelease: false,
    defaultProtocolFeeBps: 100, // 1.0%
    defaultArbiterFeeBps: 250, // 2.5%
    maxProtocolFeeBps: 1000, // 10%
    maxArbiterFeeBps: 500, // 5%
    functions: ['fund()', 'release(index)', 'refund()', 'dispute()', 'resolve(bps)', 'agreeCancel()'],
    bytecodeBytes: (COMPILED_CONTRACTS['dispute-safe'].bytecode.length - 2) / 2,
  },
  {
    id: 'timeout-autorelease',
    name: 'Timeout Auto-Release Escrow',
    contractName: COMPILED_CONTRACTS['timeout-autorelease'].contractName,
    tagline: 'Optimistic payout to payee when deadline passes without dispute',
    description:
      'Protects payees against unresponsive payers. If the payer does not release milestones or open a dispute before the auto-release deadline, anyone can invoke autoRelease() to settle remaining funds to the payee.',
    features: [
      'Timeout auto-release',
      'Milestone tranche release',
      'Pre-deadline dispute window',
      '10% protocol fee cap',
      'Optional arbiter',
    ],
    guarantees: [
      'Permissionless autoRelease() after deadline',
      'Disputes blocked once timeout elapses',
      'No admin withdraw or seize controls',
      'Reentrancy protected transfers',
    ],
    supportsArbiter: true,
    requiresArbiter: false,
    supportsAutoRelease: true,
    defaultProtocolFeeBps: 100, // 1.0%
    defaultArbiterFeeBps: 0,
    maxProtocolFeeBps: 1000, // 10%
    maxArbiterFeeBps: 0,
    functions: ['fund()', 'release(index)', 'autoRelease()', 'refund()', 'dispute()', 'resolve(bps)', 'agreeCancel()'],
    bytecodeBytes: (COMPILED_CONTRACTS['timeout-autorelease'].bytecode.length - 2) / 2,
  },
];

export function getTemplateMeta(id: EscrowTemplateId): EscrowTemplateMeta {
  return ESCROW_TEMPLATES.find((t) => t.id === id) ?? ESCROW_TEMPLATES[0];
}

export function getCompiledArtifact(id: EscrowTemplateId) {
  return COMPILED_CONTRACTS[id];
}

export interface EscrowConfigDraft {
  templateId: EscrowTemplateId;
  payer: string;
  payee: string;
  arbiter: string;
  tokenAddress: string; // empty or 0x000...000 means native zkLTC
  feeRecipient: string;
  amount: string; // human string in zkLTC / token units
  protocolFeeBps: number;
  arbiterFeeBps: number;
  deadlineIso: string; // YYYY-MM-DDTHH:mm
  milestones: { percentage: number; condition: string; deadline?: string }[];
  label?: string;
}

export function generateEthersSnippet(draft: EscrowConfigDraft): string {
  const meta = getTemplateMeta(draft.templateId);
  const zeroAddr = '0x0000000000000000000000000000000000000000';
  const token = draft.tokenAddress.trim() || zeroAddr;
  const payer = draft.payer.trim() || '0xPayerAddress';
  const payee = draft.payee.trim() || '0xPayeeAddress';
  const arbiter = draft.arbiter.trim() || zeroAddr;
  const feeRecipient = draft.feeRecipient.trim() || payer;
  const deadlineUnix = Math.floor(new Date(draft.deadlineIso).getTime() / 1000) || Math.floor(Date.now() / 1000) + 7 * 86400;
  const milestoneBps = draft.milestones.map((m) => Math.round(m.percentage * 100));

  const argsLines =
    draft.templateId === 'simple-milestone'
      ? [
          `  "${payer}",`,
          `  "${payee}",`,
          `  "${token}",`,
          `  "${feeRecipient}",`,
          `  ${draft.protocolFeeBps},`,
          `  ${deadlineUnix}n,`,
          `  ethers.parseEther("${draft.amount || '1.0'}"),`,
          `  [${milestoneBps.join(', ')}]`,
        ]
      : draft.templateId === 'dispute-safe'
        ? [
            `  "${payer}",`,
            `  "${payee}",`,
            `  "${arbiter}",`,
            `  "${token}",`,
            `  "${feeRecipient}",`,
            `  ${draft.protocolFeeBps},`,
            `  ${draft.arbiterFeeBps},`,
            `  ${deadlineUnix}n,`,
            `  ethers.parseEther("${draft.amount || '1.0'}"),`,
            `  [${milestoneBps.join(', ')}]`,
          ]
        : [
            `  "${payer}",`,
            `  "${payee}",`,
            `  "${arbiter}",`,
            `  "${token}",`,
            `  "${feeRecipient}",`,
            `  ${draft.protocolFeeBps},`,
            `  ${deadlineUnix}n,`,
            `  ethers.parseEther("${draft.amount || '1.0'}"),`,
            `  [${milestoneBps.join(', ')}]`,
          ];

  const isNative = !draft.tokenAddress.trim() || draft.tokenAddress.trim() === zeroAddr;

  return `import { ethers } from "ethers";
import { ${meta.contractName}Artifact } from "@escrowkit/litvm";

// Connect to LitVM LiteForge Testnet (Chain ID 4441)
const provider = new ethers.BrowserProvider(window.ethereum);
const signer = await provider.getSigner();

const factory = new ethers.ContractFactory(
  ${meta.contractName}Artifact.abi,
  ${meta.contractName}Artifact.bytecode,
  signer
);

const escrow = await factory.deploy(
${argsLines.join('\n')}
);
await escrow.waitForDeployment();

// Fund the escrow (${isNative ? 'native zkLTC' : 'ERC-20 token — approve first'})
const fundTx = await escrow.fund(${isNative ? `{ value: ethers.parseEther("${draft.amount || '1.0'}") }` : ''});
await fundTx.wait();`;
}
