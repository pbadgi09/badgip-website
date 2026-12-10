import { jsDelivrBase } from './config.js';
import { firstValueOfType, openBlogDetail } from './render-personal.js';
import { escapeHtml, highlightKeywords } from './highlight.js';
import { renderRichText } from './markdown.js';

export function renderAbout(about, blogPosts) {
  renderProfessionalTimeline(
    about.professionalBio,
    about.professionalTimeline,
    about.professionalBioFontSize,
    about.professionalHighlights
  );
  renderPersonalTimeline(
    about.personalBio,
    about.personalTimeline,
    about.personalBioFontSize,
    about.personalHighlights,
    blogPosts || []
  );
}

// Fills `#aboutBio-<mode>`, which only exists if a page section for that
// mode was actually mounted (see render-sections.js) — harmless no-op
// otherwise, so a mode without an About section configured just silently
// has nothing to fill in.
function renderBio(mode, bio, fontSize, highlights) {
  const bioEl = document.getElementById(`aboutBio-${mode}`);
  if (!bioEl) return;
  const text = bio || (mode === 'professional' ? "I'm a developer who cares about building things well." : '');
  bioEl.innerHTML = renderRichText(text, highlights);
  if (fontSize > 0) {
    bioEl.style.fontSize = `${fontSize}px`;
  } else {
    bioEl.style.removeProperty('font-size');
  }
}

function renderProfessionalTimeline(bio, timelineEntries, fontSize, highlights) {
  renderBio('professional', bio, fontSize, highlights);

  const timelineEl = document.getElementById('timeline-professional');
  if (!timelineEl) return;

  (timelineEntries || []).forEach((entry) => {
    const item = document.createElement('div');
    item.className = 'timeline__item reveal';
    item.innerHTML = `
      <span class="timeline__dot"></span>
      <span class="timeline__year mono">${escapeHtml(formatYearRange(entry))}</span>
      <div class="timeline__header">
        ${entry.logo ? `<img class="timeline__logo" src="${resolveUrl(entry.logo)}" alt="" loading="lazy" onerror="this.remove()" />` : ''}
        <h3 class="timeline__title">${escapeHtml(entry.title)}</h3>
      </div>
      <p class="timeline__description">${escapeHtml(entry.description)}</p>
    `;
    timelineEl.appendChild(item);
  });
}

// Personal timeline as a scrapbook trail of postcards: each place or
// milestone (and any blog-linked entry, which opens its post) is a small
// card with its picture, years and a line of text, slightly tilted and
// joined by a dashed line. Order is whatever the mac app's drag-to-reorder
// left them in.
function renderPersonalTimeline(bio, timelineEntries, fontSize, highlights, blogPosts) {
  renderBio('personal', bio, fontSize, highlights);

  const timelineEl = document.getElementById('timeline-personal');
  if (!timelineEl) return;

  const postsById = new Map(blogPosts.map((p) => [p.id, p]));
  let index = 0;
  (timelineEntries || []).forEach((entry) => {
    let item;
    if (entry.blogRef) {
      const post = postsById.get(entry.blogRef);
      if (!post) return;
      item = buildBlogPostcard(post, index);
    } else {
      item = buildPostcard(entry, index);
    }
    timelineEl.appendChild(item);
    index += 1;
  });
}

function postcardMedia(imagePath) {
  if (!imagePath) return '<div class="postcard__media postcard__media--empty" aria-hidden="true"></div>';
  return `<div class="postcard__media"><img src="${resolveUrl(imagePath)}" alt="" loading="lazy" onerror="this.parentElement.classList.add('postcard__media--empty'); this.remove();" /></div>`;
}

function buildPostcard(entry, index) {
  const item = document.createElement('li');
  item.className = 'postcard reveal';
  item.style.setProperty('--tilt', TILTS[index % TILTS.length]);
  item.innerHTML = `
    ${postcardMedia(entry.logo)}
    <span class="postcard__year mono">${escapeHtml(formatYearRange(entry))}</span>
    <h3 class="postcard__title">${escapeHtml(entry.title)}</h3>
    ${entry.description ? `<p class="postcard__desc">${escapeHtml(entry.description)}</p>` : ''}
  `;
  return item;
}

function buildBlogPostcard(post, index) {
  const title = firstValueOfType(post.sections, 'title') || 'Untitled';
  const item = document.createElement('li');
  item.className = 'postcard postcard--blog reveal';
  item.style.setProperty('--tilt', TILTS[index % TILTS.length]);
  item.innerHTML = `
    <button type="button" class="postcard__open">
      ${postcardMedia(post.coverImage)}
      ${post.timelineYear ? `<span class="postcard__year mono">${escapeHtml(post.timelineYear)}</span>` : ''}
      <h3 class="postcard__title">${escapeHtml(title)}</h3>
      <span class="postcard__desc">Read the post →</span>
    </button>
  `;
  item.querySelector('.postcard__open').addEventListener('click', () => openBlogDetail(post, item));
  return item;
}

const TILTS = ['-1.6deg', '1.2deg', '-0.6deg', '1.8deg'];

function formatYearRange(entry) {
  return entry.endYear ? `${entry.year} – ${entry.endYear}` : entry.year;
}

function resolveUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  // Stored paths are built from a picked filename, which routinely has
  // spaces or other characters that aren't valid raw in a URL.
  const encoded = path.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  return `${jsDelivrBase}/${encoded}`;
}
