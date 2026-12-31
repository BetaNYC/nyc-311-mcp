// Beta test round 1 (2026-11-08): board and Council staff write community districts as
// BK09, MN03 or "Brooklyn 9", not BoardStat's 309. Every form maps to the same id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { districtMeaning, resolveDistrict, parseCommunityDistrict, runDistrictTool } from "../dist/district-tools.js";
import { parseToolArgs, TOOLS } from "../dist/tools.js";
import { SERVER_INSTRUCTIONS } from "../dist/instructions.js";
import { howToReport } from "../dist/how-to-report.js";
import { fixtureContent } from "./content-fixture.mjs";
import { MANIFEST, fixtureData } from "./district-fixture.mjs";

const SAME = [
  [309, ["309", 309, "BK09", "bk9", "BK 09", "BK-9", "Brooklyn 9", "brooklyn cd 9", "Brooklyn CD 09", "Brooklyn Community District 9", "Brooklyn Community Board 9", "Brooklyn CB9", "Kings 9", "CD 9 Brooklyn", "Community District 9, Brooklyn"]],
  [103, ["MN03", "mn3", "Manhattan 3", "Manhattan Community District 3", "Manhattan CB 3", "New York County 3"]],
  [212, ["BX12", "Bronx 12", "The Bronx CD 12"]],
  [401, ["QN01", "Queens 1", "QN 1"]],
  [503, ["SI03", "Staten Island 3", "Richmond 3", "SI 3"]],
];

for (const [id, forms] of SAME) {
  test(`community district forms for ${id} all resolve to ${id}`, () => {
    for (const f of forms) {
      assert.equal(parseCommunityDistrict(f), id, String(f));
      assert.equal(resolveDistrict(MANIFEST, { community_district: f }).id, id, String(f));
    }
  });
}

test("a form that is not a district gets a plain error that shows the accepted forms and an example", () => {
  for (const bad of ["Gotham 9", "BK", "XX09", "Brooklyn", "ninety", ""]) {
    assert.throws(
      () => resolveDistrict(MANIFEST, { community_district: bad }),
      (e) => /BK09/.test(e.message) && /Brooklyn 9/.test(e.message) && /309/.test(e.message) && !/expected a number/.test(e.message),
      bad
    );
  }
});

test("a well-formed code for a district that does not exist names both forms", () => {
  assert.throws(() => resolveDistrict(MANIFEST, { community_district: "BK19" }), /BK19.*319|319.*BK19/);
  assert.throws(() => resolveDistrict(MANIFEST, { community_district: "MN13" }), /Manhattan 101-112/);
});

test("council districts accept 'Council District 7' and 'CD7' is not mistaken for one", () => {
  assert.equal(resolveDistrict(MANIFEST, { council_district: "Council District 7" }).id, 7);
  assert.equal(resolveDistrict(MANIFEST, { council_district: "district 7" }).id, 7);
  assert.throws(() => resolveDistrict(MANIFEST, { council_district: "BK09" }), /1 to 51/);
});

test("a district tool answers MN01-style ids end to end, through the argument parser", async () => {
  for (const form of ["MN01", "Manhattan CD 1", 101]) {
    const { data } = await fixtureData();
    const env = await runDistrictTool("district_summary", parseToolArgs("district_summary", { community_district: form, last_days: 30 }), data);
    assert.equal(env.data.district.id, 101, String(form));
  }
});

// #75: "How many 311 requests did CD 4 have?" An assistant picked Council District 4, or Manhattan.
// A bare number is refused with the question to ask; every answer names its district and what else
// the number could mean; the text the assistant reads before a call tells it to ask first.
test("a bare 'CD 4' is refused with the question to ask, on either parameter and in find_district", async () => {
  const asks = /City Council District 4, or Community District 4 in Manhattan, Bronx, Brooklyn or Queens\?/;
  for (const bare of ["CD 4", "cd4", "CB 4", "District 4", "Community Board #4", "Community District 4", "4", 4]) {
    assert.throws(() => resolveDistrict(MANIFEST, { community_district: bare }), (e) => asks.test(e.message) && /do not pick one/.test(e.message), String(bare));
  }
  assert.throws(() => resolveDistrict(MANIFEST, { council_district: "CD 4" }), asks);
  const { data } = await fixtureData();
  await assert.rejects(runDistrictTool("find_district", { address: "CD 4" }, data), asks);
  // 18 is only in Brooklyn; no borough has a 40.
  assert.throws(() => parseCommunityDistrict("CD 18"), /Community District 18 in Brooklyn\?/);
  assert.throws(() => resolveDistrict(MANIFEST, { community_district: "CD 40" }), /not a community district/);
  // "Council District 4" and a plain 4 for council_district say which.
  for (const f of [4, "4", "Council District 4", "City Council District 4", "district 4"]) assert.equal(resolveDistrict(MANIFEST, { council_district: f }).id, 4);
});

