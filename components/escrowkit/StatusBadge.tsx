'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  Slash,
} from 'lucide-react';
import { type StoredEscrow } from '@/lib/litvm';

export type DisplayEscrowStatus =
  | 'Funded'
  | 'In Progress'
  | 'Released'
  | 'Refunded'
  | 'Disputed';

export function getDisplayStatus(escrow: StoredEscrow): DisplayEscrowStatus {
  if (escrow.state === 'Disputed') return 'Disputed';
  if (escrow.state === 'Completed') return 'Released';
  if (escrow.state === 'Refunded' || escrow.state === 'Cancelled') return 'Refunded';
  if (escrow.state === 'Funded') {
    const released = parseFloat(escrow.releasedAmount) || 0;
    return released > 0 ? 'In Progress' : 'Funded';
  }
  // Created (awaiting fund) falls under Funded filter bucket or displays Created
  return 'Funded';
}

interface StatusBadgeProps {
  escrow: StoredEscrow;
}

export function StatusBadge({ escrow }: StatusBadgeProps) {
  // Show exact semantic label + icon (never color alone)
  if (escrow.state === 'Created') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/[0.06] text-[#A1A1AA] border border-white/[0.08] whitespace-nowrap">
        <Clock className="w-3 h-3 shrink-0" />
        Awaiting Fund
      </span>
    );
  }

  if (escrow.state === 'Cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F59E0B]/10 text-[#F59E0B] border border-[#F59E0B]/25 whitespace-nowrap">
        <Slash className="w-3 h-3 shrink-0" />
        Cancelled
      </span>
    );
  }

  const display = getDisplayStatus(escrow);

  switch (display) {
    case 'Released':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#22C55E]/12 text-[#22C55E] border border-[#22C55E]/25 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Released
        </span>
      );
    case 'In Progress':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#C6F432]/12 text-[#C6F432] border border-[#C6F432]/25 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" />
          In Progress
        </span>
      );
    case 'Funded':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#8B5CF6]/12 text-[#A78BFA] border border-[#8B5CF6]/25 whitespace-nowrap">
          <Lock className="w-3 h-3 shrink-0" />
          Funded
        </span>
      );
    case 'Refunded':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F59E0B]/12 text-[#F59E0B] border border-[#F59E0B]/25 whitespace-nowrap">
          <RotateCcw className="w-3 h-3 shrink-0" />
          Refunded
        </span>
      );
    case 'Disputed':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EF4444]/12 text-[#EF4444] border border-[#EF4444]/25 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          Disputed
        </span>
      );
  }
}
