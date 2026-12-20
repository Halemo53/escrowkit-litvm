'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { explorerAddressUrl, explorerTxUrl, truncateAddress } from '@/lib/litvm';
import { useToast } from './ToastContext';

interface CopyableAddressProps {
  value: string;
  type?: 'address' | 'tx';
  showExplorer?: boolean;
  startChars?: number;
  endChars?: number;
  className?: string;
}

export function CopyableAddress({
  value,
  type = 'address',
  showExplorer = false,
  startChars = 6,
  endChars = 4,
  className = '',
}: CopyableAddressProps) {
  const [copied, setCopied] = useState(false);
  const { pushToast } = useToast();

  if (!value) {
    return <span className="font-mono text-[13px] text-[#71717A]">—</span>;
  }

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      pushToast({
        variant: 'success',
        title: type === 'tx' ? 'Transaction hash copied' : 'Address copied',
        description: truncateAddress(value, 10, 8),
        durationMs: 2200,
      });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      pushToast({
        variant: 'error',
        title: 'Clipboard unavailable',
        description: 'Copy the address manually from the explorer.',
        durationMs: 2600,
      });
    }
  };

  const explorerHref = type === 'tx' ? explorerTxUrl(value) : explorerAddressUrl(value);

  return (
    <span className={`inline-flex items-center gap-1 font-mono tabular-nums text-[13px] ${className}`}>
      <button
        type="button"
        onClick={handleCopy}
        title={`Click to copy ${value}`}
        aria-label={`Copy ${type} ${value}`}
        className="inline-flex items-center gap-1.5 rounded px-1 -mx-1 py-0.5 text-[#F5F5F7] hover:text-[#C6F432] hover:bg-white/[0.04] transition-colors duration-150 cursor-pointer"
      >
        <span>{truncateAddress(value, startChars, endChars)}</span>
        {copied ? (
          <Check className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
        ) : (
          <Copy className="w-3 h-3 text-[#71717A] shrink-0" />
        )}
      </button>
      {showExplorer && (
        <a
          href={explorerHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title="Open in LitVM Explorer"
          aria-label="Open in LitVM Explorer"
          className="inline-flex items-center justify-center p-1 rounded text-[#71717A] hover:text-[#F5F5F7] hover:bg-white/[0.06] transition-colors duration-150"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      )}
    </span>
  );
}
