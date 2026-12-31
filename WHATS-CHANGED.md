# What's changed

This page lists the changes to nyc-311-mcp that a reader would notice: new tools, new data, changes to the website, and corrections when the server gave a wrong answer. Newest first. Routine data refreshes are not listed.

- **History begins:** 2026-06-21, the first release. Corrections made before this date may be missing.
- **Data refresh:** The district tools read files that BoardStat rebuilds every night from NYC Open Data. The calendar, status alerts and request lookups ask the City's 311 Public API each time.

To report a bug in this server or ask for a new feature, [open an issue on GitHub](https://github.com/BetaNYC/nyc-311-mcp/issues).

## 2026-12-31: Answers say what a number covers and what was left out

- **Tags:** MCP, Correction
- **What changed:** Answers for a community district carry a note about requests that could not be placed on BoardStat's map. The number in it is a total for all years since 2020, but the note did not say so, and it could be read as a count for the dates you asked about. It now gives its dates and says it is a total. The other counts did not change. Also, "CD 4" can mean City Council District 4 or Community District 4 in four boroughs, and AI assistants picked one without asking. The server now tells them to ask you first, and an answer says which district it is for. Also, if you describe more than three problems at once, the reporting tools answer the first three and now list the ones they left out. Before, a fourth was dropped without a word. The tools know a problem by its words, so check that everything you listed is there. A search kept to one 311 category still answers one problem and does not name the others. When they quote only part of what a 311 article says you need, they now say there is more and link to it. A drafted consumer complaint is also much shorter: it names all 87 kinds, and you can ask for the details of one.
- **If you used the old numbers:** If you quoted a number of "requests with no usable location" next to a count for a week, a month or a year, it was the total since 2020, not for that period. If you asked about a "CD" by number alone, check which district the answer was for. If you drafted reports from a list of four or more problems, check that each one was reported.
- **Who it affects:** Anyone who asks about 311 requests in a district, or drafts 311 reports.
- **MCP version:** [nyc-311-mcp 1.8.0](CHANGELOG.md#180---2026-12-31)
- **More detail:** [The number in the note](https://github.com/BetaNYC/nyc-311-mcp/issues/74) · [Which CD 4](https://github.com/BetaNYC/nyc-311-mcp/issues/75) · [What was left out](https://github.com/BetaNYC/nyc-311-mcp/issues/58) · [Shorter drafts](https://github.com/BetaNYC/nyc-311-mcp/issues/57) · [Release notes](CHANGELOG.md)

## 2026-12-29: The server can show short notes from BetaNYC

- **Tags:** MCP
- **What changed:** This tool can show short notes from BetaNYC. Urgent notes tell you when a data source is down, when maintenance is planned, or when there is a newer version. We recommend keeping these on. Without them, you may not know an answer is out of date. News notes are limited. They share BetaNYC events and calls to take part, like NYC Open Data Week. To turn off news, set BETANYC_NOTICES to "urgent". To turn off everything, set it to "off". The tool only downloads our list of notes. It never sends us your question. Also changed: some answers were so long that an AI app could cut them off or show nothing. Ask where the data comes from, and you now get a short list of the sources; name one to get everything about it. Ask what changed, and you get the newest changes, with a count of the older ones and how to see them.
- **Who it affects:** Anyone who runs this server on their own computer.
- **MCP version:** [nyc-311-mcp 1.7.0](CHANGELOG.md#170---2026-12-29)
- **More detail:** [How the notes work](README.md#notes-from-betanyc)

## 2026-12-23: Right house numbers in drafts, and clearer answers on categories and dates

- **Tags:** MCP, Correction
- **What changed:** A drafted 311 report no longer drops a five-digit house number. "12345 Main Street, Queens, NY 11435" used to come out as "Main Street, Queens, NY", without the building number; the ZIP code is still left out, but the house number stays. A broken elevator now goes to the Department of Buildings, not to the housing agency's complaint about a dirty elevator. Asking about a pothole now gives the City's pothole steps and its 15-day timeline, not the cave-in ones. Asking how to report a problem within a broad 311 topic, such as Housing & Buildings, now searches the smaller topics under it instead of finding nothing. It searches the five closest to your description and names the others. If the topic gives nothing to search, the answer says so instead of saying no article matched. A drafted report that says the agency depends on the option now lists which agency takes which option. Asking for the 311 calendar on a date that does not exist, such as February 30, now says the date is not real instead of showing an error from the City's servers. Answers about where the data comes from now say the rebuilt monthly 311 report also covers boroughs and Council districts.
- **If you used the old numbers:** If you filed a report from a draft for an address with a five-digit house number, check that the report has the number. If a draft sent a broken elevator to the housing agency, report it to the Department of Buildings.
- **Who it affects:** Anyone who drafts 311 reports or asks how to report a problem.
- **MCP version:** [nyc-311-mcp 1.6.0](CHANGELOG.md#160---2026-12-23)
- **More detail:** [The issue](https://github.com/BetaNYC/nyc-311-mcp/issues/67) · [Release notes](CHANGELOG.md#160---2026-12-23)

## 2026-12-13: Needs Node 22.13 or newer

- **Tags:** MCP
- **What changed:** The server now needs Node.js 22.13 or newer. It used to run on Node.js 18 and 20, but both are past the end of their support and no longer get security fixes. From Node.js 22.13, its built-in database works without extra setup. That lets later releases read address and district files. Older Node.js versions are no longer supported or tested, and a later release will not run on them. Check yours with `node --version` in a terminal and install the LTS version from [nodejs.org](https://nodejs.org/).
- **MCP version:** [nyc-311-mcp 1.5.0](CHANGELOG.md#150---2026-12-13)
- **More detail:** [How to install](docs/install.md) · [Release notes](CHANGELOG.md)

## 2026-11-19: Answers about the data give BetaNYC's email address

- **Tags:** MCP
- **What changed:** When you ask where the data comes from, the answer now gives BetaNYC's email address for questions and error reports, lab@beta.nyc. It also says plainly, for each source, whether it is the publisher's own record or a copy BetaNYC modified or produced, and names the dataset, its publisher and a link to it. If the server is running without a 311 API key, the answer also says that the 311 calendar, status alerts and request lookups are not available on it, instead of calling them live. Every tool now also tells your AI app that it only reads: none of them files, changes or closes a 311 request. If the City's 311 API does not answer within 30 seconds, the calendar, status alerts and request lookups now say so in plain words instead of waiting with no end. Their answers now also name the source, link to it and say when they were fetched. A request lookup takes up to 200 different numbers in one go, in the order you gave them; if the City stops answering partway, or the lookup runs past 45 seconds, you get what was found and a list of the numbers still to check. The district numbers and the Local Law 47 reports now say plainly that BetaNYC produced them and that they are not an official record. When you draft a 311 report, the answer now lists every kind of problem the City's list offers for it, not just the first 15: for a pothole, that includes "Rough, Pitted or Cracked Roads", which was left out before. Answers about how to report also list every report option an article has.
- **MCP version:** [nyc-311-mcp 1.4.0](CHANGELOG.md#140---2026-11-19)
- **More detail:** [Where the data comes from](DATA-SOURCES.json) · [Release notes](CHANGELOG.md)

## 2026-11-13: A What's changed page, and three tools that explain the server

- **Tags:** Site, MCP
- **What changed:** The website has a new page that lists every change a reader would notice. Three new tools let your AI assistant answer "what's new in this server?", "who built this?" and "where does this data come from?", with links to BetaNYC and to the place to report a bug in this server or ask for a new feature. The third names each source and its publisher, says whether the numbers are an official record or BetaNYC's own, how current the data is, and where to check a number with the City. The same list of sources is published as a data catalog.
- **MCP version:** [nyc-311-mcp 1.3.0](CHANGELOG.md#130---2026-11-13)
- **More detail:** [What's changed on the website](https://betanyc.github.io/nyc-311-mcp/whats-changed.html) · [Where the data comes from](DATA-SOURCES.json) · [Data catalog](data.json) · [Release notes](CHANGELOG.md)

## 2026-11-09: Version 1.2.0 adds 17 tools, from reporting help to district numbers

- **Tags:** MCP, Data
- **What changed:** The server went from 4 tools to 21. New tools find the right way to report a problem to 311 and draft a report you file yourself, give 311 numbers for a community district or Council district from BoardStat, and rebuild the three monthly 311 reports that Local Law 47 of 2005 required. Every answer now ends with a reminder to call 911 in an emergency.
- **MCP version:** [nyc-311-mcp 1.2.0](CHANGELOG.md#120---2026-11-09)
- **More detail:** [Every tool, with real questions and answers](https://betanyc.github.io/nyc-311-mcp/tools.html) · [Release notes](CHANGELOG.md#120---2026-11-09) · [The release on GitHub](https://github.com/BetaNYC/nyc-311-mcp/releases/tag/v1.2.0)

## 2026-11-09: A website for the server, with a page for every tool

- **Tags:** Site
- **What changed:** The website went live with a home page, an install guide, and a page that shows what each tool does, with a real question and answer for most of them.
- **More detail:** [The website](https://betanyc.github.io/nyc-311-mcp/) · [Pull request](https://github.com/BetaNYC/nyc-311-mcp/pull/29)

## 2026-07-21: Tools ignored settings they did not have, without saying so

- **Tags:** MCP, Correction
- **What changed:** From June 21 to July 21, 2026, when an AI assistant passed a setting a tool does not have, the tool dropped it without saying so. The answer looked right but could answer a different question. Version 1.1.0 refuses the call and names the settings the tool does accept.
- **If you used the old numbers:** We know of no wrong answer this caused in nyc-311-mcp. If you asked a question then that named something the tool could not filter on, ask it again with the current version.
- **MCP version:** [nyc-311-mcp 1.1.0](CHANGELOG.md#110--2026-07-21)
- **More detail:** [The issue](https://github.com/BetaNYC/nyc-311-mcp/issues/7) · [The fix](https://github.com/BetaNYC/nyc-311-mcp/pull/8)

## 2026-07-06: Asking for today's calendar in the evening gave the next day's

- **Tags:** MCP, Correction
- **What changed:** From June 21 to July 6, 2026, asking for the 311 calendar (alternate side parking, trash collection and schools) without a date after about 8 p.m. New York time returned the next day's calendar. Version 1.0.1 uses the date in New York. It also explains errors from the City's 311 API more clearly.
- **If you used the old numbers:** If you asked for today's calendar on an evening in that period without giving a date, the answer was for the next day. Answers that named a date were not affected.
- **MCP version:** [nyc-311-mcp 1.0.1](CHANGELOG.md#101--2026-07-06)
- **More detail:** [The fix](https://github.com/BetaNYC/nyc-311-mcp/pull/4)

## 2026-06-21: First release, with the 311 calendar, status alerts and request lookup

- **Tags:** MCP
- **What changed:** The first version, published on npm, had four tools: the City's 311 calendar for alternate side parking, collections and schools; emergency and weather status alerts; and lookup of one or several 311 requests by number. It reached npm on the evening of June 21 in New York; CHANGELOG.md lists it as 2026-06-22, the date in UTC.
- **MCP version:** [nyc-311-mcp 1.0.0](CHANGELOG.md#100--2026-06-22)
- **More detail:** [Release notes](CHANGELOG.md#100--2026-06-22) · [The package on npm](https://www.npmjs.com/package/@betanyc/nyc-311-mcp)
