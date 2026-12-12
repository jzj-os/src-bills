// credi-insights MCP streamable-http 服务器（容器部署用）。
//
// stateless 模式：每个请求新建 Server + Transport，无会话保持，
// 个人 OS 场景请求稀疏，够用且无需会话清理。
// GET /health 供容器健康检查；SSE（GET/DELETE /mcp）不支持，回 405。
import http from "node:http";
import type {
  IncomingMessage,
  Server as HttpServer,
  ServerResponse,
} from "node:http";

import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { createMcpServer } from "../../mcp-server-core.js";

export interface McpHttpServerOptions {
  port?: number;
  host?: string;
}

const DEFAULT_PORT = 9005;
const DEFAULT_HOST = "0.0.0.0";

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      data += chunk;
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

export async function startMcpHttpServer(
  options: McpHttpServerOptions = {},
): Promise<HttpServer> {
  const port =
    options.port ?? Number(process.env.MCP_HTTP_PORT ?? DEFAULT_PORT);
  const host = options.host ?? process.env.MCP_HTTP_HOST ?? DEFAULT_HOST;

  const server: HttpServer = http.createServer(async (req, res) => {
    try {
      if (req.method === "GET" && req.url === "/health") {
        sendJson(res, 200, { status: "ok" });
        return;
      }

      if (req.url !== "/mcp") {
        sendJson(res, 404, { error: "not found" });
        return;
      }

      // stateless 不支持 SSE 流与会话终止
      if (req.method === "GET" || req.method === "DELETE") {
        sendJson(res, 405, { error: "method not allowed (stateless server)" });
        return;
      }

      if (req.method !== "POST") {
        sendJson(res, 405, { error: "method not allowed" });
        return;
      }

      const raw = await readBody(req);
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        sendJson(res, 400, { error: "invalid JSON body" });
        return;
      }

      const mcpServer = createMcpServer();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.on("close", () => {
        void transport.close();
        void mcpServer.close();
      });
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, parsed);
    } catch (error) {
      console.error(
        "MCP HTTP request failed:",
        error instanceof Error ? error.message : error,
      );
      if (!res.headersSent) {
        sendJson(res, 500, { error: "internal error" });
      } else {
        res.end();
      }
    }
  });

  await new Promise<void>((resolve) => server.listen(port, host, resolve));
  return server;
}
