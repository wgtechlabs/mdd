import { afterEach, describe, expect, test } from "bun:test";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { request, type Server } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "../src/build.js";
import {
  findPrebuiltSite,
  serverListenOptions,
  startContainer,
} from "../src/container-server.js";
import { ContentFolderError } from "../src/project-folder.js";

const roots: string[] = [];
const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        }),
    ),
  );
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function tempDir(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "mdd-container-"));
  roots.push(root);
  return root;
}

async function project(): Promise<string> {
  const root = await tempDir();
  await mkdir(path.join(root, "mdd/contents"), { recursive: true });
  await writeFile(path.join(root, "mdd/config.json"), "{}");
  await writeFile(path.join(root, "mdd/contents/index.md"), "# Welcome\n");
  return root;
}

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => resolve());
  });
  const address = probe.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected a free TCP port.");
  }
  await new Promise<void>((resolve, reject) => {
    probe.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

function get(
  port: number,
  pathname: string,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const call = request(
      { host: "127.0.0.1", port, path: pathname },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    call.on("error", reject);
    call.end();
  });
}

async function listen(
  env: NodeJS.ProcessEnv,
): Promise<{ server: Server; port: number }> {
  const port = await freePort();
  const previousDatabase = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const server = await startContainer({
      ...env,
      HOST: "127.0.0.1",
      PORT: String(port),
    });
    servers.push(server);
    return { server, port };
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
  }
}

