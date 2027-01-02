import mermaid from "mermaid";

let configuredTheme;

export const mermaidSecurityConfig = Object.freeze({
  startOnLoad: false,
  securityLevel: "strict",
  htmlLabels: false,
  suppressErrorRendering: true,
  secure: [
    "secure",
    "securityLevel",
    "startOnLoad",
    "maxTextSize",
    "maxEdges",
    "suppressErrorRendering",
    "htmlLabels",
  ],
});

export function createLatestSerialQueue(task) {
  let revision = 0;
  let tail = Promise.resolve();
  return (...args) => {
    const currentRevision = ++revision;
    const isCurrent = () => currentRevision === revision;
    const operation = tail.then(() =>
      isCurrent() ? task(isCurrent, ...args) : undefined,
    );
    tail = operation.catch(() => undefined);
    return operation;
  };
}

export function isMermaidSourceAllowed(source) {
  if (/%%\s*\{\s*(?:init|config)\b/i.test(source)) return false;
  const frontmatter = /^\s*---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(
    source,
  )?.[1];
  if (frontmatter && /^\s*config\s*:/im.test(frontmatter)) return false;
  if (/^\s*click\s+\S+/im.test(source)) return false;
  return !/(?:https?:\/\/|javascript:|data:|file:|\/\/)/i.test(source);
}

export function isSafeMermaidSvgMarkup(svg) {
  if (!/^\s*<svg(?:\s|>)/i.test(svg)) return false;
  if (
    /<\/?(?:script|foreignObject|iframe|object|embed|image|a|animate(?:Motion|Transform)?|set)\b/i.test(
      svg,
    ) ||
    /\s+on[a-z0-9:_-]+\s*=/i.test(svg) ||
    /\s+src\s*=/i.test(svg) ||
    /@import\b/i.test(svg)
  )
    return false;
  const hrefs = svg.matchAll(
    /\s(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
  );
  for (const match of hrefs) {
    const value = match[1] ?? match[2] ?? match[3] ?? "";
    if (!/^#[A-Za-z0-9_.:-]+$/.test(value)) return false;
  }
  const urls = svg.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi);
  for (const match of urls) {
    const value = (match[1] ?? match[2] ?? match[3] ?? "").trim();
    if (!/^#[A-Za-z0-9_.:-]+$/.test(value)) return false;
  }
  return true;
}

export function configureMermaid(theme) {
  if (configuredTheme === theme) return;
  configuredTheme = theme;
  mermaid.initialize({
    ...mermaidSecurityConfig,
    theme,
  });
}

export async function renderMermaid(id, source) {
  return mermaid.render(id, source);
}
