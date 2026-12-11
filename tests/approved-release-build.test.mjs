import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildApprovedRelease,
  readApprovedReleaseAssets,
  REPOSITORY_ROOT,
} from "../scripts/build-approved-release.mjs";

async function makeTemporaryDirectory(t, prefix) {
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test("approved release contains exactly the accepted candidate assets and hashes", async (t) => {
  const temporaryDirectory = await makeTemporaryDirectory(t, "neon-approved-release-");
  const outputDirectory = path.join(temporaryDirectory, "output");
  const assets = await readApprovedReleaseAssets();
  const result = await buildApprovedRelease({ outputDirectory });

  assert.equal(result.fileCount, 99);
  assert.equal(result.totalBytes, 1_611_027);
  assert.deepEqual(result.files, assets.map((asset) => asset.path));

  for (const asset of assets) {
    const outputFile = path.join(outputDirectory, ...asset.path.split("/"));
    const contents = await readFile(outputFile);
    assert.equal(contents.byteLength, asset.bytes, asset.path);
    assert.equal(createHash("sha256").update(contents).digest("hex"), asset.sha256, asset.path);
  }
});

test("source hash failures are rejected before existing output is replaced", async (t) => {
  const temporaryDirectory = await makeTemporaryDirectory(t, "neon-approved-release-invalid-");
  const sourceDirectory = path.join(temporaryDirectory, "source");
  const outputDirectory = path.join(temporaryDirectory, "output");
  const assets = await readApprovedReleaseAssets();
  const firstAsset = assets[0];
  const sourceFile = path.join(sourceDirectory, ...firstAsset.path.split("/"));

  await mkdir(path.dirname(sourceFile), { recursive: true });
  await copyFile(path.join(REPOSITORY_ROOT, ...firstAsset.path.split("/")), sourceFile);
  const contents = await readFile(sourceFile);
  contents[0] ^= 0xff;
  await writeFile(sourceFile, contents);
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, "preserve.txt"), "existing output");

  await assert.rejects(
    buildApprovedRelease({ sourceDirectory, outputDirectory }),
    new RegExp(`Approved release source SHA-256 mismatch: ${firstAsset.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
  );
  assert.equal(await readFile(path.join(outputDirectory, "preserve.txt"), "utf8"), "existing output");
});
