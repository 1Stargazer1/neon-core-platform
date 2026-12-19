import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const rootDirectory = path.resolve(scriptDirectory, "..");
const port = Number(process.env.PORT ?? 8000);
const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
  [".webp", "image/webp"],
  [".webmanifest", "application/manifest+json"],
  [".woff2", "font/woff2"],
  [".xml", "application/xml; charset=utf-8"],
]);

function isWithinRoot(filePath) {
  const relativePath = path.relative(rootDirectory, filePath);
  return relativePath !== ".."
    && !relativePath.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relativePath);
}

function getCandidates(pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const resolvedPath = path.resolve(rootDirectory, `.${decodedPath}`);
  if (!isWithinRoot(resolvedPath)) {
    return null;
  }

  if (decodedPath === "/") {
    return [path.join(resolvedPath, "index.html")];
  }
  if (decodedPath.endsWith("/")) {
    return [path.join(resolvedPath, "index.html")];
  }

  const candidates = [resolvedPath];
  if (!path.extname(resolvedPath)) {
    candidates.push(`${resolvedPath}.html`, path.join(resolvedPath, "index.html"));
  }
  return candidates.filter(isWithinRoot);
}

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  const requestUrl = new URL(request.url, `http://${request.headers.host ?? "localhost"}`);
  const candidates = getCandidates(requestUrl.pathname);
  if (candidates === null) {
    response.writeHead(400).end();
    return;
  }

  let targetPath;
  for (const candidate of candidates) {
    try {
      if ((await stat(candidate)).isFile()) {
        targetPath = candidate;
        break;
      }
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") {
        response.writeHead(500).end();
        return;
      }
    }
  }

  if (!targetPath) {
    response.writeHead(404).end();
    return;
  }

  response.setHeader(
    "Content-Type",
    contentTypes.get(path.extname(targetPath).toLowerCase()) ?? "application/octet-stream",
  );
  if (request.method === "HEAD") {
    response.writeHead(200).end();
    return;
  }
  createReadStream(targetPath).pipe(response);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Local preview: http://127.0.0.1:${port}`);
});
