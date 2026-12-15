import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const dataSource = await readFile(new URL('../data.js', import.meta.url), 'utf8');

function setup(reduced = false) {
  const timers = new Map();
  let nextTimer = 0;
  let observer;
  const node = () => ({
    events: {}, attributes: {}, textContent: '', disabled: false,
    addEventListener(name, callback) { this.events[name] = callback; },
    fire(name, event = {}) { this.events[name]?.(event); },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; }
  });
  const images = Array.from({ length: 3 }, (_, index) => ({
    ...node(), src: `photo-${index}`, complete: false,
    classList: {
      current: index === 0,
      toggle(name, value) { this.current = value; },
      remove() { this.current = false; }
    }
  }));
  const hint = node();
  const feedback = node();
  const slideshow = {
    ...node(),
    classList: {
      feedback: false,
      add() { this.feedback = true; },
      remove() { this.feedback = false; }
    },
    querySelectorAll() { return images; },
    querySelector(selector) { return selector === '.branch-slideshow-hint' ? hint : feedback; }
  };
  const motion = { matches: reduced, addEventListener(name, callback) { this.change = callback; } };
  const document = {
    ...node(), hidden: false,
    body: { classList: { contains: () => false } },
    getElementById: () => null,
    querySelector: () => null
  };
  const window = {
    SITE_DATA: {},
    setTimeout(callback, delay) {
      const id = ++nextTimer;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    IntersectionObserver: class {
      constructor(callback) { observer = callback; }
      observe() {}
    }
  };
  const context = vm.createContext({
    window, document, console: { warn() {} },
    location: { pathname: '/index.html', href: 'http://localhost/' },
    matchMedia: query => query.includes('reduced-motion') ? motion : { matches: false, addEventListener() {} },
    URL, URLSearchParams
  });
  vm.runInContext(app, context);
  context.initBranchSlideshow(slideshow);
  const tick = (delay = 4000) => {
    const matches = [...timers.entries()].filter(([, timer]) => timer.delay === delay);
    assert.equal(matches.length, 1);
    const [id, { callback }] = matches[0];
    timers.delete(id);
    callback();
  };
  const visible = value => observer([{ isIntersecting: value }]);
  return { images, hint, feedback, slideshow, document, motion, timers, tick, visible };
}

test('configured photo paths exist in order and retain editable alt and positioning', async () => {
  const context = { window: {} };
  vm.runInNewContext(dataSource, context);
  const [left, right] = context.window.SITE_DATA.why;
  assert.equal(left.photo.src, './president_assets/교수님_악수사진.jpg');
  assert.deepEqual(Array.from(right.photos, photo => photo.src), [
    './president_assets/교수님_서울시.jpg',
    './president_assets/성과공유회단체사진.png',
    './president_assets/성과공유회발표사진.jpg'
  ]);
  for (const photo of right.photos) {
    assert.ok(photo.alt && photo.position);
    assert.ok((await stat(new URL(`../${photo.src.slice(2)}`, import.meta.url))).isFile());
  }
});

test('autoplay loops through loaded images, skipping errors without replacing the current image', () => {
  const s = setup();
  s.visible(true);
  s.images[0].fire('load');
  s.images[1].fire('error');
  s.images[2].fire('load');
  assert.equal(s.images[0].classList.current, true);
  s.tick();
  assert.equal(s.images[2].classList.current, true);
  assert.equal(s.images[2].attributes['aria-hidden'], 'false');
  s.tick();
  assert.equal(s.images[0].classList.current, true);
});

test('click toggles playback without hover or focus interruption and preserves pauses across visibility changes', () => {
  const s = setup();
  s.images.forEach(image => image.fire('load'));
  s.visible(true);
  s.slideshow.fire('click');
  assert.equal(s.slideshow.attributes['aria-label'], '사진 슬라이드쇼 재생');
  assert.equal(s.hint.textContent, '클릭하여 재생');
  assert.equal(s.timers.size, 0);
  s.visible(false);
  s.document.hidden = true;
  s.document.fire('visibilitychange');
  s.document.hidden = false;
  s.document.fire('visibilitychange');
  s.visible(true);
  assert.equal(s.timers.size, 0);
  s.slideshow.fire('pointerenter');
  s.slideshow.fire('focusin');
  s.slideshow.fire('click');
  assert.equal(s.slideshow.attributes['aria-label'], '사진 슬라이드쇼 일시정지');
  assert.equal(s.hint.textContent, '클릭하여 정지');
  assert.equal(s.timers.size, 1);
  s.slideshow.fire('pointerleave');
  s.tick();
  assert.equal(s.images[1].classList.current, true);
  s.document.hidden = true;
  s.document.fire('visibilitychange');
  assert.equal(s.timers.size, 0);
  s.document.hidden = false;
  s.document.fire('visibilitychange');
  assert.equal(s.timers.size, 1);
  s.visible(false);
  assert.equal(s.timers.size, 0);
});

test('reduced motion starts paused and explicit play starts a fresh timer', () => {
  const s = setup(true);
  s.visible(true);
  s.images[0].fire('load');
  assert.equal(s.hint.textContent, '클릭하여 재생');
  s.images[1].fire('load');
  assert.equal(s.images[0].classList.current, true);
  assert.equal(s.timers.size, 0);
  s.slideshow.fire('click');
  assert.equal(s.timers.size, 1);
  s.motion.change({ matches: true });
  assert.equal(s.timers.size, 0);
});

test('a failed image preserves the last displayed image', () => {
  const s = setup();
  s.images[0].fire('load');
  s.visible(true);
  s.images[2].fire('error');
  assert.equal(s.images[0].classList.current, true);
  s.images[1].fire('load');
  s.tick();
  assert.equal(s.images[1].classList.current, true);
});

test('touch feedback disappears without creating duplicate slideshow timers', () => {
  const s = setup();
  s.images.forEach(image => image.fire('load'));
  s.visible(true);
  s.slideshow.fire('pointerdown', { pointerType: 'touch' });
  s.slideshow.fire('click');
  assert.equal(s.slideshow.classList.feedback, true);
  assert.equal(s.hint.textContent, '클릭하여 재생');
  assert.equal(s.feedback.textContent, '일시정지됨');
  s.slideshow.fire('pointerdown', { pointerType: 'touch' });
  s.slideshow.fire('click');
  assert.equal(s.hint.textContent, '클릭하여 정지');
  assert.equal(s.feedback.textContent, '재생 중');
  assert.equal(s.timers.size, 2);
  s.tick(1600);
  assert.equal(s.slideshow.classList.feedback, false);
  assert.equal(s.timers.size, 1);
  s.tick();
  assert.equal(s.images[1].classList.current, true);
});

test('loading additional photos does not restart the active four-second timer', () => {
  const s = setup();
  s.visible(true);
  s.images[0].fire('load');
  const [timerId] = s.timers.keys();
  s.images[1].fire('load');
  s.images[2].fire('load');
  assert.deepEqual([...s.timers.keys()], [timerId]);
  s.tick();
  assert.equal(s.images[1].classList.current, true);
});
