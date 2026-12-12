import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";

import { startMcpHttpServer } from "./mcp-http-server";

// 临时库（PrismaClient 只在真正查询时才连接，导入不触发）
process.env.DATABASE_URL ??= "mysql://user:pass@127.0.0.1:3306/credi_test";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = await startMcpHttpServer({ port: 0, host: "127.0.0.1" });
  const addr = server.address();
  if (addr !== null && typeof addr === "object") {
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }
});

afterAll(() => {
  server.close();
});

const INIT = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "test", version: "0" },
  },
};

const POST = { "content-type": "application/json", accept: "application/json, text/event-stream" };

describe("mcp-http-server", () => {
  it("POST /mcp initialize 返回 serverInfo（stateless JSON 响应）", async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: POST,
      body: JSON.stringify(INIT),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { result?: { serverInfo?: { name?: string } } };
    expect(body.result?.serverInfo?.name).toBe("credi-insights-mcp");
  });

  it("GET /health 返回 ok（容器健康检查用）", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("GET /mcp 返回 405（stateless 不支持 SSE 流）", async () => {
    const res = await fetch(`${baseUrl}/mcp`, { headers: { accept: "text/event-stream" } });
    expect(res.status).toBe(405);
  });

  it("非 /mcp 路径返回 404", async () => {
    const res = await fetch(`${baseUrl}/nope`, { method: "POST", headers: POST, body: "{}" });
    expect(res.status).toBe(404);
  });
});
