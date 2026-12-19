import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const canonicalOrigin = "https://neoncoretools.com/";

async function readRepositoryFile(relativePath) {
  return readFile(path.join(repositoryRoot, ...relativePath.split("/")), "utf8");
}

test("homepage contains crawlable links for every tool in the JavaScript directory", async () => {
  const [homepage, directorySource, sitemap] = await Promise.all([
    readRepositoryFile("index.html"),
    readRepositoryFile("js/tool-directory.js"),
    readRepositoryFile("sitemap.xml"),
  ]);
  const directoryMatch = homepage.match(/<div class="tool-grid" id="tool-grid"[^>]*>([\s\S]*?)<\/div>\s*<div class="empty-state"/);
  assert.ok(directoryMatch, "homepage must contain a static tool-grid before the empty state");
  assert.match(homepage, /The tool links below work without JavaScript/);
  assert.match(homepage, /<noscript>[\s\S]*?\.directory-controls[\s\S]*?display: none/);

  const catalogue = Array.from(directorySource.matchAll(
    /\{\s*name: "([^"]+)",\s*id: "([^"]+)",\s*category: "([^"]+)",\s*description: "([^"]+)",[^{}]*?href: "([^"]+)",\s*\}/g,
  ), ([, name, id, category, description, href]) => ({ name, id, category, description, href }));
  const staticCards = Array.from(directoryMatch[1].matchAll(
    /<article class="surface-card tool-card" data-category="([^"]+)" data-tool-id="([^"]+)">\s*<a class="tool-card-link" href="([^"]+)" aria-label="Open [^"]+">[\s\S]*?<h3>([^<]+)<\/h3>\s*<p>([^<]+)<\/p>/g,
  ), ([, category, id, href, name, description]) => ({
    category,
    description: description.replace(/&amp;/g, "&"),
    href,
    id,
    name: name.replace(/&amp;/g, "&"),
  }));

  assert.equal(catalogue.length, 26, "JavaScript directory should retain all 26 tools");
  assert.equal(staticCards.length, catalogue.length, "all tools should be present in initial HTML");
  for (const [label, values] of [
    ["JavaScript tool IDs", catalogue.map((tool) => tool.id)],
    ["JavaScript tool names", catalogue.map((tool) => tool.name)],
    ["JavaScript destinations", catalogue.map((tool) => tool.href)],
    ["static tool IDs", staticCards.map((card) => card.id)],
    ["static tool names", staticCards.map((card) => card.name)],
    ["static destinations", staticCards.map((card) => card.href)],
  ]) {
    assert.equal(new Set(values).size, values.length, `${label} must be unique`);
  }

  const catalogueById = new Map(catalogue.map((tool) => [tool.id, tool]));
  const sitemapUrls = new Set(Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => url));
  for (const card of staticCards) {
    const tool = catalogueById.get(card.id);
    assert.ok(tool, `static card ${card.id} should exist in the JavaScript directory`);
    assert.equal(card.category, tool.category, `${card.id} category should match`);
    assert.equal(card.name, tool.name, `${card.id} name should match`);
    assert.equal(card.description, tool.description, `${card.id} description should match`);
    assert.equal(card.href, tool.href, `${card.id} destination should match`);
    assert.ok(!card.href.endsWith(".html"), `${card.id} must use a canonical extensionless destination`);
    const canonicalUrl = `${canonicalOrigin}${card.href}`;
    assert.ok(sitemapUrls.has(canonicalUrl), `${card.id} should be included at its canonical sitemap URL`);
    const sourcePath = `${card.href}.html`;
    const pageHtml = await readRepositoryFile(sourcePath);
    const canonicalMatch = pageHtml.match(/<link rel="canonical" href="([^"]+)">/);
    assert.equal(canonicalMatch?.[1], canonicalUrl, `${card.id} canonical tag should match its destination`);
    await access(path.join(repositoryRoot, ...sourcePath.split("/")));
  }
});

