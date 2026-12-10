import { jsDelivrBase } from './config.js';
import { openFullscreen, closeFullscreen, isFullscreenOpen } from './fullscreen-panel.js';
import { escapeHtml, escapeHtmlMultiline, highlightKeywords } from './highlight.js';
import { renderRichText } from './markdown.js';

function imageUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  // Stored paths are built from a picked filename, which routinely has
  // spaces or other characters that aren't valid raw in a URL.
  const encoded = path.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  return `${jsDelivrBase}/${encoded}`;
}

function youtubeEmbedId(url) {
  if (!url) return null;
  const match = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

const INITIAL_PROJECT_COUNT = 6;

// Deep-linking: every published project is registered by both id and slug so
// a `#project/<slug>` hash can reopen it on load or Back/Forward. Cards are
// registered too (when built) so the FLIP animation has a real source rect;
// projects behind "Show More" fall back to a synthetic centered source.
const projectRegistry = new Map();
const cardRegistry = new Map();
let currentDetailProject = null;

function buildProjectCard(project) {
  const card = document.createElement('article');
  card.className = `project-card reveal${project.featured ? ' project-card--featured' : ''}`;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');

  // Cap visible tags so cards stay tidy; the rest collapse into a +N chip.
  const MAX_TAGS = 3;
  const tags = project.tags || [];
  const shownTags = tags.slice(0, MAX_TAGS).map((t) => `<span class="tag mono">${escapeHtml(t)}</span>`);
  if (tags.length > MAX_TAGS) {
    shownTags.push(`<span class="tag mono tag--more">+${tags.length - MAX_TAGS}</span>`);
  }

  card.innerHTML = `
    <div class="project-card__media${project.coverImage ? '' : ' project-card__media--empty'}">
      ${
        project.coverImage
          ? `<img src="${imageUrl(project.coverImage)}" alt="${escapeHtml(project.title)}" loading="lazy" />`
          : `<span class="project-card__initial mono">${escapeHtml((project.title || '?').charAt(0).toUpperCase())}</span>`
      }
      ${project.featured ? '<span class="project-card__featured mono">Featured</span>' : ''}
    </div>
    <div class="project-card__body">
      <h3 class="project-card__title">${escapeHtml(project.title)}</h3>
      <p class="project-card__summary">${escapeHtml(project.summary)}</p>
      <div class="project-card__tags">
        ${shownTags.join('')}
      </div>
    </div>
  `;
  cardRegistry.set(project.id, card);
  const open = () => openProjectDetail(project, card);
  card.addEventListener('click', open);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open();
    }
  });
  const img = card.querySelector('.project-card__media img');
  if (img) {
    img.addEventListener(
      'error',
      () => {
        const media = card.querySelector('.project-card__media');
        media.classList.add('project-card__media--empty');
        img.remove();
        const initial = document.createElement('span');
        initial.className = 'project-card__initial mono';
        initial.textContent = (project.title || '?').charAt(0).toUpperCase();
        media.prepend(initial);
      },
      { once: true }
    );
  }
  return card;
}

export function renderProjects(projects) {
  const grid = document.getElementById('projectsGrid');
  grid.innerHTML = '';

  // Register every project for deep-linking regardless of whether its card
  // is in the initial batch or hidden behind "Show More".
  projectRegistry.clear();
  cardRegistry.clear();
  projects.forEach((p) => {
    projectRegistry.set(p.id, p);
    if (p.slug) projectRegistry.set(p.slug, p);
  });

  if (projects.length === 0) {
    grid.innerHTML = `
      <div class="projects__empty">
        <span class="projects__empty-icon" aria-hidden="true">✦</span>
        <p class="projects__empty-title">Projects are on their way</p>
        <p class="mono">Nothing's published here yet. Want to hear what I'm building right now?</p>
        <a href="#contact" class="btn btn--primary">Get in touch</a>
      </div>`;
    return;
  }

  // Featured projects (picked in the macOS app) fill the initial visible
  // rows first; the rest stay in their normal order behind "Show More".
  const featured = projects.filter((p) => p.featured);
  const rest = projects.filter((p) => !p.featured);
  const initial = [...featured, ...rest].slice(0, INITIAL_PROJECT_COUNT);
  const initialIds = new Set(initial.map((p) => p.id));
  const remaining = projects.filter((p) => !initialIds.has(p.id));

  initial.forEach((project) => grid.appendChild(buildProjectCard(project)));

  if (remaining.length === 0) return;

  const wrap = document.getElementById('projectsGrid').closest('.section');
  const showMoreWrap = document.createElement('div');
  showMoreWrap.className = 'projects__show-more';
  showMoreWrap.innerHTML = `<button type="button" class="btn btn--ghost" id="projectsShowMore">Show ${remaining.length} more project${remaining.length === 1 ? '' : 's'}</button>`;
  wrap.appendChild(showMoreWrap);

  document.getElementById('projectsShowMore').addEventListener('click', () => {
    const newCards = remaining.map((project) => buildProjectCard(project));
    newCards.forEach((card) => grid.appendChild(card));
    showMoreWrap.remove();
    // The boot-time initScrollReveals() only ever saw the initial batch —
    // newly-appended cards need their own reveal tween bound directly
    // instead of just showing up at full opacity mid-scroll.
    if (window.gsap && window.ScrollTrigger) {
      newCards.forEach((el) => {
        window.gsap.fromTo(
          el,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.4,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 95%', once: true },
          }
        );
      });
    } else {
      newCards.forEach((el) => {
        el.style.opacity = '1';
        el.style.transform = 'none';
      });
    }
  });
}

