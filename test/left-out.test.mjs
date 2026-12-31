// #58: an answer that leaves something out says so. A fourth problem in one description got no
// report and no word; quoted article lists were cut with no note. No network: recorded articles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanText, contactText, draftReport, photoText, whatYouNeed } from "../dist/draft-report.js";
import { howToReport, splitProblems as split } from "../dist/how-to-report.js";
import { fixtureContent } from "./content-fixture.mjs";
import { fixtureSla } from "./sla-fixture.mjs";
import { fixtureData } from "./district-fixture.mjs";
import { stripContact } from "../dist/envelope.js";

const splitProblems = (d) => split(d).map((p) => p.said);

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
  assert.deepEqual(splitProblems(FOUR), ["pothole on my corner", "a broken streetlight", "garbage left on the sidewalk", "a blocked hydrant"]);
  // A car at a hydrant, said in two parts, is still one parking problem.
  assert.equal(splitProblems("a car is parked on my corner and it's blocking the hydrant").length, 1);
});

test("draft_311_report names a fourth problem it did not draft", async () => {
  const { draft } = await setup();
  const out = await draft({ description: FOUR, location: "7th Avenue and 9th Street", borough: "Brooklyn" });
  assert.equal(out.reports.length, 3);
  assert.deepEqual(out.problems_left_out, ["a blocked hydrant"]);
  assert.equal(out.problems_left_out_note, "You named 4 problems; this answer covers the first 3. Ask again for the rest: a blocked hydrant.");
  assert.match(out.first_line, /^This sounds like 4 problems;/);
  assert.ok(out.first_line.includes(out.problems_left_out_note));
  assert.doesNotMatch(JSON.stringify(out.reports.map((r) => r.paste_text)), /hydrant/);
  const three = await draft({ description: "a pothole on my corner, a broken streetlight and garbage left on the sidewalk" });
  assert.equal("problems_left_out" in three, false);
});

