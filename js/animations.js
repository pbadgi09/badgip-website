export function initHeroEntrance() {
  if (!window.gsap) return;
  // Quick, overlapping entrance: everything is in place in ~0.55s.
  const tl = window.gsap.timeline({ defaults: { ease: 'power2.out', duration: 0.35 } });
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) tl.timeScale(100);
  if (!document.getElementById('heroAvatar').hidden) {
    tl.to('#heroAvatar', { opacity: 1, y: 0 }, 0);
  }
  tl.to('#heroGreeting', { opacity: 1, y: 0 }, 0)
    .to('#heroName', { opacity: 1, y: 0 }, 0.05)
    .to('#heroDescription', { opacity: 1, y: 0 }, 0.12)
    .to('.hero__cta-row', { opacity: 1, y: 0 }, 0.18);
}

export function initScrollReveals() {
  if (!window.gsap || !window.ScrollTrigger) return;
  window.gsap.registerPlugin(window.ScrollTrigger);

  const targets = document.querySelectorAll('.reveal:not(.hero .reveal)');
  // Stagger siblings that reveal together: track how many reveals we've
  // already seen under each parent, so e.g. a row of project cards cascades
  // in instead of every card popping at the same instant.
  const indexByParent = new Map();
  targets.forEach((el) => {
    const parent = el.parentElement;
    const idx = indexByParent.get(parent) || 0;
    indexByParent.set(parent, idx + 1);
    window.gsap.fromTo(
      el,
      { opacity: 0, y: 12 },
      {
        opacity: 1,
        y: 0,
        duration: 0.4,
        ease: 'power2.out',
        delay: Math.min(idx * 0.04, 0.16),
        scrollTrigger: {
          trigger: el,
          start: 'top 95%',
          once: true,
        },
      }
    );
  });
}

export function initTimelineScroll() {
  if (!window.gsap || !window.ScrollTrigger) return;

  // Both the professional and personal About sections (when both are
  // configured) render their own .timeline/.timeline__progress pair, so
  // this wires up every one found rather than a single hardcoded instance.
  document.querySelectorAll('.timeline').forEach((timelineEl) => {
    const progressEl = timelineEl.querySelector('.timeline__progress');
    if (!progressEl) return;

    window.gsap.to(progressEl, {
      height: '100%',
      ease: 'none',
      scrollTrigger: {
        trigger: timelineEl,
        start: 'top 60%',
        end: 'bottom 60%',
        scrub: 0.5,
      },
    });

    const items = timelineEl.querySelectorAll('.timeline__item');
    items.forEach((item) => {
      window.ScrollTrigger.create({
        trigger: item,
        start: 'top 70%',
        onEnter: () => item.classList.add('is-visible'),
        onLeaveBack: () => item.classList.remove('is-visible'),
      });
    });
  });
}
