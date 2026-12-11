import type { Brand } from "../domain/brand";
import type { Fact } from "../domain/facts";
import type { LlmProvider, Usage } from "../llm/provider";
import { repairUser, writerSystem, writerUser, type FlaggedForRepair, type WritingTask } from "./prompts";
import { RepairOutputSchema, WriterOutputSchema, type RepairOutput, type WriterOutput } from "./schemas";

export const WRITER_MAX_TOKENS = 16_000;
export const WRITER_EFFORT = "medium" as const;

export interface WriterContext {
  provider: LlmProvider;
  brand: Brand | undefined;
  facts: Fact[];
}

export function writerRequest(ctx: Omit<WriterContext, "provider">, task: WritingTask) {
  return { system: writerSystem(ctx.brand, ctx.facts), user: writerUser(task) };
}

export async function write(ctx: WriterContext, task: WritingTask): Promise<{ data: WriterOutput; usage: Usage }> {
  return ctx.provider.generateStructured({
    ...writerRequest(ctx, task),
    schema: WriterOutputSchema,
    effort: WRITER_EFFORT,
    maxTokens: WRITER_MAX_TOKENS,
  });
}

/** One repair round: same stable system prompt (cache-friendly), repair instructions as the user turn. */
export async function repair(ctx: WriterContext, flagged: FlaggedForRepair[]): Promise<{ data: RepairOutput; usage: Usage }> {
  return ctx.provider.generateStructured({
    system: writerSystem(ctx.brand, ctx.facts),
    user: repairUser(flagged),
    schema: RepairOutputSchema,
    effort: WRITER_EFFORT,
    maxTokens: WRITER_MAX_TOKENS,
  });
}
