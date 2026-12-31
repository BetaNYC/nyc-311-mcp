// #57: a consumer complaint has 87 Problem Detail options, and listing every option's Additional
// Details made a 35,000-character answer. Every option is still named; the Additional Details
// come for the likely option, and for one option asked for by name. Real rows, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { draftReport } from "../dist/draft-report.js";
import { parseToolArgs } from "../dist/tools.js";
import { fixtureContent } from "./content-fixture.mjs";
import { fixtureSla, SLA_FIX } from "./sla-fixture.mjs";
import { fixtureData } from "./district-fixture.mjs";

const CITY = JSON.parse(readFileSync(path.join(SLA_FIX, "consumer-complaint.json"), "utf8"));
const ROWS = Object.entries(CITY.details).flatMap(([problem_details, adds]) =>
  adds.map((additional_details) => ({ agency: CITY.agency, problem: CITY.problem, problem_details, additional_details, sla_days: CITY.sla_days }))
);

async function draft(args, rows = ROWS) {
  const { client } = await fixtureContent();
  const { soda } = await fixtureSla({
    fetch: async (u) => {
      const url = new URL(String(u));
      if (url.pathname.startsWith("/api/views/")) return new Response(readFileSync(path.join(SLA_FIX, "view.json")));
      return Response.json(url.searchParams.get("$offset") === "0" ? rows : []);
    },
  });
  const { data } = await fixtureData();
  return draftReport(parseToolArgs("draft_311_report", args), client, soda, data);
}
const OVERCHARGE = { description: "the store overcharged me" };

test("the largest problem type: all 87 options named, in an answer a third of the old size", async () => {
  const out = await draft(OVERCHARGE);
  const { what } = out.reports[0];
  const o = what.problem_detail_options;
  assert.equal(o.count, 87);
  assert.deepEqual(o.options.map((x) => x.replace(/(: .*)? \([^()]*\)( \[\d+ Additional Details?\])?$/, "")).sort(), Object.keys(CITY.details).sort());
  assert.match(o.shortened, /problem_detail/);
  assert.ok(o.options.includes(`Airline (4 days) [${CITY.details.Airline.length} Additional Details]`));
  const size = JSON.stringify(out, null, 2).length;
  assert.ok(size < 14_000, `${size} characters`);
  // The option the article and the person's words point to keeps its Additional Details.
  assert.ok(what.problem_detail);
  assert.ok(o.options.some((x) => x.startsWith(`${what.problem_detail}: `)), what.problem_detail);
});

test("problem_detail gives one option's Additional Details in full, and is not put in the draft", async () => {
  const out = await draft({ ...OVERCHARGE, problem_detail: "airline" });
  const o = out.reports[0].what.problem_detail_options;
  assert.ok(o.options.includes(`Airline: ${CITY.details.Airline.join("; ")} (4 days)`));
  assert.equal(o.count, 87);
  assert.equal("problem_detail_not_found" in o, false);
  assert.doesNotMatch(out.reports[0].paste_text, /airline/i);
});

test("a problem_detail that is not an option says so", async () => {
  const o = (await draft({ ...OVERCHARGE, problem_detail: "Spaceship" })).reports[0].what.problem_detail_options;
  assert.match(o.problem_detail_not_found, /^'Spaceship' is not one of these options/);
});

test("problem_detail for one long list says nothing on another problem's short, full list", async () => {
  const street = JSON.parse(readFileSync(path.join(SLA_FIX, "rows.json"), "utf8")).filter((r) => r.problem === "Street Condition");
  const out = await draft({ description: "the store overcharged me and a pothole on my block", problem_detail: "Airline" }, [...ROWS, ...street]);
  const [store, pothole] = out.reports.map((r) => r.what.problem_detail_options);
  assert.ok(store.shortened);
  assert.ok(store.options.some((x) => x.startsWith("Airline: ")));
  assert.ok(pothole.count > 0 && !("shortened" in pothole));
  assert.equal("problem_detail_not_found" in pothole, false);
  assert.equal("problem_detail_not_found" in store, false);
  assert.ok(store.options.includes("Wholesale Food Market (4 days) [1 Additional Detail]"));
});
