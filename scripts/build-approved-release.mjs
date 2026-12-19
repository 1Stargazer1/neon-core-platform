import { createHash } from "node:crypto";
import { copyFile, lstat, mkdir, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
export const REPOSITORY_ROOT = path.resolve(SCRIPT_DIRECTORY, "..");
export const RELEASE_MANIFEST_PATH = path.join(SCRIPT_DIRECTORY, "release-asset-manifest.json");
export const PRODUCTION_OUTPUT_DIRECTORY = path.join(REPOSITORY_ROOT, ".production");

const EXPECTED_INVENTORY_SHA256 = "856fddd564bedfd9e5ad4c5163ba86d58e00500b3f47c4bb1a0d1980e27d8deb";
const EXPECTED_CANDIDATE_MANIFEST_SHA256 = "1c3696c1fe19bd4236e5bbd824d78fb59022e41d3e9af7c511dcfcb00914bb05";
const EXPECTED_BASE_RELEASE_COMMIT = "3cb5b750277230eddcd85b39101d8934352dc340";
const EXPECTED_FILE_COUNT = 99;
const EXPECTED_TOTAL_BYTES = 1_632_791;

function sha256(contents) {
  return createHash("sha256").update(contents).digest("hex");
}

function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative);
}

function normalizeAssetPath(assetPath) {
  if (
    typeof assetPath !== "string" ||
    assetPath.length === 0 ||
    assetPath.includes("\\") ||
    path.posix.isAbsolute(assetPath) ||
    path.posix.normalize(assetPath) !== assetPath ||
    assetPath === ".." ||
    assetPath.startsWith("../")
  ) {
    throw new Error(`Invalid approved release asset path: ${String(assetPath)}`);
  }
  return assetPath;
}

export async function readApprovedReleaseAssets(manifestPath = RELEASE_MANIFEST_PATH) {
  const contents = await readFile(manifestPath);
  if (sha256(contents) !== EXPECTED_INVENTORY_SHA256) {
    throw new Error("Approved release inventory SHA-256 does not match the accepted candidate inventory.");
  }

  let manifest;
  try {
    manifest = JSON.parse(contents.toString("utf8"));
  } catch (error) {
    throw new Error(`Malformed approved release inventory JSON: ${error.message}`);
  }

  if (
    !manifest ||
    typeof manifest !== "object" ||
    Array.isArray(manifest) ||
    manifest.schemaVersion !== 1 ||
    manifest.candidateManifestSha256 !== EXPECTED_CANDIDATE_MANIFEST_SHA256 ||
    manifest.fileCount !== EXPECTED_FILE_COUNT ||
    manifest.totalBytes !== EXPECTED_TOTAL_BYTES ||
    !Array.isArray(manifest.files) ||
    manifest.files.length !== EXPECTED_FILE_COUNT
  ) {
    throw new Error("Approved release inventory metadata does not match the accepted candidate.");
  }

  const assets = manifest.files.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error("Approved release inventory contains an invalid file entry.");
    }

    const assetPath = normalizeAssetPath(entry.path);
    if (
      !Number.isSafeInteger(entry.bytes) ||
      entry.bytes < 0 ||
      typeof entry.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(entry.sha256)
    ) {
      throw new Error(`Invalid size or SHA-256 in approved release inventory: ${assetPath}`);
    }

    return { path: assetPath, bytes: entry.bytes, sha256: entry.sha256 };
  });

  if (new Set(assets.map((asset) => asset.path)).size !== EXPECTED_FILE_COUNT) {
    throw new Error("Approved release inventory contains duplicate paths.");
  }

  const totalBytes = assets.reduce((total, asset) => total + asset.bytes, 0);
  if (totalBytes !== EXPECTED_TOTAL_BYTES) {
    throw new Error(`Approved release inventory totals ${totalBytes} bytes, expected ${EXPECTED_TOTAL_BYTES}.`);
  }

  return assets.sort((left, right) => left.path.localeCompare(right.path));
}

