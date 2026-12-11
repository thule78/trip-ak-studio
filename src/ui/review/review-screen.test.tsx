import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { closeDbForTests, DB_NAME, getContent, saveBrand, saveContent, saveTrip } from "../../storage/db";
import { brand, kyotoTrip } from "../../test-fixtures";
import type { ContentItem } from "../../domain/content";
import { ReviewScreen } from "./review-screen";

function item(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id: "c1",
    kind: "trip-rewrite",
    title: "Trip rewrite: Kyoto Temples and Tea",
    tripIds: ["t1"],
    tripRevisions: { t1: 1 },
    options: {},
    segments: [
      { id: "s1", text: "Seven unhurried days in Kyoto.", factIds: ["t1.duration", "t1.destinations#1"], newParagraph: true },
      { id: "s2", text: "Dinner is included every night.", factIds: ["t1.inclusions#2"], newParagraph: false },
    ],
    verdicts: {
      s1: { status: "supported", reasons: [] },
      s2: { status: "unsupported", reasons: ["Fact check: only breakfast is included."] },
    },
    overrides: [],
    status: "needs-review",
    usage: { inputTokens: 1000, outputTokens: 500, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(async () => {
  await closeDbForTests();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
  });
  await saveTrip(kyotoTrip());
  await saveBrand(brand());
});

describe("ReviewScreen", () => {
  it("marks each segment supported or flagged and blocks Mark final while a flag is unresolved", async () => {
    await saveContent(item());
    render(<ReviewScreen contentId="c1" />);
    const segments = await screen.findAllByTestId("segment");
    expect(segments.map((s) => s.getAttribute("data-state"))).toEqual(["supported", "flagged"]);
    expect(segments[1]).toHaveTextContent("Dinner is included every night.");
    expect(screen.getByRole("button", { name: "Mark final" })).toBeDisabled();
    expect(screen.getByTestId("final-blocked")).toHaveTextContent(/1 flagged segment needs/);
    expect(screen.getByRole("button", { name: "Copy text" })).toBeDisabled();
  });

  it("shows the cited facts of a selected segment with a link to the source field", async () => {
    await saveContent(item());
    const user = userEvent.setup();
    render(<ReviewScreen contentId="c1" />);
    await user.click((await screen.findAllByTestId("segment"))[0]!);
    const facts = screen.getAllByTestId("cited-fact");
    expect(facts).toHaveLength(2);
    expect(facts[0]).toHaveTextContent("Kyoto Temples and Tea · Duration");
    expect(facts[0]).toHaveTextContent("7 days");
    expect(within(facts[0]!).getByRole("link", { name: "Open in trip" })).toHaveAttribute("href", "#/trips/t1?field=duration");
    expect(within(facts[1]!).getByRole("link")).toHaveAttribute("href", "#/trips/t1?field=destinations%231");
  });

  it("requires a reason to override, then allows final and logs the override", async () => {
    await saveContent(item());
    const user = userEvent.setup();
    render(<ReviewScreen contentId="c1" />);
    await user.click((await screen.findAllByTestId("segment"))[1]!);
    expect(screen.getByText("Fact check: only breakfast is included.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Override" }));
    const save = screen.getByRole("button", { name: "Save override" });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText(/Why is this claim correct/), "Dinner added by the supplier for 2027");
    await user.click(save);

    expect((await screen.findAllByTestId("segment"))[1]).toHaveAttribute("data-state", "overridden");
    const markFinal = screen.getByRole("button", { name: "Mark final" });
    expect(markFinal).toBeEnabled();
    await user.click(markFinal);
    expect(await screen.findByTestId("content-status")).toHaveTextContent("Final");
    expect(screen.getByRole("button", { name: "Copy text" })).toBeEnabled();

    const stored = await getContent("c1");
    expect(stored?.status).toBe("final");
    expect(stored?.overrides).toEqual([{ segmentId: "s2", reason: "Dinner added by the supplier for 2027", at: expect.any(String) }]);
  });

  it("deleting the flagged segment makes the content verified", async () => {
    await saveContent(item());
    const user = userEvent.setup();
    render(<ReviewScreen contentId="c1" />);
    await user.click((await screen.findAllByTestId("segment"))[1]!);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findAllByTestId("segment")).toHaveLength(1);
    expect(screen.getByTestId("content-status")).toHaveTextContent("Verified");
    expect(screen.getByRole("button", { name: "Mark final" })).toBeEnabled();
  });

  it("shows a stale warning when the trip changed after generation", async () => {
    await saveContent(item({ tripRevisions: { t1: 0 } }));
    render(<ReviewScreen contentId="c1" />);
    expect(await screen.findByText("A source trip changed after this was written.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeInTheDocument();
  });

  it("will not finalise or copy content whose trip changed after it was checked", async () => {
    await saveContent(item({ tripRevisions: { t1: 0 }, verdicts: { s1: { status: "supported", reasons: [] }, s2: { status: "supported", reasons: [] } }, status: "verified" }));
    render(<ReviewScreen contentId="c1" />);
    expect(await screen.findByTestId("final-blocked")).toHaveTextContent(/changed or was deleted/);
    expect(screen.getByRole("button", { name: "Mark final" })).toBeDisabled();
  });

  it("marks final content stale and blocks copying when its trip changed", async () => {
    await saveContent(item({ tripRevisions: { t1: 0 }, verdicts: { s1: { status: "supported", reasons: [] }, s2: { status: "supported", reasons: [] } }, status: "final" }));
    render(<ReviewScreen contentId="c1" />);
    expect(await screen.findByTestId("content-status")).toHaveTextContent("Final (stale)");
    expect(screen.getByRole("button", { name: "Copy text" })).toBeDisabled();
  });

  it("warns when a social post is over its platform limit", async () => {
    const long = "Kyoto. ".repeat(60);
    await saveContent(
      item({
        kind: "social",
        platform: "x",
        segments: [{ id: "s1", text: long, factIds: ["t1.destinations#1"], newParagraph: true }],
        verdicts: { s1: { status: "supported", reasons: [] } },
        status: "verified",
      }),
    );
    render(<ReviewScreen contentId="c1" />);
    expect(await screen.findByTestId("limit-warning")).toHaveTextContent(/over the 280-character limit/);
    expect(screen.getByRole("button", { name: "Shorten" })).toBeInTheDocument();
  });

  it("renders model text as text, never as HTML", async () => {
    await saveContent(
      item({
        segments: [{ id: "s1", text: '<img src=x onerror="alert(1)">Kyoto', factIds: [], newParagraph: true }],
        verdicts: { s1: { status: "unsupported", reasons: [] } },
      }),
    );
    const { container } = render(<ReviewScreen contentId="c1" />);
    expect(await screen.findByTestId("segment")).toHaveTextContent('<img src=x onerror="alert(1)">Kyoto');
    expect(container.querySelector("img")).toBeNull();
  });
});
