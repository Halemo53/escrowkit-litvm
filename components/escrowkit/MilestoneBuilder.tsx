'use client';

import { useRef, useState } from 'react';
import { AlertCircle, Check, Download, Plus, Trash2, Upload } from 'lucide-react';
import { type EscrowConfigDraft } from '@/lib/contracts/templates';
import { useToast } from './ToastContext';

interface MilestoneBuilderProps {
  draft: EscrowConfigDraft;
  onChangeDraft: (next: EscrowConfigDraft) => void;
}

type TriggerMode = 'manual' | 'time' | 'arbiter';

const SEGMENT_COLORS = [
  '#C6F432',
  '#8B5CF6',
  '#22C55E',
  '#38BDF8',
  '#F59E0B',
  '#EC4899',
  '#14B8A6',
  '#A78BFA',
  '#F97316',
  '#E4E4E7',
];

function inferTriggerMode(condition: string): TriggerMode {
  const lower = condition.toLowerCase();
  if (lower.includes('[time]') || lower.includes('auto-release') || lower.includes('cliff')) {
    return 'time';
  }
  if (lower.includes('[arbiter]') || lower.includes('multisig') || lower.includes('arbiter')) {
    return 'arbiter';
  }
  return 'manual';
}

export function MilestoneBuilder({ draft, onChangeDraft }: MilestoneBuilderProps) {
  const { pushToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const totalPct = draft.milestones.reduce((acc, m) => acc + (Number(m.percentage) || 0), 0);
  const isValid = Math.abs(totalPct - 100) < 0.01;

  const handleAdd = () => {
    if (draft.milestones.length >= 10) return;
    const count = draft.milestones.length + 1;
    const even = Math.floor(100 / count);
    const updated = Array.from({ length: count }, (_, idx) => ({
      percentage: idx === count - 1 ? 100 - even * (count - 1) : even,
      condition: draft.milestones[idx]?.condition || `Milestone ${idx + 1} deliverable`,
    }));
    onChangeDraft({ ...draft, milestones: updated });
  };

  const handleRemove = (index: number) => {
    if (draft.milestones.length <= 1) return;
    const remaining = draft.milestones.filter((_, i) => i !== index);
    const sum = remaining.reduce((acc, m) => acc + m.percentage, 0);
    if (sum !== 100 && remaining.length > 0) {
      remaining[remaining.length - 1] = {
        ...remaining[remaining.length - 1],
        percentage: Math.max(1, remaining[remaining.length - 1].percentage + (100 - sum)),
      };
    }
    onChangeDraft({ ...draft, milestones: remaining });
  };

  const handleEvenSplit = () => {
    const count = draft.milestones.length;
    const even = Math.floor(100 / count);
    onChangeDraft({
      ...draft,
      milestones: draft.milestones.map((m, idx) => ({
        ...m,
        percentage: idx === count - 1 ? 100 - even * (count - 1) : even,
      })),
    });
  };

  const handleExportJson = () => {
    const payload = {
      version: '1.0',
      templateId: draft.templateId,
      totalPercentage: totalPct,
      milestones: draft.milestones.map((m, idx) => ({
        index: idx,
        label: m.condition,
        percentage: m.percentage,
        releaseCondition: inferTriggerMode(m.condition),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `escrowkit-milestones-${draft.templateId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      variant: 'success',
      title: 'Milestone config exported',
      description: `Downloaded ${draft.milestones.length} milestones as JSON.`,
      durationMs: 2400,
    });
  };

  const applyImportedJson = (raw: string) => {
    setJsonError(null);
    try {
      const parsed = JSON.parse(raw) as {
        milestones?: { label?: string; condition?: string; percentage?: number; releaseCondition?: string }[];
      };
      if (!Array.isArray(parsed.milestones) || parsed.milestones.length === 0) {
        setJsonError('JSON must include a non-empty "milestones" array.');
        return;
      }
      const next = parsed.milestones.slice(0, 10).map((m, idx) => {
        const pct = Number(m.percentage);
        if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
          throw new Error(`Invalid percentage at milestone ${idx + 1}.`);
        }
        return {
          percentage: pct,
          condition: String(m.label || m.condition || `Milestone ${idx + 1}`).trim(),
        };
      });
      onChangeDraft({ ...draft, milestones: next });
      setImportOpen(false);
      setJsonInput('');
      pushToast({
        variant: 'success',
        title: 'Milestones imported',
        description: `Loaded ${next.length} milestone tranche(s).`,
      });
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON format.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      applyImportedJson(String(reader.result || ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section className="rounded-xl border border-white/[0.08] bg-[#141416] p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
            Interactive Milestone Builder
          </h2>
          <p className="text-[13px] text-[#A1A1AA] mt-0.5">
            Allocate payout tranches with sliders, assign release triggers, and export or import
            JSON configs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleEvenSplit}
            className="px-3 min-h-[34px] text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] bg-[#0A0A0B] border border-white/[0.08] rounded-md cursor-pointer"
          >
            Auto-Balance
          </button>
          <button
            type="button"
            onClick={() => setImportOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 min-h-[34px] text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#A1A1AA]" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 min-h-[34px] text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#C6F432]" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleAdd}
            disabled={draft.milestones.length >= 10}
            className="inline-flex items-center gap-1 px-3 min-h-[34px] text-xs font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] disabled:opacity-40 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
      </div>

      {/* Optional JSON Import Drawer */}
      {importOpen && (
        <div className="rounded-lg bg-[#0A0A0B] border border-white/[0.1] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#F5F5F7]">Paste Milestone JSON or upload file</span>
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="text-xs text-[#C6F432] hover:underline cursor-pointer"
              >
                Upload .json file
              </button>
            </div>
          </div>
          <textarea
            rows={4}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='{ "milestones": [{ "label": "Spec complete", "percentage": 50 }, { "label": "Final delivery", "percentage": 50 }] }'
            className="w-full px-3 py-2 bg-[#141416] border border-white/[0.08] rounded-md font-mono text-xs text-[#F5F5F7]"
          />
          {jsonError && <div className="text-xs text-[#EF4444]">{jsonError}</div>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setImportOpen(false);
                setJsonError(null);
              }}
              className="px-3 py-1.5 text-xs text-[#A1A1AA] hover:text-[#F5F5F7] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => applyImportedJson(jsonInput)}
              className="px-3 py-1.5 text-xs font-semibold bg-[#C6F432] text-[#0A0A0B] rounded cursor-pointer"
            >
              Apply Config
            </button>
          </div>
        </div>
      )}

      {/* Live Segmented Horizontal Split Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#A1A1AA]">Live Allocation Preview</span>
          <span
            className={`font-mono tabular-nums font-medium inline-flex items-center gap-1.5 ${
              isValid ? 'text-[#22C55E]' : 'text-[#EF4444]'
            }`}
          >
            {isValid ? <Check className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
            Total: {totalPct}% {isValid ? '(Ready)' : '(Must equal 100%)'}
          </span>
        </div>

        <div className="h-4 w-full rounded-full overflow-hidden bg-[#0A0A0B] border border-white/[0.08] flex">
          {draft.milestones.map((m, idx) => (
            <div
              key={idx}
              style={{
                width: `${Math.max(0, Math.min(100, m.percentage))}%`,
                backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
              }}
              title={`#${idx + 1} ${m.condition}: ${m.percentage}%`}
              className="h-full transition-all duration-150 first:rounded-l-full last:rounded-r-full border-r border-[#0A0A0B]/40 last:border-r-0"
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#A1A1AA]">
          {draft.milestones.map((m, idx) => (
            <span key={idx} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
              />
              <span>
                #{idx + 1} ({m.percentage}%)
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Milestone Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {draft.milestones.map((m, idx) => {
          const mode = inferTriggerMode(m.condition);
          return (
            <div
              key={idx}
              className="rounded-lg bg-[#0A0A0B] border border-white/[0.08] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
                  />
                  <input
                    type="text"
                    value={m.condition}
                    aria-label={`Milestone ${idx + 1} label`}
                    onChange={(e) => {
                      const updated = draft.milestones.map((item, i) =>
                        i === idx ? { ...item, condition: e.target.value } : item
                      );
                      onChangeDraft({ ...draft, milestones: updated });
                    }}
                    placeholder={`Milestone ${idx + 1} label`}
                    className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#141416] border border-white/[0.08] rounded text-[13px] text-[#F5F5F7]"
                  />
                </div>
                {draft.milestones.length > 1 && (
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
                  aria-label={`Milestone ${idx + 1} allocation slider`}
                  onChange={(e) => {
                    const updated = draft.milestones.map((item, i) =>
                      i === idx ? { ...item, percentage: Number(e.target.value) } : item
                    );
                    onChangeDraft({ ...draft, milestones: updated });
                  }}
                  className="flex-1 accent-[#C6F432] cursor-pointer"
                />
                <span className="font-mono tabular-nums text-[13px] font-semibold text-[#F5F5F7] w-11 text-right">
                  {m.percentage}%
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#71717A]">Release condition</span>
                <select
                  value={mode}
                  aria-label={`Milestone ${idx + 1} release condition`}
                  onChange={(e) => {
                    const nextMode = e.target.value as TriggerMode;
                    const cleaned = m.condition
                      .replace(/\s*\[(Manual|Time|Arbiter)\]\s*$/i, '')
                      .trim();
                    const tag =
                      nextMode === 'time'
                        ? ' [Time]'
                        : nextMode === 'arbiter'
                          ? ' [Arbiter]'
                          : '';
                    const updated = draft.milestones.map((item, i) =>
                      i === idx ? { ...item, condition: `${cleaned}${tag}` } : item
                    );
                    onChangeDraft({ ...draft, milestones: updated });
                  }}
                  className="px-2.5 py-1 bg-[#141416] border border-white/[0.08] rounded text-xs text-[#A1A1AA]"
                >
                  <option value="manual">Manual approval</option>
                  <option value="time">Time-based</option>
                  <option value="arbiter">Arbiter approval</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