test("an answer names its district and what else its number could mean, only when the number is shared", () => {
  const say = (args) => districtMeaning(resolveDistrict(MANIFEST, args));
  assert.match(say({ community_district: "MN04" }), /^This answer is for Manhattan Community District 4 \(MN04\)\. "CD 4" alone can also mean City Council District 4, or Community District 4 in Bronx, Brooklyn or Queens\./);
  assert.match(say({ community_district: "BK18" }), /can also mean City Council District 18\. /);
  assert.match(say({ council_district: 4 }), /^This answer is for City Council District 4\. "CD 4" alone can also mean Community District 4 in Manhattan, Bronx, Brooklyn or Queens\./);
  assert.equal(say({ council_district: 19 }), null);
  assert.equal(say({ community_district: 484 }), null, "a Joint Interest Area's number is its own");
});

test("every number the manifest shares between districts gets the note, naming the right boroughs", () => {
  const cds = MANIFEST.districts.cd.filter((e) => !e.jia);
  for (const e of [...cds.map((x) => ({ geo: "cd", ...x })), ...MANIFEST.districts.cc.map((x) => ({ geo: "cc", ...x }))]) {
    const n = e.geo === "cd" ? e.id % 100 : e.id;
    const others = cds.filter((x) => x.id % 100 === n && !(e.geo === "cd" && x.id === e.id)).map((x) => x.borough);
    const note = districtMeaning({ geo: e.geo, id: e.id, label: e.label, borough: e.borough, file: "x", jia: false });
    if (e.geo === "cc" && !others.length) assert.equal(note, null);
    else for (const b of ["Manhattan", "Bronx", "Brooklyn", "Queens", "Staten Island"]) assert.equal(note.split("can also mean")[1].includes(b), others.includes(b), `${e.geo} ${e.id} ${b}`);
  }
});

test("the note is in the answers, and the ask-first rule is in the instructions and beside both parameters", async () => {
  const { data } = await fixtureData();
  for (const name of ["district_summary", "top_problems", "boardstat_link"]) {
    const env = await runDistrictTool(name, parseToolArgs(name, { community_district: "MN01" }), data);
    assert.equal(env.caveats.filter((c) => /^This answer is for Manhattan Community District 1 \(MN01\)/.test(c)).length, 1, name);
  }
  assert.match(SERVER_INSTRUCTIONS, /ASK FIRST when the person gives only a number: 'CD 4'/);
  for (const t of TOOLS) for (const k of ["community_district", "council_district"]) {
    const p = t.inputSchema.properties?.[k];
    if (p && t.name !== "address_history") assert.match(p.description, /ask first/, `${t.name}.${k}`);
  }
});

test("how_to_report names the district it counted; for a bare one it still answers, with the whole question", async () => {
  const { client } = await fixtureContent();
  const { data } = await fixtureData();
  const ask = (community_district) => howToReport({ description: "a pothole on my street", community_district }, client, data);
  assert.match((await ask("MN01")).in_your_district.which_district, /^This answer is for Manhattan Community District 1 \(MN01\)/);
  const bare = await ask("Community District 1");
  assert.ok(bare.best_match);
  assert.match(bare.in_your_district.note, /City Council District 1, or Community District 1 in .*\(for example Manhattan 1\), or, on a tool that takes it, council_district 1\./);
  assert.doesNotMatch(bare.in_your_district.note, /…/);
  // The longer note is for the question, not for more of a long text typed as a district.
  assert.doesNotMatch((await ask("a".repeat(310) + " jane@example.com 212-555-1234")).in_your_district.note, /jane|555/);
});
