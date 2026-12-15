import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const dataSource = await readFile(new URL('../data.js', import.meta.url), 'utf8');
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const ids = ['why', 'journey', 'pledges', 'downloads', 'cardnews', 'archive'];
const sectionIds = ['why', 'journey', 'pledges', 'campus', 'downloads', 'cardnews', 'archive'];
const labels = ['WHY NAM JIN', 'JOURNEY', 'PLEDGES', 'CAMPUS', 'DOWNLOADS', 'PLEDGE BOOK', 'ARCHIVE'];

test('visible section and menu orders match with continuous numbers', () => {
  const sections = [...html.matchAll(/<section id="([^"]+)" class="section[^"]*"([^>]*)>\s*<div class="section-heading">([\s\S]*?)<\/div>\s*<\/div>/g)];
  const visible = sections.filter(match => !/\bhidden\b/.test(match[2]));
  assert.deepEqual(visible.map(match => match[1]), sectionIds);
  assert.deepEqual(visible.map(match => match[3].match(/class="eyebrow">([^<]+)/)[1]),
    labels.map((label, index) => `${String(index + 1).padStart(2, '0')} / ${label}`));
  const context = { window: {} };
  vm.runInNewContext(dataSource, context);
  assert.deepEqual(Array.from(context.window.SITE_DATA.menu.filter(item => !item.hidden), item => item.id), ids);
  assert.equal(context.window.SITE_DATA.menu.find(item => item.id === 'campus').hidden, true);
});

test('overview is initially collapsed beneath the pledge cards and retains the local video', async () => {
  const section = html.match(/<section id="pledges"[\s\S]*?<\/section>/)[0];
  assert.match(section, /id="pledges-grid"[^>]*><\/div>\s*<div class="pledge-overview" id="pledge-overview">/);
  assert.match(section, /<button type="button" class="pledge-overview-trigger" id="pledge-overview-trigger"\s+aria-expanded="false" aria-controls="pledge-overview-content">/);
  assert.match(section, /후보 공약 한눈에 보기/);
  assert.match(section, /id="pledge-overview-content" class="pledge-overview-content" hidden/);
  assert.equal((html.match(/id="pledge-overview"/g) || []).length, 1);
  assert.match(section, /<video\b[^>]*\bcontrols\b[^>]*\bplaysinline\b/);
  assert.match(section, /<source src="\.\/president_assets\/pledge_video\.mp4" type="video\/mp4">/);
  const video = await readFile(new URL('../president_assets/pledge_video.mp4', import.meta.url));
  assert.ok(video.length > 0);
});

test('scroll spy selects the correct reordered section on desktop and mobile', () => {
  for (const mobile of [false, true]) {
    let activeIndex = 0;
    const allIds = ['home', 'why', 'journey', 'pledges', 'campus', 'downloads', 'cardnews', 'archive'];
    const links = ids.map(id => ({
      hash: `#${id}`,
      attributes: {},
      classList: { active: false, toggle(name, active) { this.active = active; } },
      setAttribute(name, value) { this.attributes[name] = value; },
      removeAttribute(name) { delete this.attributes[name]; }
    }));
    const sections = Object.fromEntries(allIds.map((id, index) => [id, {
      id, hidden: false,
      getBoundingClientRect: () => ({ top: index <= activeIndex ? 0 : 300 })
    }]));
    const menu = { innerHTML: '' };
    const drawer = {
      querySelectorAll: selector => selector === 'nav a[href^="#"]' ? links : [],
      contains: () => false
    };
    const events = {};
    const context = vm.createContext({
      window: {},
      document: {
        body: { classList: { contains: () => false } },
        documentElement: { scrollHeight: 10000 },
        getElementById: id => id === 'navigation' ? drawer : id === 'menu' ? menu : sections[id] || null,
        querySelector: () => null,
        addEventListener() {}
      },
      location: { href: 'http://localhost/index.html', pathname: '/index.html' },
      matchMedia: () => ({ matches: mobile, addEventListener() {} }),
      addEventListener: (name, callback) => { events[name] = callback; },
      requestAnimationFrame: callback => callback(),
      innerHeight: 800, scrollY: 0,
      URL, URLSearchParams
    });
    vm.runInContext(dataSource, context);
    vm.runInContext(app, context);
    const menuHrefs = [...menu.innerHTML.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(menuHrefs, ids);
    for (const id of ids) {
      activeIndex = allIds.indexOf(id);
      events.scroll();
      assert.deepEqual(links.filter(link => link.classList.active).map(link => link.hash), [`#${id}`]);
      assert.equal(links.find(link => link.hash === `#${id}`).attributes['aria-current'], 'location');
    }
    activeIndex = allIds.indexOf('campus');
    events.scroll();
    assert.deepEqual(links.filter(link => link.classList.active).map(link => link.hash), ['#pledges']);
  }
});
