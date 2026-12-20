'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Plus, Rocket, Trash2, X } from 'lucide-react';
import { type MarketplaceTemplate, type MilestonePreset } from '@/lib/contracts/marketplace';
import { type EscrowConfigDraft } from '@/lib/contracts/templates';

interface CloneCustomizeModalProps {
  template: MarketplaceTemplate | null;
  onClose: () => void;
  onConfirm: (customized: Partial<EscrowConfigDraft> & { templateId: MarketplaceTemplate['underlyingTemplateId']; label: string }) => void;
}

const SEGMENT_COLORS = ['#C6F432', '#8B5CF6', '#22C55E', '#38BDF8', '#F59E0B', '#EC4899'];

export function CloneCustomizeModal({
  template,
  onClose,
  onConfirm,
}: CloneCustomizeModalProps) {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [deadlineDays, setDeadlineDays] = useState(14);
  const [milestones, setMilestones] = useState<MilestonePreset[]>([]);
  const [syncedTemplateId, setSyncedTemplateId] = useState<string | null>(null);

  // Sync draft state when a new template opens (render-safe guard without useEffect)
  if (template && template.id !== syncedTemplateId) {
    setSyncedTemplateId(template.id);
    setLabel(`${template.name} Clone`);
    setAmount(template.defaultAmount);
    setDeadlineDays(template.defaultDeadlineDays);
    setMilestones(template.defaultMilestones.map((m) => ({ ...m })));
  } else if (!template && syncedTemplateId !== null) {
    setSyncedTemplateId(null);
  }

  const totalPct = milestones.reduce((acc, m) => acc + (Number(m.percentage) || 0), 0);
  const isValidSum = Math.abs(totalPct - 100) < 0.01;
  const isAmountValid = (parseFloat(amount) || 0) > 0;

  const handleAdd = () => {
    if (milestones.length >= 10) return;
    const count = milestones.length + 1;
    const even = Math.floor(100 / count);
    setMilestones((prev) =>
      Array.from({ length: count }, (_, idx) => ({
        percentage: idx === count - 1 ? 100 - even * (count - 1) : even,
        condition: prev[idx]?.condition || `Milestone ${idx + 1} deliverable`,
        triggerType: prev[idx]?.triggerType || 'manual',
      }))
    );
  };

  const handleRemove = (index: number) => {
    if (milestones.length <= 1) return;
    const next = milestones.filter((_, i) => i !== index);
    const sum = next.reduce((acc, m) => acc + m.percentage, 0);
    if (sum !== 100 && next.length > 0) {
      next[next.length - 1] = {
        ...next[next.length - 1],
        percentage: Math.max(1, next[next.length - 1].percentage + (100 - sum)),
      };
    }
    setMilestones(next);
  };

  const handleEvenSplit = () => {
    const count = milestones.length;
    const even = Math.floor(100 / count);
    setMilestones((prev) =>
      prev.map((m, idx) => ({
        ...m,
        percentage: idx === count - 1 ? 100 - even * (count - 1) : even,
      }))
    );
  };

  const handleDeploy = () => {
    if (!template || !isValidSum || !isAmountValid) return;
    const deadlineIso = new Date(Date.now() + Math.max(1, deadlineDays) * 86400 * 1000)
      .toISOString()
      .slice(0, 16);

    onConfirm({
      templateId: template.underlyingTemplateId,
      label: label.trim() || `${template.name} Clone`,
      amount: amount.trim(),
      protocolFeeBps: template.defaultProtocolFeeBps,
      arbiterFeeBps: template.requiresArbiter ? template.defaultArbiterFeeBps : 0,
      deadlineIso,
      milestones: milestones.map((m) => ({
        percentage: m.percentage,
        condition: m.condition.trim() || 'Milestone delivery verified',
      })),
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {template && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clone-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl border border-white/[0.12] bg-[#141416] rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-start justify-between gap-3">
              <div>
                <h2
                  id="clone-modal-title"
                  className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]"
                >
                  Clone & Customize — {template.name}
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">{template.deploymentNote}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close customize modal"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-[#71717A] hover:text-[#F5F5F7] hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Top Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                    Escrow Label
                  </label>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md text-[13px] text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                    Amount (zkLTC)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md font-mono tabular-nums text-[13px] text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                    Deadline (days)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="3650"
                    value={deadlineDays}
                    onChange={(e) => setDeadlineDays(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 bg-[#0A0A0B] border border-white/[0.08] rounded-md font-mono tabular-nums text-[13px] text-[#F5F5F7]"
                  />
                </div>
              </div>

              {/* Segmented Live Split Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#A1A1AA]">Milestone Split Allocation</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      isValidSum ? 'text-[#22C55E]' : 'text-[#EF4444]'
                    }`}
                  >
                    Total: {totalPct}%
                  </span>
                </div>
                <div className="h-3 w-full rounded-full overflow-hidden bg-[#0A0A0B] border border-white/[0.08] flex">
                  {milestones.map((m, idx) => (
                    <div
                      key={idx}
                      style={{
                        width: `${Math.max(0, Math.min(100, m.percentage))}%`,
                        backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
                      }}
                      className="h-full transition-all duration-150 first:rounded-l-full last:rounded-r-full"
                      title={`Milestone ${idx + 1}: ${m.percentage}%`}
                    />
                  ))}
                </div>
              </div>

              {/* Editable Tranches */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleEvenSplit}
                    className="text-xs text-[#A1A1AA] hover:text-[#F5F5F7] underline cursor-pointer"
                  >
                    Distribute evenly
                  </button>
                  <button
                    type="button"
                    onClick={handleAdd}
                    disabled={milestones.length >= 10}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#C6F432] hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Milestone
                  </button>
                </div>

                <div className="space-y-2.5">
                  {milestones.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
                        />
                        <input
                          type="text"
                          value={m.condition}
                          onChange={(e) =>
                            setMilestones((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, condition: e.target.value } : item
                              )
                            )
                          }
                          placeholder={`Milestone ${idx + 1} label`}
                          className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#141416] border border-white/[0.08] rounded text-[13px] text-[#F5F5F7]"
                        />
                        <span className="font-mono tabular-nums text-[13px] text-[#F5F5F7] w-12 text-right">
                          {m.percentage}%
                        </span>
                        {milestones.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemove(idx)}
                            aria-label={`Remove milestone ${idx + 1}`}
                            className="p-1.5 text-[#71717A] hover:text-[#EF4444] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={1}
                          max={100}
                          value={m.percentage}
                          aria-label={`Milestone ${idx + 1} percentage slider`}
                          onChange={(e) =>
                            setMilestones((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, percentage: Number(e.target.value) } : item
                              )
                            )
                          }
                          className="flex-1 accent-[#C6F432] cursor-pointer"
                        />
                        <select
                          value={m.triggerType}
                          onChange={(e) =>
                            setMilestones((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      triggerType: e.target.value as MilestonePreset['triggerType'],
                                    }
                                  : item
                              )
                            )
                          }
                          className="px-2 py-1 bg-[#141416] border border-white/[0.08] rounded text-xs text-[#A1A1AA]"
                        >
                          <option value="manual">Manual approval</option>
                          <option value="time">Time-based</option>
                          <option value="arbiter">Arbiter approval</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {!isValidSum && (
                <div className="flex items-center gap-2 text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-md px-3 py-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    Milestone percentages must sum to exactly 100% (currently {totalPct}%).
                  </span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-white/[0.08] bg-[#0A0A0B] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-[13px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!isValidSum || !isAmountValid}
                onClick={handleDeploy}
                className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] disabled:bg-[#1C1C1F] disabled:text-[#71717A] disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
              >
                <Rocket className="w-3.5 h-3.5" />
                Apply & Deploy to LitVM
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