describe("container startup", () => {
  test("binds the public interface and Railway port by default", () => {
    expect(serverListenOptions({})).toEqual({ host: "0.0.0.0", port: 3000 });
    expect(serverListenOptions({ HOST: "", PORT: "8080" })).toEqual({
      host: "0.0.0.0",
      port: 8080,
    });
    expect(() => serverListenOptions({ PORT: "0" })).toThrow(/PORT/);
  });

  test("serves a baked site without building the mount", async () => {
    const source = await project();
    const built = await build({
      projectDir: source,
      outDir: path.join(await tempDir(), "baked"),
    });
    if (!built.directory) throw new Error("Expected a baked site.");
    const empty = await tempDir();
    const { port } = await listen({
      MDD_PREBUILT_DIR: built.directory,
      MDD_PROJECT_DIR: empty,
      MDD_OUTPUT_DIR: path.join(empty, "should-not-build"),
    });
    expect((await get(port, "/healthz")).status).toBe(200);
    expect((await get(port, "/")).body).toContain("Welcome");
    expect(
      await readFile(
        path.join(empty, "should-not-build", "index.html"),
        "utf8",
      ).catch(() => null),
    ).toBeNull();
  });

  test("builds the mounted project when the image has no baked site", async () => {
    const source = await project();
    const parent = await tempDir();
    const emptySite = path.join(parent, "empty-site");
    await mkdir(emptySite);
    const { port } = await listen({
      MDD_PREBUILT_DIR: emptySite,
      MDD_PROJECT_DIR: source,
      MDD_OUTPUT_DIR: path.join(parent, "out"),
    });
    expect((await get(port, "/healthz")).status).toBe(200);
    expect((await get(port, "/")).body).toContain("Welcome");
  });

  test("builds a mounted docs/ folder when mdd/ is absent", async () => {
    const source = await tempDir();
    await mkdir(path.join(source, "docs/contents"), { recursive: true });
    await writeFile(path.join(source, "docs/contents/index.md"), "# Docs\n");
    const parent = await tempDir();
    const { port } = await listen({
      MDD_PREBUILT_DIR: path.join(parent, "missing-site"),
      MDD_PROJECT_DIR: source,
      MDD_OUTPUT_DIR: path.join(parent, "out"),
    });
    expect((await get(port, "/")).body).toContain("Docs");
  });

  test("serves the Getting Started frontend when the content source has no MDD folder and recovers after redeploy", async () => {
    const source = await tempDir();
    await mkdir(path.join(source, "docs"));
    const parent = await tempDir();
    const options = {
      MDD_PREBUILT_DIR: path.join(parent, "missing-site"),
      MDD_PROJECT_DIR: source,
      MDD_OUTPUT_DIR: path.join(parent, "out"),
      HOST: "127.0.0.1",
    };
    const { port: fallbackPort } = await listen(options);
    expect((await get(fallbackPort, "/healthz")).status).toBe(200);
    const guide = await get(fallbackPort, "/");
    expect(guide.status).toBe(200);
    expect(guide.body).toContain("Let’s get your docs online.");
    expect(guide.body).toContain("mdd/contents/index.md");
    expect(guide.body).toContain("docs/contents/index.md");
    expect(guide.body).toContain("# Welcome");
    expect(guide.body).toContain("/_mdd/mdd-wordmark.svg");
    expect(guide.body).toContain(
      "github.com/wgtechlabs/mdd/blob/main/README.md#write-documentation",
    );
    expect((await get(fallbackPort, "/_mdd/mdd-wordmark.svg")).status).toBe(
      200,
    );
    expect((await get(fallbackPort, "/missing")).status).toBe(404);

    await mkdir(path.join(source, "docs/contents"));
    await writeFile(
      path.join(source, "docs/contents/index.md"),
      "# Recovered\n",
    );
    const { port } = await listen(options);
    expect((await get(port, "/healthz")).status).toBe(200);
    expect((await get(port, "/")).body).toContain("Recovered");
  });

  test("keeps malformed content configuration unhealthy and distinguishable", async () => {
    const source = await tempDir();
    await mkdir(path.join(source, "mdd"));
    await writeFile(path.join(source, "mdd/config.json"), "not json");
    const parent = await tempDir();
    const error = await startContainer({
      MDD_PREBUILT_DIR: path.join(parent, "missing-site"),
      MDD_PROJECT_DIR: source,
      MDD_OUTPUT_DIR: path.join(parent, "out"),
      PORT: String(await freePort()),
      HOST: "127.0.0.1",
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ContentFolderError);
    expect((error as ContentFolderError).kind).toBe("invalid-configuration");
    expect((error as Error).message).toContain("invalid JSON");
  });

  test("identifies an invalid explicit source folder as configuration", async () => {
    const source = await tempDir();
    const parent = await tempDir();
    const failure = await startContainer({
      MDD_PREBUILT_DIR: path.join(parent, "missing-site"),
      MDD_PROJECT_DIR: source,
      MDD_DOCS_DIR: "content",
      MDD_OUTPUT_DIR: path.join(parent, "out"),
      PORT: String(await freePort()),
      HOST: "127.0.0.1",
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ContentFolderError);
    expect((failure as ContentFolderError).kind).toBe("invalid-configuration");
    expect((failure as Error).message).toContain("Configuration error");
    expect((failure as Error).message).toContain("MDD_DOCS_DIR");
    expect((failure as Error).message).not.toContain("First-deploy setup");
  });

  test("does not report malformed project configuration as a missing folder", async () => {
    for (const config of [
      "{invalid",
      JSON.stringify({ paths: { contents: 4 } }),
      JSON.stringify({ paths: { contents: "../../outside" } }),
    ]) {
      const source = await tempDir();
      await mkdir(path.join(source, "mdd"));
      await writeFile(path.join(source, "mdd/config.json"), config);
      const parent = await tempDir();
      const failure = await startContainer({
        MDD_PREBUILT_DIR: path.join(parent, "missing-site"),
        MDD_PROJECT_DIR: source,
        MDD_OUTPUT_DIR: path.join(parent, "out"),
        PORT: String(await freePort()),
        HOST: "127.0.0.1",
      }).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(ContentFolderError);
      expect((failure as ContentFolderError).kind).toBe(
        "invalid-configuration",
      );
      expect((failure as Error).message).toContain(
        "Invalid MDD project configuration",
      );
      expect((failure as Error).message).toContain("config.json");
      expect((failure as Error).message).not.toContain("First-deploy setup");
    }
  });

  test("does not misreport repository download failures as missing content", async () => {
    const parent = await tempDir();
    await expect(
      startContainer(
        {
          MDD_PREBUILT_DIR: path.join(parent, "missing-site"),
          MDD_OUTPUT_DIR: path.join(parent, "out"),
          MDD_REPO_URL: "https://github.com/owner/repo",
          PORT: String(await freePort()),
          HOST: "127.0.0.1",
        },
        {
          download: async () => {
            throw new Error("Content download failed with HTTP 502.");
          },
        },
      ),
    ).rejects.toThrow("Content download failed with HTTP 502.");
  });

  test("rejects an unsafe prebuilt manifest instead of using the mount", async () => {
    const parent = await tempDir();
    const site = path.join(parent, "site");
    const outside = path.join(parent, "outside.json");
    await mkdir(site);
    await writeFile(outside, "{}");
    await symlink(outside, path.join(site, "mdd-build.json"));
    await expect(findPrebuiltSite(site)).rejects.toThrow(/regular file/);
    await expect(
      findPrebuiltSite(path.join(parent, "missing")),
    ).resolves.toBeUndefined();
    const empty = path.join(parent, "empty");
    await mkdir(empty);
    await expect(findPrebuiltSite(empty)).resolves.toBeUndefined();
    const linked = path.join(parent, "linked");
    await symlink(site, linked);
    await expect(findPrebuiltSite(linked)).rejects.toThrow(/real directory/);
  });
});
