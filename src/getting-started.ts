import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { isBasePath } from "./manifest.js";

export interface GettingStartedOptions {
  host?: string;
  port?: number;
  basePath?: string;
}

/** Serve a small, real setup guide while a deployment has no valid docs yet. */
export async function serveGettingStarted(
  options: GettingStartedOptions = {},
): Promise<Server> {
  const basePath = options.basePath ?? "/";
  if (!isBasePath(basePath)) throw new Error("Invalid MDD_BASE_PATH.");
  const wordmark = await readFile(
    new URL("../assets/mdd-wordmark-blurple.svg", import.meta.url),
  );
  const html = gettingStartedHtml(basePath);
  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" });
      response.end("Method Not Allowed\n");
      return;
    }
    if (pathname === `${basePath}_mdd/mdd-wordmark.svg`) {
      response.writeHead(200, {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      });
      response.end(request.method === "HEAD" ? undefined : wordmark);
      return;
    }
    if (pathname === "/healthz") {
      response.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end(request.method === "HEAD" ? undefined : "ok\n");
      return;
    }
    if (pathname === basePath || pathname === `${basePath}index.html`) {
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      });
      response.end(request.method === "HEAD" ? undefined : html);
      return;
    }
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end(request.method === "HEAD" ? undefined : "Not Found\n");
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 3000, options.host ?? "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  return server;
}

export function gettingStartedHtml(basePath = "/"): string {
  const safeBase = basePath.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  const brand = `<img class="wordmark" src="${safeBase}_mdd/mdd-wordmark.svg" alt="MDD">`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Getting started · MDD</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--surface:#f6f6f9;--text:#242534;--muted:#5c5e73;--accent:#4752c4;--soft:#eceefd;--border:#dddde8;font:16px/1.65 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif} @media(prefers-color-scheme:dark){:root{--bg:#1b1c25;--surface:#262734;--text:#eeeff8;--muted:#b4b7cb;--accent:#adb5ff;--soft:#343854;--border:#3b3e52}}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text)}a{color:var(--accent);text-underline-offset:.18em}.wrap{max-width:960px;margin:auto;padding:32px 28px 56px}.brand{display:inline-flex;align-items:center;gap:10px;color:var(--text);text-decoration:none;font-size:1.2rem;font-weight:760;letter-spacing:-.035em}.wordmark{display:block;width:60px;height:26px;object-fit:contain}.eyebrow{margin:58px 0 10px;color:var(--accent);font-size:.8rem;font-weight:750;letter-spacing:.12em;text-transform:uppercase}h1{max-width:680px;margin:0;font-size:clamp(2.4rem,7vw,4.7rem);letter-spacing:-.06em;line-height:1.04} .lead{max-width:690px;margin:22px 0 32px;color:var(--muted);font-size:1.16rem}.notice{padding:20px 22px;background:var(--soft);border:1px solid var(--border);border-left:4px solid var(--accent);border-radius:14px}.notice strong{display:block;margin-bottom:4px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:22px}.card{padding:22px;background:var(--surface);border:1px solid var(--border);border-radius:16px}.card h2{margin:0 0 12px;font-size:1.16rem;letter-spacing:-.025em}.card p{margin:8px 0;color:var(--muted)}pre{overflow:auto;margin:14px 0 0;padding:16px;border:1px solid var(--border);border-radius:11px;background:var(--bg);color:var(--text);font: .88rem/1.65 ui-monospace,SFMono-Regular,Consolas,monospace;tab-size:2}.steps{padding-left:1.3rem;margin:10px 0 0}.steps li{padding:4px 0}.actions{display:flex;flex-wrap:wrap;align-items:center;gap:16px;margin-top:24px}.button{display:inline-block;padding:11px 16px;border-radius:10px;background:var(--accent);color:#fff;text-decoration:none;font-weight:700}.footer{margin-top:42px;padding-top:18px;border-top:1px solid var(--border);color:var(--muted);font-size:.9rem}.copy{border:1px solid var(--border);border-radius:8px;padding:6px 10px;background:var(--bg);color:var(--text);font:inherit;cursor:pointer}.sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:650px){.wrap{padding:22px 18px 40px}.eyebrow{margin-top:44px}.grid{grid-template-columns:1fr;gap:12px}.card{padding:18px}.lead{font-size:1.05rem}}
</style></head><body><main class="wrap"><a class="brand" href="${safeBase}" aria-label="MDD home">${brand}</a>
<p class="eyebrow">Your deployment is ready</p><h1>Let’s get your docs online.</h1><p class="lead">MDD is running, but this repository doesn’t have a documentation home yet. Add a small MDD folder to your repository and redeploy to replace this guide with your docs.</p>
<section class="notice" aria-label="What is missing"><strong>We couldn’t find a documentation index.</strong>MDD looks for <code>mdd/contents/index.md</code> or <code>docs/contents/index.md</code>. Once one is present and valid, your documentation site will appear on the next normal deployment.</section>
<div class="grid"><section class="card"><h2>1. Add this structure</h2><p>Create these two files at the root of your docs repository:</p><pre aria-label="Supported folder structure">mdd/
└── contents/
    └── index.md</pre></section><section class="card"><h2>2. Write your first page</h2><p>Start with a heading and a short welcome. Add more Markdown pages whenever you’re ready.</p><pre id="example"># Welcome

This is the documentation for my project.

## Getting started

Add your first guide here.</pre><div class="actions"><button class="copy" type="button" id="copy">Copy example</button><span class="sr" id="copy-status" role="status" aria-live="polite"></span></div></section></div>
<section class="card" style="margin-top:18px"><h2>3. Commit and redeploy</h2><ol class="steps"><li>Commit <code>mdd/contents/index.md</code> to the connected repository.</li><li>Use your deployment’s normal redeploy or reload path.</li><li>Visit this URL again; MDD will serve the documentation index and the rest of your pages.</li></ol></section>
<div class="actions"><a class="button" href="https://github.com/wgtechlabs/mdd/blob/main/README.md#write-documentation">Read the MDD setup guide</a><a href="https://github.com/wgtechlabs/mdd/issues">Get help</a></div><footer class="footer">Made with MDD · <a href="https://github.com/wgtechlabs/mdd">Open source documentation reader</a></footer></main><script>document.getElementById('copy').addEventListener('click',async()=>{const text=document.getElementById('example').textContent;try{await navigator.clipboard.writeText(text);document.getElementById('copy-status').textContent='Example copied.'}catch{document.getElementById('copy-status').textContent='Select and copy the example above.'}})</script></body></html>`;
}
