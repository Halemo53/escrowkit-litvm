'use client';

import { useMemo } from 'react';

interface IdenticonProps {
  address: string;
  size?: number;
  className?: string;
}

const PALETTE = ['#C6F432', '#8B5CF6', '#22C55E', '#38BDF8', '#F59E0B', '#E4E4E7'];

export function Identicon({ address, size = 22, className = '' }: IdenticonProps) {
  const pattern = useMemo(() => {
    const clean = (address || '0x0000000000').toLowerCase().replace(/^0x/, '');
    let seed = 0;
    for (let i = 0; i < clean.length; i++) {
      seed = (seed * 31 + clean.charCodeAt(i)) >>> 0;
    }
    const primary = PALETTE[seed % PALETTE.length];
    const secondary = PALETTE[(seed >> 3) % PALETTE.length];

    // 5x5 symmetric geometric grid
    const cells: { x: number; y: number; fill: string }[] = [];
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 3; x++) {
        const bit = ((seed >> ((y * 3 + x) % 24)) ^ (clean.charCodeAt((y * 3 + x) % clean.length) || 0)) & 1;
        if (bit === 1) {
          const fill = (x + y) % 2 === 0 ? primary : secondary;
          cells.push({ x, y, fill });
          if (x < 2) {
            cells.push({ x: 4 - x, y, fill });
          }
        }
      }
    }
    return cells;
  }, [address]);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 5 5"
      aria-hidden="true"
      className={`rounded-full bg-[#1C1C1F] border border-white/[0.12] shrink-0 p-[2px] ${className}`}
    >
      {pattern.map((c, idx) => (
        <rect key={idx} x={c.x} y={c.y} width={1} height={1} rx={0.18} fill={c.fill} />
      ))}
    </svg>
  );
}
