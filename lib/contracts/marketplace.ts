import {
  ESCROW_TEMPLATES,
  getCompiledArtifact,
  getTemplateMeta,
  type EscrowTemplateId,
  type EscrowTemplateMeta,
} from './templates';

export type MarketplaceCategory =
  | 'All'
  | 'Freelance'
  | 'DAO Grants'
  | 'B2B Contracts'
  | 'Token Vesting'
  | 'OTC Trades';

export const MARKETPLACE_CATEGORIES: MarketplaceCategory[] = [
  'All',
  'Freelance',
  'DAO Grants',
  'B2B Contracts',
  'Token Vesting',
  'OTC Trades',
];

export type MarketplaceTemplateId =
  | EscrowTemplateId
  | 'dao-grant'
  | 'token-vesting'
  | 'otc-trade'
  | 'bounty';

export interface MilestonePreset {
  percentage: number;
  condition: string;
  triggerType: 'manual' | 'time' | 'arbiter';
}

export interface MarketplaceTemplate extends Omit<EscrowTemplateMeta, 'id'> {
  id: MarketplaceTemplateId;
  underlyingTemplateId: EscrowTemplateId;
  category: Exclude<MarketplaceCategory, 'All'>;
  defaultMilestones: MilestonePreset[];
  defaultDeadlineDays: number;
  defaultAmount: string;
  isNew?: boolean;
  deploymentNote: string;
}

