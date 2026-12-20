'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Info,
  Rocket,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { type ParsedEscrowTerms } from '@/lib/types';
import { getTemplateMeta } from '@/lib/contracts/templates';
import { useToast } from './ToastContext';

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  parsed?: ParsedEscrowTerms;
  error?: string;
}

interface AiAssistantViewProps {
  onApplyParsedTerms: (parsed: ParsedEscrowTerms, openDeployImmediately: boolean) => void;
}

const EXAMPLE_PROMPTS = [
  "Release 50% when the client confirms delivery, release the rest after 7 days, if there's a dispute let a neutral arbiter decide, cap the arbiter fee at 3%",
  'Lock 10 zkLTC across 3 milestones: 30% on spec approval, 40% on testnet deploy, 30% on audit sign-off. Refund unreleased funds after 30 days.',
  'Single payout of 5 zkLTC that automatically releases to the payee after 14 days if the payer does not open a dispute, with a 1% protocol fee.',
];

function StructuredJsonView({ data }: { data: Record<string, unknown> }) {
  const formatted = JSON.stringify(data, null, 2);
  const lines = formatted.split('\n');

  return (
    <pre className="font-mono text-[13px] leading-[1.65] overflow-x-auto">
      <code>
        {lines.map((line, idx) => {
          const keyMatch = /^(\s*)("[^"]+")(:\s*)(.*)$/.exec(line);
          if (keyMatch) {
            const [, indent, key, colon, rawVal] = keyMatch;
            const isBracket = rawVal === '{' || rawVal === '[' || rawVal === '{,' || rawVal === '[,';
            const isString = rawVal.startsWith('"');
            return (
              <div key={idx} className="whitespace-pre">
                <span>{indent}</span>
                <span className="text-[#A78BFA]">{key}</span>
                <span className="text-[#71717A]">{colon}</span>
                <span
                  className={
                    isBracket
                      ? 'text-[#71717A]'
                      : isString
                        ? 'text-[#F5F5F7]'
                        : 'text-[#C6F432]'
                  }
                >
                  {rawVal}
                </span>
              </div>
            );
          }
          return (
            <div key={idx} className="whitespace-pre text-[#71717A]">
              {line}
            </div>
          );
        })}
      </code>
    </pre>
  );
}

