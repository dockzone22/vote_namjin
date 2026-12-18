import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const data = await readFile(new URL('../data.js', import.meta.url), 'utf8');
const html = await Promise.all(['../campaign.html', '../statement.html']
  .map(path => readFile(new URL(path, import.meta.url), 'utf8')));

function render(statement, changeData = () => {}) {
  const menu = { innerHTML: '' };
  const social = { innerHTML: '' };
  const warnings = [];
  const context = vm.createContext({
    window: {},
    document: {
      body: { classList: { contains: () => statement } },
      getElementById: id => ({ menu, 'social-links': social })[id] || null,
      querySelector: () => null,
      addEventListener() {}
    },
    location: { href: 'http://localhost/index.html', pathname: statement ? '/statement.html' : '/index.html' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    console: { warn: message => warnings.push(message) },
    URL,
    URLSearchParams
  });
  vm.runInContext(data, context);
  changeData(context.window.SITE_DATA);
  vm.runInContext(app, context);
  return { menu, social, warnings };
}

test('social links render above the sidebar text on both pages only when configured', () => {
  for (const page of html) {
    assert.match(page, /id="menu"[\s\S]*?id="social-links"[\s\S]*?class="sidebar-bottom"/);
  }
  for (const statement of [false, true]) {
    const empty = render(statement, site => {
      site.socialLinks.forEach(link => { link.url = ''; });
    });
    assert.equal(empty.social.innerHTML, '');
    const configured = render(statement, site => {
      site.socialLinks[0].url = 'https://example.com/instagram?x=1&y=2';
      site.socialLinks[1].url = 'https://example.com/youtube';
    });
    assert.match(configured.social.innerHTML, /href="https:\/\/example\.com\/instagram\?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">Instagram<span aria-hidden="true">↗<\/span><\/a>/);
    assert.match(configured.social.innerHTML, /href="https:\/\/example\.com\/youtube" target="_blank" rel="noopener noreferrer">YouTube<span aria-hidden="true">↗<\/span><\/a>/);
    assert.ok(configured.social.innerHTML.indexOf('Instagram') < configured.social.innerHTML.indexOf('YouTube'));
    assert.doesNotMatch(configured.social.innerHTML, /class="active"|aria-current/);
    assert.match(configured.menu.innerHTML, /#why/);
  }
});

test('blank or invalid social addresses do not create links', () => {
  const result = render(false, site => {
    site.socialLinks[0].url = ' ';
    site.socialLinks[1].url = 'javascript:alert(1)';
  });
  assert.equal(result.social.innerHTML, '');
  assert.equal(result.warnings.length, 1);
});
