#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { connectNotices } from "./betanyc-tools.js";
import { TOOLS, callTool } from "./tools.js";
import { PACKAGE_VERSION } from "./version.js";
import { boardstatData } from "./district-tools.js";
import { SERVER_INSTRUCTIONS } from "./instructions.js";

// Fail fast on a bad BOARDSTAT_DATA_URL / NYC_311_MCP_CACHE_DIR, before any tool is called.
// Nothing is fetched here; files are downloaded the first time a tool needs them.
boardstatData();

const server = new Server(
  { name: "nyc-311-mcp", version: PACKAGE_VERSION },
  // Shared explanations (district ids, date options, what BoardStat is) are sent once here.
  { capabilities: { tools: {} }, instructions: SERVER_INSTRUCTIONS }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) =>
  callTool(request.params.name, request.params.arguments)
);

// Short notes from BetaNYC (mcp-server#158): read in the background, never part of the data. BETANYC_NOTICES
// turns them down or off; off makes no request. The words about it go to stderr: stdout is the protocol's.
const transport = connectNotices(new StdioServerTransport(), { serverName: "nyc-311-mcp", version: PACKAGE_VERSION, npmPackage: "@betanyc/nyc-311-mcp", repoUrl: "https://github.com/BetaNYC/nyc-311-mcp" });
await server.connect(transport);

// Exit when the app closes our stdin. Without this, a fiscal-year 411 call that is still
// loading months in the background would keep the process alive for minutes after the app
// quit. Cache writes go to a temp file and are renamed into place, so stopping is safe;
// an unfinished month just loads again next time.
const exit = () => process.exit(0);
process.stdin.on("end", exit);
process.stdin.on("close", exit);
server.onclose = exit;
