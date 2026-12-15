import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");
const dataSource = await readFile(new URL("../data.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const statementHtml = await readFile(new URL("../statement.html", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

function render({ hidden = true, statement = false, changeData = () => {} } = {}) {
  const menu = { innerHTML: "" };
  const cards = { innerHTML: "" };
  const vision = { innerHTML: "" };
  const campus = { hidden };
  const slot = { replaceWith(video) { this.video = video; } };
  const elements = { menu, "why-branches": cards, "president-vision": vision, campus, "campus-video-slot": slot };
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
  return { menu, cards, vision, slot, warnings };
}

test("section subtitles and footer promotional text are removed without removing content or metadata", () => {
  for (const page of [html, statementHtml]) {
    const headings = [...page.matchAll(/<div class="section-heading">([\s\S]*?)<\/div>\s*<\/div>/g)];
    assert.ok(headings.length > 0);
    for (const heading of headings) assert.doesNotMatch(heading[0], /<p\b/);
    assert.match(page, /<meta name="description"/);
  }
  assert.doesNotMatch(html, /<footer>|02-6490-5519/);
  assert.match(statementHtml, /<footer>[\s\S]*?<strong>남진<\/strong>[\s\S]*?<\/footer>/);
  assert.match(html, /class="sidebar-bottom">겸허히 듣고,<br>함께 바꾸고,<br>더 높이 도약하는 총장/);
  assert.match(html, /id="pledge-viewer"/);
  assert.match(html, /id="download-list"/);
  assert.doesNotMatch(appSource, /campus-intro-text/);
});

test("president vision places the three items inside the banner without empty descriptions", () => {
  const result = render({ changeData: data => {
    data.presidentVision.description = "";
    data.presidentVision.cards.forEach(card => { card.description = ""; });
  } });
  assert.match(html, /<section id="why"[\s\S]*?id="why-branches"[\s\S]*?id="president-vision"[\s\S]*?<\/section>\s*<!-- 03\./);
  assert.doesNotMatch(result.menu.innerHTML, /president-vision/);
  assert.match(result.vision.innerHTML, /남진이 그리는 총장상/);
  assert.match(result.vision.innerHTML, /겸허히 듣고,\n함께 바꾸고,\n더 높이 도약하는 총장/);
  assert.deepEqual([...result.vision.innerHTML.matchAll(/president-vision-number">([^<]+)<\/span>\s*<h4>([^<]+)<\/h4>/g)]
    .map(match => [match[1], match[2]]), [
    ["01", "혁신과 도약"], ["02", "실천과 성과"], ["03", "공감과 동행"]
  ]);
  assert.doesNotMatch(result.vision.innerHTML, /class="president-vision-(?:card-)?description"/);
  assert.match(result.vision.innerHTML, /class="president-vision-banner"[\s\S]*class="president-vision-intro"[\s\S]*class="president-vision-cards"[\s\S]*class="president-vision-card"[\s\S]*<\/article>\s*<\/div>\s*<\/div>\s*$/);
  assert.match(css, /\.president-vision-banner\s*\{[^}]*grid-template-columns: minmax\(0, 0\.45fr\) minmax\(0, 0\.55fr\)/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.president-vision-banner\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
});

test("president vision displays multiline descriptions as escaped plain text", () => {
  const result = render({ changeData: data => {
    data.presidentVision.subtitle = "<보조>";
    data.presidentVision.message = "첫 줄\n둘째 줄 & 끝";
    data.presidentVision.description = "배너 <태그>\n둘째 줄";
    data.presidentVision.cards[0].title = "<제목>";
    data.presidentVision.cards[0].description = "첫 문장 & 내용\n두 번째 문장";
    data.presidentVision.cards[1].description = "  \n ";
  } });
  assert.match(result.vision.innerHTML, /&lt;보조&gt;/);
  assert.match(result.vision.innerHTML, /첫 줄\n둘째 줄 &amp; 끝/);
  assert.match(result.vision.innerHTML, /배너 &lt;태그&gt;\n둘째 줄/);
  assert.match(result.vision.innerHTML, /<h4>&lt;제목&gt;<\/h4>/);
  assert.match(result.vision.innerHTML, /첫 문장 &amp; 내용\n두 번째 문장/);
  assert.equal((result.vision.innerHTML.match(/class="president-vision-card-description"/g) || []).length, 1);
  assert.match(css, /\.president-vision-card-description\s*\{[^}]*white-space: pre-line;/);
  assert.match(css, /\.president-vision-message\s*\{[^}]*white-space: pre-line;/);
});

test("home elements keep the requested order and responsive layouts", () => {
  const home = html.match(/<section id="home"[\s\S]*?<\/section>/)[0];
  const positions = ["hero-copy", "hero-video-slot", "audience-videos"]
    .map(name => home.indexOf(name));
  assert.ok(positions.every((position, index) => position >= 0 && (index === 0 || position > positions[index - 1])));
  assert.match(home, /<p class="hero-subhead">압도적 실행력으로 실천하는 Global 시대\(市大\)<\/p>/);
  assert.doesNotMatch(home, /hero-actions|statement-link|href="#pledges"/);
  assert.match(html, /<section id="pledges"[\s\S]*?<h2>7대 목표, 22대 전략<\/h2>/);
  assert.match(css, /\.hero\s*\{[^}]*display: flex;[^}]*flex-direction: column;/);
  assert.match(home, /<div class="hero-top">[\s\S]*class="hero-copy"[\s\S]*class="hero-media"[\s\S]*<\/div>\s*<div id="audience-videos"[^>]*><\/div>\s*<\/section>/);
  assert.match(css, /\.hero-top\s*\{[^}]*grid-template-columns: minmax\(0, 0\.84fr\) minmax\(0, 1fr\);[^}]*gap: 24px;/);
  assert.match(css, /@media \(min-width: 1025px\)[\s\S]*?\.hero-top\s*\{\s*align-items: start;\s*\}/);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.hero-top\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  const previousWidth = (1024 - 40) / 2.15;
  const updatedWidth = (1024 - 24) / 1.84;
  assert.ok(updatedWidth / previousWidth >= 1.15 && updatedWidth / previousWidth <= 1.20);
  assert.match(css, /\.hero-copy, \.hero-media\s*\{[^}]*width: 100%;[^}]*max-width: 1000px;/);
  assert.match(css, /\.hero-media\s*\{\s*justify-self: end;/);
  assert.doesNotMatch(css, /\.hero-actions\s*\{/);
  assert.match(css, /\.audience-videos\s*\{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);[^}]*gap: 12px;/);
  assert.match(css, /\.audience-video-thumbnail\s*\{[^}]*aspect-ratio: 16 \/ 9;/);
  assert.match(css, /@media \(max-width: 760px\)\s*\{\s*\.audience-videos\s*\{\s*grid-template-columns: 1fr;/);
  assert.match(css, /\.hero-video-element\s*\{[^}]*width: 100%;[^}]*aspect-ratio: 16 \/ 9;/);
  assert.match(css, /\.pledge-overview-video\s*\{[^}]*width: 100%;[^}]*height: auto;/);
  assert.match(css, /\.campus-video-element\s*\{[^}]*width: 100%;[^}]*aspect-ratio: 16 \/ 9;/);
  assert.match(css, /\.tree-branches\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 760px\)\s*\{\s*\.tree-branches\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.branch-photo\s*\{[^}]*aspect-ratio: 16 \/ 9;/);
});

test("section boundary padding is halved across desktop, tablet and mobile", () => {
  assert.match(css, /\.section\s*\{\s*padding: 48px clamp\(28px, 5vw, 80px\);\s*scroll-margin-top: 24px;/);
  assert.match(css, /\.hero\s*\{[^}]*gap: 24px;\s*padding: 80px clamp\(28px, 5vw, 80px\) 40px;/);
  assert.match(css, /@media \(max-width: 1024px\)[\s\S]*?\.hero\s*\{\s*min-height: 0;\s*padding: 56px 24px 28px;/);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.section\s*\{\s*padding: 32px 20px;/);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.hero\s*\{\s*padding: 40px 20px 30px;\s*gap: 20px;/);
  assert.match(css, /html\s*\{[^}]*scroll-padding-top: 30px;/);
  assert.match(css, /@media \(max-width: 1024px\)\s*\{\s*html\s*\{\s*scroll-padding-top: 90px;/);
  assert.equal(40 + 48, (80 + 96) / 2);
  assert.equal(28 + 48, (56 + 96) / 2);
  assert.equal(30 + 32, (60 + 64) / 2);
  assert.equal(48 + 48, (96 + 96) / 2);
  assert.equal(32 + 32, (64 + 64) / 2);
});

test("audience video titles use readable desktop and mobile sizing", () => {
  assert.match(css, /\.audience-video-card\s*\{[^}]*color: var\(--navy\);[^}]*text-align: left;/);
  assert.match(css, /\.audience-video-title\s*\{[^}]*padding: 16px 18px;[^}]*font-size: 20px;[^}]*font-weight: 700;/);
  assert.match(css, /@media \(max-width: 760px\)\s*\{[^}]*\}[^}]*\.audience-video-title\s*\{\s*font-size: 18px;/);
  assert.match(css, /\.audience-video-pending\s*\{[^}]*font-size: 13px;/);
});

test("empty card photos stay blank and configured photos render with escaped attributes", () => {
  const result = render({ changeData: data => {
    data.why[0].photo = null;
    delete data.why[1].photos;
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

test("the public card renders its slideshow with one initially visible photo", () => {
  const { cards } = render();
  const publicCard = cards.innerHTML.match(/<article class="branch-card" id="why-public">[\s\S]*?<\/article>/)[0];
  assert.match(publicCard, /<button type="button" class="branch-photo branch-slideshow" aria-label="사진 슬라이드쇼 일시정지">/);
  assert.doesNotMatch(publicCard, /branch-slide-dot|branch-slide-play|branch-slideshow-controls/);
  assert.match(publicCard, /교수님|%EA%B5%90%EC%88%98%EB%8B%98/);
  assert.match(publicCard, /aria-hidden="false" class="is-current"/);
  assert.equal((publicCard.match(/<img[^>]*aria-hidden="true"/g) || []).length, 2);
  assert.match(publicCard, /object-position: 50% 40%/);
});

test("missing and invalid card photo data do not render broken image tags", () => {
  const result = render({ changeData: data => {
    delete data.why[0].photo;
    delete data.why[1].photos;
    data.why[1].photo = { src: "javascript:alert(1)", alt: "invalid" };
  } });
  assert.equal((result.cards.innerHTML.match(/class="branch-photo" aria-hidden="true"/g) || []).length, 2);
  assert.doesNotMatch(result.cards.innerHTML, /<img/);
  assert.equal(result.warnings.length, 1);
});

test("campus YouTube video is configured by URL and linked from the menu", () => {
  assert.match(html, /<section id="campus" class="section tinted">/);
  assert.match(html, /<h2>다음 100년을 꿈꾸는 미래 캠퍼스<\/h2>/);
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;/);
  for (const statement of [false, true]) {
    const result = render({ hidden: false, statement, changeData: data => { data.campusVideo.url = "https://youtu.be/abcdefghijk"; } });
    assert.match(result.menu.innerHTML, /#campus">미래 캠퍼스 미리보기/);
    assert.match(result.menu.innerHTML, /#pledges">7대 목표, 22대 전략/);
    if (statement) {
      assert.equal(result.slot.video, undefined);
    } else {
      assert.equal(result.slot.video.src, "https://www.youtube.com/embed/abcdefghijk");
      assert.equal(result.slot.video.title, "캠퍼스 환경개선 영상");
      assert.equal(result.slot.video.className, "campus-video-element");
      assert.equal(result.slot.video.allowFullscreen, true);
      assert.doesNotMatch(result.slot.video.src, /autoplay/);
    }
  }
});

test("campus video remains a placeholder until a YouTube URL is configured", () => {
  const result = render({ hidden: false, changeData: data => { data.campusVideo.url = ""; } });
  assert.equal(result.slot.video, undefined);
});
