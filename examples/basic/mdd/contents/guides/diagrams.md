# Diagrams

MDD renders Mermaid diagrams from fenced `mermaid` code blocks. The original
source stays available with **View source**, and remains readable when
JavaScript is disabled or a diagram is invalid.

## Flowchart

```mermaid
flowchart LR
  author[Author writes Markdown] --> engine[MDD Engine compiles content]
  engine --> reader[MDD renders the page]
  reader --> reader
```

## Sequence diagram

```mermaid
sequenceDiagram
  participant Browser
  participant Reader
  participant LocalBundle as Local Mermaid bundle
  Browser->>Reader: Open a page with a diagram
  Reader->>LocalBundle: Load when needed
  LocalBundle-->>Reader: Rendered SVG
  Reader-->>Browser: Diagram and source toggle
```

## Entity relationship diagram

```mermaid
erDiagram
  PROJECT ||--o{ PAGE : contains
  PAGE ||--o{ DIAGRAM : presents
  PROJECT {
    string title
  }
  PAGE {
    string route
    string markdown
  }
  DIAGRAM {
    string source
  }
```

Diagrams use the bundled renderer with Mermaid's strict security level and no
HTML labels. Configuration directives, click links, and external references
stay in source view. The generated SVG is checked before it enters the page.
Source is documentation input and is never evaluated as JavaScript.
