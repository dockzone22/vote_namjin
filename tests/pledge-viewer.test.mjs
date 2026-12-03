import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { initPledgeViewer, visiblePages } from '../pledge-viewer.js';

const settle = () => new Promise(resolve => setImmediate(resolve));

function fixture({ portrait = false, delayed = false, failLoad = false, failRender = false, singlePage = false } = {}) {
  const pending = [];
  const listeners = new Map();
  function element() {
    return {
      style: {}, hidden: false, disabled: true, textContent: '',
      addEventListener(type, handler) { listeners.set(`${this.name}:${type}`, handler); },
      setAttribute(name, value) { this[name] = value; },
      replaceChildren(...children) { this.children = children; }
    };
  }
  const names = ['viewport', 'pages', 'status', 'count', 'zoom-value', 'link',
    'previous', 'next', 'zoom-out', 'zoom-in', 'fit'];
  const elements = Object.fromEntries(names.map(name => [name, Object.assign(element(), { name })]));
  Object.assign(elements.viewport, { clientWidth: 800, clientHeight: 600, scrollTop: 10, scrollLeft: 10 });
  const root = element();
  root.name = 'root';
  root.ownerDocument = { createElement: () => ({ ...element(), getContext: () => ({}) }) };
  root.querySelector = selector => {
    const action = selector.match(/data-action="([^"]+)"/);
    return elements[action ? action[1] : selector.replace('.pledge-viewer-', '')];
  };
  let intersection;
  let resize;
  let loads = 0;
  const environment = {
    location: { href: 'http://localhost/site/index.html' },
    devicePixelRatio: 1,
    getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }),
    IntersectionObserver: class {
      constructor(callback) { intersection = callback; }
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class {
      constructor(callback) { resize = callback; }
      observe() {}
    }
  };
  const pdf = {
    numPages: 5,
    async getPage(number) {
      return {
        getViewport: ({ scale }) => ({ width: (portrait ? 100 : 200) * scale, height: 150 * scale }),
        render() {
          let resolve;
          const promise = failRender ? Promise.reject(new Error('render failed'))
            : delayed ? new Promise(done => { resolve = done; }) : Promise.resolve();
          const task = { promise, cancel() {}, number, resolve };
          if (delayed) pending.push(task);
          return task;
        }
      };
    }
  };
  const library = { GlobalWorkerOptions: {}, getDocument: () => {
    loads++;
    return { promise: failLoad ? Promise.reject(new Error('load failed')) : Promise.resolve(pdf) };
  } };
  initPledgeViewer(root, [{ id: 'pledge-book', url: './book.pdf', singlePage }], environment, async () => library);
  return {
    elements, pending, library,
    get loads() { return loads; },
    enter: () => intersection([{ isIntersecting: true }]),
    resize: () => resize(),
    click: name => listeners.get(`${name}:click`)(),
    key: key => {
      const event = { key, prevented: false, preventDefault() { this.prevented = true; } };
      listeners.get('root:keydown')(event);
      return event;
    }
  };
}

test('portrait spreads have a cover and preserve the final unpaired page', () => {
  assert.deepEqual(visiblePages(1, 5, true), [1]);
  assert.deepEqual(visiblePages(3, 5, true), [2, 3]);
  assert.deepEqual(visiblePages(5, 5, true), [4, 5]);
  assert.deepEqual(visiblePages(4, 4, true), [4]);
  assert.deepEqual(visiblePages(3, 5, false), [3]);
});

