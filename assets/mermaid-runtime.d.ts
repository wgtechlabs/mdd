export const mermaidSecurityConfig: Readonly<{
  startOnLoad: boolean;
  securityLevel: "strict";
  htmlLabels: boolean;
  suppressErrorRendering: boolean;
  secure: readonly string[];
}>;

export function createLatestSerialQueue<Args extends unknown[]>(
  task: (isCurrent: () => boolean, ...args: Args) => void | Promise<void>,
): (...args: Args) => Promise<void>;

export function isMermaidSourceAllowed(source: string): boolean;
export function isSafeMermaidSvgMarkup(svg: string): boolean;
export function configureMermaid(theme: string): void;
export function renderMermaid(
  id: string,
  source: string,
): Promise<{ svg: string; bindFunctions?: (element: Element) => void }>;
