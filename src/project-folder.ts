import { lstat, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { isMissing, isWithin } from "./files.js";

/** Folders checked, in order, when no content folder is configured. */
export const defaultContentFolders = ["mdd", "docs"] as const;

const expectedStructure =
  "An MDD folder needs contents/index.md (or the index.md of paths.contents in its config.json). config.json is optional.";

export class ContentFolderError extends Error {
  constructor(
    message: string,
    readonly kind: "missing-content" | "invalid-configuration",
  ) {
    super(message);
    this.name = "ContentFolderError";
  }
}

/** Reject absolute paths, traversal, and empty segments before touching the disk. */
export function lexicalFolder(folder: string, variable: string): string {
  const invalid = new Error(
    `${variable} must be a relative folder inside the project, such as "mdd" or "docs".`,
  );
  if (
    !folder ||
    folder !== folder.trim() ||
    path.isAbsolute(folder) ||
    path.win32.isAbsolute(folder)
  ) {
    throw invalid;
  }
  const parts = folder.split(/[/\\]/);
  if (
    parts.some(
      (part) => !part || part === "." || part === ".." || part.includes("\0"),
    )
  ) {
    throw invalid;
  }
  return parts.join("/");
}

type Inspection =
  | { valid: true }
  | { valid: false; reason: string; invalidConfiguration?: boolean };

async function entry(file: string) {
  try {
    return await lstat(file);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

async function contentsFolder(
  folder: string,
): Promise<{ contents: string } | { error: string }> {
  const configPath = path.join(folder, "config.json");
  const config = await entry(configPath);
  if (!config) return { contents: "contents" };
  if (!config.isFile() || config.isSymbolicLink()) {
    return { error: `${folder}/config.json is not a regular file` };
  }
  const contents = await readFile(configPath, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    return { error: `${folder}/config.json is invalid JSON` };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { error: `${folder}/config.json must contain a JSON object` };
  }
  const paths = "paths" in parsed ? parsed.paths : undefined;
  if (
    paths !== undefined &&
    (!paths || typeof paths !== "object" || Array.isArray(paths))
  ) {
    return { error: `${folder}/config.json paths must be an object` };
  }
  const contentPath = paths && "contents" in paths ? paths.contents : undefined;
  if (
    contentPath !== undefined &&
    (typeof contentPath !== "string" || !contentPath)
  ) {
    return {
      error: `${folder}/config.json paths.contents must be a non-empty string`,
    };
  }
  return {
    contents: contentPath ?? "contents",
  };
}

/** Check one folder for the MDD structure without following symlinked segments. */
export async function inspectContentFolder(
  root: string,
  folder: string,
): Promise<Inspection> {
  let current = root;
  for (const part of folder.split("/")) {
    current = path.join(current, part);
    const found = await entry(current);
    if (!found) return { valid: false, reason: `${folder}/ does not exist` };
    if (found.isSymbolicLink() || !found.isDirectory()) {
      return { valid: false, reason: `${folder}/ is not a real directory` };
    }
  }
  const resolved = await realpath(current);
  if (!isWithin(root, resolved)) {
    return { valid: false, reason: `${folder}/ is outside the project` };
  }
  const contentConfig = await contentsFolder(resolved);
  if ("error" in contentConfig) {
    return {
      valid: false,
      reason: contentConfig.error,
      invalidConfiguration: true,
    };
  }
  const contents = contentConfig.contents;
  const index = path.resolve(resolved, contents, "index.md");
  const relative = path.relative(root, index).split(path.sep).join("/");
  if (!isWithin(root, index)) {
    return {
      valid: false,
      reason: `${folder}/ points paths.contents outside the project`,
      invalidConfiguration: true,
    };
  }
  const found = await entry(index);
  if (!found?.isFile()) {
    return { valid: false, reason: `${relative} is missing` };
  }
  return { valid: true };
}

/**
 * Pick the MDD folder inside a project. An explicit folder always wins and must
 * be valid. Otherwise use mdd/, then docs/. Never fall back to an empty site.
 */
export async function resolveContentFolder(
  projectDir: string,
  explicit: string | undefined,
  variable: string,
): Promise<string> {
  const root = await realpath(projectDir);
  const configured = explicit?.trim() ? explicit : undefined;
  if (configured !== undefined) {
    let folder: string;
    try {
      folder = lexicalFolder(configured, variable);
    } catch (error) {
      throw new ContentFolderError(
        `Configuration error: ${error instanceof Error ? error.message : String(error)} Correct ${variable}, then commit and redeploy.`,
        "invalid-configuration",
      );
    }
    const result = await inspectContentFolder(root, folder);
    if (!result.valid) {
      throw new ContentFolderError(
        `Configuration error: ${variable} points to a folder that is not a valid MDD project (${result.reason}). ${expectedStructure} Correct ${variable} or clear it to use the default folder search, then commit and redeploy.`,
        "invalid-configuration",
      );
    }
    return folder;
  }
  const inspections: Inspection[] = [];
  for (const folder of defaultContentFolders) {
    const result = await inspectContentFolder(root, folder);
    if (result.valid) return folder;
    inspections.push(result);
  }
  const reasons = inspections.map((result) =>
    result.valid ? "" : result.reason,
  );
  if (
    inspections.some((result) => !result.valid && result.invalidConfiguration)
  ) {
    throw new ContentFolderError(
      `Invalid MDD project configuration was found while checking mdd/ and docs/: ${reasons.join("; ")}. Correct the selected folder's config.json and redeploy.`,
      "invalid-configuration",
    );
  }
  throw new ContentFolderError(
    `No MDD project found in the selected content source. Checked mdd/ and docs/: ${reasons.join("; ")}. ${expectedStructure} First-deploy setup: add mdd/contents/index.md to the repository (or use docs/contents/index.md). If your MDD folder is elsewhere, set ${variable} to its source-relative path. Commit the fix and redeploy. Startup stops before listening, so /healthz stays unavailable and Railway keeps the previous healthy deployment active when one exists.`,
    "missing-content",
  );
}
