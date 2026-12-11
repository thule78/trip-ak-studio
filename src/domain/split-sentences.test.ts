import { describe, expect, it } from "vitest";
import { splitSentences } from "./split-sentences";

describe("splitSentences", () => {
  it.each([
    ["plain sentences", "Bring good shoes. Rain is possible!", ["Bring good shoes.", "Rain is possible!"]],
    ["approx. does not split", "The walk is approx. 8 km. Water is provided.", ["The walk is approx. 8 km.", "Water is provided."]],
    ["decimals do not split", "It takes 1.5 hours. Then lunch.", ["It takes 1.5 hours.", "Then lunch."]],
    ["a.m. does not split", "Depart at 7 a.m. Breakfast is packed.", ["Depart at 7 a.m. Breakfast is packed."]],
    ["e.g. does not split", "Bring layers, e.g. A fleece. Then go.", ["Bring layers, e.g. A fleece.", "Then go."]],
    ["line breaks split", "First line\nSecond line", ["First line", "Second line"]],
    ["questions and quotes", 'Ready? "Yes." Go.', ["Ready?", '"Yes."', "Go."]],
    ["lowercase after period keeps going", "Visit the U.S. embassy first.", ["Visit the U.S. embassy first."]],
    ["empty text", "   ", []],
    ["sentence starting with digit", "Bring cash. 2 ATMs only.", ["Bring cash.", "2 ATMs only."]],
  ])("%s", (_name, input, expected) => {
    expect(splitSentences(input)).toEqual(expected);
  });
});