// ---- Tile rendering (right-column mosaic) --------------------------------

// Inline style string shared by generic tiles: background, text color, and
// text alignment all come straight from the per-tile config in the app.
function tileStyle(tile) {
  const decls = [];
  if (tile.bgColor) decls.push(`background-color: ${tile.bgColor}`);
  if (tile.textColor) decls.push(`color: ${tile.textColor}`);
  if (tile.textAlign) decls.push(`text-align: ${tile.textAlign}`);
  return decls.length ? ` style="${decls.join('; ')}"` : '';
}

function tileTextHtml(tile, project) {
  if (!tile.text) return '';
  const styleDecls = [];
  if (tile.fontSize) styleDecls.push(`font-size: ${tile.fontSize}px`);
  const style = styleDecls.length ? ` style="${styleDecls.join('; ')}"` : '';
  const html = highlightKeywords(escapeHtmlMultiline(tile.text), tile.highlights);
  return `<div class="project-detail__tile-text"${style}>${html}</div>`;
}

function tileImageHtml(src, project, fit) {
  if (!src) return '';
  const fitClass = fit === 'contain' ? ' project-detail__tile-img--contain' : '';
  return `<img class="project-detail__tile-img${fitClass}" src="${imageUrl(src)}" alt="${escapeHtml(project.heroTitle || project.title)}" loading="lazy" onerror="this.remove()" />`;
}

