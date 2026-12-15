import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const source = await readFile(new URL("../data.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

function setup(groups, reduced = false) {
  const timers = new Map();
  const images = [];
  const observers = [];
  const warnings = [];
  let time = 0;
  let nextTimer = 0;

  function events(target = {}) {
    const listeners = new Map();
    target.addEventListener = (name, fn) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
    };
    target.removeEventListener = (name, fn) => listeners.get(name)?.delete(fn);
    target.fire = (name, event = {}) => {
      for (const fn of [...(listeners.get(name) || [])]) fn(event);
    };
    return target;
  }
  function element(tag) {
    const classes = new Set();
    const el = events({
      tag, children: [], attributes: {}, style: {}, hidden: false,
      classList: {
        add(name) { classes.add(name); },
        toggle(name, force) { if (force) classes.add(name); else classes.delete(name); },
        contains(name) { return classes.has(name); }
      },
      setAttribute(name, value) { this.attributes[name] = value; },
      append(child) { child.parentElement = this; this.children.push(child); },
      insertBefore(child, before) {
        child.parentElement = this;
        this.children.splice(this.children.indexOf(before), 0, child);
      },
      remove() {
        if (this.parentElement) {
          const siblings = this.parentElement.children;
          siblings.splice(siblings.indexOf(this), 1);
          this.parentElement = null;
        }
      },
      getBoundingClientRect() { return { top: 0, left: 0, right: 100, bottom: 100 }; }
    });
    if (tag === "img") images.push(el);
    return el;
  }
  const container = element("div");
  const parent = element("div");
  parent.append(container);
  const motion = events({ matches: reduced });
  const document = events({
    hidden: false,
    body: { classList: { contains: () => false } },
    getElementById: () => null,
    querySelector: () => null,
    createElement: element
  });
  const window = events({
    SITE_DATA: {},
    innerWidth: 1000, innerHeight: 1000,
    setTimeout(fn, delay) {
      const id = ++nextTimer;
      timers.set(id, { fn, at: time + delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    IntersectionObserver: class {
      constructor(callback) { this.callback = callback; observers.push(this); }
      observe(slide) { this.slide = slide; }
      disconnect() { this.disconnected = true; }
      visible(value) { this.callback([{ isIntersecting: value }]); }
    }
  });
  const context = vm.createContext({
    window, document, URL, URLSearchParams,
    location: { pathname: "/index.html", href: "http://localhost/index.html" },
    matchMedia: query => query.includes("reduced-motion") ? motion : events({ matches: false }),
    console: { warn: (...args) => warnings.push(args) }
  });
  vm.runInContext(app, context);
  context.initAudiencePhotos(container, groups);
  const finish = (filename, success = true) => {
    const image = images.find(item => !item.finished && item.src.endsWith(filename));
    assert.ok(image, `pending image ${filename}`);
    image.finished = true;
    image.fire(success ? "load" : "error");
    return image;
  };
  const tick = duration => {
    const end = time + duration;
    while (true) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      time = next[1].at;
      timers.delete(next[0]);
      next[1].fn();
    }
    time = end;
  };
  const current = slide => slide.children.filter(child => child.tag === "img").at(-1)?.alt;
  return { container, parent, images, observers, warnings, document, motion, timers, finish, tick, current };
}

const group = (label, names) => ({
  label,
  photos: names.map(name => ({ src: `./${name}.jpg`, alt: name, position: "30% 40%" }))
});

test("configured folders contain exactly the listed image files in natural filename order", async () => {
  const context = { window: {} };
  vm.runInNewContext(source, context);
  const groups = context.window.SITE_DATA.audiencePhotos;
  const collator = new Intl.Collator("ko", { numeric: true, sensitivity: "base" });
  for (const [index, folder] of ["away", "home"].entries()) {
    const directory = new URL(`../president_assets/${folder}/`, import.meta.url);
    const names = (await readdir(directory)).filter(name => /\.(?:jpe?g|png|gif|webp|avif)$/i.test(name)).sort(collator.compare);
    const photos = Array.from(groups[index].photos);
    assert.deepEqual(photos.map(photo => decodeURIComponent(photo.src.split("/").at(-1))), names);
    for (const photo of photos) {
      assert.ok(photo.src.startsWith(`./president_assets/${folder}/`));
      assert.ok(photo.alt && photo.position);
      const bytes = await readFile(new URL(`../${photo.src.slice(2)}`, import.meta.url));
      assert.ok(bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
        bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])));
    }
  }
});

