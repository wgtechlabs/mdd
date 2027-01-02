import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const reader = readFileSync(
  new URL("../assets/reader.js", import.meta.url),
  "utf8",
);

const folderKey = (site: string, route: string) =>
  JSON.stringify([site, route]);

class Disclosure extends EventTarget {
  readonly dataset: { mddNavKey: string };
  #open = true;

  constructor(
    key: string,
    private pending: Set<Disclosure>,
  ) {
    super();
    this.dataset = { mddNavKey: key };
    // Native details queue an initial toggle when parsed with `open`.
    pending.add(this);
  }

  get open(): boolean {
    return this.#open;
  }

  set open(value: boolean) {
    if (this.#open === value) return;
    this.#open = value;
    this.pending.add(this);
  }
}

class Element extends EventTarget {
  className = "";
  textContent = "";
  type = "";
  disabled = false;
  tabIndex = 0;
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: Element[] = [];
  listeners = new Map<string, (() => void)[]>();
  classList: string[] = [];

  constructor(
    readonly tagName: string,
    text = "",
  ) {
    super();
    this.textContent = text;
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }

  prepend(child: Element) {
    this.children.unshift(child);
  }

  append(child: Element) {
    this.children.push(child);
  }

  appendText(text: string) {
    this.children.push(new Element("#text", text));
  }

