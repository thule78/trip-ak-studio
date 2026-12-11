import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { MODEL_ID } from "./pricing";
import { LlmError, type LlmProvider, type PromptRequest, type StructuredRequest, type Usage } from "./provider";

/**
 * Server-side refusal fallback: on a policy decline the API re-runs the same
 * request on a fallback model inside the same call. Phase 1 spike item: if the
 * live API rejects it alongside structured output, set this to false; the
 * refusal guard below still turns a refusal into a readable error.
 */
export const USE_REFUSAL_FALLBACK = true;
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export class AnthropicProvider implements LlmProvider {
  private readonly client: Anthropic;

  constructor(apiKey: string, options: { baseURL?: string } = {}) {
    this.client = new Anthropic({
      apiKey,
      // The agency's own key, held only on their device; requests go straight
      // to api.anthropic.com (enforced by the page's CSP connect-src).
      dangerouslyAllowBrowser: true,
      maxRetries: 2,
      ...(options.baseURL ? { baseURL: options.baseURL } : {}),
    });
  }

  async generateStructured<T>(req: StructuredRequest<T>): Promise<{ data: T; usage: Usage }> {
    try {
      const response = await this.client.beta.messages.parse({
        model: MODEL_ID,
        max_tokens: req.maxTokens,
        // Thinking stays unset: Opus 5.5 runs adaptive thinking and rejects
        // disabling it. Effort is always explicit (the model default is medium).
        output_config: { effort: req.effort, format: betaZodOutputFormat(req.schema) },
        cache_control: { type: "ephemeral" },
        system: req.system,
        messages: [{ role: "user", content: req.user }],
        ...(USE_REFUSAL_FALLBACK ? { betas: [FALLBACK_BETA], fallbacks: "default" as const } : {}),
      });

      const usage = toUsage(response.usage);
      if (response.stop_reason === "refusal") {
        throw new LlmError(
          "refusal",
          "The model declined this request. Try rewording the brand guide or trip notes, then run it again.",
        );
      }
      if (response.stop_reason === "max_tokens") {
        throw new LlmError("max-tokens", "The response was cut off before it finished. Try a shorter piece or fewer trips.");
      }
      if (response.parsed_output == null) {
        throw new LlmError("parse", "The model's answer was not in the expected format. Please run it again.");
      }
      return { data: response.parsed_output as T, usage };
    } catch (error) {
      throw toLlmError(error);
    }
  }

  async countInputTokens(req: PromptRequest): Promise<number> {
    try {
      const result = await this.client.messages.countTokens({
        model: MODEL_ID,
        system: req.system,
        messages: [{ role: "user", content: req.user }],
      });
      return result.input_tokens;
    } catch (error) {
      throw toLlmError(error);
    }
  }

  async testKey(): Promise<void> {
    // Token counting authenticates the key without generating output.
    await this.countInputTokens({ system: "Key check.", user: "Hello" });
  }
}

function toUsage(usage: {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}): Usage {
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadInputTokens: usage.cache_read_input_tokens ?? 0,
    cacheCreationInputTokens: usage.cache_creation_input_tokens ?? 0,
  };
}

/** Maps SDK errors, most specific first, to messages a non-technical user can act on. */
export function toLlmError(error: unknown): LlmError {
  if (error instanceof LlmError) return error;
  if (error instanceof Anthropic.AuthenticationError) {
    return new LlmError("auth", "Anthropic did not accept this API key. Check it in Settings and paste it again.");
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new LlmError("permission", "This API key is not allowed to use this model. Check the key's workspace in the Anthropic Console.");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new LlmError("rate-limit", "Anthropic is limiting requests for this key right now. Wait a minute and try again.");
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new LlmError("bad-request", `Anthropic rejected the request: ${error.message}`);
  }
  if (error instanceof Anthropic.InternalServerError) {
    return new LlmError("overloaded", "Anthropic is busy or having a problem. Try again in a few minutes.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new LlmError("network", "Could not reach Anthropic. Check your internet connection and try again.");
  }
  if (error instanceof Anthropic.APIError) {
    return new LlmError("api", `Anthropic returned an error (${error.status ?? "unknown"}). Try again shortly.`);
  }
  return new LlmError("api", "Something went wrong while contacting Anthropic. Try again.");
}
