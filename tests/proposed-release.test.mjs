import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildProposedRelease,
  readApprovedReleaseAssets,
  RELEASE_MANIFEST_PATH,
  REPOSITORY_ROOT,
} from "../scripts/build-approved-release.mjs";

async function createProposal(t) {
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), "neon-proposed-release-"));
  t.after(() => rm(temporaryDirectory, { recursive: true, force: true }));

  const approvedAssets = await readApprovedReleaseAssets();
  const approvedInventoryBytes = await readFile(RELEASE_MANIFEST_PATH);
  const approvedInventory = JSON.parse(approvedInventoryBytes.toString("utf8"));
  const sourceDirectory = path.join(temporaryDirectory, "source");
  const files = [];

  for (const asset of approvedAssets) {
    const sourcePath = path.join(sourceDirectory, ...asset.path.split("/"));
    await mkdir(path.dirname(sourcePath), { recursive: true });
    await copyFile(path.join(REPOSITORY_ROOT, ...asset.path.split("/")), sourcePath);
  }

  const fixtureChangePath = path.join(sourceDirectory, "robots.txt");
  await writeFile(
    fixtureChangePath,
    Buffer.concat([await readFile(fixtureChangePath), Buffer.from("\n# synthetic proposed-release test change\n")]),
  );

  for (const asset of approvedAssets) {
    const contents = await readFile(path.join(sourceDirectory, ...asset.path.split("/")));
    const candidateSha256 = createHash("sha256").update(contents).digest("hex");
    const candidateBytes = contents.byteLength;
    files.push({
      path: asset.path,
      previousBytes: asset.bytes,
      previousSha256: asset.sha256,
      candidateBytes,
      candidateSha256,
      reason: candidateBytes === asset.bytes && candidateSha256 === asset.sha256
        ? "Retained unchanged to preserve the approved 99-asset scope."
        : "Candidate source change for owner review.",
    });
  }

  const totalBytes = files.reduce((total, asset) => total + asset.candidateBytes, 0);
  const proposal = {
    schemaVersion: 1,
    base: {
      commit: "3cb5b750277230eddcd85b39101d8934352dc340",
      inventorySha256: createHash("sha256").update(approvedInventoryBytes).digest("hex"),
      candidateManifestSha256: approvedInventory.candidateManifestSha256,
      fileCount: approvedInventory.fileCount,
      totalBytes: approvedInventory.totalBytes,
    },
    candidate: {
      fileCount: files.length,
      totalBytes,
      files,
    },
  };
  const inventoryPath = path.join(temporaryDirectory, "proposed-inventory.json");
  await writeFile(inventoryPath, `${JSON.stringify(proposal, null, 2)}\n`);
  return { temporaryDirectory, inventoryPath, proposal, sourceDirectory };
}

test("proposed release is constrained to the approved 99 paths and builds reproducibly", async (t) => {
  const { temporaryDirectory, inventoryPath, sourceDirectory } = await createProposal(t);
  const firstOutput = path.join(temporaryDirectory, "first");
  const secondOutput = path.join(temporaryDirectory, "second");
  const first = await buildProposedRelease({ sourceDirectory, inventoryPath, outputDirectory: firstOutput });
  const second = await buildProposedRelease({ sourceDirectory, inventoryPath, outputDirectory: secondOutput });
  const approvedAssets = await readApprovedReleaseAssets();

  assert.equal(first.fileCount, 99);
  assert.deepEqual(first.files, approvedAssets.map((asset) => asset.path));
  assert.equal(second.fileCount, first.fileCount);
  assert.equal(second.totalBytes, first.totalBytes);
  assert.deepEqual(second.files, first.files);

  for (const asset of approvedAssets) {
    const firstFile = await readFile(path.join(firstOutput, ...asset.path.split("/")));
    const secondFile = await readFile(path.join(secondOutput, ...asset.path.split("/")));
    const expected = createHash("sha256")
      .update(await readFile(path.join(sourceDirectory, ...asset.path.split("/"))))
      .digest("hex");
    assert.equal(createHash("sha256").update(firstFile).digest("hex"), expected, asset.path);
    assert.deepEqual(secondFile, firstFile, asset.path);
  }
});

test("proposed source integrity failures leave existing output untouched", async (t) => {
  const { temporaryDirectory, inventoryPath, proposal, sourceDirectory } = await createProposal(t);
  const outputDirectory = path.join(temporaryDirectory, "preserve-output");
  const firstChangedAsset = proposal.candidate.files.find((asset) =>
    asset.previousBytes !== asset.candidateBytes || asset.previousSha256 !== asset.candidateSha256);
  assert.ok(firstChangedAsset, "candidate proposal should include changed production assets");
  firstChangedAsset.candidateSha256 = "0".repeat(64);
  await writeFile(inventoryPath, `${JSON.stringify(proposal, null, 2)}\n`);

  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, "preserve.txt"), "existing output");
  await assert.rejects(
    buildProposedRelease({ sourceDirectory, inventoryPath, outputDirectory }),
    new RegExp(`Proposed release source SHA-256 mismatch: ${firstChangedAsset.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
  );
  assert.equal(await readFile(path.join(outputDirectory, "preserve.txt"), "utf8"), "existing output");
});
