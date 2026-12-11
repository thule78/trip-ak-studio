import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { toLlmError } from "./anthropic-provider";
import { LlmError } from "./provider";

const apiError = (status: number) => Anthropic.APIError.generate(status, { type: "error", error: { type: "x", message: "boom" } }, "boom", new Headers());

describe("toLlmError", () => {
  it.each([
    [401, "auth", /did not accept this API key/],
    [403, "permission", /not allowed to use this model/],
    [429, "rate-limit", /limiting requests/],
    [400, "bad-request", /rejected the request/],
    [500, "overloaded", /busy or having a problem/],
    [529, "overloaded", /busy or having a problem/],
    [404, "api", /returned an error \(404\)/],
  ])("maps HTTP %i to %s", (status, kind, message) => {
    const mapped = toLlmError(apiError(status));
    expect(mapped.kind).toBe(kind);
    expect(mapped.message).toMatch(message);
  });

  it("maps connection failures to a network error", () => {
    const mapped = toLlmError(new Anthropic.APIConnectionError({ message: "offline" }));
    expect(mapped.kind).toBe("network");
  });

  it("passes LlmError through and wraps unknown errors", () => {
    const own = new LlmError("refusal", "declined");
    expect(toLlmError(own)).toBe(own);
    expect(toLlmError(new TypeError("x")).kind).toBe("api");
  });

  it("never includes the API key in a message", () => {
    const mapped = toLlmError(apiError(401));
    expect(mapped.message).not.toMatch(/sk-ant/);
  });
});
