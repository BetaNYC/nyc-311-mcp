// The response shape every district tool shares (epic #12, Phase 0 #13).
// Documented in docs/district-tools.md; change both together.

import type { BoardStatManifest, ManifestResult } from "./boardstat-data.js";

/**
 * Said on every district answer. Plain language, because these are read aloud
 * in Council offices and community board meetings.
 */
export const CAVEATS: readonly string[] = [
  // about_data's own words for this source (produced-by-betanyc), so the answer and about_data agree.
  "BetaNYC produced this. It is not an official record: BoardStat counts it from NYC Open Data's 311 requests.",
  "311 counts are reports, not problems: they reflect who reports and how, not only how many problems exist.",
  "\"Closed\" means the agency closed the request. It does not mean the problem was fixed.",
  "BoardStat's data starts 2020-01-01. Requests from before then are not included.",
  "Problem names are grouped by BoardStat, and those groupings have not yet been reviewed.",
];

export type BoardStatLinkFilters = {
  geo?: "cd" | "cc";
  id?: string | number;
  start?: string;
  end?: string;
  types?: string[];
  /** Descriptions (BoardStat's `desc`), and whether they are excluded rather than kept (`descx=1`). */
  descs?: string[];
  descExclude?: boolean;
  agency?: string;
  /** "Closed", "not_closed" (BoardStat's "Not yet closed"), or another status BoardStat lists. */
  status?: string;
};

/**
 * A BoardStat page link with the same filters as the answer, so a person can
 * check it. Parameter names are the ones BoardStat's district page reads
 * (BoardStat v2/site/js/district.js, readState/writeUrl): geo, id, start, end,
 * type and desc (each joined with "|"), descx=1 (exclude the descriptions), agency,
 * status. Without a district it links the home page.
 *
 * Addresses are deliberately not accepted: BoardStat keeps street addresses out of
 * district-page URLs (district.js, writeUrl) and this link does the same.
 */
export function boardstatUrl(siteUrl: string, f: BoardStatLinkFilters = {}): string {
  if (!f.geo || f.id === undefined) return new URL("./", siteUrl).toString();
  const p = new URLSearchParams({ geo: f.geo, id: String(f.id) });
  if (f.start) p.set("start", f.start);
  if (f.end) p.set("end", f.end);
  if (f.types?.length) p.set("type", f.types.join("|"));
  if (f.descs?.length) p.set("desc", f.descs.join("|"));
  if (f.descs?.length && f.descExclude) p.set("descx", "1");
  if (f.agency) p.set("agency", f.agency);
  if (f.status) p.set("status", f.status);
  return `${new URL("district.html", siteUrl).toString()}?${p.toString()}`;
}

export type DistrictEnvelope<T> = {
  /** When BoardStat built the data this answer comes from (manifest `generated_at`). */
  data_as_of: string;
  /** The newest request in the data (manifest `window.last_created`), if published. */
  latest_request: string | null;
  boardstat_url: string;
  caveats: string[];
  source: {
    name: string;
    url: string;
    dataset: { id?: string; name?: string; url?: string; updated?: string } | null;
  };
  /** Set when beta.nyc could not be reached and an older cached build answered. */
  warning?: string;
  /** True only in that case (the cached build answered while beta.nyc was unreachable). */
  stale?: true;
  data: T;
};

/** Digits of any script as 0-9 ("٢١٢", "২১২", "２１２" are 212), so the phone and ZIP rules see every number. */
export const asciiDigits = (s: string) =>
  s.replace(/(?!\d)\p{Nd}/gu, (c) => {
    const plain = c.normalize("NFKC"); // full-width and styled digits
    if (/^\d$/.test(plain)) return plain;
    const cp = c.codePointAt(0)!;
    let zero = cp; // Unicode keeps each script's digits together, 0 first
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
    return String((cp - zero) % 10);
  });

