const PDFJS_ROOT = new URL('./vendor/pdfjs/', import.meta.url);
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

export function visiblePages(page, total, spread) {
  const first = spread && page > 1 ? page - (page % 2) : page;
  return spread && first > 1 && first < total ? [first, first + 1] : [first];
}

export function initPledgeViewer(root, downloads, environment = window,
  loadLibrary = () => import('./vendor/pdfjs/pdf.min.mjs')) {
  const viewport = root.querySelector('.pledge-viewer-viewport');
  const pages = root.querySelector('.pledge-viewer-pages');
  const status = root.querySelector('.pledge-viewer-status');
  const count = root.querySelector('.pledge-viewer-count');
  const zoomValue = root.querySelector('.pledge-viewer-zoom-value');
  const link = root.querySelector('.pledge-viewer-link');
  const button = action => root.querySelector(`[data-action="${action}"]`);
  const previous = button('previous');
  const next = button('next');
  const zoomOut = button('zoom-out');
  const zoomIn = button('zoom-in');
  const fitWidth = button('fit-width');
  const fitPage = button('fit-page');
  const matches = Array.isArray(downloads) ? downloads.filter(item => item.id === 'pledge-book') : [];
  let url;
  try {
    if (matches.length !== 1 || !matches[0].url) throw new Error('공약집 다운로드 주소가 하나로 지정되지 않았습니다.');
    url = new URL(matches[0].url, environment.location.href);
    if (!['http:', 'https:', 'file:'].includes(url.protocol)) throw new Error('공약집 주소가 유효하지 않습니다.');
    link.href = url.href;
    link.hidden = false;
  } catch (error) {
    console.error('공약집 설정 오류:', error);
    status.textContent = '공약집 주소를 확인할 수 없습니다. 관리자에게 문의해 주세요.';
    return;
  }

  let pdf;
  let portrait = false;
  let current = 1;
  let zoom = 1;
  let fitMode = 'width';
  let manualZoom = false;
  let generation = 0;
  let tasks = [];
  let failed = false;
  let lastWidth = 0;
  let lastHeight = 0;

  function spreadMode() {
    return portrait && viewport.clientWidth >= 700;
  }

  function calculateFitWidthZoom() {
    if (!pdf) return 1;
    const shown = visiblePages(current, pdf.numPages, spreadMode());
    const page = pages.querySelector('canvas');
    if (!page) return 1;
    const style = environment.getComputedStyle(viewport);
    const availWidth = Math.max(1, viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
    return availWidth / (parseInt(page.style.width) || availWidth);
  }

  function updateControls() {
    const shown = visiblePages(current, pdf.numPages, spreadMode());
    current = shown[0];
    count.textContent = `${shown.join('–')} / ${pdf.numPages}`;
    zoomValue.textContent = `${Math.round(zoom * 100)}%`;
    previous.disabled = failed || current === 1;
    next.disabled = failed || shown[shown.length - 1] === pdf.numPages;
    zoomOut.disabled = failed || zoom <= MIN_ZOOM;
    zoomIn.disabled = failed || zoom >= MAX_ZOOM;
    fitWidth.disabled = failed;
    fitPage.disabled = failed;
    fitWidth.setAttribute('aria-pressed', fitMode === 'width' && !manualZoom ? 'true' : 'false');
    fitPage.setAttribute('aria-pressed', fitMode === 'page' ? 'true' : 'false');
    return shown;
  }

  async function render(resetScroll = false) {
    if (!pdf || failed) return;
    const version = ++generation;
    tasks.forEach(task => task.cancel());
    tasks = [];
    const shown = updateControls();
    status.hidden = false;
    status.textContent = '공약집을 불러오는 중입니다.';
    try {
      const pdfPages = await Promise.all(shown.map(number => pdf.getPage(number)));
      if (version !== generation) return;
      
      const style = environment.getComputedStyle(viewport);
      const viewportWidth = Math.max(1, viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
      
      let currentZoom = zoom;
      
      if (!manualZoom) {
        if (fitMode === 'width') {
          const size = pdfPages[0].getViewport({ scale: 1 });
          currentZoom = viewportWidth / size.width;
        } else {
          const viewportHeight = Math.max(1, viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom));
          const sizes = pdfPages.map(page => page.getViewport({ scale: 1 }));
          currentZoom = Math.min(viewportWidth / sizes.reduce((sum, size) => sum + size.width, 0),
            viewportHeight / Math.max(...sizes.map(size => size.height)));
        }
      }
      
      const canvases = pdfPages.map((page, index) => {
        const pageViewport = page.getViewport({ scale: currentZoom });
        const outputScale = Math.min(environment.devicePixelRatio || 1, 2,
          Math.sqrt(16000000 / (pageViewport.width * pageViewport.height)));
        const canvas = root.ownerDocument.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(pageViewport.width * outputScale));
        canvas.height = Math.max(1, Math.floor(pageViewport.height * outputScale));
        canvas.style.width = `${pageViewport.width}px`;
        canvas.style.height = `${pageViewport.height}px`;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `공약집 ${shown[index]}페이지`);
        const task = page.render({
          canvasContext: canvas.getContext('2d'),
          viewport: pageViewport,
          transform: [outputScale, 0, 0, outputScale, 0, 0]
        });
        tasks.push(task);
        return canvas;
      });
      await Promise.all(tasks.map(task => task.promise));
      if (version !== generation) return;
      pages.replaceChildren(...canvases);
      zoom = currentZoom;
      status.hidden = true;
      
      viewport.classList.toggle('fit-width-mode', fitMode === 'width' && !manualZoom);
      viewport.classList.toggle('fit-page-mode', fitMode === 'page');
      
      if (resetScroll) {
        viewport.scrollTop = 0;
        viewport.scrollLeft = 0;
      }
    } catch (error) {
      if (version !== generation) return;
      failed = true;
      tasks.forEach(task => task.cancel());
      pages.replaceChildren();
      status.hidden = false;
      status.textContent = '공약집을 표시하지 못했습니다. 아래 링크에서 PDF를 열어 주세요.';
      updateControls();
      console.error('공약집 렌더링 오류:', error);
    }
  }

  function move(direction) {
    if (!pdf || failed) return;
    const shown = visiblePages(current, pdf.numPages, spreadMode());
    if (direction < 0 && current > 1) {
      current = spreadMode() && current > 2 ? current - 2 : current - 1;
    } else if (direction > 0 && shown[shown.length - 1] < pdf.numPages) {
      current = shown[shown.length - 1] + 1;
    } else return;
    render(true);
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  zoomOut.addEventListener('click', () => { 
    manualZoom = true; 
    zoom = Math.max(MIN_ZOOM, zoom - 0.25); 
    render(); 
  });
  zoomIn.addEventListener('click', () => { 
    manualZoom = true; 
    zoom = Math.min(MAX_ZOOM, zoom + 0.25); 
    render(); 
  });
  fitWidth.addEventListener('click', () => { 
    fitMode = 'width'; 
    manualZoom = false; 
    render(true); 
  });
  fitPage.addEventListener('click', () => { 
    fitMode = 'page'; 
    manualZoom = false; 
    render(true); 
  });
  root.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!pdf || failed) return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });

  async function load() {
    status.textContent = '공약집을 불러오는 중입니다.';
    try {
      const pdfjs = await loadLibrary();
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', PDFJS_ROOT).href;
      pdf = await pdfjs.getDocument({
        url: url.href,
        cMapUrl: new URL('cmaps/', PDFJS_ROOT).href,
        cMapPacked: true,
        standardFontDataUrl: new URL('standard_fonts/', PDFJS_ROOT).href,
        wasmUrl: new URL('wasm/', PDFJS_ROOT).href
      }).promise;
      const firstPage = await pdf.getPage(1);
      const firstSize = firstPage.getViewport({ scale: 1 });
      portrait = matches[0].singlePage !== true && firstSize.width < firstSize.height;
      fitMode = 'width';
      manualZoom = false;
      viewport.classList.add('fit-width-mode');
      render(true);
    } catch (error) {
      failed = true;
      status.textContent = '공약집을 불러오지 못했습니다. 아래 링크에서 PDF를 열어 주세요.';
      console.error('공약집 로딩 오류:', error);
    }
  }

  function resize() {
    if (viewport.clientWidth === lastWidth && viewport.clientHeight === lastHeight) return;
    lastWidth = viewport.clientWidth;
    lastHeight = viewport.clientHeight;
    if (!manualZoom) render();
    else render();
  }
  if ('ResizeObserver' in environment) new environment.ResizeObserver(resize).observe(viewport);
  else environment.addEventListener('resize', resize);
  if ('IntersectionObserver' in environment) {
    const observer = new environment.IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        load();
      }
    }, { rootMargin: '500px' });
    observer.observe(root);
  } else {
    load();
  }
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('pledge-viewer');
  if (root) initPledgeViewer(root, window.SITE_DATA && window.SITE_DATA.downloads);
}
