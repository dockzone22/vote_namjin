import assert from 'node:assert/strict';
import { open, readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const html = await readFile(new URL('index.html', root), 'utf8');
const campaign = await readFile(new URL('campaign.html', root), 'utf8');
const statement = await readFile(new URL('statement.html', root), 'utf8');
const context = { window: {} };
vm.runInNewContext(await readFile(new URL('data.js', root), 'utf8'), context);

test('thank-you page links to the preserved campaign and its configured pledge PDF', async () => {
  assert.match(html, /<span>서울시립대학교 구성원 분들의<\/span>\s*<strong>성원에 감사드립니다\.<\/strong>/);
  assert.match(html, /<div class="thank-you-message">[\s\S]*?<\/h1>\s*<p class="thank-you-signature">기호 4번 남진 올림<\/p>\s*<\/div>\s*<nav class="thank-you-links"/);
  assert.doesNotMatch(html, /class="sidebar/);
  assert.match(html, /<a class="thank-you-primary" href="\.\/campaign\.html">선거운동 홈페이지 바로가기<\/a>/);
  const pdfPath = context.window.SITE_DATA.downloads.find(item => item.id === 'pledge-book').url;
  assert.ok(html.includes(`href="${pdfPath}" download>공약집 다운받기</a>`));
  const pdf = await open(new URL(pdfPath, root), 'r');
  try {
    const header = Buffer.alloc(5);
    await pdf.read(header, 0, header.length, 0);
    assert.equal(header.toString(), '%PDF-');
  } finally {
    await pdf.close();
  }
  assert.match(html, /href="https:\/\/www\.youtube\.com\/@uos_jinnam" target="_blank" rel="noopener noreferrer">영상으로 보는 남진의 약속<\/a>/);
});

test('campaign assets and home links still resolve from their new location', async () => {
  assert.match(campaign, /href="#home" class="mobile-brand"/);
  assert.match(campaign, /href="#home" class="brand-link"/);
  assert.doesNotMatch(statement, /index\.html#home/);
  assert.equal((statement.match(/campaign\.html#home/g) || []).length, 3);
  const paths = [...campaign.matchAll(/(?:href|src)="(\.\/[^"#]+)"/g)].map(match => match[1]);
  for (const path of paths) {
    assert.ok((await stat(new URL(path, root))).isFile(), path);
  }
});