test("how_to_report names a fourth problem it did not match", async () => {
  const { how } = await setup();
  const out = await how({ description: FOUR });
  assert.equal(out.other_problems.length, 2);
  assert.equal(out.problems_left_out.length, 1);
  assert.match(out.problems_left_out[0], /hydrant/);
  assert.match(out.problems_left_out_note, /^You named 4 problems; this answer covers the first 3\. Ask again for the rest: .*hydrant/);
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

test("no phone number, email address or ZIP code in what was left out", async () => {
  const { draft, how } = await setup();
  const SHOWN = /555|1234|12 34|5 5 5|example\.com|11215|[^\x00-\x7f]/; // no digit of another script either
  for (const c of ["212-555-1234", "2125551234", "(212)555-1234", "+1 212 555 1234", "(212) - 555-1234", "212\u2011555\u20111234", "212\u2013555\u20131234", "212\u2014555\u20141234", "212\u00a0555\u00a01234", "212 555 12 34", "21 25 55 12 34", "2 1 2 5 5 5 1 2 3 4", "２１２-５５５-１２３４", "٢١٢-٥٥٥-١٢٣٤", "২১২-৫৫৫-১২৩৪", "１１２１５", "212\u00b7555\u00b71234", "me@example.com", "11215"]) {
    for (const d of [`graffiti call ${c}`, `blocking my ${c} hydrant`, `construction noise call ${c} at 2am`]) {
      const args = { description: `pothole, broken streetlight, garbage, ${d}` };
      const h = await how(args);
      const words = (h.other_problems ?? []).map((x) => x.for_words);
      assert.doesNotMatch(JSON.stringify([h.problems_left_out, h.problems_left_out_note, h.searched, words]), SHOWN, d);
      const r = await draft(args);
      assert.doesNotMatch(JSON.stringify([r.problems_left_out, r.problems_left_out_note, r.first_line]), SHOWN, d);
    }
  }
  assert.equal((await how({ description: "pothole, broken streetlight, garbage, graffiti call 2125551234" })).problems_left_out.length, 1);
  for (const keep of ["my request is 311-12345678", "134-25 226 Street, Queens", "units 100, 200, 3000", "since 2026-10-01 10:30", "10/01/26 10:30"]) assert.equal(cleanText(keep).text, keep);
});

test("leaving out contact details never touches the danger check, and a danger's own words have none", async () => {
  const { draft, how } = await setup();
  // A wide digit against the word: read as typed, "breathing" is still a word.
  for (const description of ["pothole, baby not breathing２ minutes", "baby not breathing２ minutes"]) {
    assert.match((await how({ description })).first_line, /911/, description);
    const d = await draft({ description });
    assert.equal(d.drafted, false, description);
    assert.match(d.first_line, /911/, description);
  }
  const e = (await how({ description: "water leak call 212-555-1234 near outlet" })).emergency;
  assert.ok(e.suggested_by.length);
  assert.doesNotMatch(JSON.stringify(e.suggested_by), /555/);
});

test("a problem left out is never named with an empty line", async () => {
  const { how } = await setup();
  const out = await how({ description: "pothole, broken streetlight, garbage on the sidewalk, parking meter, water meter" });
  assert.deepEqual(out.problems_left_out, ["one more problem"]);
});

test("a phone number in any grouping is left out", async () => {
  const PHONE = "7986798679"; // digits used nowhere else below
  let n = 0;
  // Every way to cut ten digits into groups of 1 to 5, each with one mark, one lead-in and one ending.
  const cut = (rest) => (rest ? [1, 2, 3, 4, 5].filter((k) => k <= rest.length).flatMap((k) => cut(rest.slice(k)).map((g) => [rest.slice(0, k), ...g])) : [[]]);
  const pick = (xs) => xs[n % xs.length];
  for (const groups of cut(PHONE)) {
    n++;
    const phone = pick(["", "1 ", "+1 "]) + groups.join(pick(["-", " ", ".", " - ", "\u2011"]));
    const said = `pothole, broken streetlight, garbage, graffiti call ${pick(["", "at 12:30 to ", "since 2025 to "])}${phone}${pick([" for 2 days", " at 10/01/25 10:30", " from 3 cars", " at 2am", ""])}`;
    for (const part of splitProblems(said)) assert.doesNotMatch(cleanText(part).text, /[6789+]/, said);
  }
  assert.ok(n > 400, `${n} groupings`);
});

test("a comma inside a danger does not hide it from the 911 check", async () => {
  const { draft } = await setup();
  for (const danger of ["baby not, breathing", "power line, down", "john-and-jane@example.com garbage, baby not, breathing", "child locked, in a car", "a child fell. into the river and is struggling, blocked hydrant"]) {
    const d = await draft({ description: `pothole, garbage, ${danger}` });
    assert.equal(d.drafted, false, danger);
    assert.match(d.first_line, /911/, danger);
  }
});

test("a blocked hydrant named first does not hide a problem the City says to call 911 for", async () => {
  const { draft, how } = await setup();
  for (const description of ["blocked hydrant, my landlord locked me out", "blocked hydrant, someone stole my bike right now", "blocked hydrant, my landlord locked me out, pothole", "blocked hydrant, stolen, car", "blocked hydrant, stolen, car, pothole", "my landlord locked me out john-and-jane@example.com pothole", "lockout-and-noise@example.com, my landlord locked me out, pothole", "my landlord locked me out, lockout-and-pothole@example.com"]) {
    const d = await draft({ description });
    assert.equal(d.drafted, false, description);
    assert.match(d.first_line, /^Call 911/, description);
    assert.match((await how({ description })).first_line, /^Call 911/, description);
  }
});

test("a later problem whose article cannot be read does not lose the 911 answer, or the other drafts", async () => {
  const { client, draft, how } = await setup();
  const read = client.article.bind(client);
  client.article = async (ka) => {
    if (ka === "KA-01034") throw new Error("offline");
    return read(ka);
  };
  const locked = "my landlord locked me out, pothole, blocked hydrant";
  const d = await draft({ description: locked });
  assert.equal(d.drafted, false);
  assert.match(d.first_line, /^Call 911/);
  const h = await how({ description: locked });
  assert.match(h.first_line, /^Call 911/);
  assert.match(h.other_problems.at(-1).note, /could not be read just now.*offline/);
  const other = await draft({ description: "pothole, garbage on the sidewalk, blocked hydrant" });
  assert.deepEqual(other.reports.map((r) => r.status), ["drafted", "drafted", "not_looked_up"]);
  assert.equal(other.reports[2].this_problem, "blocked hydrant");
  assert.match(other.reports[2].note, /^311's articles for this problem could not be read just now\. Ask again about it on its own\. offline$/);
  assert.match(other.first_line, /911/);
  assert.match((await how({ description: "pothole, garbage on the sidewalk, blocked hydrant" })).first_line, /call 911\. .*Best match/);
  // No other problem has a draft: the closest articles, and what could not be looked up.
  const none = await draft({ description: "dog poop on sidewalk, sewer backed up, blocked hydrant" });
  assert.equal(none.drafted, false);
  assert.ok(none.alternatives.length);
  assert.match(none.first_line, /911/);
  assert.deepEqual(none.not_looked_up.map((r) => r.this_problem), ["blocked hydrant"]);
  // The first problem's own article is the answer: without it, still an error.
  await assert.rejects(how({ description: "blocked hydrant" }), /offline/);
});

test("a later problem whose City article says to call 911 stops the draft, also when it is read only the second time", async () => {
  const { client, draft, how } = await setup();
  const description = "pothole, my landlord locked me out";
  const d = await draft({ description });
  assert.equal(d.drafted, false);
  assert.match(d.first_line, /^Call 911 to report an eviction/);
  // A danger, also in another field, leads before the City's article for a later problem.
  assert.match((await draft({ description, details: "I smell gas" })).first_line, /gas/i);
  const read = client.article.bind(client);
  let failures = 1;
  client.article = async (ka) => {
    if (ka === "KA-02518" && failures-- > 0) throw new Error("offline");
    return read(ka);
  };
  assert.match((await draft({ description })).first_line, /^Call 911 to report an eviction/);
  failures = Infinity;
  await assert.rejects(draft({ description }), /911.*offline/);
  assert.match((await how({ description })).first_line, /call 911/);
});

test("a tax lot number (BBL) is kept, and a phone number after the letters is not", () => {
  for (const keep of ["Pothole at BBL 1000010001", "bbl: 3012340056", "BBL #4-01234-0056"]) assert.equal(cleanText(keep).text, keep);
  assert.doesNotMatch(cleanText("BBL 1000010001, call 2125551234").text, /555/);
  assert.doesNotMatch(cleanText("BBL 212-555-1234").text, /555/);
});

test("splitting problems never cuts contact details so they show", () => {
  for (const contact of ["jane+plus@example.com", "salt-and-jane@example.com", "jane@bed-and-example.com", "212-555-1234\uff12", "212, 555 1234", "(212) 555, 1234", "212 and 555-1234"]) {
    const parts = splitProblems(`pothole, garbage, blocked hydrant, email ${contact}`);
    assert.equal(parts.length, 3);
    for (const p of parts) assert.doesNotMatch(cleanText(p).text, /jane|example|555|34/, contact);
  }
  for (const d of ["units 100 200, blocked hydrant, 1212-555-1234", "call 212, 555-1234 blocked hydrant", "212, 555-1234 blocked hydrant", "blocked hydrant 212-555, 1234", "blocked hydrant 212, 555, 1234 blocked hydrant", "blocked hydrant, streetlight out, 212, 555-1234 blocked hydrant", "blocked hydrant call 212, 555-1234", "loud music call 212, 555-1234 graffiti", "graffiti call 212 555, 1234-jane@example.com"]) for (const p of splitProblems(`pothole, garbage, ${d}`)) assert.doesNotMatch(cleanText(p).text, /555/);
});

test("a contact detail hidden in one problem's text is hidden in every problem's", () => {
  // Each half can stand in a different problem, with any cut between them, and the hydrant's words on either side.
  for (const cut of [", ", "; ", " and ", ", and ", " and also ", " plus ", " y "])
    for (const [a, b] of [["212", "555-1234"], ["212-555", "1234"], ["(212)", "555 1234"], ["２１２", "５５５-１２３４"], ["212", "555\u20131234"], ["𝟚𝟙𝟚", "𝟝𝟝𝟝-𝟙𝟚𝟛𝟜"]])
      for (const d of [`pothole call ${a}, garbage call ${a}${cut}${b} blocked hydrant`, `pothole call ${a}, garbage call ${a}, graffiti call ${a}${cut}${b} blocked hydrant`, `pothole, garbage, blocked hydrant ${a}${cut}${b}`, `pothole call ${a}${cut}${b} blocked hydrant, garbage`, `blocked hydrant call ${a}${cut}${b} pothole, garbage`, `pothole, garbage call ${a}${cut}${b} graffiti`]) {
        const parts = splitProblems(d);
        assert.ok(parts.length > 1, d);
        for (const p of parts) assert.doesNotMatch(cleanText(p).text, /555|1234/, d);
      }
  // Half of it in the first problem, half in the hydrant's, with another problem between.
  for (const p of splitProblems("pothole call 212, garbage, 555-1234 blocked hydrant")) assert.doesNotMatch(cleanText(p).text, /555/);
  // Other numbers stay, and so does any other character.
  assert.deepEqual(splitProblems("pothole at 100, garbage at 200, blocked hydrant \u0001 at 3000 Broadway"), ["pothole at 100", "garbage at 200", "blocked hydrant \u0001 at 3000 broadway"]);
});

test("a draft of a split problem says contact details were left out", async () => {
  const { draft } = await setup();
  for (const said of ["jane+plus@example.com", "212, 555-1234"]) {
    const { reports } = await draft({ description: `pothole, garbage, call ${said}` });
    for (const r of reports) assert.match(r.contact.removed, /left out of the draft/, said);
  }
});

test("a number right before a phone number is kept, and the whole phone number is left out", () => {
  const OUT = "[contact details left out]";
  for (const before of ["pothole on 10 1 2026", "Brooklyn 11215", "since 2026", "apt 2020", "units 100 200"]) assert.equal(stripContact(`${before} 212 555 1234`), `${before} ${OUT}`);
  for (const phone of ["(212)5551234", "(212) 5551234", "(212) 555-1234"]) assert.equal(stripContact(`call ${phone}`), `call ${OUT}`);
  assert.equal(stripContact("units 100 200 +1212 555 1234"), `units 100 200 ${OUT}`);
  for (const before of ["reference 123456", "units 100 200:", "units 100/200", "ref 1234567", "(123456)"]) assert.equal(stripContact(`${before} 1212-555-1234`), `${before} ${OUT}`);
  assert.equal(stripContact("Brooklyn 11215 100 200"), "Brooklyn 11215 100 200");
  // The ZIP code is then left out by its own rule, and said to be.
  assert.deepEqual(cleanText("Brooklyn 11215 212 555 1234"), { text: `Brooklyn ${OUT}`, contact_removed: true, zip_removed: true });
});

test("splitting off a blocked hydrant does not change how sure its match is", async () => {
  const { how } = await setup();
  const out = await how({ description: "a car blocking a fire hydrant" });
  assert.match(out.best_match.title, /Hydrant/);
  assert.match(out.best_match.confidence, /^close call/);
  assert.deepEqual((await how({ description: "a blocked hydrant" })).searched.words_recognized, ["hydrant"]);
  // Snow at a hydrant is one snow problem, not a parking one too.
  assert.equal(splitProblems("snow on my sidewalk and a hydrant blocked by snow").length, 1);
});

test("a cut list is said in how_to_report, in a draft, and when the City does not take the report", async () => {
  const { client, draft, how } = await setup();
  const read = client.article.bind(client);
  // No recorded article is long enough, so these lines are added to the real ones.
  const extra = [
    "What You Need",
    ...Array.from({ length: 10 }, (_, i) => `• Item ${i}.`),
    ...Array.from({ length: 5 }, (_, i) => `You can upload photo ${i}.`),
    ...Array.from({ length: 5 }, (_, i) => `The City does not take kind ${i}.`),
  ].join("\n");
  client.article = async (ka) => {
    const r = await read(ka);
    return { ...r, value: { ...r.value, sections: [...r.value.sections, { ...r.value.sections[0], name: "More", text: extra, actions: [] }] } };
  };
  const h = (await how({ description: "a pothole on my block" })).best_match;
  assert.equal(h.the_city_says_it_does_not.length, 3);
  assert.match(h.article_says_more, /^The article says more about what the City does not do than/);
  const d = (await draft({ description: "a pothole on my block" })).reports[0];
  assert.match(d.article_says_more, /what you need.*photos.*what the City does not do/);
  const no = (await draft({ description: "cooking odor from my neighbor's apartment" })).reports[0];
  assert.equal(no.status, "not_a_311_report");
  assert.match(no.article_says_more, /what the City does not do/);
});
