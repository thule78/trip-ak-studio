import type { Trip } from "./domain/trip";
import type { Brand } from "./domain/brand";

/** A realistic trip used across unit tests. */
export function kyotoTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "t1",
    revision: 1,
    title: "Kyoto Temples and Tea",
    destinations: ["Kyoto", "Nara"],
    startDate: "2027-03-12",
    endDate: "2027-03-18",
    durationDays: 7,
    price: { amount: 4950, currency: "NZD", basis: "per person twin share" },
    inclusions: ["Six nights at Gion Hanami Ryokan", "Daily breakfast", "Private tea ceremony in Uji"],
    exclusions: ["International flights", "Travel insurance"],
    itinerary: [
      { title: "Arrive in Kyoto", description: "Meet your guide at Kyoto Station and transfer to the ryokan." },
      { title: "Fushimi Inari", description: "Walk the torii gate trails of Fushimi Inari Taisha at dawn." },
      { title: "Nara day trip", description: "Visit Todai-ji and the deer park in Nara." },
    ],
    accommodation: "Gion Hanami Ryokan",
    groupSize: "Maximum 12 travellers",
    notes: "Departs at 7 a.m. on day 3. The tea ceremony lasts approx. 1.5 hours. Moderate walking of up to 8 km a day.",
    ...overrides,
  };
}

export function brand(overrides: Partial<Brand> = {}): Brand {
  return {
    agencyName: "Lantern & Path Journeys",
    tone: "Warm, unhurried and precise.",
    wordsToUse: ["slow travel", "unhurried"],
    wordsToAvoid: ["cheap", "bucket list"],
    samplePassages: ["Some places ask you to slow down. We listen."],
    guideText: "",
    brandTerms: ["Lantern Club"],
    ...overrides,
  };
}
