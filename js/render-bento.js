// Professional "About" as a bento grid: one glanceable block of tiles built
// from the same admin data the old bio + vertical timeline used.
//
//   bio (wide)            | now (current role)
//   featured project (2x2)| experience list
//                         | skills | get in touch
//
// It takes over the inside of #about-professional (so the nav's "About"
// link still lands here) after renderAbout() has filled the bio, and pulls
// the first Professional custom section (the skills icons) in as a tile.

import { jsDelivrBase } from './config.js';
import { escapeHtml } from './highlight.js';
import { socialLinksHtml } from './render-home.js';

function assetUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  const encoded = path.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  return `${jsDelivrBase}/${encoded}`;
}

function years(entry) {
  return entry.endYear ? `${entry.year} – ${entry.endYear}` : entry.year || '';
}

function logo(entry, cls) {
  return entry.logo
    ? `<img class="${cls}" src="${assetUrl(entry.logo)}" alt="" loading="lazy" onerror="this.remove()" />`
    : '';
}

function skillIcon(icon) {
  if (!icon) return '';
  const isImage = /^https?:\/\//.test(icon) || /\.(png|jpe?g|svg|webp|gif)$/i.test(icon);
  return isImage
    ? `<img src="${assetUrl(icon)}" alt="" loading="lazy" onerror="this.remove()" />`
    : `<span aria-hidden="true">${escapeHtml(icon)}</span>`;
}

// The skills come from the first custom section saved for Professional mode
// (Sections tab in the admin app). main.js keeps that section out of the
// normal page flow so the same icons aren't listed twice.
export function pickSkillsSection(pageSections) {
  return [...(pageSections || [])]
    .filter((s) => s.mode === 'professional' && s.kind === 'custom' && (s.items || []).length)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0] || null;
}

export function renderBento({ about, projects, skillsSection, settings }) {
  const section = document.getElementById('about-professional');
  if (!section) return;

  const timeline = about?.professionalTimeline || [];
  const now = timeline.find((t) => /present/i.test(t.endYear || '')) || timeline[0];
  const past = timeline.filter((t) => t !== now);
  const featured = (projects || []).find((p) => p.featured) || (projects || [])[0];
  const skills = [...(skillsSection?.items || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const bioEl = section.querySelector('.about__bio');
  section.querySelector('.timeline, .timeline-horizontal')?.remove();

  const grid = document.createElement('div');
  grid.className = 'bento';
  grid.innerHTML = `
    <div class="bento__tile bento__tile--bio reveal"></div>
    ${now ? `
    <div class="bento__tile bento__tile--now reveal">
      <span class="bento__eyebrow mono"><span class="bento__live" aria-hidden="true"></span>Now</span>
      ${logo(now, 'bento__now-logo')}
      <h3 class="bento__now-title">${escapeHtml(now.title)}</h3>
      <p class="bento__now-desc">${escapeHtml(now.description || '')}</p>
      <span class="bento__meta mono">${escapeHtml(years(now))}</span>
    </div>` : ''}
    ${featured ? `
    <a class="bento__tile bento__tile--featured reveal" href="#project/${encodeURIComponent(featured.slug || featured.id)}">
      <div class="bento__featured-media">
        ${featured.coverImage ? `<img src="${assetUrl(featured.coverImage)}" alt="" loading="lazy" />` : ''}
      </div>
      <div class="bento__featured-body">
        <span class="bento__eyebrow mono">Featured project</span>
        <h3 class="bento__featured-title">${escapeHtml(featured.title)}</h3>
        <p class="bento__featured-summary">${escapeHtml(featured.summary || '')}</p>
        <span class="bento__link">Open project <span aria-hidden="true">→</span></span>
      </div>
    </a>` : ''}
    ${past.length ? `
    <div class="bento__tile bento__tile--exp reveal">
      <span class="bento__eyebrow mono">Before that</span>
      <ol class="bento__exp">
        ${past.map((t) => `
          <li class="bento__exp-item">
            ${logo(t, 'bento__exp-logo')}
            <div>
              <p class="bento__exp-title">${escapeHtml(t.title)}</p>
              <p class="bento__exp-desc">${escapeHtml(t.description || '')}</p>
            </div>
            <span class="bento__meta mono">${escapeHtml(years(t))}</span>
          </li>`).join('')}
      </ol>
    </div>` : ''}
    ${skills.length ? `
    <div class="bento__tile bento__tile--skills reveal">
      <span class="bento__eyebrow mono">${escapeHtml(skillsSection.title || 'Skills')}</span>
      <ul class="bento__skills">
        ${skills.map((s) => `<li class="bento__skill">${skillIcon(s.icon)}${s.label ? `<span>${escapeHtml(s.label)}</span>` : ''}</li>`).join('')}
      </ul>
    </div>` : ''}
    <div class="bento__tile bento__tile--cta reveal">
      <span class="bento__eyebrow mono">Say hello</span>
      <p class="bento__cta-text">Have an app idea or a role in mind?</p>
      <a class="btn btn--primary" href="#contact">Get in touch <span class="btn__arrow" aria-hidden="true">→</span></a>
      <div class="bento__socials">${socialLinksHtml(settings?.contact?.socialLinks)}</div>
    </div>
  `;

  const bioTile = grid.querySelector('.bento__tile--bio');
  if (bioEl) {
    bioEl.classList.remove('reveal');
    bioTile.appendChild(bioEl);
  }
  section.appendChild(grid);
}
