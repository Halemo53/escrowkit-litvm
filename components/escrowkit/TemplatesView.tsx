'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ESCROW_TEMPLATES,
  getCompiledArtifact,
  type EscrowTemplateId,
} from '@/lib/contracts/templates';
import { SolidityCodeBlock } from './SolidityCodeBlock';
import { useToast } from './ToastContext';

interface TemplatesViewProps {
  onDeployTemplate: (templateId: EscrowTemplateId) => void;
  onPreviewTemplate: (templateId: EscrowTemplateId) => void;
}

export function TemplatesView({ onDeployTemplate, onPreviewTemplate }: TemplatesViewProps) {
  const { pushToast } = useToast();
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [viewerTab, setViewerTab] = useState<Record<string, 'solidity' | 'abi'>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleExpand = (id: EscrowTemplateId) => {
    setExpandedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (id: string, label: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      pushToast({
        variant: 'success',
        title: `${label} copied`,
        description: 'Ready to paste into your workspace.',
        durationMs: 2200,
      });
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      pushToast({
        variant: 'error',
        title: 'Copy failed',
        description: 'Clipboard access was blocked by the browser.',
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Section Heading */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
            Escrow Contract Templates
          </h1>
          <p className="text-[15px] text-[#A1A1AA] leading-relaxed">
            Pre-compiled, trust-minimized Solidity primitives for zkLTC and ERC-20 settlement on
            LitVM LiteForge. Hard 10% fee cap, reentrancy guards, zero admin access to funds.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-[#71717A] shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#22C55E]" />
          <span>3 Audited-Pattern Primitives · EVM Paris</span>
        </div>
      </div>

      {/* 2-Column Card Grid on Desktop, 1 on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {ESCROW_TEMPLATES.map((tpl) => {
          const isOpen = Boolean(expandedMap[tpl.id]);
          const activeTab = viewerTab[tpl.id] ?? 'solidity';
          const artifact = getCompiledArtifact(tpl.id);
          const displayedCode =
            activeTab === 'solidity' ? artifact.source : JSON.stringify(artifact.abi, null, 2);

          return (
            <div key={tpl.id} className={isOpen ? 'lg:col-span-2' : ''}>
              <article className="group rounded-xl border border-white/[0.08] hover:border-white/[0.16] bg-[#141416] transition-all duration-150 hover:-translate-y-0.5 overflow-hidden">
                <div className="p-6 space-y-5">
                  {/* Header: Title & Contract File */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
                        {tpl.name}
                      </h2>
                      <span className="font-mono text-xs text-[#71717A] shrink-0">
                        {tpl.contractName}.sol
                      </span>
                    </div>
                    <p className="text-[14px] text-[#A1A1AA] leading-relaxed line-clamp-2">
                      {tpl.tagline}. {tpl.description}
                    </p>
                  </div>

                  {/* Feature Pills Row */}
                  <div className="flex flex-wrap items-center gap-2">
                    {tpl.features.map((feat) => (
                      <span
                        key={feat}
                        className="px-2.5 py-1 rounded-full text-xs font-medium text-[#A1A1AA] bg-[#1C1C1F] border border-white/[0.08]"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>

                  {/* Spec Strip */}
                  <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/[0.08] text-xs">
                    <div>
                      <div className="text-[#71717A]">Fee Cap</div>
                      <div className="font-mono tabular-nums text-[#F5F5F7] mt-0.5">
                        {(tpl.maxProtocolFeeBps / 100).toFixed(0)}% max
                      </div>
                    </div>
                    <div>
                      <div className="text-[#71717A]">Arbiter</div>
                      <div className="font-mono tabular-nums text-[#F5F5F7] mt-0.5">
                        {tpl.requiresArbiter
                          ? `Max ${(tpl.maxArbiterFeeBps / 100).toFixed(0)}% fee`
                          : tpl.supportsArbiter
                            ? 'Optional'
                            : 'None'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#71717A]">Bytecode</div>
                      <div className="font-mono tabular-nums text-[#F5F5F7] mt-0.5">
                        {(tpl.bytecodeBytes / 1024).toFixed(1)} KB
                      </div>
                    </div>
                  </div>

                  {/* Action Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onDeployTemplate(tpl.id)}
                        className="inline-flex items-center gap-2 px-4 min-h-[40px] text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] active:scale-[0.99] rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <Rocket className="w-3.5 h-3.5" />
                        Deploy to LitVM
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewTemplate(tpl.id)}
                        className="inline-flex items-center gap-2 px-3.5 min-h-[40px] text-[13px] font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] hover:border-white/[0.16] rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#A1A1AA]" />
                        Simulate
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpand(tpl.id)}
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] text-[13px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] rounded-md transition-colors duration-150 whitespace-nowrap cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      View Solidity
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#C6F432]' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Collapsible Syntax-Highlighted Solidity / ABI Viewer */}
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden border-t border-white/[0.08] bg-[#0A0A0B]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-white/[0.08] bg-[#141416]/60">
                        <div className="flex items-center gap-1 p-0.5 bg-[#0A0A0B] border border-white/[0.08] rounded-md">
                          <button
                            type="button"
                            onClick={() =>
                              setViewerTab((prev) => ({ ...prev, [tpl.id]: 'solidity' }))
                            }
                            className={`px-3 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                              activeTab === 'solidity'
                                ? 'bg-[#1C1C1F] text-[#F5F5F7]'
                                : 'text-[#71717A] hover:text-[#F5F5F7]'
                            }`}
                          >
                            {tpl.contractName}.sol
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewerTab((prev) => ({ ...prev, [tpl.id]: 'abi' }))}
                            className={`px-3 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                              activeTab === 'abi'
                                ? 'bg-[#1C1C1F] text-[#F5F5F7]'
                                : 'text-[#71717A] hover:text-[#F5F5F7]'
                            }`}
                          >
                            ABI ({artifact.abi.length})
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="hidden md:inline text-xs font-mono text-[#71717A]">
                            {tpl.functions.join(' · ')}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `${tpl.id}-${activeTab}`,
                                activeTab === 'solidity' ? `${tpl.contractName}.sol` : 'Contract ABI',
                                displayedCode
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] hover:border-white/[0.16] rounded-md transition-colors cursor-pointer"
                          >
                            {copiedId === `${tpl.id}-${activeTab}` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="max-h-[420px] overflow-auto p-5">
                        <SolidityCodeBlock
                          code={displayedCode}
                          language={activeTab === 'solidity' ? 'solidity' : 'json'}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </article>
            </div>
          );
        })}
      </div>
    </div>
  );
}