test("priority tool pages have relevant related links to existing utilities", async () => {
  const [sitemap, directorySource] = await Promise.all([
    readRepositoryFile("sitemap.xml"),
    readRepositoryFile("js/tool-directory.js"),
  ]);
  const sitemapUrls = new Set(Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => url));
  const catalogueHrefs = new Set(Array.from(directorySource.matchAll(/href: "(tools\/[^"]+)"/g), ([, href]) => href));
  const priorityPages = [
    "tools/download-time-calculator.html",
    "tools/monitor-comparison.html",
    "tools/cpu-comparison.html",
    "tools/refresh-rate-calculator.html",
    "tools/date-time-calculator.html",
    "tools/gpu-comparison.html",
    "tools/edpi-calculator.html",
  ];
  let totalRelatedLinks = 0;

  for (const pagePath of priorityPages) {
    const html = await readRepositoryFile(pagePath);
    const navMatches = Array.from(html.matchAll(/<nav class="related-tools"[^>]*>([\s\S]*?)<\/nav>/g));
    assert.equal(navMatches.length, 1, `${pagePath} should have one related-tools section`);

    const hrefs = Array.from(navMatches[0][1].matchAll(/<a href="([^"]+)">/g), ([, href]) => href);
    totalRelatedLinks += hrefs.length;
    assert.ok(hrefs.length > 0, `${pagePath} should link to at least one related tool`);
    assert.equal(new Set(hrefs).size, hrefs.length, `${pagePath} related destinations should be unique`);
    for (const href of hrefs) {
      assert.ok(!href.startsWith("../"), `${pagePath} related links should target the tools directory`);
      assert.ok(!href.endsWith(".html"), `${pagePath} should use canonical extensionless destinations`);
      const directoryHref = `tools/${href}`;
      const canonicalUrl = `${canonicalOrigin}${directoryHref}`;
      assert.ok(sitemapUrls.has(canonicalUrl), `${pagePath} related target should be in the canonical sitemap`);
      assert.ok(catalogueHrefs.has(directoryHref), `${pagePath} related target should exist in the JavaScript directory`);
      await access(path.join(repositoryRoot, "tools", `${href}.html`));
    }
  }
  assert.equal(totalRelatedLinks, 19, "priority pages should expose all 19 approved related-tool links");
});

test("all utility-page anchors resolve to canonical internal destinations", async () => {
  const toolDirectory = path.join(repositoryRoot, "tools");
  const toolPages = (await readdir(toolDirectory)).filter((file) => file.endsWith(".html"));
  const siteOrigin = new URL(canonicalOrigin).origin;
  assert.equal(toolPages.length, 26);

  for (const file of toolPages) {
    const pageHtml = await readFile(path.join(toolDirectory, file), "utf8");
    const pageUrl = `${canonicalOrigin}tools/${file.slice(0, -".html".length)}`;
    const hrefs = Array.from(pageHtml.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g), ([, href]) => href);

    for (const href of hrefs) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;

      const target = new URL(href, pageUrl);
      if (target.origin !== siteOrigin) continue;
      assert.ok(!target.pathname.endsWith(".html"), `${file} should not link to ${target.pathname}`);

      const decodedPath = decodeURIComponent(target.pathname);
      const relativePath = decodedPath === "/"
        ? "index.html"
        : decodedPath.endsWith("/")
          ? `${decodedPath.slice(1)}index.html`
          : path.posix.extname(decodedPath)
            ? decodedPath.slice(1)
            : `${decodedPath.slice(1)}.html`;
      await access(path.join(repositoryRoot, ...relativePath.split("/")));
    }
  }
});

test("sitemap retains 35 canonical public URLs and excludes noindex pricing", async () => {
  const [sitemap, pricing] = await Promise.all([
    readRepositoryFile("sitemap.xml"),
    readRepositoryFile("pricing.html"),
  ]);
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => url);
  assert.equal(urls.length, 35);
  assert.equal(new Set(urls).size, 35);
  assert.ok(!urls.includes(`${canonicalOrigin}pricing`));
  assert.match(pricing, /<meta name="robots" content="noindex, nofollow">/);
});

test("homepage WebSite structured data and manual-first comparison descriptions are factual", async () => {
  const homepage = await readRepositoryFile("index.html");
  const structuredDataMatch = homepage.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(structuredDataMatch, "homepage should contain WebSite structured data");
  assert.deepEqual(JSON.parse(structuredDataMatch[1]), {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "NEON//CORE",
    url: "https://neoncoretools.com/",
  });

  const comparisonDescriptions = [
    ["tools/monitor-comparison.html", /specifications you enter/i],
    ["tools/cpu-comparison.html", /specifications you enter.*without invented benchmarks/i],
    ["tools/gpu-comparison.html", /specifications you enter.*without live benchmark scores or FPS/i],
  ];

  for (const [pagePath, expectedDescription] of comparisonDescriptions) {
    const html = await readRepositoryFile(pagePath);
    const tags = Array.from(html.matchAll(/<meta (?:name|property)="(?:description|og:description|twitter:description)" content="([^"]+)">/g));
    assert.equal(tags.length, 3, `${pagePath} should define search and social descriptions`);
    for (const [, description] of tags) {
      assert.match(description, expectedDescription);
    }
  }
});
