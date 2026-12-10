import { getSettings, getAbout, getProjects, getPersonalYoutube, getYoutubeChannel, getPersonalBlog, getPageSections } from './data-service.js';
import { renderHero, renderContactAndFooter, applyNavItems } from './render-home.js';
import { renderAbout } from './render-about.js';
import { renderProjects, openProjectFromHash } from './render-projects.js';
import { renderYoutubeCarousel, renderYoutubeChannel, renderBlogGrid, setBlogAuthor } from './render-personal.js';
import { mountPageSections } from './render-sections.js';
import { renderBento, pickSkillsSection } from './render-bento.js';
import { initContactForm } from './contact-form.js';
import { initModeSwitch } from './mode-switch.js';
import { initThemeToggle, applySettingsTheme } from './theme.js';
import { initNav } from './nav.js';
import { initSmoothScroll } from './smooth-scroll.js';
import { initHeroEntrance, initScrollReveals, initTimelineScroll } from './animations.js';
import { initMicroInteractions } from './micro.js';
import { initScrollUI } from './scroll-ui.js';
import { initMascot } from './mascot.js';

const SETTINGS_CACHE_KEY = 'badgip.settings.v1';

function readCachedSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_CACHE_KEY) || 'null');
  } catch {
    return null;
  }
}

// The hero is the first thing anyone sees, so it never waits on the whole
// data load: it renders from the last visit's settings straight away (or,
// on a first visit, as soon as settings alone arrive), and is quietly
// refreshed with the live values once they're in. Everything below the
// fold fills in when the rest of the data lands, which is usually before
// anyone has scrolled to it.
function showHero(settings) {
  renderHero(settings);
  applyNavItems(settings);
  applySettingsTheme(settings);
}

async function boot() {
  document.body.classList.add('js-ready');
  document.getElementById('preloader')?.remove();

  initContactForm();
  initSmoothScroll();

  const settingsPromise = getSettings();
  const dataPromise = Promise.all([
    settingsPromise,
    getAbout(),
    getProjects(),
    getPersonalYoutube(),
    getYoutubeChannel(),
    getPersonalBlog(),
    getPageSections(),
  ]);

  const cached = readCachedSettings();
  showHero(cached || (await settingsPromise));
  initHeroEntrance();
  initThemeToggle();

  const [settings, about, projects, youtubeVideos, youtubeChannel, blogPosts, pageSections] = await dataPromise;
  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    /* storage full or blocked: the next visit just waits for settings */
  }
  if (cached) showHero(settings);

  // Sections must exist in the DOM before mode-switch/nav try to select
  // them. `about` is passed through so a personal/professional bio with no
  // explicitly-configured page section still gets somewhere to render.
  // The skills icons move into the bento grid, so their own section is left
  // out of the page flow (and its section/nav numbering).
  let skillsSection = pickSkillsSection(pageSections);
  mountPageSections(pageSections.filter((s) => s !== skillsSection), about);
  if (skillsSection && !document.getElementById('about-professional')) {
    // No Professional About to host the bento: keep the skills as their own section.
    skillsSection = null;
    mountPageSections(pageSections, about);
  }
  renderAbout(about, blogPosts);
  renderBento({ about, projects, skillsSection, settings });
  initModeSwitch();
  // The hero's "Scroll" cue points at whichever section comes next in the
  // current Professional/Personal mode (hidden sections are skipped).
  document.getElementById('heroScroll')?.addEventListener('click', (e) => {
    const next = [...document.querySelectorAll('main section[id]:not(#home)')].find((s) => s.offsetParent);
    if (next) e.currentTarget.setAttribute('href', `#${next.id}`);
  });
  initNav();

  renderContactAndFooter(settings);
  renderProjects(projects);
  // A page loaded directly on a #project/<slug> URL opens that project.
  openProjectFromHash();
  renderYoutubeCarousel(youtubeVideos);
  renderYoutubeChannel(youtubeChannel);
  setBlogAuthor({ name: settings.hero?.name, avatar: settings.hero?.profileImage });
  renderBlogGrid(blogPosts);

  initScrollReveals();
  initTimelineScroll();
  initScrollUI();
  initMicroInteractions();
  initMascot();
}

boot();
