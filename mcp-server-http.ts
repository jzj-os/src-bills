#!/usr/bin/env node
import "dotenv/config";

import { startMcpHttpServer } from "./src/lib/mcp-http-server.js";
import { testDatabaseConnection } from "./mcp-server-core.js";

// streamable-http 入口（容器部署用）。宿主机 stdio 直连走 mcp-server.ts。

if (!process.env.DATABASE_URL) {
  console.error("Error: DATABASE_URL environment variable is required");
  process.exit(1);
}

async function main() {
  await testDatabaseConnection();
  const server = await startMcpHttpServer();
  const addr = server.address();
  const port = addr !== null && typeof addr === "object" ? addr.port : 9005;
  console.error(`credi-insights MCP server listening on 0.0.0.0:${port}/mcp`);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
