import { createServer } from "node:http";
import { createFallbackHint, evaluateMentorPolicy } from "@adaptive-mentor/core";
import { parseMentorDecisionRequest } from "@adaptive-mentor/contracts";

const port = Number(process.env.PORT ?? "8787");

function sendJson(response: import("node:http").ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization"
  });
  response.end(JSON.stringify(body));
}

async function readJson(request: import("node:http").IncomingMessage): Promise<unknown> {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 100_000) throw new Error("Request body is too large.");
  }
  return JSON.parse(body || "{}");
}

const server = createServer(async (request, response) => {
  if (request.method === "OPTIONS") return sendJson(response, 204, {});
  if (request.method === "GET" && request.url === "/health") {
    return sendJson(response, 200, { status: "ok", service: "adaptive-mentor-api" });
  }
  if (request.method === "POST" && request.url === "/v1/mentor/decision") {
    try {
      const input = parseMentorDecisionRequest(await readJson(request));
      const decision = evaluateMentorPolicy(input);
      const fallbackHint = createFallbackHint(decision);
      return sendJson(response, 200, { decision, ...(fallbackHint === undefined ? {} : { fallbackHint }) });
    } catch (error) {
      return sendJson(response, 400, { error: error instanceof Error ? error.message : "Invalid request." });
    }
  }
  return sendJson(response, 404, { error: "Not found." });
});

server.listen(port, () => {
  console.info(`Adaptive AI Mentor API listening on http://localhost:${port}`);
});
