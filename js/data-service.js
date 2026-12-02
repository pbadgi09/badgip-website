import { ref, get, push } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import { db } from './firebase-init.js';

const DEFAULT_SETTINGS = {
  hero: {
    greeting: "Hello, I'm",
    name: 'Pranav Badgi',
    role: 'Full Stack Developer',
    description: 'Building modern, thoughtful software — from idea to shipped product.',
    ctaPrimaryText: 'View My Work',
    ctaPrimaryHref: '#projects',
    ctaSecondaryText: 'Get In Touch',
    ctaSecondaryHref: '#contact',
    profileImage: '',
    // New hero model (see render-home.js): a configurable CTA list plus
    // keyword highlighting + optional font size on the subtitle. Empty
    // defaults let the renderer fall back to the legacy ctaPrimary/Secondary
    // pair so existing data keeps rendering until re-saved from the app.
    ctas: [],
    subtitleHighlights: [],
    subtitleFontSize: 0,
  },
  contact: {
    heading: 'Get in touch',
    subheading: 'Any questions or remarks? Just write a message.',
    infoTitle: 'Contact information',
    infoSubtitle: "Fill up this form and I'll get back to you within 24 hours.",
    backgroundImage: '',
    infoItems: [],
    socialLinks: [{ icon: '💻', url: 'https://github.com/pbadgi09' }],
  },
  theme: {
    light: { background: '#ffffff', text: '#0a0a0a', accent: '#3effa3', border: '#e2e2e2' },
    dark: { background: '#0a0a0c', text: '#f5f5f5', accent: '#3effa3', border: '#2a2a30' },
  },
  meta: {
    title: 'Pranav Badgi — Portfolio',
    description: 'Portfolio of Pranav Badgi — projects, work, and contact.',
    ogImage: '',
  },
};

const DEFAULT_ABOUT = {
  professionalBio: '',
  personalBio: '',
  professionalTimeline: [],
  personalTimeline: [],
  professionalBioFontSize: 0,
  personalBioFontSize: 0,
  professionalHighlights: [],
  personalHighlights: [],
};

function deepMerge(base, override) {
  if (!override || typeof override !== 'object') return base;
  const result = Array.isArray(base) ? [...base] : { ...base };
  for (const key of Object.keys(override)) {
    const value = override[key];
    if (value && typeof value === 'object' && !Array.isArray(value) && base[key]) {
      result[key] = deepMerge(base[key], value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export async function getSettings() {
  try {
    const snapshot = await get(ref(db, 'settings'));
    return deepMerge(DEFAULT_SETTINGS, snapshot.val());
  } catch (err) {
    console.error('Failed to fetch settings, using defaults:', err);
    return DEFAULT_SETTINGS;
  }
}

export async function getAbout() {
  try {
    const snapshot = await get(ref(db, 'about'));
    return deepMerge(DEFAULT_ABOUT, snapshot.val());
  } catch (err) {
    console.error('Failed to fetch about content:', err);
    return DEFAULT_ABOUT;
  }
}

// Non-destructively fills the new detail-layout fields from the legacy ones
// so projects saved before the redesign still render fully. Nothing here is
// written back to RTDB — it only shapes the in-memory object the renderer
// consumes. Once a project is re-saved from the macOS app with real new
// fields, those take precedence (the `||` short-circuits on non-empty).
function normalizeProject(p) {
  // Author-composed freeform tiles (vs the ones synthesized below). The detail
  // renderer uses this to decide between the new app-style layout (hero →
  // screenshot strip → about) and the legacy mosaic fallback.
  const hasCustomTiles = Array.isArray(p.tiles) && p.tiles.filter(Boolean).length > 0;

  const heroTitle = p.heroTitle || p.title || '';
  const subtitle = p.subtitle || p.summary || '';
  const caption = p.caption || p.description || '';

  let ctas = Array.isArray(p.ctas) ? p.ctas.filter((c) => c && (c.text || c.href)) : [];
  if (!ctas.length) {
    if (p.liveUrl) ctas.push({ text: p.liveButtonLabel || 'Live Site', href: p.liveUrl });
    if (p.repoUrl) ctas.push({ text: 'Source', href: p.repoUrl });
  }

  let tiles = Array.isArray(p.tiles) ? p.tiles.filter(Boolean) : [];
  if (!tiles.length) {
    const images = [p.coverImage, ...(p.gallery || [])].filter(Boolean);
    if (images.length) tiles.push({ type: 'carousel', images });
    if (p.youtubeUrl) tiles.push({ type: 'video', videoUrl: p.youtubeUrl });
    if ((p.tags || []).length) tiles.push({ type: 'tags' });
  }

  return { ...p, heroTitle, subtitle, caption, ctas, tiles, hasCustomTiles };
}

export async function getProjects() {
  try {
    const snapshot = await get(ref(db, 'projects'));
    const val = snapshot.val();
    if (!val) return [];
    return Object.entries(val)
      .map(([id, project]) => ({ id, ...project }))
      .filter((p) => p.status === 'published')
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map(normalizeProject);
  } catch (err) {
    console.error('Failed to fetch projects:', err);
    return [];
  }
}

export async function getPersonalYoutube() {
  try {
    const snapshot = await get(ref(db, 'personalYoutube'));
    const val = snapshot.val();
    if (!val) return [];
    return Object.entries(val)
      .map(([id, video]) => ({ id, ...video }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (err) {
    console.error('Failed to fetch YouTube videos:', err);
    return [];
  }
}

export async function getYoutubeChannel() {
  try {
    const snapshot = await get(ref(db, 'youtubeChannel'));
    return snapshot.val() || { name: '', url: '', avatarImage: '' };
  } catch (err) {
    console.error('Failed to fetch YouTube channel:', err);
    return { name: '', url: '', avatarImage: '' };
  }
}

export async function getPersonalBlog() {
  try {
    const snapshot = await get(ref(db, 'personalBlog'));
    const val = snapshot.val();
    if (!val) return [];
    return Object.entries(val)
      .map(([id, post]) => ({ id, ...post }))
      .filter((p) => p.status === 'published')
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (err) {
    console.error('Failed to fetch blog posts:', err);
    return [];
  }
}

// Fallback used before `pageSections` exists in RTDB (or its rules haven't
// been published yet) so the site still renders in its original section
// order instead of coming up empty.
const DEFAULT_PAGE_SECTIONS = [
  { id: 'default-about', kind: 'about', mode: 'professional', order: 0 },
  { id: 'default-projects', kind: 'projects', mode: 'professional', order: 1 },
  { id: 'default-youtube', kind: 'youtube', mode: 'personal', order: 0 },
  { id: 'default-blog', kind: 'blog', mode: 'personal', order: 1 },
];

export async function getPageSections() {
  try {
    const snapshot = await get(ref(db, 'pageSections'));
    const val = snapshot.val();
    if (!val) return DEFAULT_PAGE_SECTIONS;
    return Object.entries(val).map(([id, section]) => ({ id, ...section }));
  } catch (err) {
    console.error('Failed to fetch page sections, using defaults:', err);
    return DEFAULT_PAGE_SECTIONS;
  }
}

export async function submitMessage({ name, email, message, phone }) {
  await push(ref(db, 'messages'), {
    name,
    email,
    message,
    phone: phone || '',
    createdAt: Date.now(),
    read: false,
  });
}
