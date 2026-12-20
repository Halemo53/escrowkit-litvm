'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  GitFork,
  Rocket,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  MARKETPLACE_CATEGORIES,
  MARKETPLACE_TEMPLATES,
  type MarketplaceCategory,
  type MarketplaceTemplate,
} from '@/lib/contracts/marketplace';
import {
  getCompiledArtifact,
  type EscrowConfigDraft,
  type EscrowTemplateId,
} from '@/lib/contracts/templates';
import { CloneCustomizeModal } from './CloneCustomizeModal';
import { SolidityCodeBlock } from './SolidityCodeBlock';
import { useToast } from './ToastContext';

interface TemplatesViewProps {
  onDeployTemplate: (templateId: EscrowTemplateId, overrides?: Partial<EscrowConfigDraft>) => void;
  onPreviewTemplate: (templateId: EscrowTemplateId, overrides?: Partial<EscrowConfigDraft>) => void;
}

function buildDefaultOverrides(tpl: MarketplaceTemplate): Partial<EscrowConfigDraft> {
  return {
    amount: tpl.defaultAmount,
    protocolFeeBps: tpl.defaultProtocolFeeBps,
    arbiterFeeBps: tpl.requiresArbiter ? tpl.defaultArbiterFeeBps : 0,
    deadlineIso: new Date(Date.now() + tpl.defaultDeadlineDays * 86400 * 1000)
      .toISOString()
      .slice(0, 16),
    milestones: tpl.defaultMilestones.map((m) => ({
      percentage: m.percentage,
      condition: m.condition,
    })),
    label: tpl.name,
  };
}

export function TemplatesView({ onDeployTemplate, onPreviewTemplate }: TemplatesViewProps) {
  const { pushToast } = useToast();
  const [category, setCategory] = useState<MarketplaceCategory>('All');
  const [query, setQuery] = useState('');
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [viewerTab, setViewerTab] = useState<Record<string, 'solidity' | 'abi'>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cloneTarget, setCloneTarget] = useState<MarketplaceTemplate | null>(null);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MARKETPLACE_TEMPLATES.filter((tpl) => {
      const catMatch = category === 'All' || tpl.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.features.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  const toggleExpand = (id: string) => {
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

  const buildOverrides = buildDefaultOverrides;

  return (
    <div className="space-y-6">
      {/* Section Heading */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl md:text-[28px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
            Escrow Templates Marketplace
          </h1>
          <p className="text-[15px] text-[#A1A1AA] leading-relaxed">
            Browse verified, trust-minimized escrow blueprints for LitVM LiteForge. Clone and
            customize milestone splits or deploy directly with MetaMask, Rabby, or Coinbase Wallet.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-[#71717A] shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#22C55E]" />
          <span>{MARKETPLACE_TEMPLATES.length} Templates · Chain 4441</span>
        </div>
      </div>

      {/* Category Pills + Search Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter templates by category"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {MARKETPLACE_CATEGORIES.map((cat) => {
            const active = category === cat;
            const count =
              cat === 'All'
                ? MARKETPLACE_TEMPLATES.length
                : MARKETPLACE_TEMPLATES.filter((t) => t.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full text-xs font-medium border transition-all duration-150 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#C6F432] text-[#0A0A0B] border-[#C6F432] font-semibold'
                    : 'bg-[#141416] text-[#A1A1AA] border-white/[0.08] hover:border-white/[0.16] hover:text-[#F5F5F7]'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-[#0A0A0B]/70' : 'text-[#71717A]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search templates by name or description"
            placeholder="Search templates…"
            className="w-full pl-9 pr-8 py-2 bg-[#141416] border border-white/[0.08] hover:border-white/[0.16] rounded-lg text-[13px] text-[#F5F5F7] placeholder:text-[#71717A] transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#F5F5F7] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Empty Search Result */}
      {filteredTemplates.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-12 text-center space-y-3">
          <div className="text-[15px] font-semibold text-[#F5F5F7]">No templates match your filter</div>
          <p className="text-[13px] text-[#A1A1AA]">
            Try clearing the search query or selecting &ldquo;All&rdquo; categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              setQuery('');
            }}
            className="px-4 py-2 text-xs font-semibold text-[#0A0A0B] bg-[#C6F432] rounded-md cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        /* 2-Column Responsive Card Grid */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {filteredTemplates.map((tpl) => {
            const isOpen = Boolean(expandedMap[tpl.id]);
            const activeTab = viewerTab[tpl.id] ?? 'solidity';
            const artifact = getCompiledArtifact(tpl.underlyingTemplateId);
            const displayedCode =
              activeTab === 'solidity' ? artifact.source : JSON.stringify(artifact.abi, null, 2);

            return (
              <div key={tpl.id} className={isOpen ? 'lg:col-span-2' : ''}>
                <article className="group rounded-xl border border-white/[0.08] hover:border-white/[0.16] bg-[#141416] transition-all duration-150 hover:-translate-y-0.5 overflow-hidden">
                  <div className="p-6 space-y-4">
                    {/* Header: Name + Category Badge */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F5F5F7] truncate">
                            {tpl.name}
                          </h2>
                          {tpl.isNew && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 shrink-0">
                              New
                            </span>
                          )}
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#1C1C1F] text-[#C6F432] border border-[#C6F432]/25 whitespace-nowrap shrink-0">
                          {tpl.category}
                        </span>
                      </div>

                      <p className="text-[14px] text-[#A1A1AA] leading-relaxed">
                        {tpl.description}
                      </p>
                    </div>

                    {/* Feature Pills */}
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

                    {/* Specs Strip */}
                    <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/[0.08] text-xs">
                      <div>
                        <div className="text-[#71717A]">Base Contract</div>
                        <div className="font-mono text-[#F5F5F7] mt-0.5 truncate" title={tpl.contractName}>
                          {tpl.contractName}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#71717A]">Default Split</div>
                        <div className="font-mono tabular-nums text-[#F5F5F7] mt-0.5 truncate">
                          {tpl.defaultMilestones.map((m) => `${m.percentage}%`).join(' / ')}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#71717A]">Fee Cap</div>
                        <div className="font-mono tabular-nums text-[#F5F5F7] mt-0.5">
                          {(tpl.maxProtocolFeeBps / 100).toFixed(0)}% max
                        </div>
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onDeployTemplate(tpl.underlyingTemplateId, buildOverrides(tpl))}
                          className="inline-flex items-center gap-2 px-4 min-h-[40px] text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] active:scale-[0.99] rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
                        >
                          <Rocket className="w-3.5 h-3.5" />
                          Deploy to LitVM
                        </button>
                        <button
                          type="button"
                          onClick={() => setCloneTarget(tpl)}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-[13px] font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] hover:border-white/[0.16] rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
                        >
                          <GitFork className="w-3.5 h-3.5 text-[#8B5CF6]" />
                          Clone & Customize
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onPreviewTemplate(tpl.underlyingTemplateId, buildOverrides(tpl))}
                          aria-label={`Simulate ${tpl.name}`}
                          title="Preview in Dashboard"
                          className="p-2 text-[#A1A1AA] hover:text-[#F5F5F7] rounded-md hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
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
      )}

      {/* Clone & Customize Modal */}
      <CloneCustomizeModal
        template={cloneTarget}
        onClose={() => setCloneTarget(null)}
        onConfirm={(customized) => onDeployTemplate(customized.templateId, customized)}
      />
    </div>
  );
}
