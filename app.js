'use strict';
const data = window.SITE_DATA || {};
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const setHTML = (id, html) => {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
};
const safeUrl = value => {
  if (!value) return '';
  try {
    const url = new URL(value, location.href);
    return ['http:', 'https:', 'file:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
};

const isStatementPage = document.body.classList.contains('page-statement') || location.pathname.endsWith('statement.html');
const photoPosition = photo => /^\d{1,3}% \d{1,3}%$/.test(photo.position)
  ? ` style="object-position: ${photo.position}"`
  : '';

function initAudiencePhotos(container, groups) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const updateLayout = () => {
    const count = container.children.length;
    container.hidden = count === 0;
    container.classList.toggle('is-single', count === 1);
    container.parentElement.classList.toggle('no-photos', count === 0);
  };

  groups.forEach(group => {
    const photos = (Array.isArray(group.photos) ? group.photos : []).flatMap(photo => {
      const url = photo && safeUrl(photo.src);
      if (!url) {
        console.warn('유효하지 않은 대상별 사진 주소입니다.');
        return [];
      }
      return [{ ...photo, url }];
    });
    if (!photos.length) return;

    const slide = document.createElement('button');
    slide.type = 'button';
    slide.className = 'audience-photo';
    const hint = document.createElement('span');
    hint.className = 'audience-photo-hint';
    hint.setAttribute('aria-hidden', 'true');
    slide.append(hint);
    container.append(slide);

    let playing = !motion.matches;
    let visible = false;
    let timer = null;
    let due = false;
    let currentIndex = -1;
    let currentImage = null;
    let previousImage = null;
    let ready = null;
    const failed = new Set();
    let observer;

    const controls = () => {
      slide.disabled = photos.length - failed.size <= 1;
      hint.hidden = slide.disabled;
      hint.textContent = playing ? '클릭하여 정지' : '클릭하여 재생';
      const description = currentIndex < 0 ? group.label : photos[currentIndex].alt;
      slide.setAttribute('aria-label', slide.disabled
        ? `${group.label}: ${description}`
        : `${group.label}: ${description}, ${playing ? '슬라이드쇼 일시정지' : '슬라이드쇼 재생'}`);
    };
    const running = () => playing && visible && !document.hidden && !slide.disabled;
    const sync = () => {
      if (!running()) {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
        due = false;
      } else if (currentIndex >= 0 && timer === null && !due) {
        timer = window.setTimeout(() => {
          timer = null;
          due = true;
          if (ready) advance();
        }, 3000);
      }
    };
    const nextIndex = start => {
      for (let offset = 0; offset < photos.length; offset++) {
        const index = (start + offset) % photos.length;
        if (index !== currentIndex && !failed.has(index)) return index;
      }
      return -1;
    };
    const loadNext = start => {
      const index = nextIndex(start);
      if (index < 0) {
        controls();
        sync();
        if (currentIndex < 0) {
          slide.remove();
          if (observer) observer.disconnect();
          document.removeEventListener('visibilitychange', sync);
          motion.removeEventListener('change', onMotionChange);
          if (!observer) {
            window.removeEventListener('scroll', checkVisibility);
            window.removeEventListener('resize', checkVisibility);
          }
          updateLayout();
        }
        return;
      }
      const photo = photos[index];
      const image = document.createElement('img');
      image.alt = photo.alt;
      image.setAttribute('aria-hidden', 'true');
      if (/^\d{1,3}% \d{1,3}%$/.test(photo.position)) image.style.objectPosition = photo.position;
      image.addEventListener('load', () => {
        ready = { index, image };
        if (currentIndex < 0 || (due && running())) advance();
      }, { once: true });
      image.addEventListener('error', () => {
        console.warn('대상별 사진을 불러오지 못했습니다:', photo.url);
        failed.add(index);
        loadNext((index + 1) % photos.length);
      }, { once: true });
      image.src = photo.url;
    };
    const advance = () => {
      if (!ready) return;
      if (previousImage) previousImage.remove();
      previousImage = currentImage;
      currentImage = ready.image;
      currentIndex = ready.index;
      ready = null;
      due = false;
      slide.insertBefore(currentImage, hint);
      if (previousImage) currentImage.getBoundingClientRect();
      currentImage.classList.add('is-current');
      controls();
      loadNext((currentIndex + 1) % photos.length);
      sync();
    };
    const checkVisibility = () => {
      const rect = slide.getBoundingClientRect();
      visible = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
      sync();
    };
    const onMotionChange = event => {
      if (event.matches) playing = false;
      controls();
      sync();
    };
    slide.addEventListener('click', () => {
      playing = !playing;
      controls();
      sync();
    });
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', onMotionChange);
    if ('IntersectionObserver' in window) {
      observer = new window.IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        sync();
      });
      observer.observe(slide);
    } else {
      window.addEventListener('scroll', checkVisibility, { passive: true });
      window.addEventListener('resize', checkVisibility);
      checkVisibility();
    }
    controls();
    loadNext(0);
  });
  updateLayout();
}

