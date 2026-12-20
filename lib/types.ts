import { type EscrowTemplateId } from './contracts/templates';

export interface ParsedEscrowTerms {
  milestones: {
    percentage: number;
    condition: string;
    deadline: string;
  }[];
  arbiterEnabled: boolean;
  arbiterFeeBps: number;
  protocolFeeBps: number;
  refundDeadline: number;
  autoReleaseEnabled: boolean;
  recommendedTemplate: EscrowTemplateId;
  suggestedAmountZkLtc?: string;
  summary: string;
  warnings: string[];
}
