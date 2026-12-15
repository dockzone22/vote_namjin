import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const source = await readFile(new URL('../data.js', import.meta.url), 'utf8');
const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');

function render(changeData = () => {}) {
  const panels = {};
  const triggers = [];
  const overviewContent = { hidden: true };
  const overviewLabel = { textContent: '펼치기 +' };
  const overviewTrigger = {
    attributes: { 'aria-expanded': 'false' },
    getAttribute(name) { return this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; },
    querySelector() { return overviewLabel; },
    addEventListener(name, callback) { this.click = callback; }
  };
  panels['pledge-overview-trigger'] = overviewTrigger;
  panels['pledge-overview-content'] = overviewContent;
  const grid = {
    innerHTML: '',
    querySelectorAll: selector => selector === '.pledge-trigger' ? triggers : [],
    querySelector: () => triggers.find(trigger => trigger.attributes['aria-expanded'] === 'true') || null
  };
  const context = vm.createContext({
    window: { setTimeout() {} },
    document: {
      body: { classList: { contains: () => false } },
      getElementById: id => id === 'pledges-grid' ? grid : panels[id] || null,
      querySelector: () => null,
      addEventListener() {}
    },
    location: { href: 'http://localhost/index.html', pathname: '/index.html' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    URL,
    URLSearchParams
  });
  vm.runInContext(source, context);
  changeData(context.window.SITE_DATA);
  for (const item of context.window.SITE_DATA.pledges7) {
    const panel = { inert: true, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } };
    panels[`pledge-${item.id}-details`] = panel;
    const card = { classList: {
      isOpen: false,
      toggle(name, state) { this.isOpen = state; }
    } };
    const toggle = { textContent: '＋' };
    const trigger = {
      attributes: { 'aria-expanded': 'false', 'aria-controls': `pledge-${item.id}-details` },
      getAttribute(name) { return this.attributes[name]; },
      setAttribute(name, value) { this.attributes[name] = value; },
      closest() { return card; },
      querySelector() { return toggle; },
      addEventListener(name, callback) { this.click = callback; },
      card, panel, toggle
    };
    triggers.push(trigger);
  }
  vm.runInContext(app, context);
  return { grid, triggers, overviewTrigger, overviewContent, overviewLabel, data: context.window.SITE_DATA };
}

test('empty goals are displayed without creating strategies', () => {
  const { grid, data } = render(data => {
    data.pledges7.forEach(item => { item.details = []; });
  });
  assert.equal((grid.innerHTML.match(/class="pledge-pending"/g) || []).length, data.pledges7.length);
  assert.equal((grid.innerHTML.match(/class="pledge-detail-item"/g) || []).length, 0);
});

test('strategy and explicitly structured actions retain their content and hierarchy', () => {
  const { grid } = render(data => {
    data.pledges7.slice(1).forEach(goal => { goal.details = []; });
    data.pledges7[0].intro = '소개 <내용>\n두 번째 줄';
    data.pledges7[0].details = [
      { title: '전략 <하나>', description: '원문: 그대로\n다음 문장', items: [
        { title: '항목 & 제목', description: '설명 <내용>' },
        { description: '제목 없는 실행내용' },
        { title: '제목만 있는 실행내용' },
        { title: '', description: '' }
      ] },
      { title: '두 번째 전략', description: ['첫 항목, 문장 안 쉼표', '둘째 <항목>', '', '[준비]'] },
      { description: ['제목 없는 설명'] }
    ];
  });
  assert.match(grid.innerHTML, /class="pledge-intro">소개 &lt;내용&gt;\n두 번째 줄<\/p>/);
  assert.match(grid.innerHTML, /<h4>전략 &lt;하나&gt;<\/h4>\s*<div class="pledge-detail-content">\s*<p>원문: 그대로\n다음 문장<\/p>/);
  assert.match(grid.innerHTML, /<strong>항목 &amp; 제목:<\/strong>\s*<span>설명 &lt;내용&gt;<\/span>/);
  assert.match(grid.innerHTML, /<span>제목 없는 실행내용<\/span>/);
  assert.match(grid.innerHTML, /<strong>제목만 있는 실행내용<\/strong>/);
  assert.equal((grid.innerHTML.match(/<li>/g) || []).length, 6);
  assert.ok(grid.innerHTML.indexOf('두 번째 전략') > grid.innerHTML.indexOf('제목만 있는 실행내용'));
  assert.match(grid.innerHTML, /<h4>두 번째 전략<\/h4>\s*<div class="pledge-detail-content">\s*<ul class="pledge-description-list"><li>첫 항목, 문장 안 쉼표<\/li><li>둘째 &lt;항목&gt;<\/li><\/ul>/);
  assert.match(grid.innerHTML, /<ul class="pledge-description-list"><li>제목 없는 설명<\/li><\/ul>/);
});