// 1. 내비게이션 주 메뉴 렌더링
if (data.menu && document.getElementById('menu')) {
  const menuHtml = `<ul>${data.menu.filter(item => item.hidden !== true).map(item => {
    let href = '';
    let isCurrent = false;

    if (item.url) {
      href = item.url;
      if (isStatementPage && (item.url.includes('statement.html') || item.id === 'statement')) {
        isCurrent = true;
      }
    } else {
      href = isStatementPage ? `./campaign.html#${escapeHTML(item.id)}` : `#${escapeHTML(item.id)}`;
    }

    const activeClass = isCurrent ? ' class="active"' : '';
    const currentAttr = isCurrent ? ' aria-current="page"' : '';
    return `<li><a href="${escapeHTML(href)}"${activeClass}${currentAttr}>${escapeHTML(item.label)}</a></li>`;
  }).join('')}</ul>`;
  setHTML('menu', menuHtml);
}

if (Array.isArray(data.socialLinks) && document.getElementById('social-links')) {
  setHTML('social-links', data.socialLinks.map(item => {
    if (!item || typeof item.url !== 'string' || !item.url.trim()) return '';
    let url;
    try {
      url = new URL(item.url.trim());
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported protocol');
    } catch {
      console.warn('유효하지 않은 SNS 채널 주소입니다.');
      return '';
    }
    return `<a href="${escapeHTML(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.label)}<span aria-hidden="true">↗</span></a>`;
  }).join(''));
}

