# Mermaid diagrams

Add a `mermaid` language label to a fenced code block to render a diagram.
MDD keeps Mermaid's source in the page and in normalized Markdown exports.
The browser loads a bundled local renderer only on pages that contain diagrams.

## Flowchart

```mermaid
flowchart LR
  markdown[Markdown source] --> compile[MDD Engine]
  compile --> reader[MDD reader]
```

## Sequence diagram

```mermaid
sequenceDiagram
  participant Reader
  participant Bundle as Local Mermaid bundle
  Reader->>Bundle: Load on a diagram page
  Bundle-->>Reader: Rendered SVG
```

## Entity relationship diagram

```mermaid
erDiagram
  PROJECT ||--o{ PAGE : contains
  PROJECT {
    string title
  }
  PAGE {
    string route
  }
```

Readers can use **View source** to inspect the original code. With JavaScript
disabled, or if Mermaid rejects the syntax, the source remains readable. MDD
uses Mermaid's strict security setting and disables HTML labels. Diagram text
is parsed as Mermaid syntax; it is not evaluated as JavaScript. Configuration
directives, Mermaid click links, and external resource references stay in the
source view. Rendered SVG is checked for scripts, event handlers, links, images,
and remote references before it is added to the page.