export function AiAssistantView({ onApplyParsedTerms }: AiAssistantViewProps) {
  const { pushToast } = useToast();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [latestParsed, setLatestParsed] = useState<ParsedEscrowTerms | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const idCounterRef = useRef(0);

  const nextId = (prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}-${idCounterRef.current}`;
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userEntry: ChatEntry = {
      id: nextId('user'),
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userEntry];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/terms/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = (await res.json()) as { parsed?: ParsedEscrowTerms; error?: string };

      if (!res.ok || !data.parsed) {
        const errMsg = data.error || 'Could not parse escrow parameters.';
        setMessages((prev) => [
          ...prev,
          {
            id: nextId('err'),
            role: 'assistant',
            text: errMsg,
            error: errMsg,
          },
        ]);
        pushToast({
          variant: 'error',
          title: 'Terms parser error',
          description: errMsg,
        });
        return;
      }

      setLatestParsed(data.parsed);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId('asst'),
          role: 'assistant',
          text: data.parsed!.summary,
          parsed: data.parsed,
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error calling Terms Assistant.';
      setMessages((prev) => [
        ...prev,
        {
          id: nextId('err'),
          role: 'assistant',
          text: msg,
          error: msg,
        },
      ]);
      pushToast({
        variant: 'error',
        title: 'Network error',
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const isParsedValid = Boolean(
    latestParsed &&
      latestParsed.milestones.length > 0 &&
      Math.abs(latestParsed.milestones.reduce((s, m) => s + m.percentage, 0) - 100) < 0.2
  );

  const jsonPreviewObj = latestParsed
    ? {
        recommendedTemplate: latestParsed.recommendedTemplate,
        milestones: latestParsed.milestones,
        arbiterEnabled: latestParsed.arbiterEnabled,
        arbiterFeeBps: latestParsed.arbiterFeeBps,
        protocolFeeBps: latestParsed.protocolFeeBps,
        refundDeadline: latestParsed.refundDeadline,
        autoReleaseEnabled: latestParsed.autoReleaseEnabled,
      }
    : null;

  const handleCopyJson = async () => {
    if (!jsonPreviewObj) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(jsonPreviewObj, null, 2));
      setCopiedJson(true);
      pushToast({
        variant: 'success',
        title: 'Parameters JSON copied',
        durationMs: 2000,
      });
      window.setTimeout(() => setCopiedJson(false), 1600);
    } catch {
      pushToast({ variant: 'error', title: 'Clipboard unavailable' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl md:text-[28px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
              AI Terms Assistant
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
              AI Parser
            </span>
          </div>
          <p className="text-[15px] text-[#A1A1AA] max-w-2xl">
            Convert plain-English release tranches, deadlines, and dispute caps into deterministic
            LitVM smart contract parameters.
          </p>
        </div>
      </div>

      {/* Chat Section */}
      <section className="rounded-xl border border-white/[0.08] bg-[#141416] flex flex-col overflow-hidden">
        {/* Conversation Stream */}
        <div className="p-6 space-y-5 min-h-[300px] max-h-[420px] overflow-y-auto">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-md bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[#A78BFA] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5"
                >
                  AI
                </div>
                <div className="space-y-1">
                  <div className="text-[14px] text-[#F5F5F7]">
                    Describe your escrow release rules, timeouts, and arbiter fee caps below.
                  </div>
                  <div className="text-xs text-[#71717A]">
                    Select a starter prompt or write custom conditions in plain English:
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 pl-0 sm:pl-10">
                {EXAMPLE_PROMPTS.map((example, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void sendPrompt(example)}
                    className="w-full text-left px-4 py-3 rounded-lg border border-white/[0.08] hover:border-[#8B5CF6]/45 bg-[#0A0A0B] hover:bg-[#1C1C1F] transition-all duration-150 group cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[13px] text-[#A1A1AA] group-hover:text-[#F5F5F7] leading-relaxed transition-colors">
                        {example}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#71717A] group-hover:text-[#8B5CF6] shrink-0 mt-0.5 transition-colors" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) =>
              msg.role === 'user' ? (
                /* Right-aligned elevated user bubble */
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-xl rounded-tr-sm px-4 py-3 bg-[#1C1C1F] border border-white/[0.1] text-[14px] text-[#F5F5F7] leading-relaxed">
                    {msg.text}
                  </div>
                </div>
              ) : (
                /* Left-aligned assistant message with small violet AI avatar */
                <div key={msg.id} className="flex items-start gap-3">
                  <div
                    aria-hidden="true"
                    className="w-7 h-7 rounded-md bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[#A78BFA] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5"
                  >
                    AI
                  </div>
                  <div
                    className={`max-w-[85%] rounded-xl rounded-tl-sm px-4 py-3 text-[14px] leading-relaxed border ${
                      msg.error
                        ? 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#FCA5A5]'
                        : 'bg-[#0A0A0B] border-white/[0.08] text-[#E4E4E7]'
                    }`}
                  >
                    <p>{msg.text}</p>

                    {msg.parsed && (
                      <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                          <span className="px-2 py-0.5 rounded bg-[#8B5CF6]/15 text-[#A78BFA]">
                            {getTemplateMeta(msg.parsed.recommendedTemplate).name}
                          </span>
                          <span className="text-[#71717A]">·</span>
                          <span className="text-[#A1A1AA]">
                            {msg.parsed.milestones.length} milestone(s)
                          </span>
                          <span className="text-[#71717A]">·</span>
                          <span className="text-[#C6F432]">
                            {msg.parsed.arbiterEnabled
                              ? `Arbiter ${(msg.parsed.arbiterFeeBps / 100).toFixed(2)}% max`
                              : 'No arbiter'}
                          </span>
                        </div>

                        {msg.parsed.warnings.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {msg.parsed.warnings.map((w, i) => (
                              <div
                                key={i}
                                className="flex items-start gap-1.5 text-xs text-[#F59E0B]"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{w}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            )
          )}

          {/* Skeleton Loading State (not a spinner) */}
          {loading && (
            <div className="flex items-start gap-3" aria-label="Parsing terms">
              <div
                aria-hidden="true"
                className="w-7 h-7 rounded-md bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[#A78BFA] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5"
              >
                AI
              </div>
              <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#0A0A0B] p-4 space-y-2.5 animate-pulse">
                <div className="h-3 w-3/4 rounded bg-white/[0.08]" />
                <div className="h-3 w-1/2 rounded bg-white/[0.06]" />
                <div className="h-3 w-2/3 rounded bg-white/[0.05]" />
              </div>
            </div>
          )}
        </div>

        {/* Prompt Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-white/[0.08] bg-[#0A0A0B] flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(input);
              }
            }}
            aria-label="Describe escrow conditions in plain English"
            placeholder="e.g., Release 50% when the client confirms delivery, release the rest after 7 days, neutral arbiter capped at 3%…"
            className="flex-1 resize-none px-3.5 py-2.5 bg-[#141416] border border-white/[0.08] hover:border-white/[0.16] rounded-lg text-[14px] text-[#F5F5F7] placeholder:text-[#71717A] transition-colors"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-[13px] font-semibold text-white bg-[#8B5CF6] hover:bg-[#7C3AED] active:scale-[0.99] disabled:opacity-40 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {loading ? 'Parsing…' : 'Parse Terms'}
          </button>
        </form>
      </section>

      {/* Below the Chat: Live Parsed Parameters Panel */}
      <section className="rounded-xl border border-white/[0.08] bg-[#141416] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">
              Parsed Parameters
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Live deterministic JSON mapped to LitVM escrow constructor arguments
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {jsonPreviewObj && (
              <button
                type="button"
                onClick={() => void handleCopyJson()}
                className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
              >
                {copiedJson ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    Copy JSON
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={!isParsedValid || loading}
              onClick={() => latestParsed && onApplyParsedTerms(latestParsed, false)}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[36px] text-xs font-medium text-[#F5F5F7] bg-[#1C1C1F] hover:bg-white/[0.1] disabled:opacity-35 disabled:cursor-not-allowed border border-white/[0.08] rounded-md transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#A1A1AA]" />
              Preview Flow
            </button>

            <button
              type="button"
              disabled={!isParsedValid || loading}
              onClick={() => latestParsed && onApplyParsedTerms(latestParsed, true)}
              className="inline-flex items-center gap-2 px-4 min-h-[36px] text-[13px] font-semibold text-[#0A0A0B] bg-[#C6F432] hover:bg-[#d4fa55] disabled:bg-[#1C1C1F] disabled:text-[#71717A] disabled:cursor-not-allowed rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
            >
              <Rocket className="w-3.5 h-3.5" />
              Generate Contract
            </button>
          </div>
        </div>

        {/* Live Structured Syntax-Colored JSON Body */}
        <div className="bg-[#0A0A0B] p-6">
          {loading ? (
            <div className="space-y-2.5 animate-pulse">
              <div className="h-3.5 w-48 rounded bg-[#8B5CF6]/20" />
              <div className="h-3.5 w-72 rounded bg-white/[0.07]" />
              <div className="h-3.5 w-64 rounded bg-[#C6F432]/15" />
              <div className="h-3.5 w-56 rounded bg-white/[0.07]" />
              <div className="h-3.5 w-40 rounded bg-white/[0.05]" />
            </div>
          ) : jsonPreviewObj ? (
            <StructuredJsonView data={jsonPreviewObj} />
          ) : (
            <div className="py-6 text-center space-y-1.5">
              <div className="font-mono text-[13px] text-[#71717A]">
                {'{ "status": "awaiting_terms" }'}
              </div>
              <p className="text-xs text-[#71717A]">
                Send a prompt above to populate valid parameters and enable Generate Contract.
              </p>
            </div>
          )}
        </div>

        {/* Persistent Disclaimer at Bottom of Panel */}
        <div className="px-6 py-3 border-t border-white/[0.08] bg-[#141416] flex items-center gap-2 text-xs text-[#A1A1AA]">
          <Info className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
          <span>
            AI helps formulate rules only. It does not judge work quality or resolve disputes.
          </span>
        </div>
      </section>
    </div>
  );
}
