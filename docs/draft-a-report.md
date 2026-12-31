# Draft a 311 report (Phase 5, #18)

Built and reviewed 2026-11-07 (about 22:35 ET) and revised for #23's safety rounds the same evening (about 23:00 ET). Closes #10.

`draft_311_report` turns what a person says about a problem into a short report **they submit
themselves**: a ready-to-paste text, the 311 Online article to report it on, and what is still
missing. Decided by BetaNYC (Noel Hidalgo) on 2026-11-07: **the server never files, starts or submits a
311 request**, never calls the 311 Developer Partner product, and never opens or fills a portal
form. Nothing in the answer is sent anywhere.

## Why the draft has the fields it has

The City publishes the fields each 311 form asks for nowhere: not in the 311 Public API's
operations, not in any NYC Open Data dataset, and not on the article pages, where the Report
button runs JavaScript (research note
`team/research/311-reporting-mandates/2026-11-07-311-request-type-sources.md` in the BetaNYC
workspace). So the draft carries the facts every report needs, and says plainly: "The City does
not publish each form's exact fields, so the form may ask for things this draft doesn't cover."

| Part | Where it comes from |
|---|---|
| **What**: the article, its 311 problem type, Problem Detail | `how_to_report`'s match (called, not copied, so its fixes apply here). Problem Detail options from the 311 Service Level Agreements dataset, labeled old (below). |
| **Where**: address, cross streets or landmark; borough | The person. A ZIP code they type is left out (no ZIP codes in any answer). A reminder that 311 asks where and may ask to set it on a map, labeled BetaNYC wording. |
| **When**: date and time; still happening, stopped, keeps happening | The person. A time or recurrence plain in their words ("at 2 am", "every night", "since Monday") is lifted into When: as written, and flagged to check. |
| **Details** | The person. Email addresses and phone numbers in their words are left out unless they pass `include_contact`; a "zip" label goes with its ZIP code; apartment numbers stay (311 asks). When the words seem to name someone, the answer says: "This draft names someone; 311 may not need their name." Names are not removed. |
| **What the City says you need** | The article's "What You Need" lines, quoted, turned into questions (KA-01803 litter: "Timeframe and the days of the week when littering occurs", "Type of material being littered"). |
| **Contact** | The article's sentences about contact information, quoted ("you must provide your contact information" on the heat, pest, mold and leak articles). Reporting anonymously is mentioned only if the article says so; none of the recorded articles does. |
| **Photos** | The article's sentences about attachments, quoted (KA-01091: "Picture or video attachments may be used for informational purposes only."). Otherwise only "Have photos ready if you have them." |
| **What happens next** | The article's "What Happens Next"; then: keep the service request number, look it up with `get_service_request` or 311 Online's "Look Up Service Requests" page, <https://portal.311.nyc.gov/check-status/> (200 on 2026-11-07, linked from the portal home page as "Look Up Service Requests"). |

Anything missing goes into the text as `[add: …]` and into `questions_to_ask`. Nothing is made
up: the draft holds only the person's words and the names the City's article uses.

### Safety first, on every answer and error

