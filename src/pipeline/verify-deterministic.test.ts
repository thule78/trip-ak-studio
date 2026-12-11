import { describe, expect, it } from "vitest";
import { buildFacts, factsById } from "../domain/facts";
import { brandAllowlist } from "../domain/brand";
import { brand, kyotoTrip } from "../test-fixtures";
import { checkSegment } from "./verify-deterministic";

const facts = factsById([...buildFacts(kyotoTrip()), ...buildFacts(kyotoTrip({ id: "t2", title: "Hokkaido Snow", destinations: ["Sapporo"], price: { amount: 6200, currency: "NZD", basis: "per person" } }))]);
const ctx = { facts, allowlist: brandAllowlist(brand()) };

const check = (text: string, factIds: string[]) => checkSegment({ text, factIds }, ctx);

describe("checkSegment: supported text passes", () => {
  it.each([
    ["price with code", "From NZD 4,950 per person twin share.", ["t1.price"]],
    ["price with dollar symbol", "Yours from $4,950 per person, twin share.", ["t1.price"]],
    ["price with NZ$ symbol", "Just NZ$4950 each.", ["t1.price"]],
    ["price with suffix code", "It costs 4,950 NZD per person.", ["t1.price"]],
    ["full date", "We set off on 12 March 2027.", ["t1.startDate"]],
    ["US-style date", "We set off on March 12, 2027.", ["t1.startDate"]],
    ["ISO date", "Departing 2027-03-12.", ["t1.startDate"]],
    ["month and year", "Join us in March 2027.", ["t1.startDate"]],
    ["day without year", "Home again on 18 March.", ["t1.endDate"]],
    ["duration digits", "Seven unhurried days, 7 days in all.", ["t1.duration"]],
    ["duration word", "Spend seven days in Kyoto and Nara.", ["t1.duration", "t1.destinations#1", "t1.destinations#2"]],
    ["group size", "We travel in a group of no more than 12.", ["t1.groupSize"]],
    ["day number from itinerary", "On day 2 you walk Fushimi Inari at dawn.", ["t1.day#2.title", "t1.day#2.description"]],
    ["note with decimal", "The tea ceremony lasts about 1.5 hours.", ["t1.notes#2"]],
    ["proper noun phrase", "Stay at the Gion Hanami Ryokan.", ["t1.accommodation"]],
    ["sentence-initial common word", "Imagine the torii gates of Fushimi Inari Taisha.", ["t1.day#2.description"]],
    ["title-case headline", "Seven Days Of Temples And Tea In Kyoto", ["t1.title", "t1.duration", "t1.destinations#1"]],
    ["brand name allowlisted", "Lantern & Path Journeys invites you to slow down.", []],
    ["brand term allowlisted", "Members of the Lantern Club get first look.", []],
    ["tone only", "Some places ask you to slow down.", []],
    ["possessive", "Kyoto's quiet lanes await.", ["t1.destinations#1"]],
    ["one is not a count", "It is one of those trips you remember.", []],
    ["hashtags from facts", "See you there. #Kyoto #SlowTravel #Nara", ["t1.destinations#1", "t1.destinations#2"]],
    ["the verb may", "You may want an extra layer.", []],
  ])("%s", (_name, text, ids) => {
    const result = check(text, ids);
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });
});

describe("checkSegment: invented or wrong facts are caught", () => {
  it.each([
    ["wrong price", "From NZD 4,590 per person.", ["t1.price"], /4,590/],
    ["wrong currency code", "From USD 4,950 per person.", ["t1.price"], /different currency/],
    ["wrong currency symbol", "From €4,950 per person.", ["t1.price"], /different currency/],
    ["uncited price", "From NZD 4,950 per person.", [], /4,950/],
    ["price from another trip", "From NZD 6,200 per person.", ["t1.price"], /6,200/],
    ["wrong day", "We set off on 13 March 2027.", ["t1.startDate"], /13 March 2027/],
    ["wrong month", "We set off on 12 April 2027.", ["t1.startDate"], /12 April 2027/],
    ["wrong year", "We set off on 12 March 2028.", ["t1.startDate"], /2028/],
    ["month alone wrong", "Travel in April when the gardens wake.", ["t1.startDate"], /April/],
    ["May after a preposition", "Travel in May with us.", ["t1.startDate"], /May/],
    ["wrong duration digits", "Ten days, 10 days in all.", ["t1.duration"], /10/],
    ["wrong duration word", "Spend eight days in Kyoto.", ["t1.duration", "t1.destinations#1"], /eight/],
    ["wrong group size", "Groups of up to 16 travellers.", ["t1.groupSize"], /16/],
    ["invented landmark", "Stand beneath the Golden Pavilion.", ["t1.destinations#1"], /Golden Pavilion/],
    ["invented single-word place", "We finish with a night in Osaka.", ["t1.destinations#1"], /Osaka/],
    ["invented place at sentence start", "Arashiyama bamboo groves await.", ["t1.destinations#1"], /Arashiyama/],
    ["unknown fact id", "Breakfast is daily.", ["t1.inclusions#9"], /not a known trip fact/],
    ["invented hashtag place", "Book now. #Kyoto #Tokyo", ["t1.destinations#1"], /Tokyo/],
    ["number with no citation", "Enjoy 3 dinners together.", [], /3/],
    // A name hidden inside a longer cited word must not pass: "Nara" is cited, "Ara" is not a place here.
    ["name inside a longer cited word", "Then a day in Ara.", ["t1.destinations#2"], /Ara/],
    ["name inside a cited word (Nice in Venice style)", "Fly on to Anami.", ["t1.accommodation"], /Anami/],
  ])("%s", (_name, text, ids, pattern) => {
    const result = check(text, ids);
    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toMatch(pattern);
  });
});
