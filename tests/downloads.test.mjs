import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const dataSource = await readFile(new URL("../data.js", import.meta.url), "utf8");
const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");

function renderDownloads(changeData = () => {}) {
  const list = { innerHTML: "" };
  const elements = { "download-list": list };
  const context = vm.createContext({
    window: {},
    document: {
      body: { classList: { contains: () => false } },
      getElementById: id => elements[id] || null,
      querySelector: () => null,
      addEventListener: () => {}
    },
    location: { href: "http://localhost:8787/index.html", pathname: "/index.html" },
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    URL,
    URLSearchParams
  });
  vm.runInContext(dataSource, context);
  changeData(context.window.SITE_DATA);
  vm.runInContext(appSource, context);
  return { list, data: context.window.SITE_DATA };
}

test("statement download remains available", async () => {
  const { list, data } = renderDownloads();
  const statement = data.downloads.find(item => item.id === "statement");
  assert.equal(statement.size, "");
  const url = new URL(statement.url, "http://localhost:8787/index.html").href;
  const rows = [...list.innerHTML.matchAll(/<article class="download-row">([\s\S]*?)<\/article>/g)];
  assert.equal(rows.length, 2);
  assert.doesNotMatch(list.innerHTML, /대학발전계획서|발전계획서/);
  for (const row of rows) {
    assert.match(row[1], /^\s*<div class="file-info">/);
    assert.doesNotMatch(row[1], /file-icon/);
  }
  assert.match(rows[1][1], /<p>PDF<\/p>/);
  assert.doesNotMatch(rows[1][1], /준비 중| · /);
  assert.ok(rows[1][1].includes(`href="${url}" download`));
  const pdf = await readFile(new URL(`..${new URL(url).pathname}`, import.meta.url));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});

test("changing the statement URL updates the download", () => {
  const { list } = renderDownloads(data => {
    data.downloads.find(item => item.id === "statement").url = "./president_assets/updated.pdf";
  });
  assert.ok(list.innerHTML.includes('href="http://localhost:8787/president_assets/updated.pdf" download'));
});

test("the configured pledge PDF download points to the existing renamed file", async () => {
  const { list, data } = renderDownloads();
  const pledge = data.downloads[0];
  assert.equal(pledge.id, "pledge-book");
  assert.ok(list.innerHTML.includes(`href="${new URL(pledge.url, "http://localhost:8787/index.html").href}" download`));
  assert.ok((await stat(new URL(`../${pledge.url.slice(2)}`, import.meta.url))).isFile());
});
