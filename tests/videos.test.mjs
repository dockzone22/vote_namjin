import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const dataSource = await readFile(new URL("../data.js", import.meta.url), "utf8");
const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");
const html = await readFile(new URL("../campaign.html", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

function render(changeData = () => {}) {
  const hero = { replaceWith(player) { this.player = player; } };
  const videos = { innerHTML: "" };
  const elements = { "hero-video-slot": hero, "audience-videos": videos };
  const warnings = [];
  const context = vm.createContext({
    window: {},
    document: {
      body: { classList: { contains: () => false } },
      getElementById: id => elements[id] || null,
      createElement: tag => ({ tag }),
      querySelector: () => null,
      addEventListener: () => {}
    },
    location: { href: "http://localhost/index.html", pathname: "/index.html" },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    console: { warn: message => warnings.push(message) },
    URL,
    URLSearchParams
  });
  vm.runInContext(dataSource, context);
  changeData(context.window.SITE_DATA);
  vm.runInContext(appSource, context);
  return { hero, videos, data: context.window.SITE_DATA, warnings };
}

test("representative player keeps its URL and playback settings", () => {
  const { hero } = render();
  assert.equal(hero.player.src, "https://www.youtube.com/embed/WjWHryY3y4c?autoplay=1");
  assert.match(hero.player.allow, /\bautoplay\b/);
  assert.equal(hero.player.title, "남진 총장 후보 대표 영상");
  assert.equal(hero.player.allowFullscreen, true);
});

test("audience buttons preserve the configured links and open securely in a new tab", () => {
  const { videos } = render();
  const links = [...videos.innerHTML.matchAll(/<a class="audience-video-button" href="([^"]+)" target="_blank" rel="noopener noreferrer">([^<]+)<\/a>/g)]
    .map(match => [match[1], match[2]]);
  assert.deepEqual(links, [
    ["https://youtu.be/iHnThka7FF4", "교수님들께 드리는 약속"],
    ["https://youtu.be/SSpLZfB45K8", "직원 조교 선생님들께 드리는 약속"],
    ["https://youtu.be/DDfghHT_JrE", "학생 여러분들께 드리는 약속"]
  ]);
  assert.doesNotMatch(videos.innerHTML, /<img|<button|thumbnail/);
  assert.doesNotMatch(html, /video-dialog/);
  assert.match(css, /a\.audience-video-button:hover/);
  assert.match(css, /\.audience-video-button:focus-visible/);
});

test("missing and invalid links remain non-interactive and invalid URLs warn", () => {
  const { videos, warnings } = render(data => {
    data.audienceVideos[0].url = "";
    data.audienceVideos[1].url = "https://invalid.example/watch?v=abcdefghijk";
    data.audienceVideos[2].title = "<학생>";
  });
  assert.equal((videos.innerHTML.match(/is-pending/g) || []).length, 2);
  assert.equal((videos.innerHTML.match(/준비 중/g) || []).length, 2);
  assert.equal((videos.innerHTML.match(/<a /g) || []).length, 1);
  assert.match(videos.innerHTML, /&lt;학생&gt;/);
  assert.equal(warnings.length, 1);
});
