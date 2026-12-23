// Bench loop 2 (2026-12-23): the bugs two AI testers found retesting the loop 1 fixes,
// each pinned before its fix. No network: fetch is stubbed, the 311 content API and the
// SLA dataset come from the recorded fixtures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { ContentClient } from "../dist/content-311.js";
import { draftReport } from "../dist/draft-report.js";
import { howToReport, MAX_CATEGORIES } from "../dist/how-to-report.js";
import { fixtureContent, recorded } from "./content-fixture.mjs";
import { fixtureSla } from "./sla-fixture.mjs";
import { fixtureData } from "./district-fixture.mjs";

async function draft(args) {
  const content = await fixtureContent();
  const sla = await fixtureSla();
  const { data } = await fixtureData();
  return draftReport(args, content.client, sla.soda, data);
}

// ─── 1. a pothole is not sent to the article's cave-in report option ──────────
// KA-01093 "Pothole or Cave-In on Street" has a Pothole Complaint section and a Cave-In
// Complaint section. The API lists a report option only for the cave-in one. The only
// option was used for every description, so a pothole got the cave-in option and the
// cave-in timeline.

test("how_to_report: a pothole gets the article's Pothole Complaint section, not its cave-in option", async () => {
  const { client } = await fixtureContent();
  const out = await howToReport({ description: "There is a pothole on my block", category_id: "311-16", limit: 2 }, client);
  const m = out.best_match;
  assert.equal(m.ka_number, "KA-01093");
  assert.equal(m.best_action, null, JSON.stringify(m.best_action));
  assert.equal(m.problem_detail, null);
  assert.equal(m.matched_section?.name, "Pothole Complaint");
  assert.match(m.what_happens_next, /fill most potholes within 15 days/);
  assert.doesNotMatch(m.what_happens_next, /cave-in/i);
  assert.match(m.no_best_action, /Cave-In on Street/);
  assert.match(m.no_best_action, /Pothole Complaint/);
  // The article's one agency and problem type are still the pothole's.
  assert.equal(m.agency, "Department of Transportation");
  assert.equal(m.problem_type, "Street Condition");
  // Every option is still listed.
  assert.equal(m.report_actions.length, 1);
});

test("how_to_report: a cave-in still gets the cave-in report option", async () => {
  const { client } = await fixtureContent();
  const out = await howToReport({ description: "the street caved in, there is a cave-in in front of my house", category_id: "311-16" }, client);
  const m = out.best_match;
  assert.equal(m.ka_number, "KA-01093");
  assert.equal(m.best_action?.name, "Cave-In on Street");
  assert.equal(m.problem_detail, "Cave-in");
  assert.match(m.what_happens_next, /cave-ins/);
});

test("draft_311_report: a pothole draft gives the pothole timeline, not the cave-in one", async () => {
  const out = await draft({ description: "There is a pothole on my block", location: "12345 Liberty Avenue, Queens, NY 11419", when: "today" });
  const r = out.reports[0];
  assert.equal(r.report_at.ka_number, "KA-01093");
  assert.match(r.what_happens_next.from_the_article, /15 days/);
  assert.doesNotMatch(r.what_happens_next.from_the_article, /cave-in/i);
  assert.notEqual(r.what.problem_detail, "Cave-in");
  assert.match(r.report_at.how, /"Pothole Complaint" part/);
  assert.ok(!r.questions_to_ask.some((x) => /Cave-In on Street/.test(x)), JSON.stringify(r.questions_to_ask));
});

// ─── 2. a big parent category does not run into the API's rate limit ──────────

test("how_to_report with a big parent category reads at most MAX_CATEGORIES subcategories", async () => {
  const { client, seen } = await fixtureContent();
  const out = await howToReport({ description: "car blocking my driveway", category_id: "311-18", limit: 2 }, client);
  const lists = seen.filter((s) => s.url.includes("/GetContentList"));
  assert.ok(lists.length <= MAX_CATEGORIES, `${lists.length} list requests`);
  assert.ok(out.searched.categories.length <= MAX_CATEGORIES);
  assert.ok(out.searched.categories.some((c) => c.id === "311-111"), JSON.stringify(out.searched.categories));
  assert.ok(out.searched.not_searched.length > 0, "the subcategories left out are named");
  assert.match(out.searched.not_searched_note, /category_id/);
  assert.match(out.best_match?.title ?? "", /driveway/i);
});

test("the content client waits out a short Retry-After more than once", async () => {
  const sleeps = [];
  let calls = 0;
  const c = new ContentClient({
    apiKey: () => "k",
    cacheDir: await mkdtemp(path.join(tmpdir(), "nyc-311-mcp-loop2-")),
    minIntervalMs: 0,
    logger: () => {},
    sleep: async (ms) => sleeps.push(ms),
    fetch: async (u) => {
      calls++;
      if (calls <= 2) return new Response("slow down", { status: 429, headers: { "retry-after": "1" } });
      return Response.json(await recorded(u));
    },
  });
  const list = await c.articleList("311-12");
  assert.ok(list.value.length > 0);
  assert.equal(calls, 3);
  assert.deepEqual(sleeps.filter((s) => s > 0), [1000, 1000]);
});

test("the content client gives up after a few tries, and at once on a long Retry-After", async () => {
  let calls = 0;
  const always = new ContentClient({
    apiKey: () => "k",
    cacheDir: await mkdtemp(path.join(tmpdir(), "nyc-311-mcp-loop2-")),
    minIntervalMs: 0,
    logger: () => {},
    sleep: async () => {},
    fetch: async () => {
      calls++;
      return new Response("no", { status: 429, headers: { "retry-after": "1" } });
    },
  });
  await assert.rejects(always.categories(), /HTTP 429/);
  assert.equal(calls, 4);
  calls = 0;
  const long = new ContentClient({
    apiKey: () => "k",
    cacheDir: await mkdtemp(path.join(tmpdir(), "nyc-311-mcp-loop2-")),
    minIntervalMs: 0,
    logger: () => {},
    sleep: async () => {},
    fetch: async () => {
      calls++;
      return new Response("no", { status: 429, headers: { "retry-after": "60" } });
    },
  });
  await assert.rejects(long.categories(), /HTTP 429/);
  assert.equal(calls, 2);
});

// ─── 3. draft_311_report lists the agencies its "see agencies" points to ──────

test("draft_311_report: 'see agencies' comes with the agencies and which option goes where", async () => {
  // Loop 3 (2026-12-23): "the elevator is broken" now picks DOB's Not Working option, so the
  // elevator part of the loop 2 example no longer says "see agencies"; a description that
  // names no problem still does.
  const out = await draft({ borough: "Queens", description: "There is no heat in my apartment and a problem with the elevator", location: "12345 Main Street, Queens, NY 11435", when: "since yesterday" });
  for (const r of out.reports) {
    if (!/see agencies/.test(r.report_at?.agency ?? "")) continue;
    assert.ok(Array.isArray(r.report_at.agencies) && r.report_at.agencies.length > 1, JSON.stringify(r.report_at));
    for (const a of r.report_at.agencies) {
      assert.ok(a.agency && a.report_options.length > 0, JSON.stringify(a));
    }
    return;
  }
  assert.fail("no report said 'see agencies': " + JSON.stringify(out.reports.map((r) => r.report_at?.agency)));
});
