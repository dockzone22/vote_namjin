import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");

test("only explicitly featured career entries are highlighted without changing their order or escaping", () => {
  const tabs = { innerHTML: "", querySelectorAll: () => [] };
  const panels = { innerHTML: "" };
  const elements = { "journey-tabs": tabs, "journey-panels": panels };
  const context = vm.createContext({
    window: {
      SITE_DATA: {
        journey: [{
          id: "test",
          label: "Test",
          items: [
            { period: "A", title: "First" },
            { period: "B", title: "Second <role>", featured: true },
            { period: "C", title: "Third", featured: false },
            { period: "D", title: "Fourth", featured: "true" }
          ]
        }]
      }
    },
    document: {
      body: { classList: { contains: () => false } },
      getElementById: id => elements[id] || null,
      querySelector: () => null,
      addEventListener: () => {}
    },
    location: { href: "http://localhost/index.html", pathname: "/index.html" },
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    URL,
    URLSearchParams
  });

  vm.runInContext(appSource, context);

  const entries = [...panels.innerHTML.matchAll(/<article class="([^"]+)">([\s\S]*?)<\/article>/g)];
  assert.equal(entries.length, 4);
  assert.deepEqual(entries.map(entry => entry[1]), [
    "journey-item",
    "journey-item journey-item--featured",
    "journey-item",
    "journey-item"
  ]);
  assert.deepEqual(entries.map(entry => entry[2].match(/<h4 class="journey-title">(.*?)<\/h4>/)[1]), [
    "First", "Second &lt;role&gt;", "Third", "Fourth"
  ]);
});