export const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// The usual written shape (212-555-1234). Runs first, on the text as typed, so the wider patterns below,
// which can start at a number before the phone number, only ever add to what it leaves out.
export const USUAL_PHONE = /(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;
// Marks or spaces of any kind between the parts of a number: apps type long and unbreakable dashes too.
// Not a comma or semicolon, which make a list, or a plus, which starts a number. A 311 request number (311-12345678) has 11 digits and is kept.
const MARK = "[^\\p{L}\\p{N},;+]";
// Ten digits after "BBL" are a tax lot, which says where a problem is.
const NOT_BBL = "(?<!\\b[Bb][Bb][Ll]\\W{0,3})";
const PHONE = new RegExp(`${NOT_BBL}(?<!\\d)(?:\\+?1${MARK}{0,4})?\\(?\\d{3}${MARK}{0,4}\\d{3}${MARK}{0,4}\\d{2}${MARK}{0,4}\\d{2}(?!\\d)`, "gu");
// Ten digits (or 1 and ten) in any groups with the same mark between ("21 25 55 12 34"); a date and time mix theirs.
const DIGIT_GROUPS = new RegExp(`${NOT_BBL}(?<!\\d)(?:(?:\\+1|1(?!\\d))${MARK}{0,4})?(?=\\d{1,9}(${MARK}{1,4})\\d)\\d(?:\\1?\\d){9}(?!\\d)`, "gu");
export const CONTACT_LEFT_OUT = "[contact details left out]";

const leaveOut = (s: string, out: (found: string) => string) =>
  // As typed first: a wide digit right after a phone number ("555-1234２") would join it.
  asciiDigits(s.replace(EMAIL, out).replace(USUAL_PHONE, out))
    .replace(EMAIL, out)
    .replace(USUAL_PHONE, out)
    .replace(PHONE, out)
    // ponytail: small groups right after another number ("51 21 25 55 12 34") can leave the last group showing.
    .replace(DIGIT_GROUPS, out);

/**
 * A person's text with any email address or phone number left out, and its digits as 0-9.
 * Only for text about to be shown: the danger check reads the words as typed.
 */
export const stripContact = (s: string) => leaveOut(s, () => CONTACT_LEFT_OUT);

/** For each character of `s` (by code point, as `[...s]`), whether stripContact, or one of `more` on its own, leaves it out. */
export function contactMask(s: string, ...more: RegExp[]): boolean[] {
  const GONE = "\uA66E"; // a letter nobody types: like the words that replace a contact, it ends a number
  const gone = (found: string) => GONE.repeat([...found].length);
  const texts = [leaveOut(s, gone), ...more.map((re) => s.replace(re, gone))].map((t) => [...t]);
  return [...s].map((c, i) => c !== GONE && texts.some((t) => t[i] === GONE));
}

const ZIP_KEY = /zip/i;

// Five-digit numbers that look like ZIP codes, inside text: five digits (optionally +4)
// standing alone that follow a state ("NY 10010"), a borough or "New York"
// ("Brooklyn 11201"), or the word ZIP ("zip code 10010", "Zip: 11222") — or that are
// anything other than a house number. A house number starts an address: it is followed
// by a street ("10001 4 AVENUE", "12345 Main Street"), so it is kept.
// Found in City data: agency boilerplate "…, New York, NY 10010." in resolution text,
// and junk addresses such as "730 11363".
const ZIP_IN_TEXT = /(?<![\d-])(\d{5})(?:-\d{4})?(?![\d-])/g;
const ZIP_CONTEXT_BEFORE = new RegExp(
  [
    "\\b(?:N\\.?\\s?Y\\.?|NEW YORK|N\\.?\\s?J\\.?|NEW JERSEY|C\\.?\\s?T\\.?)\\s*,?\\s*$", // a state
    "\\b(?:MANHATTAN|BROOKLYN|BRONX|QUEENS|STATEN ISLAND)\\s*,?\\s*$", // a borough
    "\\bZIP(?:\\s*CODE)?\\s*[:#]?\\s*$", // the word ZIP
  ].join("|"),
  "i"
);
// The next word starts a street: in capitals, as the City writes one ("4 AVENUE", "WEST 42
// STREET"); capitalized, as a person types one ("12345 Main Street", "10001 W 4 St"); or, in
// lower case, a street word within the next three words ("12345 main street"). Bench loop 1
// (2026-12-23): "12345 Main Street, Queens, NY 11435" lost its house number along with the ZIP.
const STREET_AFTER = /^\s+[A-Z0-9][A-Za-z0-9'&.-]*(?=[\s,]|$)/;
const STREET_WORD_AFTER =
  /^\s+(?:[a-z0-9'&.-]+\s+){0,2}(?:street|st|avenue|ave|av|road|rd|boulevard|blvd|place|pl|drive|dr|lane|ln|parkway|pkwy|court|ct|terrace|ter|way|broadway|plaza|highway|hwy|turnpike|tpke|expressway|expy)\b/i;
// A quantity, not a ZIP code: a unit after it ("30000 ms", "12345 requests"), a dollar sign
// before it, or a decimal point on either side. Only when no state, borough or "ZIP" comes
// first: "Brooklyn" then five digits then "requests" is still a ZIP code. Beta retest 2 (2026-11-09): our own
// timeout text "within 30000 ms" was read as a ZIP code and killed a whole report.
const UNIT_AFTER =
  /^\s*(?:ms|msec|milliseconds?|s|secs?|seconds?|min|mins|minutes?|hours?|days?|requests?|service requests?|calls?|rows?|records?|reports?|complaints?|times|bytes?|chars?|characters?|kb|mb|%)(?![A-Za-z0-9])/i;
const MONEY_BEFORE = /(?:\$|USD)\s*$/i;
const DECIMAL_AROUND = (text: string, start: number, end: number) => /\d\.$/.test(text.slice(Math.max(0, start - 2), start)) || /^\.\d/.test(text.slice(end, end + 2));

function zipSpans(text: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  for (const m of text.matchAll(ZIP_IN_TEXT)) {
    const start = m.index as number;
    const end = start + m[0].length;
    const afterContext = ZIP_CONTEXT_BEFORE.test(text.slice(Math.max(0, start - 24), start));
    if (afterContext) {
      spans.push([start, end]);
      continue;
    }
    const houseNumber = STREET_AFTER.test(text.slice(end)) || STREET_WORD_AFTER.test(text.slice(end));
    const quantity = UNIT_AFTER.test(text.slice(end)) || MONEY_BEFORE.test(text.slice(Math.max(0, start - 4), start)) || DECIMAL_AROUND(text, start, end);
    if (!houseNumber && !quantity) spans.push([start, end]);
  }
  return spans;
}

/** Text with five-digit numbers that look like ZIP codes replaced by "[ZIP code removed]". Used on every free-text field a tool returns. */
export function redactZip(text: string): string;
export function redactZip(text: string | null): string | null;
export function redactZip(text: string | null): string | null {
  if (text == null) return text;
  const spans = zipSpans(text);
  if (!spans.length) return text;
  let out = "";
  let at = 0;
  for (const [a, b] of spans) {
    out += text.slice(at, a) + "[ZIP code removed]";
    at = b;
  }
  return out + text.slice(at);
}

/** Throws if any string anywhere in `value` still holds a ZIP code. The value-level twin of assertNoZip. */
export function assertNoZipValues(value: unknown, where = "response"): void {
  if (typeof value === "string") {
    if (zipSpans(value).length) throw new Error(`A ZIP code was about to be returned in text (at ${where}). ZIP codes are not part of any answer.`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoZipValues(v, `${where}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) assertNoZipValues(v, `${where}.${k}`);
  }
}

/**
 * `value` with every string, at any depth, passed through redactZip. The last step of every
 * answer: a ZIP-looking number that got this far is removed and the answer goes on, rather
 * than one stray number throwing away a whole report (beta retest 2, 2026-11-09). Numbers
 * and keys are left alone; assertNoZip still refuses a key that names a ZIP code.
 */
export function scrubZipValues<T>(value: T): T {
  const walk = (v: unknown): unknown =>
    typeof v === "string"
      ? redactZip(v)
      : Array.isArray(v)
        ? v.map(walk)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v;
  return walk(value) as T;
}

/** Throws if any key anywhere in `value` names a ZIP code. No ZIP codes, by decision (#12). */
export function assertNoZip(value: unknown, where = "response"): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoZip(v, `${where}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (ZIP_KEY.test(k)) throw new Error(`ZIP codes are not part of any answer (found '${k}' at ${where}).`);
      assertNoZip(v, `${where}.${k}`);
    }
  }
}

export function districtEnvelope<T>(args: {
  manifest: ManifestResult | BoardStatManifest;
  siteUrl: string;
  link?: BoardStatLinkFilters;
  data: T;
  /** Tool-specific caveats (e.g. period notes from resolvePeriod), added after the standard ones. */
  extraCaveats?: string[];
}): DistrictEnvelope<T> {
  const mr: ManifestResult =
    "manifest" in args.manifest ? (args.manifest as ManifestResult) : { manifest: args.manifest, stale: false };
  const m = mr.manifest;
  const sr = m.sources?.service_requests;
  const env: DistrictEnvelope<T> = {
    data_as_of: m.generated_at,
    latest_request: m.window.last_created ?? null,
    boardstat_url: boardstatUrl(args.siteUrl, args.link),
    caveats: [...CAVEATS, ...(args.extraCaveats ?? [])],
    source: {
      name: "BoardStat, by BetaNYC, built nightly from NYC Open Data",
      url: new URL("./", args.siteUrl).toString(),
      dataset: sr ? { id: sr.id, name: sr.name, url: sr.url, updated: sr.rowsUpdatedAt_iso } : null,
    },
    data: args.data,
  };
  if (mr.stale) {
    // Said twice on purpose: `warning` for clients that look for it, and a caveat for
    // the many that read only the caveats aloud.
    env.warning = mr.warning ?? `BoardStat could not be reached; this answer comes from the cached build of ${m.generated_at}.`;
    env.stale = true;
    env.caveats.push(`BoardStat could not be reached just now, so this answer comes from a saved copy of the data built ${m.generated_at}. Newer data may exist.`);
  }
  assertNoZip(env);
  return scrubZipValues(env);
}
