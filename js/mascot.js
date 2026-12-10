// Interactive clay mascot (bottom-right corner).
//
// Two Masko pieces stacked in one widget, drawn from the same idle pose so
// they read as one character:
//   1. Cursor follower — 9 Masko-generated stills of the idle pose with the
//      head turned toward each zone; the head tracks the pointer while
//      nothing else is happening (assets/mascot/frames/*.png).
//   2. Masko canvas player — the animated reactions (wave, thumbs up, lean in,
//      head-scratch, yawn). The canvas decides which clip plays; this file only
//      tells it what's happening via set()/fire().
// The follower shows whenever the canvas is resting on its idle loop; any
// reaction crossfades to the player and back.
//
// Canvas inputs (see the "Website reactions" canvas in Masko):
//   behavior::pointerHover held — pointer over a link/button → lean in
//   action::celebrate fired  — click on a CTA / form sent  → thumbs up
//   action::section   fired  — page load / new section     → wave
//   action::error     fired  — contact form error          → head scratch
//   action::bored     fired  — no activity for a while     → yawn
//
// Other modules trigger reactions without importing this one:
//   document.dispatchEvent(new CustomEvent('mascot:react', { detail: 'celebrate' }))

import { mascotConfig } from './config.js';

const PLAYER_SRC = 'https://cdn.jsdelivr.net/npm/@masko/player@0.1.25/dist/masko-player.js';
const INTERACTIVE = 'a[href], button, [role="button"], .btn, .project-card';
const BORED_AFTER_MS = 20000;
const REACTION_COOLDOWN_MS = 3500;
const HIDDEN_KEY = 'badgip.mascot.hidden';
// Higher wins while another reaction is still cooling down.
const PRIORITY = { section: 1, celebrate: 2, error: 3 };

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

function buildWidget() {
  const root = document.createElement('div');
  root.className = 'mascot';
  root.dataset.layer = 'follow';
  root.innerHTML = `
    <button type="button" class="mascot__stage" aria-label="Pranav's clay mascot — click to say hi">
      <span class="mascot__layer mascot__layer--follow" aria-hidden="true"></span>
      <span class="mascot__layer mascot__layer--player" aria-hidden="true"></span>
    </button>
    <button type="button" class="mascot__dismiss" aria-label="Hide mascot">×</button>
  `;
  document.body.appendChild(root);
  return {
    root,
    stage: root.querySelector('.mascot__stage'),
    followEl: root.querySelector('.mascot__layer--follow'),
    playerEl: root.querySelector('.mascot__layer--player'),
    dismiss: root.querySelector('.mascot__dismiss'),
  };
}

// Cursor follower: 9 Masko-generated stills of the idle pose (head and eyes
// turned toward each of 9 zones). This only works out which zone the pointer
// is in relative to the mascot and crossfades to that still; the pictures
// themselves are all Masko's. Frames past the centre one load after the page
// is idle, so they never compete with first paint.
const FRAME_FILES = ['ul', 'u', 'ur', 'l', 'c', 'r', 'dl', 'd', 'dr'];
const DEAD_ZONE = 0.35; // fraction of the mascot's size around its face that counts as "straight ahead"