export const MARKETPLACE_TEMPLATES: MarketplaceTemplate[] = [
  // Existing 3 core templates (preserved exactly with underlying compiled IDs)
  {
    ...getTemplateMeta('simple-milestone'),
    id: 'simple-milestone',
    underlyingTemplateId: 'simple-milestone',
    category: 'Freelance',
    defaultAmount: '5.0',
    defaultDeadlineDays: 14,
    defaultMilestones: [
      { percentage: 40, condition: 'Initial deliverable & draft review', triggerType: 'manual' },
      { percentage: 60, condition: 'Final sign-off & asset handover', triggerType: 'manual' },
    ],
    deploymentNote: 'Deploys compiled SimpleMilestoneEscrow.sol directly to LitVM LiteForge.',
  },
  {
    ...getTemplateMeta('dispute-safe'),
    id: 'dispute-safe',
    underlyingTemplateId: 'dispute-safe',
    category: 'B2B Contracts',
    defaultAmount: '12.0',
    defaultDeadlineDays: 30,
    defaultMilestones: [
      { percentage: 50, condition: 'Architecture milestone verified', triggerType: 'manual' },
      { percentage: 50, condition: 'Production delivery approved', triggerType: 'arbiter' },
    ],
    deploymentNote: 'Deploys compiled DisputeSafeEscrow.sol with 5% hard-capped arbiter fee.',
  },
  {
    ...getTemplateMeta('timeout-autorelease'),
    id: 'timeout-autorelease',
    underlyingTemplateId: 'timeout-autorelease',
    category: 'Freelance',
    defaultAmount: '8.0',
    defaultDeadlineDays: 7,
    defaultMilestones: [
      { percentage: 100, condition: 'Auto-releases after 7-day review window', triggerType: 'time' },
    ],
    deploymentNote: 'Deploys compiled TimeoutAutoReleaseEscrow.sol with permissionless autoRelease().',
  },
  // 4 new marketplace templates mapped cleanly onto the existing verified ABIs
  {
    id: 'dao-grant',
    underlyingTemplateId: 'dispute-safe',
    name: 'DAO Grant Escrow',
    contractName: getCompiledArtifact('dispute-safe').contractName,
    tagline: 'Multisig-governed tranche payouts for ecosystem grants',
    description:
      'Releases treasury funds in staged tranches tied to milestone approval by a DAO multisig or designated arbiter. Unused funds remain recoverable or splittable if a grant stalls.',
    features: [
      'Multisig/arbiter gate',
      'Staged tranche release',
      '5% arbiter fee cap',
      'Mutual cancellation',
    ],
    guarantees: getTemplateMeta('dispute-safe').guarantees,
    supportsArbiter: true,
    requiresArbiter: true,
    supportsAutoRelease: false,
    defaultProtocolFeeBps: 50,
    defaultArbiterFeeBps: 100,
    maxProtocolFeeBps: 1000,
    maxArbiterFeeBps: 500,
    functions: getTemplateMeta('dispute-safe').functions,
    bytecodeBytes: getTemplateMeta('dispute-safe').bytecodeBytes,
    category: 'DAO Grants',
    defaultAmount: '25.0',
    defaultDeadlineDays: 60,
    defaultMilestones: [
      { percentage: 25, condition: 'Grant kickoff & technical spec approved', triggerType: 'arbiter' },
      { percentage: 35, condition: 'Testnet deployment & public demo', triggerType: 'arbiter' },
      { percentage: 40, condition: 'Mainnet readiness & documentation', triggerType: 'arbiter' },
    ],
    isNew: true,
    deploymentNote: 'Preset backed by DisputeSafeEscrow.sol — set your DAO multisig as the arbiter.',
  },
  {
    id: 'token-vesting',
    underlyingTemplateId: 'timeout-autorelease',
    name: 'Token Vesting Escrow',
    contractName: getCompiledArtifact('timeout-autorelease').contractName,
    tagline: 'Linear or cliff release schedules for team and investor allocations',
    description:
      'Locks zkLTC or ERC-20 allocations in a trust-minimized vault with staged cliff and linear release milestones. Post-deadline auto-release protects beneficiaries from stalled distributions.',
    features: [
      'Cliff + linear tranches',
      'Time-based auto-release',
      'ERC-20 & zkLTC support',
      'No admin seize path',
    ],
    guarantees: getTemplateMeta('timeout-autorelease').guarantees,
    supportsArbiter: true,
    requiresArbiter: false,
    supportsAutoRelease: true,
    defaultProtocolFeeBps: 0,
    defaultArbiterFeeBps: 0,
    maxProtocolFeeBps: 1000,
    maxArbiterFeeBps: 0,
    functions: getTemplateMeta('timeout-autorelease').functions,
    bytecodeBytes: getTemplateMeta('timeout-autorelease').bytecodeBytes,
    category: 'Token Vesting',
    defaultAmount: '50.0',
    defaultDeadlineDays: 90,
    defaultMilestones: [
      { percentage: 25, condition: 'Initial cliff unlock (Month 1)', triggerType: 'time' },
      { percentage: 25, condition: 'Linear tranche 2 (Month 2)', triggerType: 'time' },
      { percentage: 25, condition: 'Linear tranche 3 (Month 3)', triggerType: 'time' },
      { percentage: 25, condition: 'Final vesting unlock (Month 4)', triggerType: 'time' },
    ],
    isNew: true,
    deploymentNote: 'Preset backed by TimeoutAutoReleaseEscrow.sol with 0% default protocol fee.',
  },
  {
    id: 'otc-trade',
    underlyingTemplateId: 'dispute-safe',
    name: 'OTC Trade Escrow',
    contractName: getCompiledArtifact('dispute-safe').contractName,
    tagline: 'Peer-to-peer swap settlement with neutral counterparty protection',
    description:
      'Coordinates high-value atomic-style OTC desk trades where counterparty deposits are verified before simultaneous settlement release. Mutual cancel lets both sides unwind at zero penalty.',
    features: [
      'Atomic swap workflow',
      'Neutral desk arbiter',
      'Zero-fee mutual cancel',
      'Reentrancy guarded',
    ],
    guarantees: getTemplateMeta('dispute-safe').guarantees,
    supportsArbiter: true,
    requiresArbiter: true,
    supportsAutoRelease: false,
    defaultProtocolFeeBps: 25,
    defaultArbiterFeeBps: 50,
    maxProtocolFeeBps: 1000,
    maxArbiterFeeBps: 500,
    functions: getTemplateMeta('dispute-safe').functions,
    bytecodeBytes: getTemplateMeta('dispute-safe').bytecodeBytes,
    category: 'OTC Trades',
    defaultAmount: '100.0',
    defaultDeadlineDays: 3,
    defaultMilestones: [
      { percentage: 100, condition: 'Counterparty deposit verified — release simultaneously', triggerType: 'arbiter' },
    ],
    isNew: true,
    deploymentNote: 'Preset backed by DisputeSafeEscrow.sol — configure your OTC settlement desk as arbiter.',
  },
  {
    id: 'bounty',
    underlyingTemplateId: 'simple-milestone',
    name: 'Bounty Escrow',
    contractName: getCompiledArtifact('simple-milestone').contractName,
    tagline: 'Escrowed reward pool released once payer selects winning submission',
    description:
      'Pre-funds a single or split reward pool for open contributor submissions. When the payer selects the winning submission, funds release on-chain; unclaimed pools refund after the deadline.',
    features: [
      'Pre-funded prize pool',
      'Winner payout release',
      'Post-deadline refund',
      '10% fee cap',
    ],
    guarantees: getTemplateMeta('simple-milestone').guarantees,
    supportsArbiter: false,
    requiresArbiter: false,
    supportsAutoRelease: false,
    defaultProtocolFeeBps: 100,
    defaultArbiterFeeBps: 0,
    maxProtocolFeeBps: 1000,
    maxArbiterFeeBps: 0,
    functions: getTemplateMeta('simple-milestone').functions,
    bytecodeBytes: getTemplateMeta('simple-milestone').bytecodeBytes,
    category: 'DAO Grants',
    defaultAmount: '15.0',
    defaultDeadlineDays: 21,
    defaultMilestones: [
      { percentage: 70, condition: 'First-place winning submission selected', triggerType: 'manual' },
      { percentage: 30, condition: 'Runner-up / bonus integration submission', triggerType: 'manual' },
    ],
    isNew: true,
    deploymentNote: 'Preset backed by SimpleMilestoneEscrow.sol — assign winning payee before deploy or release.',
  },
];

export { ESCROW_TEMPLATES };

export function getMarketplaceTemplate(id: MarketplaceTemplateId): MarketplaceTemplate {
  return MARKETPLACE_TEMPLATES.find((t) => t.id === id) ?? MARKETPLACE_TEMPLATES[0];
}
