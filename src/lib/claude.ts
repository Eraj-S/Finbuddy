import Anthropic from "@anthropic-ai/sdk";

/** Server-only. The API key is read from the environment and never sent to the browser. */
export const MODEL = process.env.FINBUDDY_MODEL || "claude-opus-5-5";
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client: Anthropic | null = null;
const getClient = () => (client ||= new Anthropic());

export class AiError extends Error {
  constructor(public code: "disabled" | "rate_limited" | "refused" | "failed", message: string) {
    super(message);
  }
}

/** One structured-output request: Claude must answer with JSON matching `schema`. */
export async function askJSON<T>(prompt: string, schema: Record<string, unknown>, maxTokens = 16000): Promise<T> {
  if (!aiEnabled()) throw new AiError("disabled", "Claude is not set up on this server");
  try {
    const res = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      messages: [{ role: "user", content: prompt }],
    });
    if (res.stop_reason === "refusal") throw new AiError("refused", "Claude declined this request");
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    return JSON.parse(text) as T;
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof Anthropic.RateLimitError) throw new AiError("rate_limited", "Claude is busy");
    throw new AiError("failed", e instanceof Error ? e.message : "Claude request failed");
  }
}

export function aiErrorResponse(e: unknown) {
  const err = e instanceof AiError ? e : new AiError("failed", "Unexpected error");
  const status = { disabled: 503, rate_limited: 429, refused: 422, failed: 502 }[err.code];
  return Response.json({ error: err.code, message: err.message }, { status });
}