test("independent slideshows preload, wait for loading, and loop with different lengths", () => {
  const s = setup([group("left", ["a", "b", "c"]), group("right", ["x", "y"])]);
  const [left, right] = s.container.children;
  assert.equal(s.images.length, 2);
  s.observers.forEach(observer => observer.visible(true));
  const first = s.finish("a.jpg");
  s.finish("x.jpg");
  assert.equal(s.current(left), "a");
  assert.equal(first.style.objectPosition, "30% 40%");
  s.finish("y.jpg");
  s.tick(3000);
  assert.equal(s.current(left), "a");
  assert.equal(s.current(right), "y");
  s.finish("b.jpg");
  assert.equal(s.current(left), "b");
  s.finish("c.jpg");
  s.finish("x.jpg");
  s.tick(3000);
  assert.equal(s.current(left), "c");
  assert.equal(s.current(right), "x");
  s.finish("a.jpg");
  s.finish("y.jpg");
  s.tick(3000);
  assert.equal(s.current(left), "a");
  assert.equal(s.current(right), "y");
});

test("user pauses remain independent across visibility changes and resume with a fresh delay", () => {
  const s = setup([group("left", ["a", "b"]), group("right", ["x", "y"])]);
  const [left, right] = s.container.children;
  s.observers.forEach(observer => observer.visible(true));
  ["a", "x", "b", "y"].forEach(name => s.finish(`${name}.jpg`));
  s.tick(1500);
  left.fire("click");
  assert.match(left.attributes["aria-label"], /슬라이드쇼 재생/);
  s.document.hidden = true;
  s.document.fire("visibilitychange");
  assert.equal(s.timers.size, 0);
  s.document.hidden = false;
  s.document.fire("visibilitychange");
  s.observers[1].visible(false);
  assert.equal(s.timers.size, 0);
  s.observers[1].visible(true);
  left.fire("click");
  s.tick(2999);
  assert.equal(s.current(left), "a");
  assert.equal(s.current(right), "x");
  s.tick(1);
  assert.equal(s.current(left), "b");
  assert.equal(s.current(right), "y");
});

test("reduced motion starts paused and explicit play waits three seconds", () => {
  const s = setup([group("left", ["a", "b"])], true);
  const [left] = s.container.children;
  s.observers[0].visible(true);
  s.finish("a.jpg");
  s.finish("b.jpg");
  s.tick(9000);
  assert.equal(s.current(left), "a");
  left.fire("click");
  s.tick(2999);
  assert.equal(s.current(left), "a");
  s.tick(1);
  assert.equal(s.current(left), "b");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.audience-photo img\s*\{\s*transition: none;/);
});

test("a late preload does not advance while paused or outside the viewport", () => {
  const s = setup([group("left", ["a", "b"])]);
  const [left] = s.container.children;
  s.observers[0].visible(true);
  s.finish("a.jpg");
  s.tick(3000);
  left.fire("click");
  s.finish("b.jpg");
  assert.equal(s.current(left), "a");
  left.fire("click");
  s.observers[0].visible(false);
  s.tick(6000);
  assert.equal(s.current(left), "a");
  s.observers[0].visible(true);
  s.tick(2999);
  assert.equal(s.current(left), "a");
  s.tick(1);
  assert.equal(s.current(left), "b");
});

test("failed images are skipped, one photo stays fixed, and empty or failed areas collapse", () => {
  const s = setup([group("left", ["a", "b", "c"]), group("right", ["x"])]);
  const [left, right] = s.container.children;
  s.observers[0].visible(true);
  s.finish("a.jpg", false);
  s.finish("b.jpg");
  s.finish("c.jpg", false);
  assert.equal(s.current(left), "b");
  assert.equal(left.disabled, true);
  s.finish("x.jpg", false);
  assert.equal(s.container.children.length, 1);
  assert.equal(s.container.classList.contains("is-single"), true);
  assert.equal(s.observers[1].disconnected, true);
  assert.equal(s.warnings.length, 3);
  assert.equal(right.parentElement, null);
  assert.equal(s.timers.size, 0);

  const empty = setup([group("left", []), group("right", [])]);
  assert.equal(empty.container.hidden, true);
  assert.equal(empty.parent.classList.contains("no-photos"), true);
});

test("invalid photo URLs are omitted and invalid positions cannot inject styles", () => {
  const s = setup([{ label: "left", photos: [
    { src: "javascript:alert(1)", alt: "invalid" },
    { src: "./ok.jpg", alt: 'Photo "A"', position: '50% 50%" onerror="alert(1)' }
  ] }]);
  const [slide] = s.container.children;
  const image = s.finish("ok.jpg");
  assert.equal(s.warnings.length, 1);
  assert.equal(slide.disabled, true);
  assert.equal(image.alt, 'Photo "A"');
  assert.equal(image.style.objectPosition, undefined);
});

test("slideshow controls use buttons and fixed responsive frames", () => {
  const s = setup([group("left", ["a", "b"])]);
  const [slide] = s.container.children;
  assert.equal(slide.tag, "button");
  assert.equal(slide.type, "button");
  assert.match(css, /\.audience-photo img\s*\{[^}]*object-fit: cover;[^}]*transition: opacity 400ms ease;/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.audience-photo\s*\{[^}]*aspect-ratio: 16 \/ 9;/);
});