// 2. 메인 페이지 전용 렌더링
if (!isStatementPage) {
  // (1) 대표 및 대상별 영상
  const youtubeId = value => {
    if (!value) return '';
    let url;
    try {
      url = new URL(value);
    } catch {
      console.warn('유효하지 않은 YouTube 영상 주소입니다.');
      return '';
    }
    let id = '';
    if (url.protocol === 'https:') {
      if (url.hostname === 'youtu.be') {
        id = url.pathname.slice(1);
      } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
        if (url.pathname === '/watch') id = url.searchParams.get('v') || '';
        else id = (url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)\/?$/) || [])[1] || '';
      }
    }
    if (!/^[\w-]{11}$/.test(id)) {
      console.warn('유효하지 않은 YouTube 영상 주소입니다.');
      return '';
    }
    return id;
  };
  const createYoutubePlayer = (id, title, autoplay = false) => {
    const player = document.createElement('iframe');
    player.className = 'hero-video-element';
    const params = new URLSearchParams();
    if (autoplay) params.set('autoplay', '1');
    player.src = `https://www.youtube.com/embed/${id}${params.size ? `?${params}` : ''}`;
    player.title = title;
    player.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    player.allowFullscreen = true;
    return player;
  };

  const heroId = youtubeId(data.heroVideo && data.heroVideo.src);
  const heroSlot = document.getElementById('hero-video-slot');
  if (heroId && heroSlot) {
    heroSlot.replaceWith(createYoutubePlayer(heroId, data.heroVideo.title || '남진 총장 후보 대표 영상', true));
  }

  const audienceContainer = document.getElementById('audience-videos');
  if (audienceContainer && Array.isArray(data.audienceVideos)) {
    audienceContainer.innerHTML = data.audienceVideos.map(item => {
      const title = escapeHTML(item.title);
      return youtubeId(item.url)
        ? `<a class="audience-video-button" href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer">${title}</a>`
        : `<span class="audience-video-button is-pending">${title}<small>준비 중</small></span>`;
    }).join('');
  }

  if (Array.isArray(data.audiencePhotos) && document.getElementById('audience-photos')) {
    initAudiencePhotos(document.getElementById('audience-photos'), data.audiencePhotos);
  }

  // (2) 왜 남진인가? 카드 렌더링
  if (Array.isArray(data.why) && document.getElementById('why-branches')) {
    setHTML('why-branches', data.why.map((item, index) => {
      const photoUrl = safeUrl(item.photo && item.photo.src);
      if (item.photo && item.photo.src && !photoUrl) console.warn('유효하지 않은 카드 사진 주소입니다.');
      const photoHTML = `
          <div class="branch-photo"${photoUrl ? '' : ' aria-hidden="true"'}>
            ${photoUrl ? `<img src="${escapeHTML(photoUrl)}" alt="${escapeHTML(item.photo.alt)}" loading="lazy"${photoPosition(item.photo)}>` : ''}
          </div>`;
      return `
        <article class="branch-card" id="why-${escapeHTML(item.id)}">
          <div class="branch-header">
            <h3>${index + 1}. ${escapeHTML(item.title)}</h3>
          </div>
          <div class="branch-body">
            <p>${escapeHTML(item.description)}</p>
          </div>
          ${photoHTML}
        </article>
      `;
    }).join(''));
  }

  if (data.presidentVision && document.getElementById('president-vision')) {
    const vision = data.presidentVision;
    const description = (value, className) => typeof value === 'string' && value.trim()
      ? `<p class="${className}">${escapeHTML(value)}</p>`
      : '';
    setHTML('president-vision', `
      <div class="president-vision-banner">
        <div class="president-vision-intro">
          <p class="president-vision-subtitle">${escapeHTML(vision.subtitle)}</p>
          <h3 class="president-vision-message">${escapeHTML(vision.message)}</h3>
          ${description(vision.description, 'president-vision-description')}
        </div>
        <div class="president-vision-cards">
          ${(Array.isArray(vision.cards) ? vision.cards : []).map(card => `
            <article class="president-vision-card">
              <div class="president-vision-card-heading">
                <span class="president-vision-number">${escapeHTML(card.number)}</span>
                <h4>${escapeHTML(card.title)}</h4>
              </div>
              ${description(card.description, 'president-vision-card-description')}
            </article>
          `).join('')}
        </div>
      </div>
    `);
  }

  // (3) 걸어온 길: 학력, 분야별 경력, 사진
  if (Array.isArray(data.education) && document.getElementById('journey-education-list')) {
    setHTML('journey-education-list', data.education.map(item => `
      <li class="journey-education-item">
        <span class="journey-degree">${escapeHTML(item.degree)}</span>
        <span class="journey-school-major">${escapeHTML(item.school)} ${escapeHTML(item.major)}</span>
      </li>
    `).join(''));
  }

  if (Array.isArray(data.journey) && document.getElementById('journey-tabs') && document.getElementById('journey-panels')) {
    const tabs = document.getElementById('journey-tabs');
    const panels = document.getElementById('journey-panels');

    tabs.innerHTML = data.journey.map((category, index) => `
      <button type="button" class="journey-tab${index === 0 ? ' is-selected' : ''}"
        id="journey-tab-${escapeHTML(category.id)}" role="tab"
        aria-selected="${index === 0}" aria-controls="journey-panel-${escapeHTML(category.id)}"
        tabindex="${index === 0 ? '0' : '-1'}">${escapeHTML(category.label)}</button>
    `).join('');

    panels.innerHTML = data.journey.map((category, index) => `
      <div class="journey-panel" id="journey-panel-${escapeHTML(category.id)}"
        role="tabpanel" aria-labelledby="journey-tab-${escapeHTML(category.id)}"
        tabindex="0"${index === 0 ? '' : ' hidden'}>
        <div class="journey-career-list">
          ${category.items.map(item => {
            if (item.divider === true) {
              return '<div class="journey-divider" aria-hidden="true"></div>';
            }
            let periodText = '';
            if (Array.isArray(item.periods)) {
              periodText = item.periods.map(p => `${escapeHTML(p.start)} – ${escapeHTML(p.end)}`).join(', ');
            } else if (item.period) {
              periodText = escapeHTML(item.period);
            }
            return `
            <article class="journey-item${item.featured === true ? ' journey-item--featured' : ''}">
              <span class="journey-period">${periodText}</span>
              <h4 class="journey-title">${escapeHTML(item.title)}</h4>
            </article>
          `;
          }).join('')}
        </div>
      </div>
    `).join('');

    const selectJourneyTab = (tab, focus = false) => {
      tabs.querySelectorAll('[role="tab"]').forEach(candidate => {
        const selected = candidate === tab;
        candidate.setAttribute('aria-selected', String(selected));
        candidate.tabIndex = selected ? 0 : -1;
        candidate.classList.toggle('is-selected', selected);
        document.getElementById(candidate.getAttribute('aria-controls')).hidden = !selected;
      });
      if (focus) tab.focus();
    };

    tabs.querySelectorAll('[role="tab"]').forEach((tab, index, allTabs) => {
      tab.addEventListener('click', () => selectJourneyTab(tab));
      tab.addEventListener('keydown', event => {
        let nextIndex = index;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % allTabs.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + allTabs.length) % allTabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = allTabs.length - 1;
        else return;

        event.preventDefault();
        selectJourneyTab(allTabs[nextIndex], true);
      });
    });
  }

  if (data.journeyPhoto && document.getElementById('journey-photo')) {
    const photoUrl = safeUrl(data.journeyPhoto.src);
    if (photoUrl) {
      const photo = document.createElement('img');
      photo.className = 'journey-photo';
      photo.src = photoUrl;
      photo.alt = data.journeyPhoto.alt || '남진 교수 사진';
      photo.loading = 'lazy';
      document.getElementById('journey-photo').replaceChildren(photo);
    }
  }

  // (4) 7대 목표, 22대 전략 아코디언
  if (Array.isArray(data.pledges7) && document.getElementById('pledges-grid')) {
    const hasContent = value => typeof value === 'string'
      && value.trim()
      && !/^\[[^\]]+\]$/.test(value.trim());
    const hasDescription = value => Array.isArray(value) ? value.some(hasContent) : hasContent(value);
    const separator = (title, description) => hasContent(description) && !/[:：]\s*$/.test(title) ? ':' : '';
    const pledgesGrid = document.getElementById('pledges-grid');

    setHTML('pledges-grid', data.pledges7.map(item => {
      const cardId = `pledge-${escapeHTML(item.id)}`;
      const detailItems = Array.isArray(item.details)
        ? item.details.filter(detail => detail && (hasContent(detail.title) || hasDescription(detail.description)
          || (Array.isArray(detail.items) && detail.items.some(entry => entry && (hasContent(entry.title) || hasContent(entry.description))))))
        : [];
      const detailsHtml = detailItems.length
        ? detailItems.map(detail => {
          const entries = Array.isArray(detail.items)
            ? detail.items.filter(entry => entry && (hasContent(entry.title) || hasContent(entry.description)))
            : [];
          const descriptions = Array.isArray(detail.description) ? detail.description.filter(hasContent) : null;
          return `
            <article class="pledge-detail-item">
              ${hasContent(detail.title) ? `<h4>${escapeHTML(detail.title)}</h4>` : ''}
              <div class="pledge-detail-content">
                ${descriptions && descriptions.length
                  ? `<ul class="pledge-description-list">${descriptions.map(text => `<li>${escapeHTML(text)}</li>`).join('')}</ul>`
                  : hasContent(detail.description) ? `<p>${escapeHTML(detail.description)}</p>` : ''}
                ${entries.length ? `<ul class="pledge-action-list">${entries.map(entry => `
                  <li>
                    ${hasContent(entry.title) ? `<strong>${escapeHTML(entry.title)}${separator(entry.title, entry.description)}</strong>` : ''}
                    ${hasContent(entry.description) ? `<span>${escapeHTML(entry.description)}</span>` : ''}
                  </li>
                `).join('')}</ul>` : ''}
              </div>
            </article>
          `;
        }).join('')
        : '<p class="pledge-pending">세부 공약 준비 중</p>';

      return `
        <article class="pledge-card7${item.featured ? ' pledge-card7--featured' : ''}">
          <h3 class="pledge-card-heading">
            <button type="button" class="pledge-trigger" id="${cardId}-trigger"
              aria-expanded="false" aria-controls="${cardId}-details">
              <span class="pledge-num">${escapeHTML(item.no)}</span>
              <span class="pledge-heading-text">
                <span class="pledge-field">${escapeHTML(item.field)}</span>
                <span class="pledge-title">${escapeHTML(item.title)}</span>
              </span>
              <span class="pledge-toggle" aria-hidden="true">＋</span>
            </button>
          </h3>
          <div class="pledge-details" id="${cardId}-details"
            aria-labelledby="${cardId}-trigger" aria-hidden="true" inert>
            <div class="pledge-details-inner">
              ${hasContent(item.intro) ? `<p class="pledge-intro">${escapeHTML(item.intro)}</p>` : ''}
              <div class="pledge-strategies">${detailsHtml}</div>
            </div>
          </div>
        </article>
      `;
    }).join(''));

    pledgesGrid.querySelectorAll('.pledge-trigger').forEach(trigger => {
      trigger.addEventListener('click', () => {
        const card = trigger.closest('.pledge-card7');
        const panel = document.getElementById(trigger.getAttribute('aria-controls'));
        const wasExpanded = trigger.getAttribute('aria-expanded') === 'true';
        trigger.setAttribute('aria-expanded', String(!wasExpanded));
        trigger.querySelector('.pledge-toggle').textContent = wasExpanded ? '＋' : '−';
        card.classList.toggle('is-open', !wasExpanded);
        panel.setAttribute('aria-hidden', String(wasExpanded));
        panel.inert = wasExpanded;

        if (!wasExpanded) {
          window.setTimeout(() => {
            if (trigger.getAttribute('aria-expanded') !== 'true') return;
            const rect = trigger.getBoundingClientRect();
            const header = document.querySelector('.mobile-header');
            const topInset = header && getComputedStyle(header).position === 'fixed'
              ? header.getBoundingClientRect().height + 12
              : 16;
            if (rect.top < topInset || rect.bottom > innerHeight - 12) {
              const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
              trigger.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
            }
          }, 240);
        }
      });
    });
  }

  const overviewTrigger = document.getElementById('pledge-overview-trigger');
  const overviewContent = document.getElementById('pledge-overview-content');
  if (overviewTrigger && overviewContent) {
    overviewTrigger.addEventListener('click', () => {
      const expanded = overviewTrigger.getAttribute('aria-expanded') === 'true';
      overviewTrigger.setAttribute('aria-expanded', String(!expanded));
      overviewContent.hidden = expanded;
      overviewTrigger.querySelector('.pledge-overview-toggle').textContent = expanded ? '펼치기 +' : '접기 −';
    });
  }

  // (5) 캠퍼스 환경개선 영상
  const campusSection = document.getElementById('campus');
  if (data.campusVideo && campusSection && !campusSection.hidden) {
    const campusId = youtubeId(data.campusVideo.url);
    const campusSlot = document.getElementById('campus-video-slot');
    if (campusId && campusSlot) {
      const campusPlayer = createYoutubePlayer(campusId, data.campusVideo.title);
      campusPlayer.className = 'campus-video-element';
      campusSlot.replaceWith(campusPlayer);
    }
  }

  // (7) 파일 받기
  if (Array.isArray(data.downloads) && document.getElementById('download-list')) {
    setHTML('download-list', data.downloads.map(item => {
      const url = safeUrl(item.url);
      return `
        <article class="download-row">
          <div class="file-info">
            <h3>${escapeHTML(item.title)}</h3>
            <p>${[item.format, item.size].filter(Boolean).map(escapeHTML).join(' · ')}</p>
          </div>
          ${url
            ? `<a href="${escapeHTML(url)}" download aria-label="${escapeHTML(item.title)} 다운로드">다운로드 ↓</a>`
            : '<button type="button" disabled>준비 중</button>'
          }
        </article>
      `;
    }).join(''));
  }

  // (8) 아카이브
  if (Array.isArray(data.archive) && document.getElementById('archive-list')) {
    let isArchiveExpanded = false;
    const renderArchive = () => {
      setHTML('archive-list', data.archive.map((item, i) => {
        const isHidden = !isArchiveExpanded && i >= 3;
        const url = safeUrl(item.url);
        return `
          <article class="archive-card${isHidden ? ' hidden' : ''}">
            <div class="archive-card-top">
              <div class="archive-meta">
                <time class="archive-date">${escapeHTML(item.date)}</time>
                ${item.category ? `<span class="archive-category">${escapeHTML(item.category)}</span>` : ''}
              </div>
              <h3 class="archive-title">${escapeHTML(item.title)}</h3>
            </div>
            <div class="archive-divider" aria-hidden="true"></div>
            <div class="archive-body">
              <p class="archive-keywords">${escapeHTML(item.keywords)}</p>
              <p class="archive-media">${escapeHTML(item.media)}</p>
            </div>
            <div class="archive-footer">
              ${url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" class="archive-link" aria-label="${escapeHTML(item.title)} 원문 보기 (새 창)">원문 보기 →</a>` : ''}
            </div>
          </article>
        `;
      }).join(''));
    };
    renderArchive();

    const toggleBtn = document.getElementById('archive-toggle-btn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        isArchiveExpanded = !isArchiveExpanded;
        renderArchive();
        toggleBtn.setAttribute('aria-expanded', String(isArchiveExpanded));
        toggleBtn.innerHTML = isArchiveExpanded
          ? '아카이브 접기 <span class="arrow">↑</span>'
          : `모두 보기 (총 ${data.archive.length}건) <span class="arrow">↓</span>`;
        if (!isArchiveExpanded) {
          const target = document.getElementById('archive');
          if (target) target.scrollIntoView({ behavior: 'smooth' });
        }
      });
    }
  }
}

// 3. 드로어 메뉴 & 접근성 공통 처리
const drawer = document.getElementById('navigation');
const openButton = document.getElementById('menu-open');
const closeButton = document.getElementById('menu-close');
const backdrop = document.getElementById('backdrop');
const main = document.querySelector('main');
const mobileHeader = document.querySelector('.mobile-header');
const topButton = document.getElementById('back-top');
const mobile = matchMedia('(max-width: 1024px)');
let opened = false;

function setDrawer(state, restore = true) {
  if (!drawer || !openButton || !backdrop) return;
  opened = state && mobile.matches;
  drawer.classList.toggle('open', opened);
  backdrop.hidden = !opened;
  openButton.setAttribute('aria-expanded', String(opened));
  document.body.classList.toggle('menu-open', opened);
  if (main) main.inert = opened;
  if (mobileHeader) mobileHeader.inert = opened;
  if (topButton) topButton.inert = opened;
  
  if (opened) {
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.inert = false;
    if (closeButton) closeButton.focus();
  } else {
    drawer.removeAttribute('role');
    drawer.removeAttribute('aria-modal');
    drawer.inert = mobile.matches;
    if (restore && mobile.matches) openButton.focus();
  }
}

if (openButton) openButton.addEventListener('click', () => setDrawer(true));
if (closeButton) closeButton.addEventListener('click', () => setDrawer(false));
if (backdrop) backdrop.addEventListener('click', () => setDrawer(false));

document.addEventListener('keydown', event => {
  if (!opened) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    setDrawer(false);
  }
  if (event.key === 'Tab' && drawer) {
    const focusable = [...drawer.querySelectorAll('a, button')].filter(el => el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

if (drawer) {
  drawer.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      if (opened) setDrawer(false);
    });
  });
}

mobile.addEventListener('change', () => {
  if (!drawer) return;
  const focused = drawer.contains(document.activeElement);
  setDrawer(false, false);
  if (mobile.matches && focused && openButton) openButton.focus();
});
setDrawer(false, false);

// 4. 스크롤 감지 (ScrollSpy) & 맨 위로 가기 버튼
if (!isStatementPage && drawer) {
  const links = [...drawer.querySelectorAll('nav a[href^="#"]')];
  const sectionIds = ['home', 'why', 'journey', 'pledges', 'campus', 'downloads', 'cardnews', 'archive'];
  const sections = sectionIds.map(id => document.getElementById(id)).filter(section => section && !section.hidden);
  let scheduled = false;

  function updateScroll() {
    scheduled = false;
    const threshold = mobile.matches ? 120 : 90;
    let active = sections[0]?.id || 'home';

    for (const section of sections) {
      if (section.getBoundingClientRect().top <= threshold) {
        active = section.id;
      }
    }

    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 6) {
      active = 'archive';
    }

    for (const link of links) {
      const id = link.hash.slice(1);
      const selected = (id === active);
      link.classList.toggle('active', selected);
      if (selected) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    }

    if (topButton) {
      topButton.hidden = scrollY < 400;
    }
  }

  function scheduleUpdate() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(updateScroll);
    }
  }

  addEventListener('scroll', scheduleUpdate, { passive: true });
  addEventListener('resize', scheduleUpdate);
  addEventListener('load', updateScroll);
  updateScroll();
} else if (topButton) {
  addEventListener('scroll', () => {
    topButton.hidden = scrollY < 400;
  }, { passive: true });
}
