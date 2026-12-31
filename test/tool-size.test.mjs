import { test } from "node:test";
import assert from "node:assert/strict";
import { TOOLS } from "../dist/tools.js";
import { SERVER_INSTRUCTIONS } from "../dist/instructions.js";
import { toolListSize } from "../dist/betanyc-tools.js";

// Every tool definition is sent to the model on every turn, so its size is a cost.
// Shared explanations live once in the server instructions (src/instructions.ts), not
// in each schema. Measured 2026-11-08 at 31,995 characters (tools/list JSON plus the
// instructions, about 8,000 tokens); the budget is that plus about 10%. If a new tool
// needs more, raise it on purpose, and put any text several tools share in the
// instructions rather than repeating it.
// Raised on purpose 2026-11-12 for 1.3.0: whats_changed and about_betanyc, the shared
// BetaNYC tools, carry output schemas and come from a copied file we do not trim. Measured
// 37,322 characters with them; the budget is that plus about 10%.
// Raised on purpose 2026-11-13 for about_data (still 1.3.0, unreleased), the third shared
// tool, also from the copied file, with the line it adds to the instructions. Measured
// 42,694 characters; the budget is that plus about 10%.
// 2026-11-18 (#39): measured with the shared module's toolListSize, the same sum as before, so
// the budget is unchanged. Shared module 1.5.0 plus annotations on every tool: 46,203 characters.
// Shared module 1.5.1: 46,229. get_service_request_list sending long lists in batches (#49
// review), 2026-11-18: 46,375. Its description gained the 45-second limit and the 429 stop (#49
// review, round 2), 2026-11-18: 46,436 with shared module 1.5.2, so the budget is unchanged.
// Raised on purpose 2026-12-30 (#75): the ask-first rule for a bare "CD 4", in the instructions and
// beside every district parameter, because some apps do not pass the instructions on. Measured
// 48,537 characters.
const BUDGET_CHARS = 50_000;
// The shared tools come from betanyc-tools.ts, copied unchanged, so they are not trimmed
// here; they get their own cap. about_data measured 4,760 characters at shared module 1.3.2 and
// 5,538 at 1.3.5 (its output schema gained the error-route fields); the cap is that plus ~15%.
// 6,235 at 1.5.0, 1.5.1 and 1.5.2 (2026-11-18), still under the cap.
const SHARED = new Set(["whats_changed", "about_betanyc", "about_data"]);
const SHARED_MAX = 6_500;

test("tool definitions plus server instructions stay within the size budget", () => {
  const size = toolListSize(TOOLS, SERVER_INSTRUCTIONS);
  assert.ok(size <= BUDGET_CHARS, `tools/list JSON + instructions is ${size} characters, over the ${BUDGET_CHARS} budget`);
});

test("no single tool definition is over 3,000 characters (the copied shared tools: 6,500)", () => {
  for (const t of TOOLS) {
    const n = JSON.stringify(t).length;
    const max = SHARED.has(t.name) ? SHARED_MAX : 3000;
    assert.ok(n <= max, `${t.name} is ${n} characters`);
  }
});
