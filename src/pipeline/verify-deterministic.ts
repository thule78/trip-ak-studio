import type { Fact } from "../domain/facts";

export interface CheckResult {
  ok: boolean;
  problems: string[];
}

interface CheckableSegment {
  text: string;
  factIds: string[];
}

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

const MONTH_INDEX: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5,
  june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9,
  october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};
const MONTH = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec";
/** A month name standing alone; "May" is excluded because it is usually the verb. */
const MONTH_ALONE = "January|February|March|April|June|July|August|September|October|November|December";
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const NUMBER_WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, dozen: 12,
};
// "one" is left out on purpose: "one of the best", "one-of-a-kind" and similar
// phrases are not counts, and flagging them would bury real problems.
const NUMBER_WORD_RE = new RegExp(
  `\\b(${Object.keys(NUMBER_WORDS).join("|")})(?:[- ](${Object.keys(NUMBER_WORDS).join("|")}))?\\b`,
  "gi",
);

const DOLLAR_CURRENCIES = new Set(["USD", "NZD", "AUD", "CAD", "HKD", "SGD", "FJD", "TWD"]);
const CURRENCY_CODES = new Set([
  ...DOLLAR_CURRENCIES, "EUR", "GBP", "JPY", "CNY", "CHF", "INR", "THB", "VND", "IDR", "MYR", "PHP",
  "KRW", "ZAR", "SEK", "NOK", "DKK", "MXN", "BRL", "AED", "XPF", "LKR", "NPR",
]);
const SYMBOL_CURRENCIES: Record<string, string[]> = {
  "NZ$": ["NZD"], "A$": ["AUD"], "AU$": ["AUD"], "US$": ["USD"], "C$": ["CAD"], "CA$": ["CAD"],
  "HK$": ["HKD"], "S$": ["SGD"], "$": [...DOLLAR_CURRENCIES], "€": ["EUR"], "£": ["GBP"], "¥": ["JPY", "CNY"],
};

/**
 * Lowercase words that may start a sentence (and so be capitalised) without
 * being proper nouns. Travel-copy verbs and common words, kept deliberately broad.
 */
const COMMON_WORDS = new Set(
  (
    "a an the this that these those our your you we us it its their they them there here he she his her " +
    "i me my mine yours ours what which who whom whose why how when where while whether if then than so " +
    "and but or nor yet as because since though although unless until after before during over under " +
    "above below between into onto from with without within in on at by for to of off up down out about " +
    "around across along through throughout beyond near past toward towards upon each every all both " +
    "either neither some any many much more most few fewer less least several such no not only just " +
    "also even still already again once twice always never often sometimes soon now today tonight " +
    "tomorrow yesterday later next finally first last day days night nights morning mornings afternoon " +
    "evening evenings week weeks weekend price prices priced pricing cost costs plus includes include " +
    "included including inclusions excludes exclude excluded exclusions is are was were be been being " +
    "will would can could should may might must shall have has had having do does did done get gets " +
    "got make makes made let lets join enjoy enjoying discover discovering explore exploring experience " +
    "experiences imagine spend spending start starting begin beginning end ending finish travel " +
    "travelling traveling stay staying relax relaxing wake waking step stepping take taking visit " +
    "visiting see seeing head heading set setting come coming go going return returning arrive " +
    "arriving arrival depart departing departs departure leave leaving meet meeting feel find learn " +
    "taste tasting savour savor soak wander wandering stroll strolling hike hiking walk walking cruise " +
    "cruising sail sailing fly flying ride riding drive driving unwind recharge reconnect indulge " +
    "dive diving swim swimming kayak paddle cycle cycling climb climbing sleep dine dining eat eating " +
    "drink sip sample watch look listen marvel admire capture celebrate share bring book booking " +
    "reserve pack ready welcome hello hi yes please note notes highlights highlight itinerary trip " +
    "trips tour tours journey journeys adventure adventures escape escapes getaway holiday holidays " +
    "vacation vacations expedition retreat package packages deal deals offer offers accommodation " +
    "transfers transfer breakfast breakfasts lunch lunches dinner dinners meals meal guided guide " +
    "guides small group groups limited spaces space seats places local locals expert experts private " +
    "new whole full total perfect unforgettable incredible stunning beautiful breathtaking amazing " +
    "authentic hidden wild rugged ancient historic iconic classic ultimate essential best better good " +
    "great grand slow quiet calm easy gentle relaxed active ideal true real pure fresh warm cool " +
    "golden secret off-the-beaten-track why-not dreaming ever never-ending ready-to-go thanks thank " +
    "love loved home member members choose pick plan planning try treat picture " +
    "think say follow linger slow pause breathe rest gather settle unpack board catch hop climb " +
    "savouring discoverers explorers travellers travelers guests everyone everything nothing " +
    "something anything someone time times moment moments memories memory way ways life world"
  ).split(/\s+/),
);