test('loads near the section and navigates, zooms and responds to width changes', async () => {
  const f = fixture({ portrait: true });
  assert.equal(f.loads, 0);
  assert.equal(f.elements.link.href, 'http://localhost/site/book.pdf');
  f.enter();
  await settle();
  assert.equal(f.loads, 1);
  assert.match(f.library.GlobalWorkerOptions.workerSrc, /pdf\.worker\.min\.mjs$/);
  assert.equal(f.elements.count.textContent, '1 / 5');
  assert.equal(f.elements.previous.disabled, true);
  f.click('next');
  await settle();
  assert.equal(f.elements.count.textContent, '2–3 / 5');
  f.click('zoom-in');
  await settle();
  assert.equal(f.elements['zoom-value'].textContent, '125%');
  f.click('next');
  await settle();
  assert.equal(f.elements.count.textContent, '4–5 / 5');
  assert.equal(f.elements.next.disabled, true);
  assert.equal(f.elements['zoom-value'].textContent, '125%');
  assert.equal(f.elements.viewport.scrollTop, 0);
  assert.equal(f.key('ArrowLeft').prevented, true);
  await settle();
  assert.equal(f.elements.count.textContent, '2–3 / 5');
  f.elements.viewport.clientWidth = 400;
  f.resize();
  await settle();
  assert.equal(f.elements.count.textContent, '2 / 5');
  f.click('fit');
  await settle();
  assert.equal(f.elements['zoom-value'].textContent, '100%');
});

test('landscape pages remain single and an old render cannot replace the newest page', async () => {
  const f = fixture({ delayed: true });
  f.enter();
  await settle();
  assert.equal(f.pending.length, 1);
  f.click('next');
  await settle();
  f.click('next');
  await settle();
  assert.equal(f.elements.count.textContent, '3 / 5');
  f.pending[2].resolve();
  await settle();
  assert.equal(f.elements.pages.children[0]['aria-label'], '공약집 3페이지');
  f.pending[0].resolve();
  f.pending[1].resolve();
  await settle();
  assert.equal(f.elements.pages.children[0]['aria-label'], '공약집 3페이지');
});

test('mixed documents configured for single pages do not group portrait pages', async () => {
  const f = fixture({ portrait: true, singlePage: true });
  f.enter();
  await settle();
  f.click('next');
  await settle();
  assert.equal(f.elements.count.textContent, '2 / 5');
  f.click('next');
  await settle();
  assert.equal(f.elements.count.textContent, '3 / 5');
});

test('loading and rendering errors expose the PDF link and disable controls', async () => {
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args);
  try {
    for (const options of [{ failLoad: true }, { failRender: true }]) {
      const f = fixture(options);
      f.enter();
      await settle();
      assert.match(f.elements.status.textContent, /못했습니다/);
      assert.equal(f.elements.link.hidden, false);
      assert.equal(f.elements.link.href, 'http://localhost/site/book.pdf');
      assert.equal(f.elements.next.disabled, true);
      assert.equal(f.elements['zoom-in'].disabled, true);
    }
    assert.equal(errors.length, 2);
  } finally {
    console.error = originalError;
  }
});

test('actual PDF and matching static renderer files load over local HTTP', async t => {
  const dataSource = await readFile(new URL('../data.js', import.meta.url), 'utf8');
  assert.match(dataSource, /id: 'pledge-book'.*url: '\.\/president_assets\/선거공보_공약집_온라인_남진\.pdf', singlePage: true/);
  const files = {
    '/book.pdf': new URL('../president_assets/선거공보_공약집_온라인_남진.pdf', import.meta.url),
    '/vendor/pdfjs/pdf.min.mjs': new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url),
    '/vendor/pdfjs/pdf.worker.min.mjs': new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url)
  };
  const server = createServer(async (req, res) => {
    if (!files[req.url]) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', req.url.endsWith('.mjs') ? 'text/javascript' : 'application/pdf');
    res.end(await readFile(files[req.url]));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const path of Object.keys(files)) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    if (path.endsWith('.mjs')) assert.match(response.headers.get('content-type'), /javascript/);
    else {
      const bytes = new Uint8Array(await response.arrayBuffer());
      assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), '%PDF-');
      globalThis.DOMMatrix ||= class {};
      const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      const pdf = await pdfjs.getDocument({ data: bytes }).promise;
      assert.equal(pdf.numPages, 43);
      for (const i of [1, 2]) {
        const page = await pdf.getPage(i);
        const size = page.getViewport({ scale: 1 });
        assert.equal(size.width > size.height, i === 2);
      }
      await pdf.destroy();
    }
  }
});
