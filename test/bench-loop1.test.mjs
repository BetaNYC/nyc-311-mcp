// Bench loop 1 (2026-12-23): the bugs two AI testers found on the office hub, each pinned
// before its fix. No network: fetch is stubbed, the 311 content API and BoardStat come
// from the recorded fixtures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { draftReport } from "../dist/draft-report.js";
import { redactZip } from "../dist/envelope.js";
import { howToReport } from "../dist/how-to-report.js";
import { getCalendar } from "../dist/nyc-311.js";
import { fixtureContent } from "./content-fixture.mjs";
import { fixtureSla } from "./sla-fixture.mjs";
import { fixtureData } from "./district-fixture.mjs";

async function draft(args) {
  const content = await fixtureContent();
  const sla = await fixtureSla();
  const { data } = await fixtureData();
  return draftReport(args, content.client, sla.soda, data);
}

// ─── 1. a five-digit house number is not a ZIP code ───────────────────────────

test("draft_311_report keeps a five-digit house number and drops only the ZIP code", async () => {
  const out = await draft({ description: "There is no heat in my apartment and the elevator is broken", location: "12345 Main Street, Queens, NY 11435", borough: "Queens", when: "since yesterday" });
  assert.ok(out.reports.length > 0, out.first_line);
  for (const r of out.reports) {
    assert.match(r.paste_text, /Where: 12345 Main Street, Queens, NY/, r.paste_text);
    assert.doesNotMatch(r.paste_text, /11435/);
  }
});

test("a five-digit house number in mixed or lower case is kept, with or without a ZIP code", () => {
  for (const s of ["12345 Main Street, Queens", "10001 Fourth Avenue", "11201 Jamaica Ave", "12345 main street", "20001 W 4 St", "12345 Main St, Queens, NY"]) {
    assert.equal(redactZip(s), s, s);
  }
  assert.equal(redactZip("12345 Main Street, Queens, NY 11435"), "12345 Main Street, Queens, NY [ZIP code removed]");
  // Hyphenated Queens house numbers were never touched; keep it that way.
  assert.equal(redactZip("123-45 Queens Blvd, Queens 11375"), "123-45 Queens Blvd, Queens [ZIP code removed]");
  // Still ZIP codes: a lower-case word that is not a street after the number.
  assert.equal(redactZip("10001 is my zip"), "[ZIP code removed] is my zip");
  assert.equal(redactZip("Building 12345 was inspected"), "Building [ZIP code removed] was inspected");
  assert.equal(redactZip("Brooklyn 11201 Residents"), "Brooklyn [ZIP code removed] Residents");
});

test("draft_311_report with a hyphenated Queens number and with no ZIP code keeps the address whole", async () => {
  const a = await draft({ description: "no heat in my apartment", location: "123-45 Queens Blvd, Queens 11375", borough: "Queens" });
  assert.match(a.reports[0].paste_text, /Where: 123-45 Queens Blvd, Queens, Queens/);
  const b = await draft({ description: "no heat in my apartment", location: "12345 Main Street", borough: "Queens" });
  assert.match(b.reports[0].paste_text, /Where: 12345 Main Street, Queens/);
});

// ─── 2. a parent category searches its subcategories ──────────────────────────

test("how_to_report with a parent category_id searches the subcategories under it", async () => {
  const { client } = await fixtureContent();
  const out = await howToReport({ description: "no heat in my apartment", category_id: "311-11" }, client);
  assert.ok(out.searched.articles_scored > 0, JSON.stringify(out.searched));
  const ids = out.searched.categories.map((c) => c.id);
  assert.ok(ids.includes("311-60") && ids.includes("311-64"), ids.join(","));
  assert.ok(!ids.includes("311-11"));
  assert.equal(out.best_match?.ka_number, "KA-01036");
});

test("how_to_report with a leaf category_id searches only it, as before", async () => {
  const { client } = await fixtureContent();
  const out = await howToReport({ description: "no heat in my apartment", category_id: "311-60" }, client);
  assert.deepEqual(out.searched.categories.map((c) => c.id), ["311-60"]);
});

// ─── 3. a date that does not exist is refused before the City is asked ────────

test("get_calendar refuses a date that does not exist, before any request", async () => {
  const calls = [];
  const saved = globalThis.fetch;
  const savedKey = process.env.NYC_311_API_KEY;
  process.env.NYC_311_API_KEY = "test-key-never-sent-anywhere";
  globalThis.fetch = async (u) => {
    calls.push(String(u));
    return Response.json({});
  };
  try {
    await assert.rejects(getCalendar({ date: "2026-02-30" }), /Invalid date '2026-02-30': not a real calendar date/);
    await assert.rejects(getCalendar({ date: "2026-02-29" }), /not a real calendar date/);
    await assert.rejects(getCalendar({ fromDate: "2026-04-31", toDate: "2026-05-02" }), /Invalid from_date '2026-04-31'/);
    await assert.rejects(getCalendar({ fromDate: "2026-04-01", toDate: "2026-04-31" }), /Invalid to_date '2026-04-31'/);
    assert.deepEqual(calls, []);
    await getCalendar({ date: "2028-02-29" });
    assert.equal(calls.length, 1);
  } finally {
    globalThis.fetch = saved;
    if (savedKey === undefined) delete process.env.NYC_311_API_KEY;
    else process.env.NYC_311_API_KEY = savedKey;
  }
});

// ─── 4. about_data names ll47_service_request_report under Council districts ──

test("about_data: ll47_service_request_report uses the Council district boundaries", () => {
  const ds = JSON.parse(readFileSync(new URL("../DATA-SOURCES.json", import.meta.url), "utf8"));
  const by = Object.fromEntries(ds.sources.map((s) => [s.id, s]));
  assert.ok(by["council-district-boundaries"].tools.includes("ll47_service_request_report"));
  assert.match(by["ll47-service-request-reports"].coverage.geography, /council district/i);
  assert.match(by["ll47-service-request-reports"].coverage.geography, /borough/i);
});

test("how_to_report says plainly when a category gave nothing to search", async () => {
  const { client } = await fixtureContent();
  const out = await howToReport({ description: "no heat in my apartment", category_id: "311-19" }, client);
  assert.equal(out.searched.articles_scored, 0);
  assert.match(out.no_match.message, /No articles could be searched/);
});