test('expanded titles retain collapsed styling and strategies use responsive columns', () => {
  assert.doesNotMatch(css, /\.pledge-card7(?:--featured)?\.is-open \.pledge-title\s*\{/);
  assert.match(css, /\.pledge-detail-item\s*\{[^}]*grid-template-columns: minmax\(0, 0\.4fr\) minmax\(0, 0\.6fr\)/);
  assert.match(css, /\.pledge-detail-content\s*\{\s*grid-column: 2;/);
  assert.match(css, /@container \(max-width: 430px\)\s*\{\s*\.pledge-detail-item\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.pledge-detail-item h4\s*\{[^}]*font-size: 18px;/);
  assert.match(css, /\.pledge-detail-item\s*\{[^}]*text-align: left;/);
  assert.match(css, /\.pledge-detail-content\s*\{\s*grid-column: 2;[^}]*text-align: right;/);
  assert.match(css, /@container \(max-width: 430px\)[\s\S]*?\.pledge-detail-content\s*\{\s*grid-column: 1;\s*text-align: left;/);
  assert.match(css, /@media \(max-width: 480px\)[\s\S]*?\.pledge-detail-content\s*\{\s*grid-column: 1;\s*text-align: left;/);
});

test('configured strategies render as individually escaped list entries', () => {
  const { grid, data } = render();
  const details = data.pledges7.flatMap(goal => goal.details);
  assert.ok(details.every(detail => Array.isArray(detail.description)));
  assert.equal((grid.innerHTML.match(/class="pledge-description-list"/g) || []).length, details.length);
  const campus = details.find(detail => detail.title === '다시 짓는 백년 캠퍼스');
  assert.deepEqual(Array.from(campus.description), ['100년 캠퍼스 마스터플랜', '지식·공간 클러스터링', '미래공간 확충', '아름답고 건강한 캠퍼스']);
  assert.match(grid.innerHTML, /<li>사는 곳 가까이, 권역별 캠퍼스<\/li>/);
});

test('goals open and close independently', () => {
  const { triggers } = render();
  const [first, second] = triggers;
  first.click();
  assert.equal(first.getAttribute('aria-expanded'), 'true');
  assert.equal(first.panel.inert, false);
  assert.equal(first.panel.attributes['aria-hidden'], 'false');
  assert.equal(first.toggle.textContent, '−');
  second.click();
  assert.equal(first.getAttribute('aria-expanded'), 'true');
  assert.equal(first.panel.inert, false);
  assert.equal(first.panel.attributes['aria-hidden'], 'false');
  assert.equal(first.toggle.textContent, '−');
  assert.equal(second.getAttribute('aria-expanded'), 'true');
  assert.equal(first.card.classList.isOpen, true);
  assert.equal(second.card.classList.isOpen, true);
  first.click();
  assert.equal(first.getAttribute('aria-expanded'), 'false');
  assert.equal(first.panel.inert, true);
  assert.equal(first.panel.attributes['aria-hidden'], 'true');
  assert.equal(first.toggle.textContent, '＋');
  assert.equal(second.getAttribute('aria-expanded'), 'true');
  assert.equal(second.panel.inert, false);
  second.click();
  assert.equal(second.getAttribute('aria-expanded'), 'false');
  assert.equal(second.panel.inert, true);
});

test('overview toggles independently of the pledge cards', () => {
  const { triggers, overviewTrigger, overviewContent, overviewLabel } = render();
  triggers[0].click();
  overviewTrigger.click();
  assert.equal(overviewTrigger.getAttribute('aria-expanded'), 'true');
  assert.equal(overviewContent.hidden, false);
  assert.equal(overviewLabel.textContent, '접기 −');
  assert.equal(triggers[0].getAttribute('aria-expanded'), 'true');
  triggers[0].click();
  assert.equal(overviewContent.hidden, false);
  overviewTrigger.click();
  assert.equal(overviewTrigger.getAttribute('aria-expanded'), 'false');
  assert.equal(overviewContent.hidden, true);
  assert.equal(overviewLabel.textContent, '펼치기 +');
  assert.equal(triggers[0].getAttribute('aria-expanded'), 'false');
});
