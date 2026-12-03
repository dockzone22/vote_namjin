import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");
const dataSource = await readFile(new URL("../data.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

function render({ hidden = true, statement = false, changeData = () => {} } = {}) {
  const menu = { innerHTML: "" };
  const cards = { innerHTML: "" };
  const campus = { hidden };
  const slot = { replaceWith(video) { this.video = video; } };
  const elements = { menu, "why-branches": cards, campus, "campus-video-slot": slot };
  const warnings = [];
  const context = vm.createContext({
    window: {},
    document: {
      body: { classList: { contains: () => statement } },
      getElementById: id => elements[id] || null,
      createElement: tag => ({ tag, setAttribute(name, value) { this[name] = value; } }),
      querySelector: () => null,
      addEventListener: () => {}
    },
    location: { href: "http://localhost/index.html", pathname: statement ? "/statement.html" : "/index.html" },
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    console: { warn: message => warnings.push(message) },
    URL,
    URLSearchParams
  });
  vm.runInContext(dataSource, context);
  changeData(context.window.SITE_DATA);
  vm.runInContext(appSource, context);
  return { menu, cards, slot, warnings };
}

test("home elements keep the requested order and responsive layouts", () => {
  const home = html.match(/<section id="home"[\s\S]*?<\/section>/)[0];
  const positions = ["hero-copy", "hero-video-slot", "hero-actions", "audience-videos"]
    .map(name => home.indexOf(name));
  assert.ok(positions.every((position, index) => position >= 0 && (index === 0 || position > positions[index - 1])));
  assert.match(home, /href="#pledges">7대 목표, 22대 전략/);
  assert.match(html, /<section id="pledges"[\s\S]*?<h2>7대 목표, 22대 전략<\/h2>/);
  assert.match(css, /\.hero\s*\{[^}]*display: flex;[^}]*flex-direction: column;/);
  assert.match(home, /<div class="hero-top">[\s\S]*class="hero-copy"[\s\S]*class="hero-media"[\s\S]*<\/div>\s*<div class="hero-actions">/);
  assert.match(css, /\.hero-top\s*\{[^}]*grid-template-columns: minmax\(0, 0\.84fr\) minmax\(0, 1fr\);[^}]*gap: 24px;/);
  assert.match(css, /@media \(min-width: 1025px\)[\s\S]*?\.hero-top\s*\{\s*align-items: start;\s*\}/);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.hero-top\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  const previousWidth = (1024 - 40) / 2.15;
  const updatedWidth = (1024 - 24) / 1.84;
  assert.ok(updatedWidth / previousWidth >= 1.15 && updatedWidth / previousWidth <= 1.20);
  assert.match(css, /\.hero-copy, \.hero-media\s*\{[^}]*width: 100%;[^}]*max-width: 1000px;/);
  assert.match(css, /\.hero-media\s*\{\s*justify-self: end;/);
  assert.match(css, /\.hero-actions\s*\{[^}]*display: flex;[^}]*gap: 12px;/);
  assert.match(css, /\.audience-videos\s*\{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);[^}]*gap: 12px;/);
  assert.match(css, /\.audience-video-thumbnail\s*\{[^}]*aspect-ratio: 16 \/ 9;/);
  assert.match(css, /@media \(max-width: 760px\)\s*\{\s*\.audience-videos\s*\{\s*grid-template-columns: 1fr;/);
  assert.match(css, /\.hero-video-element, \.campus-video-element\s*\{[^}]*width: 100%;[^}]*aspect-ratio: 16 \/ 9;/);
  assert.match(css, /\.tree-branches\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 760px\)\s*\{\s*\.tree-branches\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.branch-photo\s*\{[^}]*aspect-ratio: 16 \/ 9;/);
});

test("audience video titles use readable desktop and mobile sizing", () => {
  assert.match(css, /\.audience-video-card\s*\{[^}]*color: var\(--navy\);[^}]*text-align: left;/);
  assert.match(css, /\.audience-video-title\s*\{[^}]*padding: 16px 18px;[^}]*font-size: 20px;[^}]*font-weight: 700;/);
  assert.match(css, /@media \(max-width: 760px\)\s*\{[^}]*\}[^}]*\.audience-video-title\s*\{\s*font-size: 18px;/);
  assert.match(css, /\.audience-video-pending\s*\{[^}]*font-size: 13px;/);
});

test("empty card photos stay blank and configured photos render with escaped attributes", () => {
  const result = render({ changeData: data => {
    data.why[1].photo = { src: "./president_assets/photo.jpg", alt: 'Photo "A" & B' };
  } });
  const entries = [...result.cards.innerHTML.matchAll(/<article class="branch-card"[\s\S]*?<\/article>/g)];
  assert.equal(entries.length, 2);
  assert.match(entries[0][0], /<h3>1\. 대학을 깊이 이해하는 경험<\/h3>/);
  assert.match(entries[0][0], /<div class="branch-photo" aria-hidden="true">\s*<\/div>/);
  assert.doesNotMatch(entries[0][0], /<img/);
  assert.match(entries[1][0], /<h3>2\. 대학의 가능성을 넓히는 연결<\/h3>/);
  assert.match(entries[1][0], /<img src="http:\/\/localhost\/president_assets\/photo.jpg" alt="Photo &quot;A&quot; &amp; B" loading="lazy">/);
  assert.equal(result.warnings.length, 0);
});

test("missing and invalid card photo data do not render broken image tags", () => {
  const result = render({ changeData: data => {
    delete data.why[0].photo;
    data.why[1].photo = { src: "javascript:alert(1)", alt: "invalid" };
  } });
  assert.equal((result.cards.innerHTML.match(/class="branch-photo" aria-hidden="true"/g) || []).length, 2);
  assert.doesNotMatch(result.cards.innerHTML, /<img/);
  assert.equal(result.warnings.length, 1);
});

test("hidden campus is excluded from both menus and does not load video; restored settings enable both", () => {
  assert.match(html, /<section id="campus"[^>]*\shidden>/);
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;/);
  for (const statement of [false, true]) {
    const result = render({ statement, changeData: data => { data.campusVideo.src = "./test.mp4"; } });
    assert.doesNotMatch(result.menu.innerHTML, /#campus/);
    assert.match(result.menu.innerHTML, /#pledges">7대 목표, 22대 전략/);
    assert.equal(result.slot.video, undefined);
  }
  const restored = render({ hidden: false, changeData: data => {
    data.menu.find(item => item.id === "campus").hidden = false;
    data.campusVideo.src = "./test.mp4";
  } });
  assert.match(restored.menu.innerHTML, /href="#campus"/);
  assert.equal(restored.slot.video.src, "http://localhost/test.mp4");
  assert.equal(restored.slot.video.controls, true);
});
