import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { rankPlaces } from "@/lib/ranker";
import type { Place, QueryContext, Recommendation } from "@/lib/types";

const MAX_CANDIDATES_FOR_LLM = 80;
const DEFAULT_LIMIT = 10;
const MAX_REASON_LENGTH = 180;
const DEFAULT_ANTHROPIC_MODEL = "claude-3-5-sonnet-latest";
const GENERIC_FALLBACK_REASON = "Reason unavailable right now. Showing a high-confidence nearby option.";

function isAnthropicModelNotFound(error: unknown): boolean {
  const e = error as { status?: number; message?: string };
  if (e.status !== 404) return false;
  const msg = typeof e.message === "string" ? e.message : "";
  return msg.includes("not_found_error") || /model:\s*\S+/i.test(msg);
}

interface LlmRankItem {
  placeId: string;
  reason: string;
}

export async function rankPlacesWithLlm(args: {
  candidates: Place[];
  ctx: QueryContext;
  limit?: number;
}): Promise<{ recommendations: Recommendation[]; usedFallback: boolean; fallbackReasonCount: number }> {
  const limit = Math.max(1, Math.min(DEFAULT_LIMIT, Math.floor(args.limit ?? DEFAULT_LIMIT)));

  const baseline = rankPlaces(args.candidates, args.ctx, {
    limit: Math.min(MAX_CANDIDATES_FOR_LLM, args.candidates.length),
  });
  if (baseline.length === 0) return { recommendations: [], usedFallback: false, fallbackReasonCount: 0 };

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL;
  if (!apiKey) {
    const recommendations = fallbackFromBaseline(baseline, limit);
    return { recommendations, usedFallback: true, fallbackReasonCount: recommendations.length };
  }

  try {
    const client = new Anthropic({ apiKey });
    const messageParams = {
      max_tokens: 900,
      temperature: 0.15,
      system:
        "You are a place recommendation reranker. Return strict JSON only with top recommendations.",
      messages: [{ role: "user" as const, content: buildClaudePrompt(args.ctx, baseline, limit) }],
    };

    let message;
    try {
      message = await client.messages.create({ model, ...messageParams });
    } catch (firstErr) {
      if (isAnthropicModelNotFound(firstErr) && model !== DEFAULT_ANTHROPIC_MODEL) {
        message = await client.messages.create({ model: DEFAULT_ANTHROPIC_MODEL, ...messageParams });
      } else {
        throw firstErr;
      }
    }
    const raw = extractTextFromClaudeMessage(message.content);
    const parsed = parseModelItems(raw);
    const merged = mergeWithBaseline(parsed, baseline, limit);
    if (merged.recommendations.length === 0) {
      const recommendations = fallbackFromBaseline(baseline, limit);
      return { recommendations, usedFallback: true, fallbackReasonCount: recommendations.length };
    }
    return { recommendations: merged.recommendations, usedFallback: false, fallbackReasonCount: merged.fallbackReasonCount };
  } catch (error) {
    console.error("LLM rerank failed", error);
    const recommendations = fallbackFromBaseline(baseline, limit);
    return { recommendations, usedFallback: true, fallbackReasonCount: recommendations.length };
  }
}

function stripMarkdownCodeFence(raw: string): string {
  let s = raw.trim();
  if (!s.startsWith("```")) return s;
  const firstNl = s.indexOf("\n");
  if (firstNl === -1) return s;
  s = s.slice(firstNl + 1);
  const close = s.lastIndexOf("```");
  if (close !== -1) s = s.slice(0, close);
  return s.trim();
}

function parseModelItems(raw: string | null | undefined): LlmRankItem[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(stripMarkdownCodeFence(raw)) as unknown;
    if (!data || typeof data !== "object") return [];
    const recs = (data as { recommendations?: unknown }).recommendations;
    if (!Array.isArray(recs)) return [];
    const out: LlmRankItem[] = [];
    for (const item of recs) {
      if (!item || typeof item !== "object") continue;
      const placeId = (item as { placeId?: unknown }).placeId;
      const reason = (item as { reason?: unknown }).reason;
      if (typeof placeId !== "string" || typeof reason !== "string") continue;
      const cleanPlaceId = placeId.trim();
      const cleanReason = reason.trim().replace(/\s+/g, " ").slice(0, MAX_REASON_LENGTH);
      if (!cleanPlaceId || !cleanReason) continue;
      out.push({ placeId: cleanPlaceId, reason: cleanReason });
    }
    return out;
  } catch {
    return [];
  }
}

function mergeWithBaseline(
  items: LlmRankItem[],
  baseline: Recommendation[],
  limit: number
): { recommendations: Recommendation[]; fallbackReasonCount: number } {
  const byId = new Map<string, Recommendation>(baseline.map((r) => [r.placeId, r]));
  const seen = new Set<string>();
  const ranked: Recommendation[] = [];
  let fallbackReasonCount = 0;

  for (const item of items) {
    if (ranked.length >= limit) break;
    if (seen.has(item.placeId)) continue;
    const base = byId.get(item.placeId);
    if (!base) continue;
    seen.add(item.placeId);
    ranked.push({
      ...base,
      reasons: [item.reason],
      rank: ranked.length + 1,
    });
  }

  if (ranked.length < limit) {
    for (const base of baseline) {
      if (ranked.length >= limit) break;
      if (seen.has(base.placeId)) continue;
      seen.add(base.placeId);
      fallbackReasonCount += 1;
      ranked.push({
        ...base,
        reasons: [GENERIC_FALLBACK_REASON],
        rank: ranked.length + 1,
      });
    }
  }
  return { recommendations: ranked, fallbackReasonCount };
}

function fallbackFromBaseline(baseline: Recommendation[], limit: number): Recommendation[] {
  return baseline.slice(0, limit).map((r, idx) => ({
    ...r,
    reasons: [GENERIC_FALLBACK_REASON],
    rank: idx + 1,
  }));
}

function buildClaudePrompt(ctx: QueryContext, baseline: Recommendation[], limit: number): string {
  return JSON.stringify({
    task: "Rank candidate places and return top picks with concise reasons.",
    constraints: {
      returnCount: limit,
      maxReasonLengthChars: MAX_REASON_LENGTH,
      outputSchema: {
        recommendations: [{ placeId: "string", reason: "string" }],
      },
      requirements: [
        "Return valid JSON object only (no markdown or prose outside JSON).",
        "Use only placeIds provided in candidates.",
        "Do not repeat placeIds.",
        "Return exactly returnCount recommendations when possible.",
      ],
    },
    userContext: ctx,
    candidates: baseline.map((r) => ({
      placeId: r.placeId,
      name: r.name,
      distanceKm: r.distanceKm,
      etaMin: r.etaMin,
      score: r.score,
      types: r.types ?? [],
      baselineReasons: r.reasons.slice(0, 2),
    })),
  });
}

function extractTextFromClaudeMessage(
  content: Array<{ type: string; text?: string }>
): string | null {
  for (const block of content) {
    if (block.type === "text" && typeof block.text === "string" && block.text.trim()) {
      return block.text;
    }
  }
  return null;
}