export async function readProposedReleaseAssets(inventoryPath) {
  if (!inventoryPath || path.resolve(inventoryPath) === path.resolve(RELEASE_MANIFEST_PATH)) {
    throw new Error("A separate proposed release inventory path is required.");
  }

  const contents = await readFile(inventoryPath);
  let inventory;
  try {
    inventory = JSON.parse(contents.toString("utf8"));
  } catch (error) {
    throw new Error(`Malformed proposed release inventory JSON: ${error.message}`);
  }

  const previousAssets = await readApprovedReleaseAssets();
  if (
    !inventory ||
    typeof inventory !== "object" ||
    Array.isArray(inventory) ||
    inventory.schemaVersion !== 1 ||
    !inventory.base ||
    inventory.base.commit !== EXPECTED_BASE_RELEASE_COMMIT ||
    inventory.base.inventorySha256 !== EXPECTED_INVENTORY_SHA256 ||
    inventory.base.candidateManifestSha256 !== EXPECTED_CANDIDATE_MANIFEST_SHA256 ||
    inventory.base.fileCount !== EXPECTED_FILE_COUNT ||
    inventory.base.totalBytes !== EXPECTED_TOTAL_BYTES ||
    !inventory.candidate ||
    inventory.candidate.fileCount !== EXPECTED_FILE_COUNT ||
    !Array.isArray(inventory.candidate.files) ||
    inventory.candidate.files.length !== EXPECTED_FILE_COUNT
  ) {
    throw new Error("Proposed release inventory does not match the preserved approved baseline.");
  }

  const files = inventory.candidate.files.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error("Proposed release inventory contains an invalid file entry.");
    }

    const assetPath = normalizeAssetPath(entry.path);
    if (
      !Number.isSafeInteger(entry.previousBytes) ||
      entry.previousBytes < 0 ||
      !/^[a-f0-9]{64}$/.test(entry.previousSha256 ?? "") ||
      !Number.isSafeInteger(entry.candidateBytes) ||
      entry.candidateBytes < 0 ||
      !/^[a-f0-9]{64}$/.test(entry.candidateSha256 ?? "") ||
      typeof entry.reason !== "string" ||
      entry.reason.trim() === ""
    ) {
      throw new Error(`Invalid proposed release metadata: ${assetPath}`);
    }

    return {
      path: assetPath,
      previousBytes: entry.previousBytes,
      previousSha256: entry.previousSha256,
      bytes: entry.candidateBytes,
      sha256: entry.candidateSha256,
      reason: entry.reason.trim(),
    };
  });

  if (new Set(files.map((asset) => asset.path)).size !== EXPECTED_FILE_COUNT) {
    throw new Error("Proposed release inventory contains duplicate paths.");
  }

  const previousByPath = new Map(previousAssets.map((asset) => [asset.path, asset]));
  for (const asset of files) {
    const previous = previousByPath.get(asset.path);
    if (
      !previous ||
      asset.previousBytes !== previous.bytes ||
      asset.previousSha256 !== previous.sha256
    ) {
      throw new Error(`Proposed release inventory changed the rollback baseline: ${asset.path}`);
    }
  }

  const candidatePaths = new Set(files.map((asset) => asset.path));
  if (previousAssets.some((asset) => !candidatePaths.has(asset.path))) {
    throw new Error("Proposed release inventory removed a previously approved path.");
  }

  const totalBytes = files.reduce((total, asset) => total + asset.bytes, 0);
  if (
    !Number.isSafeInteger(inventory.candidate.totalBytes) ||
    totalBytes !== inventory.candidate.totalBytes
  ) {
    throw new Error(`Proposed release inventory totals ${totalBytes} bytes, expected ${inventory.candidate.totalBytes}.`);
  }
  if (!files.some((asset) => asset.bytes !== asset.previousBytes || asset.sha256 !== asset.previousSha256)) {
    throw new Error("Proposed release inventory contains no candidate changes.");
  }

  return files
    .map(({ path: assetPath, bytes, sha256: digest }) => ({ path: assetPath, bytes, sha256: digest }))
    .sort((left, right) => left.path.localeCompare(right.path));
}

async function listFiles(directory, relativeDirectory = "") {
  const files = [];
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const relativePath = relativeDirectory
      ? `${relativeDirectory}/${entry.name}`
      : entry.name;
    const absolutePath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...await listFiles(absolutePath, relativePath));
    } else if (entry.isFile()) {
      files.push(relativePath);
    } else {
      throw new Error(`Unexpected non-file in approved release output: ${relativePath}`);
    }
  }

  return files.sort();
}

async function verifyAssetFile(filePath, asset, description) {
  const stats = await lstat(filePath);
  if (!stats.isFile()) {
    throw new Error(`${description} is not a regular file: ${asset.path}`);
  }
  if (stats.size !== asset.bytes) {
    throw new Error(`${description} size mismatch: ${asset.path}`);
  }

  const contents = await readFile(filePath);
  if (sha256(contents) !== asset.sha256) {
    throw new Error(`${description} SHA-256 mismatch: ${asset.path}`);
  }
}