function tileInnerHtml(tile, project) {
  switch (tile.type) {
    case 'carousel': {
      const images = (tile.images || []).filter(Boolean);
      if (!images.length) return '';
      const slides = images
        .map((p) => tileImageHtml(p, project, tile.imageFit || 'cover'))
        .join('');
      // Arrows + dots only matter with more than one image. The track itself
      // is also drag-to-scroll (wired in wireCarousels) so desktop mice can
      // swipe it, not just trackpads.
      const multi = images.length > 1;
      const arrows = multi
        ? `<button class="project-detail__carousel-arrow project-detail__carousel-arrow--prev" aria-label="Previous image">‹</button>
           <button class="project-detail__carousel-arrow project-detail__carousel-arrow--next" aria-label="Next image">›</button>`
        : '';
      const dots = multi
        ? `<div class="project-detail__carousel-dots">${images
            .map((_, i) => `<span class="gallery-dot${i === 0 ? ' is-active' : ''}"></span>`)
            .join('')}</div>`
        : '';
      return `<div class="project-detail__carousel-viewport"><div class="project-detail__carousel">${slides}</div>${arrows}</div>${dots}`;
    }
    case 'video': {
      const embedId = youtubeEmbedId(tile.videoUrl);
      if (!embedId) return '';
      return `<div class="project-detail__tile-video"><iframe src="https://www.youtube.com/embed/${embedId}" title="${escapeHtml(project.heroTitle || project.title)} video" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
    }
    case 'tags': {
      const tags = project.tags || [];
      if (!tags.length) return '';
      return `<div class="project-detail__tile-tags">${tags
        .map((t) => `<span class="tag mono">${escapeHtml(t)}</span>`)
        .join('')}</div>`;
    }
    default:
      // Generic text / image / both tile — render whichever fields are set.
      return `${tileImageHtml(tile.image, project, tile.imageFit || 'cover')}${tileTextHtml(tile, project)}`;
  }
}

function buildTileHtml(tile, project) {
  const inner = tileInnerHtml(tile, project);
  if (!inner) return '';
  const classes = ['project-detail__tile', `project-detail__tile--${tile.type || 'content'}`];
  if (tile.fullWidth) classes.push('project-detail__tile--full');
  const body = `<div class="${classes.join(' ')}"${tileStyle(tile)}>${inner}</div>`;
  // A clickable tile wraps the whole thing in an anchor (external → new tab).
  if (tile.href) {
    const external = !tile.href.startsWith('#');
    const attrs = external ? ' target="_blank" rel="noopener"' : '';
    return `<a class="project-detail__tile-link" href="${escapeHtml(tile.href)}"${attrs}>${body}</a>`;
  }
  return body;
}

// Brand glyph for a CTA, inferred from its destination (App Store / Google
// Play / GitHub). Returns '' for anything else so generic links stay text-only.
function ctaIcon(href) {
  const h = (href || '').toLowerCase();
  if (h.includes('apps.apple.com') || h.includes('itunes.apple.com')) {
    return '<svg class="btn__icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 12.04c-.03-2.9 2.37-4.29 2.48-4.36-1.35-1.98-3.46-2.25-4.21-2.28-1.79-.18-3.5 1.05-4.41 1.05-.91 0-2.31-1.03-3.8-1-1.96.03-3.77 1.14-4.78 2.9-2.04 3.54-.52 8.78 1.46 11.65.97 1.4 2.12 2.97 3.63 2.91 1.46-.06 2.01-.94 3.77-.94 1.76 0 2.26.94 3.8.91 1.57-.03 2.56-1.42 3.52-2.83 1.11-1.62 1.57-3.19 1.59-3.27-.03-.01-3.05-1.17-3.08-4.64zM14.2 4.56c.8-.98 1.35-2.33 1.2-3.69-1.16.05-2.57.78-3.4 1.75-.74.86-1.39 2.25-1.22 3.57 1.3.1 2.62-.66 3.42-1.63z"/></svg>';
  }
  if (h.includes('play.google.com')) {
    return '<svg class="btn__icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20.5V3.5c0-.86.93-1.4 1.66-.96l14.49 8.5c.72.42.72 1.46 0 1.88l-14.49 8.5C3.93 21.9 3 21.36 3 20.5z"/></svg>';
  }
  if (h.includes('github.com')) {
    return '<svg class="btn__icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.46-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0112 6.84c.85 0 1.71.12 2.51.34 1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.26 10.26 0 0022 12.25C22 6.58 17.52 2 12 2z"/></svg>';
  }
  return '';
}

function buildCtaHtml(ctas) {
  return (ctas || [])
    .filter((c) => c && (c.text || c.href))
    .map((c, i) => {
      const cls = i === 0 ? 'btn btn--primary btn--lg' : 'btn btn--ghost btn--lg';
      const href = c.href || '#';
      const external = !href.startsWith('#');
      const attrs = external ? ' target="_blank" rel="noopener"' : '';
      return `<a href="${escapeHtml(href)}" class="${cls}"${attrs}>${ctaIcon(href)}${escapeHtml(c.text || '')}</a>`;
    })
    .join('');
}

// A store/source link counts as present only when it's a real URL — an empty
// string or the "#" placeholder means "not on this store", so its badge/pill
// is omitted (a not-yet-released project simply shows none).
function hasStoreLink(url) {
  return typeof url === 'string' && url.trim() !== '' && url.trim() !== '#';
}

// Dedicated store CTAs: official App Store / Google Play badges plus a "View
// on GitHub" pill (reusing the site's own .btn--ghost styling). Rendered above
// the generic ctas[] row, so custom buttons (Live Site, etc.) still show below.
function buildStoreBadges(project) {
  const out = [];
  if (hasStoreLink(project.appStoreUrl)) {
    out.push(
      `<a class="project-detail__badge" href="${escapeHtml(project.appStoreUrl)}" target="_blank" rel="noopener" aria-label="Download on the App Store"><img src="/assets/img/badge-appstore.svg" alt="Download on the App Store" width="135" height="40" /></a>`
    );
  }
  if (hasStoreLink(project.googlePlayUrl)) {
    out.push(
      `<a class="project-detail__badge" href="${escapeHtml(project.googlePlayUrl)}" target="_blank" rel="noopener" aria-label="Get it on Google Play"><img src="/assets/img/badge-googleplay.svg" alt="Get it on Google Play" width="135" height="40" /></a>`
    );
  }
  if (hasStoreLink(project.githubUrl)) {
    out.push(
      `<a class="btn btn--ghost btn--lg project-detail__badge--github" href="${escapeHtml(project.githubUrl)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.37.5 0 5.78 0 12.29c0 5.2 3.44 9.6 8.21 11.16.6.11.82-.25.82-.56 0-.28-.01-1.02-.02-2-3.34.71-4.04-1.58-4.04-1.58-.55-1.37-1.33-1.74-1.33-1.74-1.09-.73.08-.72.08-.72 1.2.08 1.84 1.22 1.84 1.22 1.07 1.8 2.81 1.28 3.5.98.11-.76.42-1.28.76-1.57-2.67-.3-5.47-1.31-5.47-5.83 0-1.29.47-2.34 1.23-3.17-.12-.3-.53-1.52.12-3.16 0 0 1-.32 3.3 1.21a11.6 11.6 0 0 1 6 0c2.28-1.53 3.29-1.21 3.29-1.21.65 1.64.24 2.86.12 3.16.77.83 1.23 1.88 1.23 3.17 0 4.53-2.81 5.53-5.49 5.82.43.37.81 1.1.81 2.22 0 1.6-.01 2.89-.01 3.29 0 .31.21.68.82.56A12.01 12.01 0 0 0 24 12.29C24 5.78 18.63.5 12 .5z"/></svg>View on GitHub</a>`
    );
  }
  return out.length ? `<div class="project-detail__badges">${out.join('')}</div>` : '';
}

// Credits: optional "<prefix> <linked name>" lines (e.g. "Logo by: Person A").
// Hidden entirely when there are none.
function buildCredits(project) {
  const credits = Array.isArray(project.credits)
    ? project.credits.filter((c) => c && (c.name || c.prefix))
    : [];
  if (!credits.length) return '';
  const items = credits
    .map((c) => {
      const prefix = c.prefix ? `<span class="project-detail__credit-prefix">${escapeHtml(c.prefix)}</span> ` : '';
      const name = hasStoreLink(c.href)
        ? `<a class="project-detail__credit-link" href="${escapeHtml(c.href)}" target="_blank" rel="noopener">${escapeHtml(c.name)}</a>`
        : `<span class="project-detail__credit-name">${escapeHtml(c.name)}</span>`;
      return `<li class="project-detail__credit">${prefix}${name}</li>`;
    })
    .join('');
  return `<section class="project-detail__credits"><h2 class="project-detail__about-heading">Credits</h2><ul class="project-detail__credits-list">${items}</ul></section>`;
}

// Collect a project's images (cover first, then gallery), de-duplicated.
function collectImages(project) {
  const seen = new Set();
  const out = [];
  [project.coverImage, ...(project.gallery || [])].forEach((src) => {
    if (src && !seen.has(src)) {
      seen.add(src);
      out.push(src);
    }
  });
  return out;
}

// WHMSYCODE-style app detail: hero → screenshot strip → about. Built from the
// normalized project fields (see data-service.normalizeProject); the project's
// own accent is applied by openFullscreen as --color-accent.
function buildAppDetailMarkup(project) {
  const titleFontStyle = project.titleFontSize ? ` style="font-size: ${project.titleFontSize}px"` : '';
  const ctasHtml = buildCtaHtml(project.ctas);
  const images = collectImages(project);
  const altText = escapeHtml(project.heroTitle || project.title || '');

  const logoHtml = project.logo
    ? `<img class="project-detail__logo" src="${imageUrl(project.logo)}" alt="${altText} logo" onerror="this.remove()" />`
    : '';
  const badgesHtml = buildStoreBadges(project);
  const creditsHtml = buildCredits(project);
  const eyebrow = project.category
    ? `<p class="project-detail__eyebrow">${escapeHtml(project.category)}</p>`
    : '';
  const subtitle = project.subtitle
    ? `<p class="project-detail__subtitle">${escapeHtml(project.subtitle)}</p>`
    : '';
  const leadMedia = images[0]
    ? `<div class="project-detail__hero-media"><img src="${imageUrl(images[0])}" alt="${altText}" onerror="this.closest('.project-detail__hero-media').remove()" /></div>`
    : '';

  const stripHtml = images.length
    ? `<section class="project-detail__strip-wrap"><div class="project-detail__strip">${images
        .map((src) => `<img src="${imageUrl(src)}" alt="${altText}" loading="lazy" onerror="this.remove()" />`)
        .join('')}</div></section>`
    : '';

  const videoId = youtubeEmbedId(project.youtubeUrl);
  const videoHtml = videoId
    ? `<div class="project-detail__tile-video"><iframe src="https://www.youtube.com/embed/${videoId}" title="${altText} video" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`
    : '';
  const captionHtml = project.caption
    ? `<div class="project-detail__caption">${renderRichText(project.caption, [])}</div>`
    : '';
  const tags = (project.tags || []).filter(Boolean);
  const tagsHtml = tags.length
    ? `<div class="project-detail__tagchips">${tags
        .map((t) => `<span class="tag mono">${escapeHtml(t)}</span>`)
        .join('')}</div>`
    : '';
  const aboutInner = [captionHtml, videoHtml, tagsHtml].filter(Boolean).join('');
  const aboutHtml = aboutInner
    ? `<section class="project-detail__about"><h2 class="project-detail__about-heading">About</h2>${aboutInner}</section>`
    : '';

  return `
    <button class="fullscreen-panel__close" aria-label="Close">✕</button>
    <div class="fullscreen-panel__content project-detail project-detail--stacked">
      <header class="project-detail__hero">
        <div class="project-detail__hero-copy">
          ${logoHtml}
          ${eyebrow}
          <h1 class="project-detail__title"${titleFontStyle}>${escapeHtmlMultiline(project.heroTitle || project.title)}</h1>
          ${subtitle}
          ${badgesHtml}
          ${ctasHtml ? `<div class="project-detail__ctas">${ctasHtml}</div>` : ''}
        </div>
        ${leadMedia}
      </header>
      ${stripHtml}
      ${aboutHtml}
      ${creditsHtml}
    </div>
  `;
}

// Dispatch: author-composed tiles keep the legacy mosaic; field-based projects
// (the current model) get the new app-style layout.
function buildFullscreenMarkup(project) {
  return project.hasCustomTiles ? buildMosaicMarkup(project) : buildAppDetailMarkup(project);
}

function buildMosaicMarkup(project) {
  const titleFontStyle = project.titleFontSize ? ` style="font-size: ${project.titleFontSize}px"` : '';
  const ctasHtml = buildCtaHtml(project.ctas);
  const tilesHtml = (project.tiles || []).map((tile) => buildTileHtml(tile, project)).join('');

  return `
    <button class="fullscreen-panel__close" aria-label="Close">✕</button>
    <div class="fullscreen-panel__content project-detail">
      <aside class="project-detail__aside">
        <h1 class="project-detail__title"${titleFontStyle}>${escapeHtmlMultiline(project.heroTitle || project.title)}</h1>
        ${project.subtitle ? `<p class="project-detail__subtitle">${escapeHtml(project.subtitle)}</p>` : ''}
        ${project.caption ? `<p class="project-detail__caption">${renderRichText(project.caption, [])}</p>` : ''}
        ${ctasHtml ? `<div class="project-detail__ctas">${ctasHtml}</div>` : ''}
      </aside>
      <div class="project-detail__mosaic"><div class="project-detail__mosaic-grid">${tilesHtml}</div></div>
    </div>
  `;
}

// Wires each carousel tile: keeps the dots in sync with scroll position,
// makes the track drag-to-scroll (so a desktop mouse can swipe, not just a
// trackpad), and wires the prev/next arrows. The active dot's color comes
// from --color-accent, which openFullscreen already sets per-project.
function wireCarousels(panel) {
  panel.querySelectorAll('.project-detail__tile--carousel').forEach((tile) => {
    const gallery = tile.querySelector('.project-detail__carousel');
    if (!gallery) return;
    const dots = tile.querySelectorAll('.project-detail__carousel-dots .gallery-dot');
    const images = Array.from(gallery.querySelectorAll('img'));

    // Dot sync.
    if (dots.length) {
      let ticking = false;
      gallery.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          const center = gallery.scrollLeft + gallery.clientWidth / 2;
          let closest = 0;
          let closestDistance = Infinity;
          images.forEach((img, i) => {
            const distance = Math.abs(img.offsetLeft + img.offsetWidth / 2 - center);
            if (distance < closestDistance) {
              closestDistance = distance;
              closest = i;
            }
          });
          dots.forEach((dot, i) => dot.classList.toggle('is-active', i === closest));
        });
      });
    }

    // Prev/next arrows scroll by a full slide.
    const viewport = tile.querySelector('.project-detail__carousel-viewport');
    viewport?.querySelector('.project-detail__carousel-arrow--prev')?.addEventListener('click', () => {
      gallery.scrollBy({ left: -gallery.clientWidth, behavior: 'smooth' });
    });
    viewport?.querySelector('.project-detail__carousel-arrow--next')?.addEventListener('click', () => {
      gallery.scrollBy({ left: gallery.clientWidth, behavior: 'smooth' });
    });

    // Drag-to-scroll (pointer events). scroll-snap is suspended mid-drag via
    // .is-dragging so the track follows the cursor freely, then snaps on
    // release. A past-threshold drag cancels the click so dragging across a
    // linked carousel tile doesn't also follow its href.
    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let moved = false;
    gallery.addEventListener('pointerdown', (e) => {
      isDown = true;
      moved = false;
      startX = e.clientX;
      startScroll = gallery.scrollLeft;
      gallery.classList.add('is-dragging');
      try { gallery.setPointerCapture(e.pointerId); } catch {}
    });
    gallery.addEventListener('pointermove', (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      gallery.scrollLeft = startScroll - dx;
    });
    const endDrag = (e) => {
      if (!isDown) return;
      isDown = false;
      gallery.classList.remove('is-dragging');
      try { gallery.releasePointerCapture(e.pointerId); } catch {}
    };
    gallery.addEventListener('pointerup', endDrag);
    gallery.addEventListener('pointercancel', endDrag);
    gallery.addEventListener(
      'click',
      (e) => {
        if (moved) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );
  });
}

function openProjectDetail(project, sourceEl, { syntheticSource } = {}) {
  if (isFullscreenOpen()) return;
  currentDetailProject = project;

  openFullscreen({
    id: `project:${project.id}`,
    sourceEl,
    innerHTML: buildFullscreenMarkup(project),
    accentColor: project.accentColor,
    textColor: project.textColor,
    onClosed: () => {
      currentDetailProject = null;
      syntheticSource?.remove();
      // Strip the project hash on close without firing hashchange (pushState
      // is silent) so we don't recursively re-enter handleProjectHash.
      if (location.hash.startsWith('#project/')) {
        history.pushState(null, '', location.pathname + location.search);
      }
    },
  });

  // Set the shareable hash AFTER openFullscreen so the hashchange it fires
  // sees the panel already open (and is a no-op) rather than racing it.
  const slug = project.slug || project.id;
  const targetHash = `#project/${encodeURIComponent(slug)}`;
  if (location.hash !== targetHash) {
    location.hash = targetHash;
  }

  const panel = document.querySelector('.fullscreen-panel');
  if (panel) wireCarousels(panel);
}

// Opens a project from a slug/id (deep link). Uses its card as the FLIP
// source when present; otherwise a 1×1 element at the viewport center so the
// expand still animates from somewhere sensible.
function openProjectByKey(key) {
  const project = projectRegistry.get(key);
  if (!project) return;
  if (isFullscreenOpen(`project:${project.id}`)) return;
  const card = cardRegistry.get(project.id);
  if (card) {
    openProjectDetail(project, card);
    return;
  }
  const synthetic = document.createElement('div');
  synthetic.style.cssText =
    'position:fixed;top:50%;left:50%;width:1px;height:1px;pointer-events:none;opacity:0;';
  document.body.appendChild(synthetic);
  openProjectDetail(project, synthetic, { syntheticSource: synthetic });
}

// Single source of truth for hash → panel state, so the browser Back/Forward
// buttons and shared links both work. Runs on load and on hashchange.
function handleProjectHash() {
  const match = location.hash.match(/^#project\/(.+)$/);
  if (match) {
    openProjectByKey(decodeURIComponent(match[1]));
  } else if (currentDetailProject) {
    closeFullscreen();
  }
}

window.addEventListener('hashchange', handleProjectHash);

// Called from main.js after the first renderProjects so a page loaded
// directly on a #project/<slug> URL opens that project.
export function openProjectFromHash() {
  handleProjectHash();
}
