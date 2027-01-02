# mdd specification

Status: local renderer/reader/exporter/server implementation with published `@wgtechlabs/mdd-engine@1.1.0` adoption on October 10, 2026. MDD is a server application with no standalone CLI. The separate `wgtechlabs/mdd` repository exists. The user delegated frontend choices: static HTML/CSS, a clean editorial reader, and direct implementation. See VERIFICATION.md for current evidence and remaining visual/hosting gates. This document specifies intended behavior; it does not establish MDD publication or a working Railway deployment.

## Purpose and boundary

mdd is the documentation renderer and server, with a reader frontend, static export API, and planned Railway template. The Node server starts the HTTP server directly. An image built with `MDD_REPO_URL` bakes that public content repository; a local run still builds a mounted project. MDD consumes the independently versioned mdd-engine package and is the single build entry point for the Docs Build Flow Action. The [delivery contract](ARCHITECTURE.md#delivery-contract) separates the published engine package, MDD's Railway application, and the user's content repository. The engine is installed as a dependency; MDD is deployed as an application, with no MDD npm publication step or standalone CLI.

MDD Standard is the database-backed Node server profile; MDD Light is the static, database-free profile published to GitHub Pages with the Docs Build Flow Action. Standard enables built-in server-side plugins through a generic, namespaced Plugin Storage API. The first plugin is page feedback. MDD has no dashboard, owner accounts, or external plugin loader. A usable `DATABASE_URL` enables plugins; missing or unavailable database storage leaves documentation serving available and disables database-dependent features. GitHub Pages remains Light; Railway without a usable database also behaves as Light. The plugin storage API and feedback feature are implemented in the Node server. Image-build fetch of one public GitHub content repository is implemented. The Railway template remains planned.

The [responsibility contract](ARCHITECTURE.md) defines the boundary between MDD Engine, MDD, and themes. The engine renders semantic article HTML; MDD composes the reader and owns shared interactions; themes style that markup. Keep content parsing and validation in the engine, including any future authoring syntax needed by reader features.

## Runtime and release contract

Use TypeScript and Bun for dependencies/scripts/tests/builds. The shipped server supports Node.js 22, 24, and 26, matching mdd-engine. The default development and Railway runtime is always the latest Node.js LTS, currently Node 24 as verified on October 3, 2026; Node 26 compatibility does not make it the default.

Use `.node-version` and `.nvmrc` for the LTS default, package engines for the supported range, and Build Flow `ci-matrix-versions: '["22","24","26"]'` for compatibility. Follow the same minimum-version verification and Bun lockfile policy as mdd-engine. Pin resolved versions for reproducibility and update the default deliberately when the latest LTS changes. Build browser assets for browsers and server code for Node. The production image uses Node LTS and does not need Bun at runtime.

mdd-engine is a normal package dependency, not a Git submodule, sibling filesystem import, or copied parser. Pin a tested engine version for each released mdd build. Use Clean Workflow and Build Flow for the MDD application. Only mdd-engine is published to npm and GitHub Packages. Keep MDD registry publication disabled and `package.json` private; its local `@wgtechlabs/mdd` identifier does not imply registry distribution. MDD is MIT licensed; its server and frontend are intended for a Railway template with one public content repository per deployment. The MDD container publishes the Node renderer/server using Build Flow's default artifact settings, independently of npm. No MDD token, Trusted Publisher, or first-package bootstrap is needed. The container artifact does not establish a live deployment or authorize changing repository visibility.

## Server and static export

When the image is built with `MDD_REPO_URL`, the content stage fetches that public GitHub repository, compiles the site, and the Node server serves the baked output. Without that build argument, the server builds the mounted documentation project at startup and then starts the HTTP server. Local static export uses the `build()` API with explicit project, output, and base-path options. Builds must reject unsafe or overlapping destinations and preserve existing output when authoring errors occur. Developer tasks use the repository's Bun scripts; MDD does not expose a standalone CLI.

## Frontend and theme contract

The site provides a readable article layout, folder-derived sidebar, mobile navigation, page headings/anchors, code blocks with language labels, alerts, table of contents, search, configurable header links and CTA, shared footer links, previous/next page links, and a real 404 page. Reading and navigation work without JavaScript; enhance interactions progressively. Header links and CTA are MDD reader settings in optional `mdd/reader.json`, separate from the engine-owned `mdd/config.json`; allow up to two ordinary links and one CTA, validate absolute HTTPS URLs, escape labels/URLs, and show configured links on article and 404 pages.

MDD places previous/next navigation after each article, above the feedback section and footer. In Standard, the built-in feedback plugin shows **Was this page helpful?** with **Yes** and **No** responses on documentation pages. After submission, the page shows the percentage of responses marked helpful; it does not claim unique people. The database stores only the canonical page route, vote, and database timestamp. No IP address, user-agent, account, or other personal identifier is stored. Public routes accept a vote and return an aggregate percentage only; raw plugin records remain inaccessible to readers. The browser can suppress repeat voting in local storage, but that is not an identity check. The server applies a short-lived per-client request limit; Railway deployments must set `MDD_TRUST_PROXY=true` to use Railway's trusted `X-Real-IP` header. In Light or when the database is unavailable, the feedback section stays hidden and docs continue to work. There is no dashboard, owner login, or authenticated Analytics API in this release. An internal Plugin Storage API provides generic namespaced CRUD to trusted server-side plugins, not raw SQL or network access. A future MDD Analytics deployment and authenticated API are separate work. The footer groups **View Markdown** and **llms.txt for agents** on one line, wrapping together when space is limited. View Markdown opens the exported page Markdown; llms.txt opens the site-wide index. The 404 page has no article actions. The header contains an accessible sun/moon theme control; the project credit lives in the main page footer. MDD provides a desktop sidebar toggle that remembers the reader's choice when browser storage is available; mobile retains its native Browse documentation disclosure. Folder groups use native disclosures on both layouts, open by default, with folder landing-page links preserved. MDD remembers each group's expanded/collapsed state across page navigation and reloads using its encoded folder path and public site prefix. Desktop and mobile copies stay synchronized; a saved collapse is honored even when the current page is inside that group. If storage is unavailable, in-page synchronization and native controls still work, but preferences do not survive a new page load. MDD renders **Edit this markdown** when an HTTPS source editor prefix is supplied through the server environment variable `MDD_EDIT_BASE_URL` or build API option `editBaseUrl`. Append the engine's project-relative `Page.source`, encoding literal filename segments; do not derive source files from public routes. The prefix includes the content repository, editable branch, and any project subdirectory. Reject credentials, query/fragment, and unsafe paths before output replacement. Omit the link without configuration and on the 404 page. This is MDD reader configuration, not new Markdown syntax or an engine schema extension; themes style `.mdd-edit-page` while shared rendering owns the link.

Start with static HTML templates, CSS, and small browser scripts unless implementation evidence justifies a frontend framework. Use the user's Impeccable and Make Interfaces Feel Better workflow to establish the visual design, then validate keyboard/mobile behavior with screenshots.

### Alerts, search, and shared footer

Consume the published engine's semantic HTML for root-level GitHub-style `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, and `CAUTION` alerts. The engine validates syntax, supplies the static visible labels and `.mdd-alert`/type hooks, and preserves the `> [!TYPE]` marker in exported Markdown. MDD does not reparse author source or inject live regions. D Theme styles the existing labels with decorative icons and colors. Removed `:::note`, `:::tip`, and `:::warning` blocks fail with the engine's actionable `REMOVED_COMPONENT` diagnostic; preserve the prior output and direct authors to migrate the complete body and optional custom title. `:::details` is unchanged.

Use the engine's index builder after successful compilation and its browser-safe query API at runtime. MDD owns the header search control, Ctrl/Cmd+K shortcut, native dialog, input and result DOM, Escape, close-button, and outside-click dismissal, and loading, empty, failure, and retry states. Load the static index when search is opened; do not require a remote service, a query endpoint, or a second search algorithm. Request section mode with bounded typo fallback. Present independent page/heading labels, breadcrumbs, and optional body-match excerpts as text, using engine-provided match ranges for highlights. Keep input focus during arrow-key selection, use Enter for the selected link, and preserve native editing keys; use the engine's validated page/heading URLs under the configured base path. Search requires JavaScript but must not gate ordinary reading or navigation. Themes control appearance without changing index/query semantics.

The optional shared `mdd/footer.md` is engine-owned authoring input beside `config.json`, including when the documentation directory is customized. It contains one `:::socials` container with a flat unordered list of plain-text labeled HTTPS links. Preserve engine validation of content, URLs, and paths. Missing or empty files produce no social links. MDD renders `site.footer.socials` in `.mdd-socials` and groups it with `.mdd-credit` in `.mdd-footer-bottom`, below the agent resource links. Known social icons are decorative and links retain accessible labels; unfamiliar destinations retain readable text. Do not add footer content to routes, navigation, Markdown article exports, or search results.

Develop, test, and ship **D Theme** in this MDD repository under `themes/d/`, with stable ID `d`. Its numeric version is independent of the MDD release. `themes/d/theme.json` declares name `D Theme`, release `D26`, and current version `0.3.0`; the initial development version was `0.1.0`. Maintain its change history alongside the stylesheet. Minor and patch updates retain the release name; the planned 1.0.0 major release introduces D27. Release names are deliberate version names, not separate annual themes or automatic calendar changes. Preserve released historical snapshots and their identities under `themes/archive/`.

Custom themes are visual overlays selected through the engine and keep their CSS and assets in their theme directories. MDD validates and displays the bundled D Theme identity alongside the installed mdd version in every reader footer; custom styling does not add another footer identity. Keep shared markup and control behavior in MDD and visual choices in the theme. No separate theme repository/package or engine styling dependency is required.

Ship D Theme as the default base and preserve its public stylesheet URL `_mdd/reader.css`. Configuration selects a local custom overlay: `theme: custom` resolves `themes/custom/theme.css` and optional `theme.js` through the unchanged engine contract, then loads over D Theme. Do not reinterpret `config.theme: d` as a bundled selector. CSS custom properties and documented selectors cover colors, typography, spacing, and component appearance. Theme-relative assets must be copied and base-path-safe. Theme JavaScript runs only in the browser and is explicitly selected by the repository owner; never execute it as part of content compilation. Third-party plugin discovery/loading and full layout replacement are deferred; the initial server-side Plugin API is for built-in MDD plugins.

## Static output and agent access

Export an independent HTML file for every route, all required assets, a 404 page, and normalized Markdown under a reserved `markdown/` directory that mirrors logical page paths. Export a docs index at `llms.txt` inside the docs deployment prefix, using links to the Markdown files. A live MCP server is not required for static compatibility.

Export `_mdd/search-index.json` from the compiled site's engine index, `_mdd/search.js` from the published browser query module, and `_mdd/search-ui.js` for MDD's search interaction. Include these files in the output inventory and serve their proper JSON/JavaScript content types. Search URLs must work under `/`, `/docs/`, and `/repository/docs/`, like other reader assets.

Reserve generated paths before writing output and reject content collisions. Serve a small `mdd-build.json` manifest containing docs commit (when known), mdd version, engine version, and effective base path. It must contain no environment dump, credentials, local absolute paths, or unrelated repository files. During local builds, record Git commit when available and dirty state as null (unknown). Do not invoke Git status: local Git filters can execute commands. A commit identifier alone is not proof of a clean release.

One build receives the complete effective prefix: `/`, `/docs/`, or `/repository/docs/`. All page links, theme assets, images, headings, Markdown URLs, and index entries must respect it. The deployment layer computes the host-specific prefix; the renderer does not guess a repository name.

MDD Light delivers this static output to GitHub Pages without a Node process or database. The free Docs Build Flow Action builds under `/docs/` and can preserve a separate landing page at the site root. [GitHub Pages hosting model](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

## MDD Standard: Railway deployment contract

MDD Standard is the database-backed profile and Railway/Postgres is the recommended deployment. The Railway service source is the mdd application repository; the user's repository is a separate content input. The Railway template itself is outside this feature branch. MDD Light remains static and database-free.

| Variable | Contract |
|---|---|
| `MDD_REPO_URL` | Required public HTTPS source repository URL |
| `MDD_REPO_REF` | Optional initial branch/tag; otherwise the repository's default branch |
| `MDD_SOURCE_SHA` | Exact external docs commit; supplied by the update action |
| `MDD_SOURCE_DIR` | Optional MDD folder, relative to the source checkout; otherwise `mdd/`, then `docs/` (see [content folder](#content-folder)) |
| `MDD_BASE_PATH` | Public documentation prefix, default `/`; consumed by the build and recorded in the manifest |
| `PORT` | Railway-provided port for the Node server |

The first supported repository host is GitHub, matching the initial action workflow. Generic Git hosting can follow without changing the engine. Validate URLs and use argument-safe Git operations; do not execute source repository install hooks or build scripts. The build only consumes documentation, configuration, and theme assets.

During the image build, fetch the selected commit, verify the resolved SHA, run mdd, and include the finished site in the final image. A requested SHA that cannot be fetched must fail, never fall back to branch HEAD. For initial URL-only setup, resolve the branch once during that build and record its actual SHA in `mdd-build.json` `source.commit`.

A prebuilt image has no baked site, because Railway pulls the image and does not pass build arguments. When the server starts without a baked site and `MDD_REPO_URL` is set, it downloads the GitHub tarball of `MDD_SOURCE_SHA`, else `MDD_REPO_REF`, else the default branch. The download uses HTTPS from `codeload.github.com` and does not need Git. The archive's recorded commit must match a requested SHA, or startup fails; it never falls back to a branch. Startup extracts only regular files and folders, rejects unsafe paths, and enforces size and file-count limits. It then builds the site and starts listening, so `/healthz` is ready only after the build. The download happens once per start. A baked site takes precedence, and the server never fetches content again while it runs.

The content stage declares `MDD_REPO_URL`, `MDD_REPO_REF`, `MDD_SOURCE_SHA`, `MDD_SOURCE_DIR`, `MDD_BASE_PATH`, and `MDD_EDIT_BASE_URL` as Docker `ARG`s. `MDD_SOURCE_SHA` and `RAILWAY_DEPLOYMENT_ID` are declared immediately before the fetch, so a changed commit or a new deployment rebuilds that layer and leaves dependency layers cached. Git is not installed in the final image. This is the image-build contract, not a tested Railway template, and the image does not use Railway Config as Code. [Docker build variables](https://docs.railway.com/builds/dockerfiles)

Pass `MDD_BASE_PATH` into the engine/frontend build and configure serving consistently; `/healthz` remains a server readiness route at the root. The server serves immutable docs output and MDD-owned API handlers. `DATABASE_URL` configures optional PostgreSQL storage. On startup, MDD initializes the generic plugin-record table and enables built-in plugins when the database is usable; otherwise it starts with Light behavior. If database operations later fail, feedback endpoints return an unavailable response while docs remain available. One service hosts one docs site.

### Content folder

`mdd/` is the standard MDD folder. A folder is an MDD folder when it is a real directory with `contents/index.md`, or with the `index.md` of `paths.contents` from its optional `config.json`. If `MDD_SOURCE_DIR` (fetched content) or `MDD_DOCS_DIR` (mounted project) is set, use that folder and fail if it is not an MDD folder. If it is unset, use `mdd/`; if `mdd/` is not an MDD folder, use `docs/`. If neither is an MDD folder, fail with an error that names both folders, the missing file, and the expected structure. Never serve an empty site.

## Readiness, updates, and failure behavior

Bind to `0.0.0.0` and `PORT`. `/healthz` is a readiness endpoint and succeeds only when the expected site and manifest exist. Restrict serving to the output root and return genuine not-found responses for missing pages.

A new build is promoted only after readiness succeeds. Build failures must leave the previous healthy site available. Railway healthchecks control deployment activation; they are not ongoing monitoring. [Railway healthchecks](https://docs.railway.com/deployments/healthchecks)

Content updates must preserve the currently deployed mdd application revision and change the external docs SHA. Application upgrades are a separate deliberate operation. Restarts serve the same snapshot; rollbacks restore a prior built snapshot subject to provider retention. The separate `mdd-build-flow-action` repository will own the update trigger.

## Acceptance criteria

- The same content/theme fixture works in static export and Railway without divergent rendering rules.
- Standard starts built-in database-dependent plugins only when `DATABASE_URL` is usable; Light and database outages keep core docs available.
- Plugin storage is generic and namespaced by plugin ID. Plugins get scoped read/write methods and bounded queries; browser requests never receive database credentials or direct storage access.
- The feedback plugin validates page routes against the built-site inventory and accepts only Yes/No votes. It stores no client identifiers and exposes no raw records.
- The public feedback summary returns only the helpful-response percentage. The vote handler applies same-origin, content-type, body-size, and per-client rate limits.
- No authenticated raw-data API, owner account, dashboard, or MDD Analytics service ships with feedback.
- The server container can build a mounted fixture and serve it under real Node 22, 24, and 26, without Bun installed. The default final server image uses the latest LTS; verify the declared minimum Node version before publication.
- A generic static server proves deep links, 404 behavior, assets, Markdown output, and all required prefixes.
- Default/custom themes pass keyboard, mobile, contrast, and focus checks with screenshot evidence.
- A template deployment works from a public repository URL and its default `mdd/` folder.
- A changed docs SHA appears in the built site and manifest despite caching.
- Invalid source or content prevents publication, and restart/rollback behavior preserves the intended snapshot.
- No content fetch after startup, theme script execution, or mutation endpoint exists in the serving process.

Private repositories, multiple sites, theme marketplaces, arbitrary layout plugins, AI chat, and external search services remain later work.