function mountFollower(el, anchorEl, reducedMotion) {
  const imgs = FRAME_FILES.map((name) => {
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.dataset.frame = name;
    el.appendChild(img);
    return img;
  });
  const center = imgs[4];
  center.src = 'assets/mascot/frames/c.png';
  center.classList.add('is-on');
  if (reducedMotion) return { destroy() {} };

  const loaded = new Set(['c']);
  const loadRest = () => imgs.forEach((img) => {
    if (img.src) return;
    img.src = `assets/mascot/frames/${img.dataset.frame}.png`;
    img.addEventListener('load', () => loaded.add(img.dataset.frame), { once: true });
  });
  (window.requestIdleCallback || ((cb) => setTimeout(cb, 1200)))(loadRest, { timeout: 2500 });

  let current = 'c';
  let raf = 0;
  let last = null;
  const show = (name) => {
    if (name === current || !loaded.has(name)) return;
    imgs.forEach((img) => img.classList.toggle('is-on', img.dataset.frame === name));
    current = name;
  };
  const update = () => {
    raf = 0;
    if (!last) return;
    const r = anchorEl.getBoundingClientRect();
    if (!r.width) return;
    // The face sits in the upper third of the frame.
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height * 0.32;
    const dx = (last.x - cx) / r.width;
    const dy = (last.y - cy) / r.height;
    const col = dx < -DEAD_ZONE / 2 ? 'l' : dx > DEAD_ZONE / 2 ? 'r' : '';
    const row = dy < -DEAD_ZONE / 2 ? 'u' : dy > DEAD_ZONE / 2 ? 'd' : '';
    show(row + col || 'c');
  };
  const onMove = (e) => {
    last = { x: e.clientX, y: e.clientY };
    if (!raf) raf = requestAnimationFrame(update);
  };
  const onLeave = () => { last = null; show('c'); };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  window.addEventListener('scroll', () => { if (last && !raf) raf = requestAnimationFrame(update); }, { passive: true });
  return { destroy() { window.removeEventListener('pointermove', onMove); } };
}

// Hero ↔ corner placement. While the hero is on screen the mascot sits,
// large, over the hero's stage (#heroStage), scrolling with the page; once
// the hero is scrolled past it docks small in the bottom-right corner.
// "Hide" only stops it following the visitor down the page — it stays in
// the hero, where it is part of the layout.
function initPlacement(root) {
  const stage = document.getElementById('heroStage');
  if (!stage) {
    root.classList.add('is-docked');
    return;
  }

  const place = () => {
    const r = stage.getBoundingClientRect();
    const size = Math.min(r.width, r.height);
    root.style.setProperty('--hero-x', `${r.left + window.scrollX + (r.width - size) / 2}px`);
    root.style.setProperty('--hero-y', `${r.top + window.scrollY + (r.height - size) / 2}px`);
    root.style.setProperty('--hero-size', `${size}px`);
  };
  place();
  new ResizeObserver(place).observe(stage);
  window.addEventListener('resize', place, { passive: true });
  document.fonts?.ready.then(place);

  const setHero = (inHero) => {
    root.classList.toggle('is-hero', inHero);
    root.classList.toggle('is-docked', !inHero);
  };
  setHero(true);
  new IntersectionObserver(([entry]) => {
    place();
    setHero(entry.isIntersecting);
  }, { threshold: 0.35 }).observe(stage);
}

