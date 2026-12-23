// Bench loop 3 (2026-12-23): a broken elevator was sent to HPD's dirty-elevator option.
// KA-02015 "Elevator or Escalator Complaint" has three report options: DOB's "Not Working
// or Defective", DOB's "Not Inspected or Without Permit", and HPD's "Dirty Elevator
// Residential Building". "In my building" gave the HPD option a place bonus and two place
// words; "broken" and "not working" matched nothing. No network: fixtures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { draftReport } from "../dist/draft-report.js";
import { chooseAction, howToReport, parseQuery } from "../dist/how-to-report.js";
import { fixtureContent } from "./content-fixture.mjs";
import { fixtureSla } from "./sla-fixture.mjs";
import { fixtureData } from "./district-fixture.mjs";

const DOB = "Department of Buildings";
const HPD = "Department of Housing Preservation and Development";

async function how(args) {
  const { client } = await fixtureContent();
  return howToReport(args, client);
}
async function draft(args) {
  const content = await fixtureContent();
  const sla = await fixtureSla();
  const { data } = await fixtureData();
  return draftReport(args, content.client, sla.soda, data);
}

for (const [description, category_id] of [
  ["The elevator in my apartment building is not working", "311-11"],
  ["the elevator in my building is broken", undefined],
  ["the elevator in my building is out of order", undefined],
  ["our building's elevator doesn't work", undefined],
]) {
  test(`how_to_report: "${description}" goes to DOB's Not Working option`, async () => {
    const m = (await how({ description, category_id, limit: 2 })).best_match;
    assert.equal(m.ka_number, "KA-02015");
    assert.equal(m.best_action?.name, "Elevator or Escalator Not Working or Defective", JSON.stringify(m.best_action));
    assert.equal(m.agency, DOB);
    assert.equal(m.problem_detail, "Not Working");
    // DOB's section has no "What Happens Next"; HPD's process is never quoted for it.
    assert.doesNotMatch(m.what_happens_next ?? "", /HPD|Housing Preservation/);
  });
}

test("how_to_report: a dirty elevator still goes to HPD", async () => {
  for (const description of ["the elevator in my building is dirty and filthy", "the elevator is dirty"]) {
    const m = (await how({ description, category_id: "311-11", limit: 2 })).best_match;
    assert.equal(m.agency, HPD, `${description}: ${m.ka_number} ${m.agency}`);
    if (m.ka_number === "KA-02015") {
      assert.equal(m.best_action?.name, "Elevator Interior Maintenance Complaint");
      assert.match(m.what_happens_next ?? "", /HPD/);
    }
  }
});

test("how_to_report: an elevator with no problem words picks neither agency, and quotes neither's process", async () => {
  const m = (await how({ description: "a problem with the elevator", category_id: "311-11", limit: 2 })).best_match;
  assert.equal(m.ka_number, "KA-02015");
  assert.equal(m.best_action, null, JSON.stringify(m.best_action));
  assert.deepEqual([...m.agencies].sort(), [DOB, HPD]);
  assert.doesNotMatch(m.what_happens_next ?? "", /HPD|Housing Preservation/);
});

test("chooseAction: two agencies' options tied on every count: neither is picked", () => {
  const article = {
    title: "Widget Complaint",
    sections: [
      { name: "Widget Not Working", text: "", actions: [{ name: "Widget Not Working", agency: "Agency A", problem: "Widget", problem_detail: null }] },
      { name: "Widget Defective", text: "", actions: [{ name: "Widget Defective", agency: "Agency B", problem: "Widget", problem_detail: null }] },
    ],
  };
  assert.equal(chooseAction(parseQuery("the widget is broken"), article), null);
  // Same agency: one is picked, as before.
  article.sections[1].actions[0].agency = "Agency A";
  assert.equal(chooseAction(parseQuery("the widget is broken"), article)?.agency, "Agency A");
});

test("chooseAction: the place still decides between options split by place", async () => {
  const cases = [
    ["rats in the park", "Rat or Mouse Complaint in Park"],
    ["rats running on the sidewalk", "Rat or Mouse Complaint on a Sidewalk or Street"],
    ["mice in my apartment", "Mice Inside Residential Apartment"],
  ];
  const { client } = await fixtureContent();
  const a = (await client.article("KA-01107")).value;
  for (const [d, name] of cases) assert.equal(chooseAction(parseQuery(d), a)?.name, name, d);
  const leak = (await client.article("KA-01509")).value;
  assert.equal(chooseAction(parseQuery("water leaking from the ceiling in my apartment"), leak)?.name, "Water Leak in Apartment");
  const dead = (await client.article("KA-02245")).value;
  assert.equal(chooseAction(parseQuery("there's a dead rat on the sidewalk"), dead)?.name, "Dead Animal on a Sidewalk or Street");
});

test("draft_311_report: a broken elevator is drafted for DOB, with no HPD follow-up", async () => {
  const out = await draft({ description: "the elevator in my building is broken", borough: "Manhattan", location: "500 East 77 Street", when: "this morning" });
  const r = out.reports[0];
  assert.equal(r.report_at.ka_number, "KA-02015");
  assert.equal(r.report_at.agency, DOB, JSON.stringify(r.report_at));
  const text = JSON.stringify(r);
  assert.doesNotMatch(text, /Housing Preservation|HPD/, text.slice(0, 2000));
});

test("draft_311_report: no heat and a broken elevator, two drafts, the elevator one for DOB", async () => {
  const out = await draft({ borough: "Queens", description: "There is no heat in my apartment and the elevator is broken", location: "12345 Main Street, Queens, NY 11435", when: "since yesterday" });
  const elevator = out.reports.find((r) => r.report_at?.ka_number === "KA-02015");
  assert.ok(elevator, JSON.stringify(out.reports.map((r) => r.report_at)));
  assert.equal(elevator.report_at.agency, DOB, JSON.stringify(elevator.report_at));
  assert.doesNotMatch(JSON.stringify(elevator.what_happens_next ?? null), /Housing Preservation|HPD/);
  const heat = out.reports.find((r) => r.report_at?.ka_number !== "KA-02015");
  assert.equal(heat.report_at.agency, HPD);
});

test("a place alone never picks one agency over another that fits the problem as well", async () => {
  const { client } = await fixtureContent();
  const a = (await client.article("KA-02015")).value;
  // Nothing here says dirty or broken: DOB's and HPD's options are both listed, neither picked.
  assert.equal(chooseAction(parseQuery("a problem with the elevator in my building"), a), null);
  for (const d of ["elevator stuck in my building", "the elevator will not move"]) assert.equal(chooseAction(parseQuery(d), a)?.agency, DOB, d);
  // Options split by place still go by place.
  const rats = (await client.article("KA-01107")).value;
  assert.match(chooseAction(parseQuery("rats in the park"), rats)?.agency ?? "", /Parks/);
});
