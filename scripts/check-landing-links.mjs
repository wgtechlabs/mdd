#!/usr/bin/env node

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const siteRoot = path.resolve(process.argv[2] ?? "");
const landingPath = path.join(siteRoot, "index.html");

if (!process.argv[2]) {
  throw new Error(
    "Usage: node scripts/check-landing-links.mjs <built-site-root>",
  );
}

const html = await readFile(landingPath, "utf8");
const localLinks = [...html.matchAll(/\b(?:href|src)\s*=\s*(["'])(.*?)\1/gs)]
  .map((match) => match[2].trim())
  .filter(
    (value) =>
      value &&
      !value.startsWith("#") &&
      !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value),
  );

if (localLinks.length === 0) {
  throw new Error(`${landingPath} contains no local links to verify.`);
}

const failures = [];

for (const href of localLinks) {
  let relativePath;

  try {
    relativePath = decodeURIComponent(
      new URL(href, "https://mdd.invalid/").pathname,
    ).replace(/^\/+/, "");
  } catch (error) {
    failures.push(`${href}: invalid local URL (${error.message})`);
    continue;
  }

  const target = path.resolve(siteRoot, relativePath);
  const relativeTarget = path.relative(siteRoot, target);

  if (relativeTarget.startsWith("..") || path.isAbsolute(relativeTarget)) {
    failures.push(`${href}: escapes the built site`);
    continue;
  }

  try {
    const info = await stat(target);
    const resolvedTarget = info.isDirectory()
      ? path.join(target, "index.html")
      : target;
    const resolvedInfo = await stat(resolvedTarget);

    if (!resolvedInfo.isFile()) failures.push(`${href}: target is not a file`);
  } catch {
    failures.push(`${href}: missing from the built site`);
  }
}

if (failures.length > 0) {
  throw new Error(
    `Landing-page links missing from ${siteRoot}:\n${failures.map((item) => `- ${item}`).join("\n")}`,
  );
}

console.log(
  `Verified ${localLinks.length} local landing-page links in ${landingPath}.`,
);
