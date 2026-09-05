/* ВСЕТИ fullpage engine — no dependencies. Wheel (trackpad-safe), keys, swipe, dots, menu, hash. */
(function () {
  'use strict';
  const body = document.body;
  const scenes = Array.from(document.querySelectorAll('.scene'));
  const dotsBox = document.getElementById('dots');
  const navLinks = Array.from(document.querySelectorAll('[data-go]'));
  const counter = document.getElementById('counter');
  const bgImgs = Array.from(document.querySelectorAll('#bg .bg-img'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DUR = reduced ? 20 : 620;   // must match --dur in CSS (+ small buffer)
  const LOCK = DUR + 180;
  let cur = 0, locked = false, lockTimer = 0, introDone = false;

  /* ---- build side dots ---- */
  scenes.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', s.dataset.title || ('Экран ' + (i + 1)));
    b.innerHTML = '<span>' + (s.dataset.title || '') + '</span><i></i>';
    b.addEventListener('click', () => go(i));
    dotsBox.appendChild(b);
  });
  const dots = Array.from(dotsBox.children);

  /* ---- initial positions ---- */
  function layout(active, instant) {
    scenes.forEach((s, i) => {
      s.classList.toggle('above', i < active);
      s.classList.toggle('below', i > active);
      s.classList.toggle('is-active', i === active);
      if (instant) s.classList.remove('is-leaving');
    });
  }

  function paint(idx) {
    dots.forEach((d, i) => d.classList.toggle('cur', i === idx));
    navLinks.forEach(a => a.classList.toggle('cur', +a.dataset.go === idx));
    body.dataset.scene = idx;
    const id = scenes[idx].id;
    if (history.replaceState) history.replaceState(null, '', '#' + id);
    if (counter) {
      counter.querySelector('b').textContent = String(idx + 1).padStart(2, '0');
      counter.querySelector('i').style.setProperty('--p', (idx + 1) / scenes.length);
    }
    // background image by scene
    const want = scenes[idx].dataset.bg || '0';
    bgImgs.forEach((im, i) => im.classList.toggle('on', String(i) === want));
    // inner scroll fallback: mark scenes whose content is taller than the viewport
    const inner = scenes[idx].querySelector('.scene__inner');
    checkOverflow(inner);
  }

  function checkOverflow(inner) {
    if (!inner) return;
    inner.classList.remove('scrollable');
    const wrap = inner.querySelector(':scope > .wrap');
    if (!wrap) return;
    const cs = getComputedStyle(inner);
    const avail = inner.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (wrap.offsetHeight > avail + 2) inner.classList.add('scrollable');   // layout box, not overflow of decorative rings
  }

  function go(to) {
    if (to < 0 || to >= scenes.length || to === cur || locked) return;
    locked = true;
    const from = cur;
    cur = to;
    scenes[from].classList.add('is-leaving');
    layout(to, false);
    paint(to);
    body.classList.remove('menu-open');
    clearTimeout(lockTimer);
    lockTimer = setTimeout(() => {
      scenes[from].classList.remove('is-leaving');
      locked = false;
    }, LOCK);
  }
  window.VS = { go, get cur() { return cur; }, count: scenes.length };

  /* ---- nav links / dots / menu ---- */
  navLinks.forEach(a => a.addEventListener('click', e => { e.preventDefault(); go(+a.dataset.go); }));
  const burger = document.getElementById('burger');
  if (burger) burger.addEventListener('click', () => body.classList.toggle('menu-open'));

  /* ---- helper: can an inner scrollable element absorb this delta? ---- */
  function innerCanScroll(target, dy, dx) {
    let el = target;
    while (el && el.nodeType === 1 && el !== document.body) {
      const cs = getComputedStyle(el);
      const oy = cs.overflowY, ox = cs.overflowX;
      if (Math.abs(dy) >= Math.abs(dx) && (oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
        if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        if (dy < 0 && el.scrollTop > 0) return true;
      }
      if (Math.abs(dx) > Math.abs(dy) && (ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
      el = el.parentElement;
    }
    return false;
  }

  /* ---- wheel with trackpad-inertia protection ---- */
  const hist = [];
  let lastWheel = 0, needPause = false;   // after a flip, the wheel stream must pause before it can flip again
  window.addEventListener('wheel', e => {
    e.preventDefault();
    if (!introDone) return;
    if (body.classList.contains('menu-open')) return;
    const dy = e.deltaY, dx = e.deltaX;
    if (innerCanScroll(e.target, dy, dx)) { hist.length = 0; return; }
    if (Math.abs(dx) > Math.abs(dy)) return;
    const now = performance.now();
    const v = Math.abs(dy);
    if (now - lastWheel > 400) { hist.length = 0; needPause = false; }   // stream paused = new gesture
    lastWheel = now;
    hist.push(v); if (hist.length > 12) hist.shift();
    if (locked) return;
    const prev = hist.slice(0, -1);
    const avg = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
    // a deliberate new swipe inside a still-running inertia stream: sharp jump versus recent deltas
    const strongNew = prev.length >= 3 && v >= 30 && v > Math.max.apply(null, prev.slice(-3)) * 2;
    if (needPause && !strongNew) return;           // decaying inertia tail: ignore
    const accelerating = prev.length < 2 || v > avg * 1.3 || strongNew;
    if (v >= 4 && accelerating) { needPause = true; go(cur + (dy > 0 ? 1 : -1)); }
  }, { passive: false });

  /* ---- keyboard ---- */
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const k = e.key;
    if (k === 'Escape' && body.classList.contains('menu-open')) { body.classList.remove('menu-open'); return; }
    let to = null;
    if (k === 'ArrowDown' || k === 'PageDown' || k === ' ') to = cur + 1;
    else if (k === 'ArrowUp' || k === 'PageUp') to = cur - 1;
    else if (k === 'Home') to = 0;
    else if (k === 'End') to = scenes.length - 1;
    if (to === null) return;
    e.preventDefault();
    if (introDone) go(to);
  });

  /* ---- touch swipe ---- */
  let tx = 0, ty = 0, tt = 0, tTarget = null;
  window.addEventListener('touchstart', e => {
    const t = e.touches[0]; tx = t.clientX; ty = t.clientY; tt = performance.now(); tTarget = e.target;
  }, { passive: true });
  window.addEventListener('touchmove', e => {
    // block native rubber-banding except inside inner scrollers
    const t = e.touches[0];
    const dy = ty - t.clientY, dx = tx - t.clientX;
    if (!innerCanScroll(e.target, dy, dx)) e.preventDefault();
  }, { passive: false });
  window.addEventListener('touchend', e => {
    if (!introDone || body.classList.contains('menu-open')) return;
    const t = e.changedTouches[0];
    const dy = ty - t.clientY, dx = tx - t.clientX;
    const dt = performance.now() - tt;
    if (Math.abs(dy) < 48 || Math.abs(dx) > Math.abs(dy) || dt > 900) return;
    if (innerCanScroll(tTarget, dy, dx)) return;
    go(cur + (dy > 0 ? 1 : -1));
  }, { passive: true });

  /* ---- FAQ accordion ---- */
  document.querySelectorAll('.q button').forEach(b => b.addEventListener('click', () => {
    const q = b.parentElement, open = q.classList.contains('open');
    document.querySelectorAll('.q.open').forEach(x => x.classList.remove('open'));
    if (!open) q.classList.add('open');
    setTimeout(() => checkOverflow(q.closest('.scene__inner')), 480);
  }));

  /* ---- hash & resize ---- */
  function fromHash() {
    const h = location.hash.replace('#', '');
    const i = scenes.findIndex(s => s.id === h);
    return i >= 0 ? i : 0;
  }
  window.addEventListener('hashchange', () => { const i = fromHash(); if (i !== cur) go(i); });
  window.addEventListener('resize', () => checkOverflow(scenes[cur].querySelector('.scene__inner')));

  /* ---- boot: intro ---- */
  cur = fromHash();
  layout(cur, true);
  paint(cur);
  const introMs = reduced ? 0 : 1700;
  const finish = () => {
    if (introDone) return;
    introDone = true;
    body.classList.add('intro-done');
    requestAnimationFrame(() => checkOverflow(scenes[cur].querySelector('.scene__inner')));
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(finish, introMs));
  setTimeout(finish, introMs + 1200);   // hard fallback
  const intro = document.getElementById('intro');
  if (intro) intro.addEventListener('click', finish);
})();
