import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Trip } from "../domain/trip";
import type { Brand } from "../domain/brand";
import type { ContentItem } from "../domain/content";

export const DB_NAME = "trip-voice-writer";
const DB_VERSION = 1;
export const BRAND_KEY = "brand";

interface Schema extends DBSchema {
  trips: { key: string; value: Trip };
  brand: { key: string; value: Brand };
  content: { key: string; value: ContentItem };
  settings: { key: string; value: string };
}

export type Db = IDBPDatabase<Schema>;

let dbPromise: Promise<Db> | null = null;

export function getDb(): Promise<Db> {
  dbPromise ??= openDB<Schema>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      db.createObjectStore("trips", { keyPath: "id" });
      db.createObjectStore("brand");
      db.createObjectStore("content", { keyPath: "id" });
      db.createObjectStore("settings");
    },
  });
  return dbPromise;
}

/** Test helper: forget the cached connection so a fresh database can be opened. */
export async function closeDbForTests(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

export async function listTrips(): Promise<Trip[]> {
  const trips = await (await getDb()).getAll("trips");
  return trips.sort((a, b) => a.title.localeCompare(b.title));
}

export async function getTrip(id: string): Promise<Trip | undefined> {
  return (await getDb()).get("trips", id);
}

/** Saves a trip, bumping its revision when its content changed. */
export async function saveTrip(trip: Trip): Promise<Trip> {
  const db = await getDb();
  const existing = await db.get("trips", trip.id);
  const revision = existing ? existing.revision + (sameTripContent(existing, trip) ? 0 : 1) : 1;
  const saved = { ...trip, revision };
  await db.put("trips", saved);
  return saved;
}

function sameTripContent(a: Trip, b: Trip): boolean {
  const strip = ({ revision: _r, ...rest }: Trip) => rest;
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}

export async function deleteTrip(id: string): Promise<void> {
  await (await getDb()).delete("trips", id);
}

export async function getBrand(): Promise<Brand | undefined> {
  return (await getDb()).get("brand", BRAND_KEY);
}

export async function saveBrand(brand: Brand): Promise<void> {
  await (await getDb()).put("brand", brand, BRAND_KEY);
}

export async function listContent(): Promise<ContentItem[]> {
  const items = await (await getDb()).getAll("content");
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getContent(id: string): Promise<ContentItem | undefined> {
  return (await getDb()).get("content", id);
}

export async function saveContent(item: ContentItem): Promise<void> {
  await (await getDb()).put("content", item);
}

export async function deleteContent(id: string): Promise<void> {
  await (await getDb()).delete("content", id);
}

export async function getSetting(key: string): Promise<string | undefined> {
  return (await getDb()).get("settings", key);
}

export async function setSetting(key: string, value: string): Promise<void> {
  await (await getDb()).put("settings", value, key);
}

export async function deleteSetting(key: string): Promise<void> {
  await (await getDb()).delete("settings", key);
}
