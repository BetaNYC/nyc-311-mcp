// #58: an answer that leaves something out says so. A fourth problem in one description got no
// report and no word; quoted article lists were cut with no note. No network: recorded articles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contactText, draftReport, photoText, whatYouNeed } from "../dist/draft-report.js";
import { howToReport, splitProblems } from "../dist/how-to-report.js";
import { fixtureContent } from "./content-fixture.mjs";
import { fixtureSla } from "./sla-fixture.mjs";
import { fixtureData } from "./district-fixture.mjs";

// The issue's example. "A blocked hydrant" had no kind of its own, so it was added to the text of
// the other three reports instead.
const FOUR = "Pothole on my corner, a broken streetlight, a blocked hydrant and garbage left on the sidewalk";

async function setup() {
  const { client } = await fixtureContent();
  const { soda } = await fixtureSla();
  const { data } = await fixtureData();
  return { client, draft: (args) => draftReport(args, client, soda, data), how: (args) => howToReport(args, client, data) };
}

test("the issue's example is four problems, and the hydrant is in no other problem's text", () => {
  assert.deepEqual(splitProblems(FOUR), ["pothole on my corner", "a broken streetlight", "a blocked hydrant", "garbage left on the sidewalk"]);
  // A car at a hydrant, said in two parts, is still one parking problem.
  assert.equal(splitProblems("a car is parked on my corner and it's blocking the hydrant").length, 1);
});

test("draft_311_report names a fourth problem it did not draft", async () => {
  const { draft } = await setup();
  const out = await draft({ description: FOUR, location: "7th Avenue and 9th Street", borough: "Brooklyn" });
  assert.equal(out.reports.length, 3);
  assert.deepEqual(out.problems_left_out, ["garbage left on the sidewalk"]);
  assert.equal(out.problems_left_out_note, "You named 4 problems; this answer covers the first 3. Ask again for the rest: garbage left on the sidewalk.");
  assert.match(out.first_line, /^This sounds like 4 problems;/);
  assert.ok(out.first_line.includes(out.problems_left_out_note));
  assert.match(out.reports[2].report_at.title, /Hydrant/);
  const three = await draft({ description: "a pothole on my corner, a broken streetlight and garbage left on the sidewalk" });
  assert.equal("problems_left_out" in three, false);
});

test("how_to_report names a fourth problem it did not match", async () => {
  const { how } = await setup();
  const out = await how({ description: FOUR });
  assert.equal(out.other_problems.length, 2);
  assert.equal(out.problems_left_out.length, 1);
  assert.match(out.problems_left_out[0], /garbage/);
  assert.match(out.problems_left_out_note, /^You named 4 problems; this answer covers the first 3\. Ask again for the rest: .*garbage/);
  assert.equal("problems_left_out" in (await how({ description: "a pothole and a broken streetlight" })), false);
});

test("a danger named in a problem past the third still stops the draft", async () => {
  const { draft } = await setup();
  const out = await draft({ description: "a pothole, a broken streetlight, garbage on the sidewalk, graffiti on the wall and I smell gas" });
  assert.equal(out.drafted, false);
  assert.match(out.first_line, /911/);
});

test("a cut list of what the article says points to the article; an uncut one says nothing", async () => {
  const { client, draft } = await setup();
  // KA-02134 Lead Paint has five sentences about contact details; four are quoted.
  const a = (await client.article("KA-02134")).value;
  assert.equal(contactText(a).length, 4);
  assert.equal(contactText(a, Infinity).length, 5);
  const lead = (await draft({ description: "lead paint in my apartment" })).reports[0];
  assert.equal(lead.report_at.ka_number, "KA-02134");
  assert.equal(lead.article_says_more, `The article says more about contact details than is quoted here; see ${lead.report_at.portal_url}.`);
  assert.equal("article_says_more" in (await draft({ description: "a pothole on my block" })).reports[0], false);
  // The other two lists, on a made-up article, as no recorded one is long enough.
  const long = { sections: [{ text: ["What You Need", ...Array.from({ length: 10 }, (_, i) => `• Item ${i}.`), ...Array.from({ length: 5 }, (_, i) => `You can upload photo ${i}.`)].join("\n") }] };
  assert.equal(whatYouNeed(long).length, 8);
  assert.ok(whatYouNeed(long, Infinity).length > 8);
  assert.equal(photoText(long).length, 3);
  assert.equal(photoText(long, Infinity).length, 5);
});
