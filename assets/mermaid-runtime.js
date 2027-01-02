import mermaid from "mermaid";

let configuredTheme;

export function configureMermaid(theme) {
  if (configuredTheme === theme) return;
  configuredTheme = theme;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    htmlLabels: false,
    suppressErrorRendering: true,
    theme,
  });
}

export async function renderMermaid(id, source) {
  return mermaid.render(id, source);
}
