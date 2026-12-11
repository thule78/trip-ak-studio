import { z } from "zod";

const isoDate = z.union([z.literal(""), z.iso.date("Use a valid date")]);

export const ItineraryDaySchema = z.object({
  title: z.string().trim(),
  description: z.string().trim(),
});

export const TripSchema = z
  .object({
    id: z.string().min(1),
    revision: z.number().int().min(1),
    title: z.string().trim().min(1, "Title is required"),
    destinations: z.array(z.string().trim().min(1, "Destination cannot be empty")).min(1, "Add at least one destination"),
    startDate: isoDate,
    endDate: isoDate,
    durationDays: z.number().int().positive("Duration must be at least 1 day").nullable(),
    price: z.object({
      amount: z.number().positive("Price must be more than 0"),
      currency: z.string().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code such as NZD"),
      basis: z.string().trim(),
    }),
    inclusions: z.array(z.string().trim().min(1, "Inclusion cannot be empty")),
    exclusions: z.array(z.string().trim().min(1, "Exclusion cannot be empty")),
    /** Day number is the position in this list, starting at 1. */
    itinerary: z.array(ItineraryDaySchema),
    accommodation: z.string().trim(),
    groupSize: z.string().trim(),
    notes: z.string(),
  })
  .refine((t) => (t.startDate !== "" && t.endDate !== "") || t.durationDays !== null, {
    message: "Give start and end dates, or a duration",
    path: ["durationDays"],
  })
  .refine((t) => t.startDate === "" || t.endDate === "" || t.endDate >= t.startDate, {
    message: "End date must be on or after the start date",
    path: ["endDate"],
  });

export type Trip = z.infer<typeof TripSchema>;
export type ItineraryDay = z.infer<typeof ItineraryDaySchema>;

export function newTripId(): string {
  return `t${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
}

export function emptyTrip(): Trip {
  return {
    id: newTripId(),
    revision: 1,
    title: "",
    destinations: [""],
    startDate: "",
    endDate: "",
    durationDays: null,
    price: { amount: 0, currency: "NZD", basis: "per person" },
    inclusions: [],
    exclusions: [],
    itinerary: [],
    accommodation: "",
    groupSize: "",
    notes: "",
  };
}

/** Field errors keyed by dotted path, e.g. "price.amount" or "destinations.0". */
export function tripErrors(trip: Trip): Record<string, string> {
  const result = TripSchema.safeParse(trip);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".");
    errors[key] ??= issue.message;
  }
  return errors;
}
