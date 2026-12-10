// Most anchors (#home, #projects, #contact) are fixed ids and resolve via
// an exact match. #about doesn't: the About section's real id is
// mode-suffixed (about-professional/about-personal, see render-sections.js
// — needed so both can coexist in the DOM) so a literal "#about" href never
// matches anything on its own. Falling back to a prefix match lets any
// #about link (hero CTAs, hand-typed settings) resolve to whichever mode's
// About section is actually mounted, without needing every link to know
// the current mode.
function resolveScrollTarget(hash) {
  const exact = document.querySelector(hash);
  if (exact) return exact;
  const id = hash.slice(1);
  if (!id) return null;
  return document.querySelector(`[id^="${id}-"]`);
}

// Native scrolling: the wheel and trackpad move the page directly, with no
// smoothing layer catching up afterwards (Lenis was removed because it made
// the whole site feel a beat behind). In-page links still glide to their
// section, offset for the floating nav. One delegated listener covers links
// rendered later from Firebase data too.
export function initSmoothScroll() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nav = document.getElementById('siteNav');

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const link = e.target.closest?.('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    // #project/<slug> opens a project panel via hashchange, not a scroll.
    if (hash.length < 2 || hash.includes('/')) return;
    let target;
    try {
      target = resolveScrollTarget(hash);
    } catch {
      return;
    }
    if (!target) return;
    e.preventDefault();
    const navOffset = nav ? nav.offsetHeight + 16 : 20;
    const top = target.getBoundingClientRect().top + window.scrollY - navOffset;
    window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
    history.replaceState(null, '', hash);
  });

  return null;
}