export async function initMascot() {
  if (!mascotConfig?.canvasUrl) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = buildWidget();
  const setLayer = (layer) => { ui.root.dataset.layer = layer; };
  initPlacement(ui.root);
  document.getElementById('home')?.classList.add('has-mascot');

  if (sessionStorage.getItem(HIDDEN_KEY) === '1') ui.root.classList.add('is-dismissed');
  ui.dismiss.addEventListener('click', () => {
    sessionStorage.setItem(HIDDEN_KEY, '1');
    ui.root.classList.add('is-dismissed');
  });

  // Shrink while the contact form is on screen so it never covers a field.
  const formPanel = document.querySelector('.contact-form-panel');
  if (formPanel) {
    new IntersectionObserver(([entry]) => {
      ui.root.classList.toggle('is-compact', entry.isIntersecting);
    }, { threshold: 0.15 }).observe(formPanel);
  }

  const follower = mountFollower(ui.followEl, ui.stage, reducedMotion);

  // Reduced motion: keep the still, friendly follower (it looks straight
  // ahead under reduced motion) and skip all animated reactions.
  if (reducedMotion) {
    if (!follower) ui.root.remove();
    return;
  }

  // Load the animated player once the page has painted and settled, so the
  // mascot never slows down the first view of the site.
  await new Promise((r) => (window.requestIdleCallback || ((cb) => setTimeout(cb, 300)))(r, { timeout: 1500 }));
  try {
    await loadScript(PLAYER_SRC);
  } catch (err) {
    console.warn('[mascot] Masko player failed to load:', err);
    if (!follower) ui.root.remove();
    return;
  }

  const mascot = window.MaskoPlayer.mount(ui.playerEl, {
    url: mascotConfig.canvasUrl,
    sound: false,
    preload: 'next',
  });

  // ---- Which layer shows -------------------------------------------------
  // Resting on the idle loop (or its still) → cursor follower; anything
  // else (a reaction, leaning in) → the animated player.
  let pose = 'idle';
  let pendingReaction = null;

  mascot.on('clip', ({ clip }) => {
    const resting = clip === 'idle_loop' || clip === 'still:idle';
    if (follower) setLayer(resting ? 'follow' : 'player');
  });
  mascot.on('pose', ({ pose: p }) => {
    pose = p;
    // A click while leaning in waits for the lean to settle back first,
    // since the reactions all start and end on the idle pose.
    if (p === 'idle' && pendingReaction) {
      const name = pendingReaction;
      pendingReaction = null;
      mascot.fire(`action::${name}`, { instant: true });
    }
  });
  mascot.on('error', (e) => console.warn('[mascot]', e.code, e.detail || ''));
  // Local dev only: log each clip so reactions can be checked in the console.
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    mascot.on('clip', ({ clip }) => console.debug('[mascot] clip', clip));
  }

  // ---- Reactions ----------------------------------------------------------
  let lockUntil = 0;
  let lockPriority = 0;

  function react(name) {
    const now = Date.now();
    const prio = PRIORITY[name] || 0;
    if (now < lockUntil && prio <= lockPriority) return;
    lockUntil = now + REACTION_COOLDOWN_MS;
    lockPriority = prio;
    wake();

    if (pose !== 'idle') {
      pendingReaction = name;
      setHover(false);
      return;
    }
    mascot.fire(`action::${name}`, { instant: true });
  }

  const onReact = (e) => react(e.detail);
  document.addEventListener('mascot:react', onReact);

  // Hover: lean in over links/buttons. A short grace period on leave keeps
  // it from bobbing back and forth when moving between adjacent links.
  let hovering = false;
  let hoverOffTimer = 0;
  function setHover(on) {
    clearTimeout(hoverOffTimer);
    if (on === hovering) return;
    hovering = on;
    mascot.set('behavior::pointerHover', on, { instant: true });
  }
  const onOver = (e) => {
    if (e.pointerType === 'touch') return;
    if (e.target.closest?.(INTERACTIVE) && !ui.root.contains(e.target)) {
      clearTimeout(hoverOffTimer);
      if (Date.now() >= lockUntil) setHover(true);
    }
  };
  const onOut = (e) => {
    const from = e.target.closest?.(INTERACTIVE);
    const to = e.relatedTarget?.closest?.(INTERACTIVE);
    if (from && !to) {
      clearTimeout(hoverOffTimer);
      hoverOffTimer = setTimeout(() => setHover(false), 250);
    }
  };
  document.addEventListener('pointerover', onOver);
  document.addEventListener('pointerout', onOut);

  // Clicks on CTAs/buttons (not plain nav links, which already trigger a
  // wave when their section scrolls into view) → thumbs up.
  const onClick = (e) => {
    const el = e.target.closest?.('.btn, button, [role="button"], .project-card');
    if (!el || ui.root.contains(el)) return;
    if (el.type === 'submit') return; // the contact form reports its own outcome
    react('celebrate');
  };
  document.addEventListener('click', onClick);
  ui.stage.addEventListener('click', () => react('celebrate'));

  // Sections: wave the first time each one scrolls into view.
  const seen = new Set();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting || seen.has(entry.target.id)) return;
      seen.add(entry.target.id);
      react('section');
    });
  }, { threshold: 0.35 });
  document.querySelectorAll('main section[id]:not(#home)').forEach((s) => io.observe(s));

  // Idle: a yawn after a stretch of no activity, repeated every stretch
  // while the visitor stays away; any activity resets the clock.
  let boredTimer = 0;
  function wake() {
    clearTimeout(boredTimer);
    boredTimer = setTimeout(function yawn() {
      if (!document.hidden && pose === 'idle') mascot.fire('action::bored');
      boredTimer = setTimeout(yawn, BORED_AFTER_MS);
    }, BORED_AFTER_MS);
  }
  const activity = ['pointermove', 'keydown', 'scroll', 'touchstart'];
  activity.forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
  wake();

  // Hello on arrival.
  setTimeout(() => react('section'), 600);
}