/** Words that may appear in hashtags without a cited fact. */
const HASHTAG_WORDS = new Set([
  ...COMMON_WORDS,
  ..."wanderlust travelgram instatravel bucketlist bucket list explore travel adventure holiday vacation getaway trip tour tours roadtrip luxury escape nature photography foodie culture".split(" "),
]);

const CONNECTORS = new Set(["of", "de", "la", "le", "del", "di", "da", "du", "van", "von", "y", "and", "the", "&", "on", "upon"]);

// ---------------------------------------------------------------------------
// Normalisation helpers
// ---------------------------------------------------------------------------

export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[’‘`]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalised words separated by single spaces, padded so substring checks match whole words. */
function wordPadded(text: string): string {
  return ` ${normalise(text).split(/[^\p{L}\p{N}'&]+/u).filter(Boolean).join(" ")} `;
}

function parseAmount(raw: string): number {
  return Number(raw.replace(/,/g, ""));
}

function blank(text: string, start: number, end: number): string {
  return text.slice(0, start) + " ".repeat(end - start) + text.slice(end);
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

interface Money {
  amount: number;
  /** Currencies the mention could mean; null when no currency was written. */
  currencies: string[] | null;
  raw: string;
}

const AMOUNT = "(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)";
const MONEY_PREFIX_RE = new RegExp(`(NZ\\$|AU\\$|A\\$|US\\$|CA\\$|C\\$|HK\\$|S\\$|\\$|€|£|¥|\\b[A-Z]{3}\\s?)${AMOUNT}`, "g");
const MONEY_SUFFIX_RE = new RegExp(`${AMOUNT}\\s?([A-Z]{3})\\b`, "g");

/** Finds money mentions and returns them with the text they were blanked out of. */
function extractMoney(text: string): { money: Money[]; rest: string } {
  const money: Money[] = [];
  let rest = text;
  for (const m of text.matchAll(MONEY_PREFIX_RE)) {
    const prefix = m[1]!.trim();
    const currencies = SYMBOL_CURRENCIES[prefix] ?? (CURRENCY_CODES.has(prefix) ? [prefix] : undefined);
    if (!currencies) continue;
    money.push({ amount: parseAmount(m[2]!), currencies, raw: m[0] });
    rest = blank(rest, m.index, m.index + m[0].length);
  }
  for (const m of rest.matchAll(MONEY_SUFFIX_RE)) {
    if (!CURRENCY_CODES.has(m[2]!)) continue;
    money.push({ amount: parseAmount(m[1]!), currencies: [m[2]!], raw: m[0] });
    rest = blank(rest, m.index, m.index + m[0].length);
  }
  return { money, rest };
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

interface DateMention {
  day?: number;
  month: number;
  year?: number;
  raw: string;
}

const DATE_PATTERNS: { re: RegExp; read: (m: RegExpMatchArray) => Omit<DateMention, "raw"> }[] = [
  {
    re: /\b(\d{4})-(\d{2})-(\d{2})\b/g,
    read: (m) => ({ year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }),
  },
  {
    re: /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g,
    read: (m) => ({ day: Number(m[1]), month: Number(m[2]), year: Number(m[3]) }),
  },
  {
    re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\.?(?:,?\\s+(\\d{4}))?\\b`, "gi"),
    read: (m) => ({ day: Number(m[1]), month: MONTH_INDEX[m[2]!.toLowerCase()]!, year: m[3] ? Number(m[3]) : undefined }),
  },
  {
    re: new RegExp(`\\b(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\d)(?:,?\\s+(\\d{4}))?`, "gi"),
    read: (m) => ({ month: MONTH_INDEX[m[1]!.toLowerCase()]!, day: Number(m[2]), year: m[3] ? Number(m[3]) : undefined }),
  },
  {
    re: new RegExp(`\\b(${MONTH})\\.?\\s+(\\d{4})\\b`, "gi"),
    read: (m) => ({ month: MONTH_INDEX[m[1]!.toLowerCase()]!, year: Number(m[2]) }),
  },
  {
    re: new RegExp(`\\b(${MONTH_ALONE})\\b`, "g"),
    read: (m) => ({ month: MONTH_INDEX[m[1]!.toLowerCase()]! }),
  },
  {
    // "May" as a month only after a time preposition: "in May", "early-May".
    re: /(?<=\b(?:in|during|from|until|till|by|through|early|late|mid|this|next)[\s-])(May)\b/g,
    read: () => ({ month: 5 }),
  },
];

function extractDates(text: string): { dates: DateMention[]; rest: string } {
  const dates: DateMention[] = [];
  let rest = text;
  for (const { re, read } of DATE_PATTERNS) {
    for (const m of rest.matchAll(re)) {
      const parsed = read(m);
      if (parsed.day !== undefined && (parsed.day < 1 || parsed.day > 31)) continue;
      if (!(parsed.month >= 1 && parsed.month <= 12)) continue;
      dates.push({ ...parsed, raw: m[0] });
      rest = blank(rest, m.index, m.index + m[0].length);
    }
  }
  return { dates, rest };
}

function dateMatches(mention: DateMention, source: DateMention): boolean {
  if (mention.month !== source.month) return false;
  if (mention.day !== undefined && mention.day !== source.day) return false;
  if (mention.year !== undefined && mention.year !== source.year) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

function wordNumber(a: string, b?: string): number {
  const first = NUMBER_WORDS[a.toLowerCase()]!;
  if (!b) return first;
  const second = NUMBER_WORDS[b.toLowerCase()]!;
  return second >= 100 ? first * second : first + second;
}

function extractNumbers(text: string): { value: number; raw: string }[] {
  const out: { value: number; raw: string }[] = [];
  for (const m of text.matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g)) {
    out.push({ value: parseAmount(m[0]), raw: m[0] });
  }
  for (const m of text.matchAll(NUMBER_WORD_RE)) {
    out.push({ value: wordNumber(m[1]!, m[2]), raw: m[0] });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Proper nouns
// ---------------------------------------------------------------------------

interface Phrase {
  words: string[];
  sentenceStart: boolean;
}

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}'’&.-]*/gu;

function isCapitalised(word: string): boolean {
  return /^\p{Lu}/u.test(word);
}

/** Groups capitalised words into phrases, allowing connectors such as "of" inside ("Bay of Islands"). */
function extractPhrases(text: string): Phrase[] {
  const phrases: Phrase[] = [];
  const tokens = [...text.matchAll(WORD_RE)].map((m) => ({ word: m[0].replace(/['’]s$/, "").replace(/[.'’-]+$/, ""), index: m.index }));
  let current: Phrase | null = null;
  let pendingConnectors: string[] = [];

  const atSentenceStart = (index: number): boolean => {
    const before = text.slice(0, index).replace(/[\s"'“‘(\-–—*•]+$/u, "");
    return before === "" || /[.!?:;\n]$/.test(before) || /\p{Extended_Pictographic}$/u.test(before);
  };

  for (const { word, index } of tokens) {
    if (text[index - 1] === "#") continue; // hashtags are handled separately
    if (word && isCapitalised(word)) {
      if (current && pendingConnectors.length === 0 && !atSentenceStart(index)) {
        current.words.push(word);
      } else if (current && pendingConnectors.length > 0) {
        current.words.push(...pendingConnectors, word);
      } else {
        if (current) phrases.push(current);
        current = { words: [word], sentenceStart: atSentenceStart(index) };
      }
      pendingConnectors = [];
    } else if (current && CONNECTORS.has(word.toLowerCase()) && pendingConnectors.length < 2) {
      pendingConnectors.push(word);
    } else {
      if (current) phrases.push(current);
      current = null;
      pendingConnectors = [];
    }
  }
  if (current) phrases.push(current);
  return phrases;
}

function splitHashtag(tag: string): string[] {
  return tag
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d)/g, "$1 $2")
    .split(/[\s_]+/)
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------

export interface CheckContext {
  facts: Map<string, Fact>;
  allowlist: string[];
}

/**
 * Deterministic check of one segment against the facts it cites. Every money
 * amount, date, number and proper noun in the text must appear in a cited fact
 * (or, for names, in the brand allowlist). Runs on segments with no citations
 * too, so uncited specifics are always caught.
 */
export function checkSegment(segment: CheckableSegment, ctx: CheckContext): CheckResult {
  const problems: string[] = [];
  const cited: Fact[] = [];
  for (const id of segment.factIds) {
    const fact = ctx.facts.get(id);
    if (fact) cited.push(fact);
    else problems.push(`Cites "${id}", which is not a known trip fact.`);
  }

  // Source material: cited values, plus the day number of cited itinerary days.
  const sourceTexts = cited.map((f) => f.value);
  const dayNumbers = cited.flatMap((f) => (/^day#(\d+)\./.exec(f.field) ? [Number(/^day#(\d+)\./.exec(f.field)![1])] : []));
  const sourceJoined = sourceTexts.join("\n");

  const sourceMoney = sourceTexts.flatMap((t) => extractMoney(t).money);
  const sourceDates = sourceTexts.flatMap((t) => extractDates(t).dates);
  const sourceNumbers = new Set<number>([
    ...dayNumbers,
    ...sourceTexts.flatMap((t) => extractNumbers(t).map((n) => n.value)),
    ...sourceMoney.map((m) => m.amount),
    ...sourceDates.flatMap((d) => [d.day, d.year].filter((v): v is number => v !== undefined)),
  ]);

  // 1. Money: the amount must be cited, in a compatible currency.
  const { money, rest: afterMoney } = extractMoney(segment.text);
  for (const m of money) {
    const sameAmount = sourceMoney.filter((s) => s.amount === m.amount);
    if (sameAmount.length === 0) {
      problems.push(`The amount "${m.raw.trim()}" does not appear in the cited facts.`);
      continue;
    }
    const currencyOk = sameAmount.some(
      (s) => !m.currencies || !s.currencies || s.currencies.some((c) => m.currencies!.includes(c)),
    );
    if (!currencyOk) {
      const sourceCurrency = sameAmount[0]!.currencies?.join("/") ?? "";
      problems.push(`"${m.raw.trim()}" uses a different currency from the cited price (${sourceCurrency}).`);
    }
  }

  // 2. Dates: every written part (day, month, year) must match a cited date.
  const { dates, rest: afterDates } = extractDates(afterMoney);
  for (const d of dates) {
    if (!sourceDates.some((s) => dateMatches(d, s))) {
      problems.push(`The date "${d.raw.trim()}" does not match any cited date.`);
    }
  }

  // 3. Numbers and durations ("7 days", "seven days").
  for (const n of extractNumbers(afterDates)) {
    if (!sourceNumbers.has(n.value)) {
      problems.push(`The number "${n.raw}" does not appear in the cited facts.`);
    }
  }

  // 4. Proper nouns and hashtags.
  // Names match on whole words only: "Nice" must not match inside "Venice".
  const sourceNorm = wordPadded(sourceJoined);
  const sourceWordSet = new Set(sourceNorm.split(" ").filter(Boolean));
  const allowNorm = ctx.allowlist.map(wordPadded).filter((a) => a.trim() !== "");
  const allowWordSet = new Set(allowNorm.flatMap((a) => a.split(" ")).filter(Boolean));
  const wordOk = (w: string) => {
    const n = normalise(w);
    return (
      sourceWordSet.has(n) ||
      allowWordSet.has(n) ||
      // Ordinary words in title-case headings ("Seven Days Of Temples").
      COMMON_WORDS.has(n) ||
      // Number words are checked as numbers above, not as names.
      n in NUMBER_WORDS ||
      n === "one" ||
      n in MONTH_INDEX ||
      WEEKDAYS.includes(n) ||
      n === "i"
    );
  };

  for (const phrase of extractPhrases(afterDates)) {
    let words = phrase.words;
    if (phrase.sentenceStart && words.length > 0 && COMMON_WORDS.has(words[0]!.toLowerCase())) {
      words = words.slice(1);
    }
    while (words.length > 0 && CONNECTORS.has(words[0]!.toLowerCase())) words = words.slice(1);
    if (words.length === 0) continue;
    const phraseOk = (ws: string[]) => {
      const norm = wordPadded(ws.join(" "));
      if (sourceNorm.includes(norm) || allowNorm.some((a) => a.includes(norm))) return true;
      return ws.filter((w) => !CONNECTORS.has(w.toLowerCase())).every(wordOk);
    };
    if (phraseOk(words)) continue;
    // Check each run between connectors on its own: "Members of the Lantern Club"
    // is two names, and only the runs that fail are reported.
    const runs: string[][] = [[]];
    for (const w of words) {
      if (CONNECTORS.has(w.toLowerCase())) runs.push([]);
      else runs[runs.length - 1]!.push(w);
    }
    for (const run of runs.filter((r) => r.length > 0)) {
      if (!phraseOk(run)) problems.push(`"${run.join(" ")}" is not named in the cited facts or the brand terms.`);
    }
  }

  for (const m of segment.text.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const words = splitHashtag(m[1]!);
    const bad = words.filter((w) => !wordOk(w) && !HASHTAG_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w));
    if (bad.length > 0) problems.push(`The hashtag "#${m[1]}" mentions "${bad.join(" ")}", which is not in the cited facts.`);
  }

  return { ok: problems.length === 0, problems };
}
