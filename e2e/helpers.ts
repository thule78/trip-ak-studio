import type { Page, Request } from "@playwright/test";
import { kyotoTrip, brand } from "../src/test-fixtures";
import type { Trip } from "../src/domain/trip";

export const TEST_KEY = "sk-ant-api03-e2e-test-key-0000";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "POST, OPTIONS",
};

export type Role = "writer" | "verifier" | "repair";

export interface CallInfo {
  role: Role;
  system: string;
  user: string;
}

export interface Segment {
  text: string;
  factIds: string[];
  newParagraph?: boolean;
}

export interface MockScript {
  writer: (call: CallInfo) => { segments: Segment[] };
  /** Return the indexes (as shown to the verifier) that it should call unsupported. */
  unsupported?: (segments: { index: number; text: string }[], call: CallInfo) => number[];
  repair?: (call: CallInfo) => { repairs: { index: number; text: string; factIds: string[] }[] };
}

/**
 * Mocks api.anthropic.com at the browser's network layer. Writer, verifier and
 * repair calls are told apart by their prompts. Every mocked request is recorded.
 */
export async function mockAnthropic(page: Page, script: MockScript): Promise<{ calls: CallInfo[]; requests: Request[] }> {
  const calls: CallInfo[] = [];
  const requests: Request[] = [];
  await page.route("https://api.anthropic.com/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    requests.push(request);
    const url = new URL(request.url());
    const body = request.postDataJSON() as { system: string; messages: { content: string }[] };

    if (url.pathname.endsWith("/count_tokens")) {
      return route.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: JSON.stringify({ input_tokens: 2400 }) });
    }

    const call: CallInfo = {
      role: body.system.includes("strict fact checker")
        ? "verifier"
        : body.messages[0]!.content.includes("A fact check found unsupported claims")
          ? "repair"
          : "writer",
      system: body.system,
      user: body.messages[0]!.content,
    };
    calls.push(call);

    let data: unknown;
    if (call.role === "writer") {
      data = { segments: script.writer(call).segments.map((s, i) => ({ newParagraph: i === 0, ...s })) };
    } else if (call.role === "repair") {
      data = script.repair ? script.repair(call) : { repairs: [] };
    } else {
      const segments = [...call.user.matchAll(/^Segment (\d+): (".*")$/gm)].map((m) => ({ index: Number(m[1]), text: JSON.parse(m[2]!) as string }));
      const bad = new Set(script.unsupported?.(segments, call) ?? []);
      data = {
        results: segments.map((s) => ({
          index: s.index,
          verdict: bad.has(s.index) ? "unsupported" : "supported",
          unsupportedSpan: bad.has(s.index) ? s.text : "",
          reason: bad.has(s.index) ? "Not supported by the cited facts." : "",
        })),
      };
    }

    return route.fulfill({
      status: 200,
      headers: CORS,
      contentType: "application/json",
      body: JSON.stringify({
        id: `msg_${calls.length}`,
        type: "message",
        role: "assistant",
        model: "claude-opus-5-5",
        content: [{ type: "text", text: JSON.stringify(data) }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 2400, output_tokens: 600, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      }),
    });
  });
  return { calls, requests };
}

export function hokkaidoTrip(): Trip {
  return kyotoTrip({
    id: "t2",
    title: "Hokkaido Snow Country",
    destinations: ["Sapporo", "Niseko"],
    startDate: "2027-01-20",
    endDate: "2027-01-28",
    durationDays: 9,
    price: { amount: 6200, currency: "NZD", basis: "per person" },
    inclusions: ["Eight nights in Niseko", "Two days of ski guiding"],
    exclusions: ["Lift passes"],
    itinerary: [{ title: "Arrive in Sapporo", description: "Transfer to Niseko by private coach." }],
    accommodation: "Niseko Powder Lodge",
    groupSize: "Maximum 8 travellers",
    notes: "",
  });
}

/** Loads trips and the brand document through the app's own backup import. */
export async function importData(page: Page, trips: Trip[]): Promise<void> {
  await page.goto("/#/settings");
  const file = { app: "trip-voice-writer", version: 1, exportedAt: new Date().toISOString(), trips, brand: brand(), content: [] };
  await page.locator('input[type="file"]').setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await page.getByText(`Imported ${trips.length} trips`).waitFor();
}

export async function saveKey(page: Page, remember = true): Promise<void> {
  await page.goto("/#/settings");
  await page.getByLabel("API key").fill(TEST_KEY);
  const box = page.getByLabel("Remember on this device");
  if ((await box.isChecked()) !== remember) await box.click();
  await page.getByRole("button", { name: "Save key" }).click();
  await page.getByRole("status").filter({ hasText: remember ? "Key saved on this device." : "Key held for this session" }).waitFor();
}

/** The clean Kyoto rewrite the mocked writer returns. */
export const CLEAN_KYOTO: Segment[] = [
  { text: "Seven unhurried days in Kyoto and Nara.", factIds: ["t1.duration", "t1.destinations#1", "t1.destinations#2"] },
  { text: "We set off on 12 March 2027 and return on 18 March 2027.", factIds: ["t1.startDate", "t1.endDate"] },
  { text: "From NZD 4,950 per person twin share.", factIds: ["t1.price"] },
  { text: "Included: Six nights at Gion Hanami Ryokan, Daily breakfast and a Private tea ceremony in Uji.", factIds: ["t1.inclusions#1", "t1.inclusions#2", "t1.inclusions#3"] },
  { text: "Not included: International flights and Travel insurance.", factIds: ["t1.exclusions#1", "t1.exclusions#2"] },
  { text: "Walk the torii gate trails of Fushimi Inari Taisha at dawn.", factIds: ["t1.day#2.description"] },
  { text: "A group of no more than 12 travellers.", factIds: ["t1.groupSize"] },
];