  replaceChildren(fragment: Element) {
    this.children = fragment.children;
    this.textContent = "";
  }

  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  querySelector(selector: string) {
    return selector === "code"
      ? (this.children.find((child) => child.tagName === "code") ?? null)
      : null;
  }
}

function textContent(element: Element): string {
  return element.textContent || element.children.map(textContent).join("");
}

function codeBlock(source: string, language?: string) {
  const code = new Element("code", source);
  if (language) code.classList = [`language-${language}`];
  const pre = new Element("pre");
  pre.querySelector = (selector: string) => (selector === "code" ? code : null);
  return { code, pre };
}

function highlight(...blocks: Element[]) {
  runInNewContext(reader, {
    document: {
      documentElement: { dataset: {} },
      querySelector: () => null,
      querySelectorAll: (selector: string) =>
        selector === ".mdd-article pre" ? blocks : [],
      createDocumentFragment: () => new Element("#fragment"),
      createTextNode: (text: string) => new Element("#text", text),
      createElement: (tag: string) => new Element(tag),
    },
    window: { matchMedia: () => ({ matches: false }) },
    localStorage: { getItem: () => null, setItem: () => {} },
  });
}

function loadReader(
  keys: string[],
  stored = new Map<string, string>(),
  storageUnavailable = false,
) {
  const pending = new Set<Disclosure>();
  const desktop = keys.map((key) => new Disclosure(key, pending));
  const mobile = keys.map((key) => new Disclosure(key, pending));
  runInNewContext(reader, {
    document: {
      documentElement: { dataset: {} },
      querySelector: () => null,
      querySelectorAll: (selector: string) =>
        selector === ".mdd-nav-section[data-mdd-nav-key]"
          ? [...desktop, ...mobile]
          : [],
    },
    window: { matchMedia: () => ({ matches: false }) },
    localStorage: {
      getItem(key: string) {
        if (storageUnavailable) throw new Error("Storage is disabled");
        return stored.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        if (storageUnavailable) throw new Error("Storage is disabled");
        stored.set(key, value);
      },
    },
  });
  const flush = () => {
    let events = 0;
    while (pending.size) {
      if (++events > 100) throw new Error("Disclosure synchronization loop");
      const section = pending.values().next().value;
      if (!section) break;
      pending.delete(section);
      section.dispatchEvent(new Event("toggle"));
    }
  };
  return { desktop, mobile, flush };
}

test("folded sections survive page loads and both navigation copies stay in sync", () => {
  const keys = [
    folderKey("/docs/", "/get-started/"),
    folderKey("/docs/", "/guides/"),
  ];
  const stored = new Map<string, string>();
  const first = loadReader(keys, stored);
  first.flush();
  const guides = first.desktop[1];
  if (!guides) throw new Error("Missing Guides folder");
  guides.open = false;
  first.flush();
  expect(first.mobile[1]?.open).toBe(false);
  expect(first.desktop[0]?.open).toBe(true);

  const nextPage = loadReader(keys, stored);
  expect(nextPage.desktop[1]?.open).toBe(false);
  // Queued parser/restore events must not reopen the other copy.
  nextPage.flush();
  expect(nextPage.mobile[1]?.open).toBe(false);
  expect(nextPage.desktop[0]?.open).toBe(true);
  const mobileGuides = nextPage.mobile[1];
  if (!mobileGuides) throw new Error("Missing mobile Guides folder");
  mobileGuides.open = true;
  nextPage.flush();
  expect(nextPage.desktop[1]?.open).toBe(true);
  expect(loadReader(keys, stored).desktop[1]?.open).toBe(true);
});

test("folder preferences are isolated by site and nested path, and unknown values default open", () => {
  const stored = new Map([
    [`mdd-nav:v1:${folderKey("/docs/", "/guides/")}`, "closed"],
    [`mdd-nav:v1:${folderKey("/docs/", "/guides/advanced/")}`, "closed"],
    [`mdd-nav:v1:${folderKey("/other/", "/guides/")}`, "invalid"],
  ]);
  const menus = loadReader(
    [
      folderKey("/docs/", "/guides/"),
      folderKey("/docs/", "/guides/advanced/"),
      folderKey("/other/", "/guides/"),
      folderKey("/docs/", "/new/"),
      folderKey("/docs/guides/", "/advanced/"),
    ],
    stored,
  );
  menus.flush();
  expect(menus.desktop.map((section) => section.open)).toEqual([
    false,
    false,
    true,
    true,
    true,
  ]);
  const parent = menus.mobile[0];
  if (!parent) throw new Error("Missing parent group");
  parent.open = true;
  menus.flush();
  expect(menus.desktop[0]?.open).toBe(true);
  expect(menus.desktop[1]?.open).toBe(false);
});

test("native toggles keep working and coalesce correctly when storage is unavailable", () => {
  const menus = loadReader([folderKey("/docs/", "/guides/")], new Map(), true);
  const desktop = menus.desktop[0];
  const mobile = menus.mobile[0];
  if (!desktop || !mobile) throw new Error("Missing menus");
  desktop.open = false;
  menus.flush();
  expect(mobile.open).toBe(false);
  mobile.open = true;
  mobile.open = false;
  mobile.open = true;
  menus.flush();
  expect(desktop.open).toBe(true);
});

test("highlights supported code without changing text content and leaves unknown languages alone", () => {
  const { code, pre } = codeBlock('const greeting = "const"; // note', "js");
  const unknown = codeBlock("plain <text>", "rust");
  highlight(pre, unknown.pre);
  expect(code.dataset.highlighted).toBe("true");
  expect(code.children.map((child) => child.className)).toContain(
    "mdd-token-keyword",
  );
  expect(code.children.map((child) => child.className)).toContain(
    "mdd-token-string",
  );
  expect(code.children.map((child) => child.className)).toContain(
    "mdd-token-comment",
  );
  expect(
    pre.children.find((child) => child.className === "mdd-code-language")
      ?.textContent,
  ).toBe("JavaScript");
  expect(textContent(code)).toBe('const greeting = "const"; // note');
  expect(unknown.code.children).toEqual([]);
});

test("recognizes case-insensitive Mermaid language prefixes but not longer labels", () => {
  const upper = codeBlock("flowchart LR\n  A-->B", "mermaid");
  upper.code.classList = ["Language-MERMAID"];
  const longer = codeBlock("plain source", "mermaid-extra");
  highlight(upper.pre, longer.pre);
  expect(
    upper.pre.children.find((child) => child.className === "mdd-code-language")
      ?.textContent,
  ).toBe("mermaid");
  expect(
    longer.pre.children.find((child) => child.className === "mdd-code-language")
      ?.textContent,
  ).toBe("mermaid-extra");
});
