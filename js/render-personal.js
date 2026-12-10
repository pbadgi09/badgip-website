import { jsDelivrBase } from './config.js';
import { openFullscreen, isFullscreenOpen } from './fullscreen-panel.js';

function imageUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  // Stored paths are built from a picked filename, which routinely has
  // spaces or other characters that aren't valid raw in a URL.
  const encoded = path.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  return `${jsDelivrBase}/${encoded}`;
}

function youtubeVideoId(url) {
  if (!url) return null;
  const match = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function escapeHtml(str) {
  if (str == null) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

// Shared with the personal timeline (render-about.js), which needs to
// look up a post's title without duplicating this lookup.
export function firstValueOfType(sections, type) {
  const match = (sections || []).find((s) => s.type === type);
  return match ? match.value : '';
}

// Set once at boot from settings.hero so the blog byline can show an
// avatar + author name without every render-personal.js call needing to
// thread settings through.
let authorInfo = { name: '', avatar: '' };

export function setBlogAuthor({ name, avatar }) {
  authorInfo = { name: name || '', avatar: avatar || '' };
}

const MAX_YOUTUBE_VIDEOS = 10;
const MAX_BLOG_POSTS = 5;

// ---------- YouTube carousel ----------

// Only shows if a channel URL is actually set — leaving it blank in the
// app hides this entirely rather than showing a broken/empty card.
export function renderYoutubeChannel(channel) {
  const link = document.getElementById('youtubeChannel');
  if (!link) return;
  if (!channel || !channel.url) {
    link.hidden = true;
    return;
  }
  link.href = channel.url;
  document.getElementById('youtubeChannelName').textContent = channel.name ? `More on ${channel.name}` : 'More on YouTube';

  const avatar = document.getElementById('youtubeChannelAvatar');
  if (channel.avatarImage) {
    avatar.src = imageUrl(channel.avatarImage);
    avatar.hidden = false;
    avatar.addEventListener('error', () => { avatar.hidden = true; }, { once: true });
  } else {
    avatar.hidden = true;
  }
  link.hidden = false;
}

// Featured video (the newest, large) plus a grid of the rest. Each one
// swaps its thumbnail for the YouTube player in place when played.
export function renderYoutubeCarousel(allVideos) {
  const videos = allVideos
    .slice(0, MAX_YOUTUBE_VIDEOS)
    .map((video) => ({ ...video, videoId: youtubeVideoId(video.url) }))
    .filter((video) => video.videoId);
  const wall = document.getElementById('youtubeCarousel');
  wall.innerHTML = '';

  if (videos.length === 0) {
    wall.innerHTML = `
      <div class="projects__empty">
        <p class="projects__empty-title">No videos yet</p>
        <p class="mono">New videos will show up here as soon as they're out.</p>
      </div>`;
    return;
  }

  videos.forEach((video, i) => {
    const featured = i === 0;
    const thumb = `https://img.youtube.com/vi/${video.videoId}/${featured ? 'maxresdefault' : 'hqdefault'}.jpg`;
    const card = document.createElement('div');
    card.className = `youtube-card${featured ? ' youtube-card--featured' : ''} reveal`;
    card.innerHTML = `
      <div class="youtube-card__media">
        <img src="${thumb}" alt="" loading="${featured ? 'eager' : 'lazy'}" />
        <button class="youtube-card__play" aria-label="Play ${escapeHtml(video.title)}">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <p class="youtube-card__title">${escapeHtml(video.title)}</p>
    `;
    const img = card.querySelector('img');
    // Not every upload has a max-res thumbnail; YouTube serves a 120px
    // grey placeholder instead of a 404, so check the real width too.
    img.addEventListener('load', () => {
      if (featured && img.naturalWidth < 200) img.src = `https://img.youtube.com/vi/${video.videoId}/hqdefault.jpg`;
    });
    img.addEventListener('error', () => {
      img.src = `https://img.youtube.com/vi/${video.videoId}/hqdefault.jpg`;
    }, { once: true });

    card.querySelector('.youtube-card__play').addEventListener('click', () => {
      const media = card.querySelector('.youtube-card__media');
      media.innerHTML = `<iframe src="https://www.youtube.com/embed/${video.videoId}?autoplay=1" title="${escapeHtml(video.title)}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    });

    wall.appendChild(card);
  });
}

// ---------- Blog ----------

// Blog is deliberately a list, not a card grid — it should read as
// distinct from the Projects section rather than a second grid of tiles.
export function renderBlogGrid(allPosts) {
  const posts = allPosts.slice(0, MAX_BLOG_POSTS);
  const list = document.getElementById('blogGrid');
  list.innerHTML = '';

  // No posts yet: hide the Blog section and its nav link entirely rather
  // than showing an empty page (CSS hides [data-empty]).
  const section = list.closest('section');
  const navItem = section && document.querySelector(`#navList a[data-nav-link="${section.id}"]`)?.closest('li');
  [section, navItem].forEach((el) => el?.toggleAttribute('data-empty', posts.length === 0));
  if (posts.length === 0) return;

  posts.forEach((post) => {
    const title = firstValueOfType(post.sections, 'title') || 'Untitled';
    const subtitle = firstValueOfType(post.sections, 'subtitle');
    const dateLabel = post.publishedAt
      ? new Date(post.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
      : '';

    const row = document.createElement('article');
    row.className = 'blog-list-item reveal';
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.innerHTML = `
      <div class="blog-list-item__media${post.coverImage ? '' : ' blog-list-item__media--empty'}">
        ${
          post.coverImage
            ? `<img src="${imageUrl(post.coverImage)}" alt="${escapeHtml(title)}" loading="lazy" />`
            : `<span class="mono">${escapeHtml(title.charAt(0).toUpperCase())}</span>`
        }
      </div>
      <div class="blog-list-item__body">
        ${dateLabel ? `<span class="blog-list-item__date mono">${dateLabel}</span>` : ''}
        <h3 class="blog-list-item__title">${escapeHtml(title)}</h3>
        ${subtitle ? `<p class="blog-list-item__subtitle">${escapeHtml(subtitle)}</p>` : ''}
      </div>
      <span class="blog-list-item__arrow" aria-hidden="true">→</span>
    `;

    const img = row.querySelector('.blog-list-item__media img');
    if (img) {
      img.addEventListener(
        'error',
        () => {
          const media = row.querySelector('.blog-list-item__media');
          media.classList.add('blog-list-item__media--empty');
          img.remove();
          const initial = document.createElement('span');
          initial.className = 'mono';
          initial.textContent = title.charAt(0).toUpperCase();
          media.prepend(initial);
        },
        { once: true }
      );
    }

    const open = () => openBlogDetail(post, row);
    row.addEventListener('click', open);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });

    list.appendChild(row);
  });
}

// A "chip": bold white-on-black text, using box-decoration-break so a
// caption that wraps onto multiple lines renders as separate stacked
// blocks per line (the look from the reference site) rather than one
// rectangle stretching across every line.
function renderChip(text) {
  return `<span class="text-chip">${escapeHtml(text)}</span>`;
}

function sectionStyle(section) {
  const decls = [];
  if (section.accentColor) decls.push(`--chip-bg: ${section.accentColor}`);
  if (section.textColor) decls.push(`color: ${section.textColor}`);
  return decls.length ? ` style="${decls.join('; ')}"` : '';
}

function renderBlogSection(section) {
  const value = section.value;
  const style = sectionStyle(section);
  const subtitleHtml = section.subtitle ? `<p class="blog-section__item-subtitle">${escapeHtml(section.subtitle)}</p>` : '';

  if (section.type === 'image') {
    const captionHtml = section.title
      ? `<div class="blog-section__image-caption">${renderChip(section.title)}</div>`
      : '';
    return `<div class="blog-section-block"${style}>
      <div class="blog-section__image-wrap">
        <img class="blog-section__image" src="${imageUrl(value)}" alt="" loading="lazy" />
        ${captionHtml}
      </div>
      ${subtitleHtml}
    </div>`;
  }

  const chipHeading = section.title ? `<div class="blog-section__chip-heading">${renderChip(section.title)}</div>` : '';
  const caption = chipHeading + subtitleHtml;

  switch (section.type) {
    case 'title':
      return `<h2 class="blog-section__title"${style}>${escapeHtml(value)}</h2>`;
    case 'subtitle':
      return `<p class="blog-section__subtitle"${style}>${escapeHtml(value)}</p>`;
    case 'text':
      return `<div class="blog-section-block"${style}>${caption}<p class="blog-section__text">${escapeHtml(value)}</p></div>`;
    case 'code':
      return `<div class="blog-section-block"${style}>${caption}<pre class="blog-section__code"><code>${escapeHtml(value)}</code></pre></div>`;
    case 'map':
      // Google Maps embeds capture the wheel for zoom, which makes the page
      // scroll appear to "stick" the moment the cursor crosses the map. A
      // click-to-activate cover keeps the wheel scrolling the page until the
      // reader deliberately opts into interacting with the map.
      return `<div class="blog-section-block"${style}>${caption}<div class="blog-section__map">
        <iframe src="https://www.google.com/maps?q=${encodeURIComponent(value)}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Map: ${escapeHtml(value)}"></iframe>
        <button type="button" class="blog-section__map-overlay mono">Click to interact with map</button>
      </div></div>`;
    default:
      return '';
  }
}

function buildBlogFullscreenMarkup(post) {
  const sections = post.sections || [];
  const titleIndex = sections.findIndex((s) => s.type === 'title');
  const titleValue = titleIndex >= 0 ? sections[titleIndex].value : '';

  let bodySections = sections;
  let heroHtml = '';
  if (post.coverImage) {
    heroHtml = `<div class="fullscreen-panel__hero">
      <img src="${imageUrl(post.coverImage)}" alt="${escapeHtml(titleValue)}" />
      ${titleValue ? `<div class="fullscreen-panel__hero-caption">${renderChip(titleValue)}</div>` : ''}
    </div>`;
    if (titleIndex >= 0) bodySections = sections.filter((_, i) => i !== titleIndex);
  }

  const dateLabel = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : '';
  const bylineHtml =
    authorInfo.name || dateLabel
      ? `<div class="blog-byline">
          ${authorInfo.avatar ? `<img class="blog-byline__avatar" src="${imageUrl(authorInfo.avatar)}" alt="" onerror="this.remove()" />` : ''}
          <div class="blog-byline__meta">
            ${authorInfo.name ? `<span class="blog-byline__name">${escapeHtml(authorInfo.name)}</span>` : ''}
            ${dateLabel ? `<span class="blog-byline__date mono">${dateLabel}</span>` : ''}
          </div>
        </div>`
      : '';

  return `
    ${heroHtml}
    <button class="fullscreen-panel__close" aria-label="Close">✕</button>
    <div class="fullscreen-panel__content fullscreen-panel__content--article">
      ${bylineHtml}
      ${bodySections.map(renderBlogSection).join('')}
    </div>
  `;
}

// Exported so the personal timeline (render-about.js) can open a
// blog-linked card with the exact same matched-geometry transition used
// for the Blog section's own list items.
export function openBlogDetail(post, row) {
  if (isFullscreenOpen()) return;
  const panelReady = () => {
    document.querySelectorAll('.blog-section__map-overlay').forEach((btn) => {
      btn.addEventListener('click', () => btn.remove());
    });
  };
  openFullscreen({
    id: `blog:${post.id}`,
    sourceEl: row,
    innerHTML: buildBlogFullscreenMarkup(post),
  });
  // The overlay buttons only exist once openFullscreen has inserted the
  // markup — wire them up right after.
  panelReady();
}
