import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import { type ParsedEscrowTerms } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      prompt?: string;
      history?: { role: 'user' | 'assistant'; text: string }[];
    };

    const userPrompt = body?.prompt?.trim();
    if (!userPrompt) {
      return NextResponse.json(
        { error: 'Please describe your escrow conditions in plain English.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const nowUnix = Math.floor(Date.now() / 1000);
    const nowIso = new Date(nowUnix * 1000).toISOString();

    const conversationContext =
      Array.isArray(body.history) && body.history.length > 0
        ? body.history
            .slice(-6)
            .map((m) => `${m.role === 'user' ? 'Developer' : 'Assistant'}: ${m.text}`)
            .join('\n')
        : '';

    const fullPrompt = `${
      conversationContext ? `Previous conversation context:\n${conversationContext}\n\n` : ''
    }Current reference timestamp: ${nowIso} (Unix seconds: ${nowUnix}).

Convert the following plain-English escrow terms into deterministic LitVM on-chain escrow parameters:

"${userPrompt}"`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config: {
        systemInstruction: `You are EscrowKit's Terms Parameter Parser for LitVM (Litecoin's EVM zkRollup).
Your SOLE responsibility is translating plain-English payment/escrow conditions into structured, deterministic smart-contract parameters.

STRICT RULES:
1. You NEVER judge work quality, approve deliverables, or act as a dispute arbiter. Every milestone condition is recorded as human-readable metadata; actual release is executed on-chain by the payer (or arbiter on dispute, or timeout auto-release).
2. Milestones MUST sum to exactly 100 (percentage integers or up to 1 decimal, 1 to 10 milestones). If the user only implies one payment, create 1 milestone of 100%. If they say "50% on delivery, rest after 7 days", create 2 milestones: 50% and 50%.
3. Each milestone must have a clear ISO-8601 date string or relative deadline (e.g., ISO date computed from current reference timestamp).
4. refundDeadline MUST be an integer Unix timestamp in seconds strictly greater than the current reference timestamp (default to +14 days if not specified, or match the latest mentioned timeframe like +7 days / +30 days).
5. arbiterFeeBps MUST be between 0 and 500 (5% hard cap). If the user asks for > 5%, clamp to 500 and add an explicit warning in "warnings". If arbiterEnabled is false, set arbiterFeeBps to 0.
6. protocolFeeBps MUST be between 0 and 1000 (10% hard cap). Default to 100 (1%) unless specified.
7. Choose recommendedTemplate:
   - "dispute-safe" if an arbiter / dispute mediator is requested or arbiterEnabled is true.
   - "timeout-autorelease" if funds should automatically release to the payee after a timeout when the payer does not act (and no arbiter fee cap is central).
   - "simple-milestone" for straightforward payer-controlled tranches with post-deadline refund.
8. Keep "summary" concise (2-3 sentences), developer-focused, and factual. Mention any clamped bounds in "warnings".`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            milestones: {
              type: Type.ARRAY,
              description: 'Ordered list of release milestones summing to 100%',
              items: {
                type: Type.OBJECT,
                properties: {
                  percentage: {
                    type: Type.NUMBER,
                    description: 'Percentage of total escrow amount (1-100)',
                  },
                  condition: {
                    type: Type.STRING,
                    description: 'Plain-English off-chain condition for this tranche',
                  },
                  deadline: {
                    type: Type.STRING,
                    description: 'ISO-8601 UTC deadline timestamp for this milestone',
                  },
                },
                required: ['percentage', 'condition', 'deadline'],
              },
            },
            arbiterEnabled: {
              type: Type.BOOLEAN,
              description: 'Whether a neutral third-party arbiter is enabled',
            },
            arbiterFeeBps: {
              type: Type.INTEGER,
              description: 'Arbiter fee in basis points (0 to 500 max, i.e., 0% to 5%)',
            },
            protocolFeeBps: {
              type: Type.INTEGER,
              description: 'Protocol fee in basis points (0 to 1000 max, i.e., 0% to 10%)',
            },
            refundDeadline: {
              type: Type.INTEGER,
              description: 'Unix timestamp in seconds for refund or auto-release timeout',
            },
            autoReleaseEnabled: {
              type: Type.BOOLEAN,
              description: 'Whether funds auto-release to payee after deadline if no dispute is filed',
            },
            recommendedTemplate: {
              type: Type.STRING,
              description: 'One of: simple-milestone, dispute-safe, timeout-autorelease',
            },
            suggestedAmountZkLtc: {
              type: Type.STRING,
              description: 'Optional numeric amount string if an amount was mentioned in the prompt',
            },
            summary: {
              type: Type.STRING,
              description: 'Concise technical summary of the parsed contract parameters',
            },
            warnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Safety guardrails applied or ambiguities the developer should verify',
            },
          },
          required: [
            'milestones',
            'arbiterEnabled',
            'arbiterFeeBps',
            'protocolFeeBps',
            'refundDeadline',
            'autoReleaseEnabled',
            'recommendedTemplate',
            'summary',
            'warnings',
          ],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Gemini returned an empty response. Please try rephrasing your terms.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as ParsedEscrowTerms;

    // Enforce deterministic on-chain invariants server-side as a final guardrail
    const warnings = Array.isArray(parsed.warnings) ? [...parsed.warnings] : [];

    let arbiterFeeBps = Number.isFinite(parsed.arbiterFeeBps) ? Math.round(parsed.arbiterFeeBps) : 0;
    if (!parsed.arbiterEnabled) {
      arbiterFeeBps = 0;
    } else if (arbiterFeeBps > 500) {
      arbiterFeeBps = 500;
      warnings.push('Arbiter fee capped at 500 bps (5%) to match DisputeSafeEscrow on-chain invariant.');
    } else if (arbiterFeeBps < 0) {
      arbiterFeeBps = 0;
    }

    let protocolFeeBps = Number.isFinite(parsed.protocolFeeBps) ? Math.round(parsed.protocolFeeBps) : 100;
    if (protocolFeeBps > 1000) {
      protocolFeeBps = 1000;
      warnings.push('Protocol fee capped at 1000 bps (10%) to match on-chain MAX_PROTOCOL_FEE_BPS.');
    } else if (protocolFeeBps < 0) {
      protocolFeeBps = 0;
    }

    let milestones =
      Array.isArray(parsed.milestones) && parsed.milestones.length > 0
        ? parsed.milestones.slice(0, 10).map((m) => ({
            percentage: Math.max(1, Number(m.percentage) || 0),
            condition: String(m.condition || 'Milestone delivery confirmed'),
            deadline: String(m.deadline || new Date((nowUnix + 7 * 86400) * 1000).toISOString()),
          }))
        : [
            {
              percentage: 100,
              condition: 'Full delivery confirmed by payer',
              deadline: new Date((nowUnix + 14 * 86400) * 1000).toISOString(),
            },
          ];

    // Normalize milestone percentages to sum cleanly to 100
    const totalPct = milestones.reduce((acc, m) => acc + m.percentage, 0);
    if (Math.abs(totalPct - 100) > 0.01 && totalPct > 0) {
      let running = 0;
      milestones = milestones.map((m, idx) => {
        if (idx === milestones.length - 1) {
          return { ...m, percentage: Math.max(1, Math.round((100 - running) * 10) / 10) };
        }
        const scaled = Math.max(1, Math.round((m.percentage / totalPct) * 100));
        running += scaled;
        return { ...m, percentage: scaled };
      });
    }

    const refundDeadline =
      Number.isFinite(parsed.refundDeadline) && parsed.refundDeadline > nowUnix + 60
        ? Math.floor(parsed.refundDeadline)
        : nowUnix + 14 * 86400;

    const validTemplates = ['simple-milestone', 'dispute-safe', 'timeout-autorelease'] as const;
    const recommendedTemplate = validTemplates.includes(parsed.recommendedTemplate)
      ? parsed.recommendedTemplate
      : parsed.arbiterEnabled
        ? 'dispute-safe'
        : parsed.autoReleaseEnabled
          ? 'timeout-autorelease'
          : 'simple-milestone';

    const sanitized: ParsedEscrowTerms = {
      milestones,
      arbiterEnabled: Boolean(parsed.arbiterEnabled),
      arbiterFeeBps,
      protocolFeeBps,
      refundDeadline,
      autoReleaseEnabled: Boolean(parsed.autoReleaseEnabled),
      recommendedTemplate,
      suggestedAmountZkLtc: parsed.suggestedAmountZkLtc || undefined,
      summary: parsed.summary || 'Converted terms into LitVM escrow constructor parameters.',
      warnings,
    };

    return NextResponse.json({ parsed: sanitized });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to parse escrow terms.';
    const status = message.includes('GEMINI_API_KEY') ? 500 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
