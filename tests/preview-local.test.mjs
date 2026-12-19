import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, request } from "node:http";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const previewScript = path.join(repositoryRoot, "scripts", "preview-local.mjs");

async function reservePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const address = probe.address();
  assert.ok(address && typeof address === "object");
  await new Promise((resolve, reject) => {
    probe.close((error) => error ? reject(error) : resolve());
  });
  return address.port;
}

function requestPreview(port, requestPath, method = "GET") {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: "127.0.0.1",
      port,
      path: requestPath,
      method,
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      }));
    });
    req.once("error", reject);
    req.end();
  });
}

test("local preview maps extensionless routes and rejects unsafe or missing paths", async (t) => {
  const port = await reservePort();

  const child = spawn(process.execPath, [previewScript], {
    cwd: repositoryRoot,
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
  });
  t.after(() => child.kill());

  let spawnError;
  child.once("error", (error) => { spawnError = error; });
  let ready = false;
  let lastConnectionError;
  for (let attempt = 0; attempt < 60 && !ready; attempt += 1) {
    if (spawnError) throw spawnError;
    try {
      const response = await requestPreview(port, "/");
      ready = response.status === 200;
    } catch (error) {
      if (error.code !== "ECONNREFUSED" && error.code !== "ECONNRESET") throw error;
      lastConnectionError = error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  assert.ok(ready, `local preview failed to start: ${lastConnectionError?.message ?? "no response"}`);

  const [extensionless, explicitHtml, unknown, traversal, head, post] = await Promise.all([
    requestPreview(port, "/tools/cpu-comparison?preview=1"),
    requestPreview(port, "/tools/cpu-comparison.html"),
    requestPreview(port, "/not-a-real-route"),
    requestPreview(port, "/%2e%2e%5c..%5cWindows%5cwin.ini"),
    requestPreview(port, "/tools/cpu-comparison", "HEAD"),
    requestPreview(port, "/tools/cpu-comparison", "POST"),
  ]);

  assert.equal(extensionless.status, 200);
  assert.match(extensionless.headers["content-type"], /^text\/html/);
  assert.match(extensionless.body, /CPU Comparison/);
  assert.equal(explicitHtml.status, 200);
  assert.equal(unknown.status, 404);
  assert.equal(traversal.status, 400);
  assert.equal(head.status, 200);
  assert.equal(head.body, "");
  assert.equal(post.status, 405);
  assert.equal(post.headers.allow, "GET, HEAD");
});
