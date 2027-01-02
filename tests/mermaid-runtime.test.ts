import { expect, test } from "bun:test";
import {
  createLatestSerialQueue,
  isMermaidSourceAllowed,
  isSafeMermaidSvgMarkup,
  mermaidSecurityConfig,
} from "../assets/mermaid-runtime.js";

test("locks Mermaid security controls against source configuration", () => {
  expect(mermaidSecurityConfig).toMatchObject({
    securityLevel: "strict",
    htmlLabels: false,
    startOnLoad: false,
  });
  expect(mermaidSecurityConfig.secure).toContain("securityLevel");
  expect(mermaidSecurityConfig.secure).toContain("htmlLabels");
});

test("keeps config directives, click links, and remote resources in source view", () => {
  expect(isMermaidSourceAllowed("flowchart LR\n  A-->B")).toBe(true);
  expect(
    isMermaidSourceAllowed(
      '%%{init: {"securityLevel":"loose"}}%%\nflowchart LR\n  A-->B',
    ),
  ).toBe(false);
  expect(
    isMermaidSourceAllowed(
      "---\nconfig:\n  securityLevel: loose\n---\nflowchart LR\n  A-->B",
    ),
  ).toBe(false);
  expect(
    isMermaidSourceAllowed(
      'flowchart LR\n  A-->B\n  click A "javascript:alert(1)"',
    ),
  ).toBe(false);
  expect(
    isMermaidSourceAllowed(
      'flowchart LR\n  A@{ shape: image, img: "https://example.test/image.svg" }',
    ),
  ).toBe(false);
  expect(
    isMermaidSourceAllowed('flowchart LR\n  A["https://example.test"]'),
  ).toBe(false);
});

test("rejects executable SVG and external links or resource references", () => {
  expect(
    isSafeMermaidSvgMarkup(
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>',
    ),
  ).toBe(true);
  expect(
    isSafeMermaidSvgMarkup(
      '<svg><defs><path id="shape"/></defs><use href="#shape"/></svg>',
    ),
  ).toBe(true);
  for (const svg of [
    "<svg><script>alert(1)</script></svg>",
    '<svg><path onload="alert(1)"/></svg>',
    '<svg><image href="https://example.test/image.svg"/></svg>',
    '<svg><a href="https://example.test">open</a></svg>',
    '<svg><path style="fill:url(https://example.test/fill.svg#x)"/></svg>',
    "<svg><style>@import url(https://example.test/style.css)</style></svg>",
  ])
    expect(isSafeMermaidSvgMarkup(svg)).toBe(false);
});

test("serializes rapid theme refreshes and drops stale renders", async () => {
  let releaseFirst: (() => void) | undefined;
  let signalFirstStarted: (() => void) | undefined;
  const firstGate = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  const firstStarted = new Promise<void>((resolve) => {
    signalFirstStarted = resolve;
  });
  const rendered: string[] = [];
  let active = 0;
  let maxActive = 0;
  const queue = createLatestSerialQueue(
    async (isCurrent: () => boolean, theme: string) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      if (theme === "dark") {
        signalFirstStarted?.();
        await firstGate;
      }
      if (isCurrent()) rendered.push(theme);
      active -= 1;
    },
  );
  const first = queue("dark");
  await firstStarted;
  const second = queue("light");
  releaseFirst?.();
  await Promise.all([first, second]);
  expect(maxActive).toBe(1);
  expect(rendered).toEqual(["light"]);
});
