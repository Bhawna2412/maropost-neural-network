import { createServer } from "node:http";
import {
  apiEndpointRegistry,
  galaxyRoot,
  managedConfigs,
  products,
  qualitySignals,
  stackedApps,
  uatEvidence
} from "../../../packages/core/src/index.ts";

const port = Number.parseInt(process.env.PORT ?? "4310", 10);

const sendJson = (response: import("node:http").ServerResponse, status: number, payload: unknown) => {
  response.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "content-type, authorization",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload, null, 2));
};

const productSummary = () => ({
  galaxyRoot,
  productCount: products.length,
  branchCount: products.reduce((sum, product) => sum + product.branches.length, 0),
  moduleCount: products.reduce((sum, product) => sum + product.modules.length, 0),
  uatEvidenceCount: uatEvidence.length,
  qualitySignalCount: qualitySignals.length
});

const server = createServer((request, response) => {
  if (!request.url || !request.method) {
    sendJson(response, 400, { error: "Bad request" });
    return;
  }

  if (request.method === "OPTIONS") {
    sendJson(response, 204, null);
    return;
  }

  if (request.method !== "GET") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host ?? "127.0.0.1"}`);
  const path = url.pathname.replace(/\/$/, "") || "/";

  if (path === "/health") {
    sendJson(response, 200, { status: "ok", service: "maropost-neural-network-api", ...productSummary() });
    return;
  }

  if (path === "/api/overview") {
    sendJson(response, 200, productSummary());
    return;
  }

  if (path === "/api/products") {
    sendJson(response, 200, products);
    return;
  }

  const productMatch = path.match(/^\/api\/products\/([^/]+)$/);
  if (productMatch) {
    const product = products.find((item) => item.id === productMatch[1]);
    sendJson(response, product ? 200 : 404, product ?? { error: "Product not found" });
    return;
  }

  if (path === "/api/branches") {
    sendJson(
      response,
      200,
      products.flatMap((product) =>
        product.branches.map((branch) => ({
          ...branch,
          productId: product.id,
          productLabel: product.label,
          resolvedHubUrl: branch.hubUrlPattern.startsWith("/")
            ? `${galaxyRoot.replace(/\/$/, "")}${branch.hubUrlPattern}`
            : branch.hubUrlPattern
        }))
      )
    );
    return;
  }

  if (path === "/api/evidence/uat") {
    sendJson(response, 200, uatEvidence);
    return;
  }

  if (path === "/api/quality-signals") {
    sendJson(response, 200, qualitySignals);
    return;
  }

  if (path === "/api/endpoints") {
    sendJson(response, 200, apiEndpointRegistry);
    return;
  }

  if (path === "/api/config") {
    sendJson(response, 200, managedConfigs);
    return;
  }

  if (path === "/api/stacked-apps") {
    sendJson(response, 200, stackedApps);
    return;
  }

  sendJson(response, 404, { error: "Route not found", path });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Maropost Neural Network API listening on http://127.0.0.1:${port}`);
});