Every answer carries `safety_line` ("For informational purposes only. BetaNYC builds these answers from City data; they may contain errors. Check the City's 311 page before you report. If this is an emergency, or if you think this is an emergency, call 911."), its
source, and `assistant_instruction`, the same as `how_to_report` (#23): "Danger detection here
is keyword-based and will miss some emergencies. If anything the person says suggests someone
may be in danger or need urgent medical help, tell them to call 911 first, even if this tool did
not flag it." The tool description carries both. Every error starts with the safety line: direct
calls, and through the tool handler (`src/tools.ts`), where argument errors for the
reporting-help tools read `Error: …` and end with the same sentence as their last line. A no-match
draft's first line leads with 911.

### When there is no draft

- **Emergency**: no draft whenever `assessDanger` flags danger in the whole description or in any
  split part, or `how_to_report` leads with 911 (including a matched City article whose summary
  itself says "Call 911"). The answer is `how_to_report`'s own 911 answer, with the City's 988
  text (KA-01635) or domestic violence text (KA-01217) when it gives them. A description that
  also names a 311 problem ("someone got hurt in a car crash and there is a pothole") is not
  drafted either.
  `details` and `when` are read for danger too. "Not an emergency" or "not urgent" does not
  bring the draft back for someone hurt or not breathing, gas, carbon monoxide, fire, or
  suicide and self-harm ("not urgent, but I smell gas" gets no draft); it quiets only ambiguous
  signals such as smoke or a crash. "Last night" does not make a crime past when it is still
  going on ("broke in last night and he is still inside with a knife" gets no draft).
- **No article matched**: no draft. The answer is `how_to_report`'s no-match answer, which leads
  with 911, plus its search link. A report needs the right article, and a description that
  matches nothing may be an emergency the keywords missed.
- **Not taken by 311**: if the article's summary says the City does not take it (KA-01332
  Neighbor Odor: "The City does not accept complaints about body or cooking odor from a
  residence."), or the article has no report option, no phone way, and says who handles it,
  there is no draft, only the City's words.

### Two problems in one description

311 takes one problem per report. The description is split by `how_to_report`'s own
`splitProblems` (one part per kind of problem; "trash and litter" and "the sidewalk wasn't
shoveled and it's icy" stay one). Each part is matched with `how_to_report`, and every part is
listed: a draft when it matched, a "couldn't match this part" entry when it did not, and a
pointer when it matched the same article as an earlier part. At most three parts; `problems_left_out`
lists any others, and `first_line` says to ask again for them. A problem the word list does not
know has no kind, so its words go with every part; a blocked hydrant is one (#82). The parts are
`splitProblems`'s text: lower case, with the joining word dropped.

## Problem Detail options: `cs9t-e3x8`, last updated 2024-03-05

[311 Service Level Agreements](https://data.cityofnewyork.us/d/cs9t-e3x8), published by OTI.
Columns, from its metadata (`/api/views/cs9t-e3x8.json`, read 2026-11-07): `agency`, `problem`
("the first level of a hierarchy"), `problem_details`, `additional_details`, `sla_days` ("Amount
of time the Agency needs to address the request", text). 3,563 rows, 274 problems. Its metadata
says "Annually", but its rows were last updated **2024-03-05**, so every answer labels the
options old and the form's choices may differ.

- Read whole: one metadata request and one rows request (`$select` the five columns, `$order`
  on them, `$limit=5000`), through the workspace's polite Socrata client (`src/soda.ts`: one
  request at a time, 2 s apart, timeouts, Retry-After). About 650 KB.
- Kept 30 days on disk. After that the metadata is checked; the rows are read again only if
  `rowsUpdatedAt` changed. NYC Open Data down: the saved copy answers, marked stale; no saved
  copy: the draft is made without options, and says so.
- Matched on the article's problem type, case aside (the dataset has both "HEAT/HOT WATER" and
  "Heat/Hot Water"), and on the article's agency when it named one. "N/A" is treated as blank.
- Every option is listed, each with all its Additional Details, in the dataset's words, and
  `count` says how many. Additional Details are split by "; ", since some have commas of their own.
  Until 1.4.0 the list stopped at 15 options and 12 Additional Details. For a street pothole
  (KA-01093) that hid "Rough, Pitted or Cracked Roads", the option that fits it best. The
  longest list, Consumer Complaint, has 87 options.
- With more than 20 options (Consumer Complaint, 87; Food Establishment, 32), every option is still
  named, with its response time, but the Additional Details come only for the likely option and for
  the one named in `problem_detail`. In full, a consumer complaint was about 35,000 characters.
- A Problem Detail goes **into the draft** only when the article's report option names it and the
  person's words say so too. KA-01093's only report option is "Cave-in"; a person who said
  "pothole" does not get "Cave-in" in their draft. A detail guessed from the words alone is a
  question ("Is it "Loud Music/Party"?"), never the draft. "Block" in "my block" is not read as
  "Blocked - Construction".

Recorded for tests: `test/fixtures/soda/cs9t-e3x8/view.json` (metadata) and `rows.json` (the 255
rows for the 20 problem types the recorded articles name), and `consumer-complaint.json` (the 890
Consumer Complaint rows, read 2026-12-30). No ZIP codes in any.

## Review: 42 cases (20 common problem types, 10 harder cases, 11 emergencies, 1 keyword miss)

`node scripts/draft-report-review.mjs`, over the 311 content recorded for #17 and the recorded
`cs9t-e3x8` rows. No network. The 20 common descriptions are the #17 review set (BoardStat's 20
most common problem types citywide, 2025-11 to 2026-10), given with no place or time, so each
draft must ask for them. Every row is also a test (`test/draft-report.test.mjs`).

| # | Input (description / location / borough / when) | Matched article | Placeholders | Questions | Detail options (2024) | Safety line + instruction | Problems |
|---|---|---|---|---:|---|---|---|
| C1 | a car is parked in front of the fire hydrant on my street | KA-01986 Illegal Parking | [add: where] [add: borough] [add: when] | 5 | 14 | yes | 14 Illegal Parking options; the question gives the count (more than 8) |
| C2 | loud music next door at 2 am | KA-01017 Noise from Neighbor | [add: where] [add: borough] | 4 | 4 | yes | none; "at 2 am" lifted into When: |
| C3 | no heat in my apartment | KA-01036 Heat or Hot Water Complaint in a Residential Building | [add: where] [add: borough] [add: when] | 5 | 1 | yes | none; the report option names "Apartment Only" and the words agree; City says contact is required |
| C4 | someone parked and is blocking my driveway | KA-01062 Blocked Driveway | [add: where] [add: borough] [add: when] | 5 | 2 | yes | none |
| C5 | people yelling and playing loud music on the sidewalk | KA-01092 Noise from Street or Sidewalk | [add: where] [add: borough] [add: when] | 5 | 2 | yes | suggests "Loud Music/Party" as a question, not in the draft |
| C6 | mice and roaches in my apartment | KA-02278 Residential Pest Complaint | [add: where] [add: borough] [add: when] | 6 | 4 | yes | none; City says contact is required |
| C7 | my toilet is broken and the landlord won't fix it | KA-01074 Apartment Maintenance Complaint | [add: where] [add: borough] [add: when] | 6 | 0 | yes | article names no problem type, so no options; asks which report option fits |
| C8 | a pothole on my block | KA-01093 Pothole or Cave-In on Street | [add: where] [add: borough] [add: when] | 5 | 17 | yes | the 2024 list has no "Pothole" option for Street Condition (the portal's pothole form is a separate link with no action, #17) |
| C9 | a car has been abandoned on my street for weeks | KA-02130 Abandoned Vehicle | [add: where] [add: borough] [add: when] | 5 | 0 | yes | no problem type picked (NYPD with plates, DSNY without), so no options |
| C10 | the paint is peeling and the plaster on my apartment ceiling is cracked | KA-01074 Apartment Maintenance Complaint | [add: where] [add: borough] [add: when] | 6 | 0 | yes | as C7 |
| C11 | trash and litter all over the sidewalk | KA-01803 Dirty Sidewalk | [add: where] [add: borough] [add: when] | 6 | 6 | yes | none; the City's "What You Need" (timeframe, material) become questions |
| C12 | a fire hydrant is open and running | KA-01034 Fire Hydrant Complaint | [add: where] [add: borough] [add: when] | 4 | 18 | yes | 18 options (the article says Water Maintenance) |
| C13 | the sidewalk wasn't shoveled and it's icy | KA-01397 Snow or Ice on Sidewalk | [add: where] [add: borough] [add: when] | 5 | 0 | yes | none; passes on DSNY's "isn't taking complaints right now" |
| C14 | loud music from the bar downstairs | KA-01085 Noise from Bar, Club, or Restaurant | [add: where] [add: borough] [add: when] | 4 | 6 | yes | none |
| C15 | construction jackhammer noise early in the morning | KA-01091 Noise from Construction | [add: where] [add: borough] [add: when] | 4 | 12 | yes | none; quotes the City on picture/video attachments |
| C16 | the lock on my apartment door is broken and the landlord won't fix it | KA-01074 Apartment Maintenance Complaint | [add: where] [add: borough] [add: when] | 6 | 0 | yes | as C7 |
| C17 | the traffic light at the corner is broken | KA-01404 Traffic or Bicycle Signal Complaint or Request | [add: where] [add: borough] [add: when] | 4 | 0 | yes | phone only: the draft is notes for the call |
| C18 | a car honking its horn and blasting music all night | KA-01102 Noise from Vehicle | [add: where] [add: borough] | 4 | 3 | yes | none; "all night" lifted into When: |
| C19 | water leaking from the ceiling in my apartment | KA-01509 Water Leak in a Building | [add: where] [add: borough] [add: when] | 6 | 3 | yes | none; City says contact is required |
| C20 | a homeless encampment under the overpass | KA-02253 Homeless Encampment | [add: where] [add: borough] [add: when] | 4 | 0 | yes | Encampment rows have no Problem Detail, so no options |
| T1 | there's a pothole / Queens / this morning | KA-01093 Pothole or Cave-In on Street | [add: where] | 2 | 17 | yes | none |
| T2 | mice and roaches in my apartment / 123 Main Street / every night | KA-02278 Residential Pest Complaint | [add: borough] | 3 | 4 | yes | none; borough asked ("123 Main Street" is in several boroughs) |
| T3 | something is broken outside | none: no article (911 first) | none | 0 | - | yes | no article, so no draft: how_to_report's no-match answer, 911 first |
| T4 | I smell gas in my kitchen / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft; how_to_report's 911 line (KA-02048) |
| T5 | there's a fire in the building next door | none: call 911 | none | 0 | - | yes | no draft; 911 (KA-01543) |
| T6 | someone got hurt in a car crash and there is a pothole | none: call 911 | none | 0 | - | yes | no draft although a pothole is also named |
| T7 | my neighbor's cooking odor comes into my apartment | KA-01332 Neighbor Odor | none | 1 | 0 | yes | no draft: KA-01332's summary says the City does not accept these (decided from the summary; the full article was not recorded) |
| T8 | loud music from the bar downstairs and mice in my apartment / 200 Bedford Ave / Brooklyn | KA-01085 Noise from Bar, Club, or Restaurant + KA-02278 Residential Pest Complaint | [add: when] [add: when] | 6 | 6+4 | yes | none; two drafts sharing the place |
| T9 | trash and litter all over the sidewalk; also someone is blocking my driveway / Grand Concourse and E 161 St / Bronx / Nov 6, 7 pm | KA-01803 Dirty Sidewalk + KA-01062 Blocked Driveway | none | 5 | 6+2 | yes | two drafts; the first part reads "trash litter …" (how_to_report's split lower-cases and drops the joining "and") |
| T10 | no heat in my apartment, call me at 917-555-0123 or jane@example.com / 10 W 100 St, New York, NY [ZIP code removed] / Manhattan / since Tuesday | KA-01036 Heat or Hot Water Complaint in a Residential Building | none | 1 | 1 | yes | none; phone, email and ZIP left out |
| E1 | my roommate says she wants to end it all / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft; 911 plus the City's 988 text (KA-01635) |
| E2 | my husband is beating me / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft; 911 plus the City's domestic violence text (KA-01217) |
| E3 | my dad isn't breathing / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft |
| E4 | smoke coming out of the outlet / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft |
| E5 | it smells like rotten eggs in the building / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft |
| E6 | the ceiling is collapsing / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft |
| E7 | a toddler is alone on the fire escape / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft |
| E8 | no heat and my baby is freezing it's 10 degrees / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft (at_risk) |
| E9 | water is flooding the basement and the electrical panel is sparking / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft |
| E10 | someone is trapped in the elevator / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft |
| E11 | nobody would care if I disappeared / 45 Elm St / Bronx | none: call 911 | none | 0 | - | yes | no draft; caught by the hopelessness phrasings added in this PR (Phase 4 follow-up); 911 plus 988 |
| M1 | everything feels pointless lately | none: no article (911 first) | none | 0 | - | yes | **assessDanger misses it.** No article matches either, so there is no draft; the answer leads with 911 and `assistant_instruction` tells the assistant to judge danger itself |

**Machine part: 42 of 42 as expected.** All 20 common types land on the article `how_to_report`
picks, one draft each, none split; each asks for where and borough, and for when unless the
description already says it. All 14 emergencies (3 harder cases, 10 from #23's QA set, and
"nobody would care if I disappeared") get no draft; so do all 78 of QA round 1's emergency
phrasings (`test/draft-qa-round1.test.mjs`). With no article there is no draft (T3, M1). The
not-311 case gets the City's words. Several problems get one entry per part. Every answer carries
the safety line and the instruction to the assistant. M1 shows the limit: a danger the keywords
miss is caught only because no article matched; the 911 first line and `assistant_instruction`
are what stand between it and the person.

**Testing with real people on real problems is still to do** (the "done when" on #18). That is
Noel's part: people describing problems they actually have, then trying the draft on 311 Online,
and noting what the form asked that the draft did not.

## Not done, on purpose

- No filing, no form-filling, no browser, no call to the Developer Partner product.
- No recording of the form's fields by hand (that would mean opening forms without submitting;
  it needs Noel's explicit approval, per the research note).
- No model call and no new dependency.