export async function validateApprovedReleaseOutput(outputDirectory = PRODUCTION_OUTPUT_DIRECTORY, assets) {
  const approvedAssets = assets ?? await readApprovedReleaseAssets();
  const actualFiles = await listFiles(path.resolve(outputDirectory));
  const expectedFiles = approvedAssets.map((asset) => asset.path).sort();

  if (
    actualFiles.length !== expectedFiles.length ||
    actualFiles.some((assetPath, index) => assetPath !== expectedFiles[index])
  ) {
    const actualSet = new Set(actualFiles);
    const expectedSet = new Set(expectedFiles);
    const missing = expectedFiles.filter((assetPath) => !actualSet.has(assetPath));
    const unexpected = actualFiles.filter((assetPath) => !expectedSet.has(assetPath));
    throw new Error(
      `Approved release output path mismatch. Missing: ${missing.join(", ") || "none"}. ` +
      `Unexpected: ${unexpected.join(", ") || "none"}.`,
    );
  }

  for (const asset of approvedAssets) {
    await verifyAssetFile(
      path.join(path.resolve(outputDirectory), ...asset.path.split("/")),
      asset,
      "Approved release output",
    );
  }

  return actualFiles;
}

async function buildReleaseWithAssets({
  sourceDirectory,
  outputDirectory,
  assets,
  sourceDescription,
  allowProductionOutput,
}) {
  const resolvedSource = path.resolve(sourceDirectory);
  const resolvedOutput = path.resolve(outputDirectory);
  const resolvedTempDirectory = path.resolve(os.tmpdir());

  if (
    resolvedOutput === resolvedSource ||
    isWithin(resolvedSource, resolvedOutput) && !(allowProductionOutput && resolvedOutput === PRODUCTION_OUTPUT_DIRECTORY) ||
    isWithin(resolvedOutput, resolvedSource)
  ) {
    throw new Error("Approved release output path is not a safe production or test directory.");
  }
  if (resolvedOutput === PRODUCTION_OUTPUT_DIRECTORY && !allowProductionOutput) {
    throw new Error("Proposed release output cannot replace the production output directory.");
  }
  if (resolvedOutput !== PRODUCTION_OUTPUT_DIRECTORY && !isWithin(resolvedTempDirectory, resolvedOutput)) {
    throw new Error("Custom approved release output must be inside the operating system temporary directory.");
  }

  for (const asset of assets) {
    const sourcePath = path.resolve(resolvedSource, ...asset.path.split("/"));
    if (!isWithin(resolvedSource, sourcePath)) {
      throw new Error(`${sourceDescription} asset path escapes the source directory: ${asset.path}`);
    }
    await verifyAssetFile(sourcePath, asset, sourceDescription);
  }

  await rm(resolvedOutput, { recursive: true, force: true });
  await mkdir(resolvedOutput, { recursive: true });

  for (const asset of assets) {
    const sourcePath = path.resolve(resolvedSource, ...asset.path.split("/"));
    const outputPath = path.join(resolvedOutput, ...asset.path.split("/"));
    await mkdir(path.dirname(outputPath), { recursive: true });
    await copyFile(sourcePath, outputPath);
  }

  const files = await validateApprovedReleaseOutput(resolvedOutput, assets);
  return {
    outputDirectory: resolvedOutput,
    fileCount: files.length,
    totalBytes: assets.reduce((total, asset) => total + asset.bytes, 0),
    files,
  };
}

export async function buildApprovedRelease({
  sourceDirectory = REPOSITORY_ROOT,
  outputDirectory = PRODUCTION_OUTPUT_DIRECTORY,
  manifestPath = RELEASE_MANIFEST_PATH,
} = {}) {
  const assets = await readApprovedReleaseAssets(manifestPath);
  return buildReleaseWithAssets({
    sourceDirectory,
    outputDirectory,
    assets,
    sourceDescription: "Approved release source",
    allowProductionOutput: true,
  });
}

export async function buildProposedRelease({
  sourceDirectory = REPOSITORY_ROOT,
  outputDirectory,
  inventoryPath,
} = {}) {
  if (!outputDirectory) {
    throw new Error("Proposed release output must be an explicit temporary directory.");
  }
  const assets = await readProposedReleaseAssets(inventoryPath);
  return buildReleaseWithAssets({
    sourceDirectory,
    outputDirectory,
    assets,
    sourceDescription: "Proposed release source",
    allowProductionOutput: false,
  });
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  try {
    const result = await buildApprovedRelease();
    console.log(
      `Approved release staged and validated: ${result.fileCount} files, ` +
      `${result.totalBytes} bytes in ${result.outputDirectory}`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
