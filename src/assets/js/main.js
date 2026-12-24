/* JR Capital — page behaviour. Every block guards on its own markup, so this
   file is safe to load on any page. */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* Nav: mark the link for the section currently under the header. */
  function navSpy() {
    var links = $$('[data-nav]');
    if (!links.length) return;
    var ids = $$('section[id]').map(function (s) { return s.id; });
    var current = null;
    var onScroll = function () {
      var active = null;
      ids.forEach(function (id) {
        var el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) active = id;
      });
      if (active && !links.some(function (a) { return a.dataset.nav === active; })) {
        for (var i = ids.indexOf(active); i >= 0; i--) {
          if (links.some(function (a) { return a.dataset.nav === ids[i]; })) { active = ids[i]; break; }
          if (i === 0) active = null;
        }
      }
      if (active === current) return;
      current = active;
      links.forEach(function (a) {
        if (a.dataset.nav === active) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* Header: solid at the top, frosted glass once the page moves. */
  function header() {
    var head = document.querySelector('[data-head]');
    if (!head) return;
    var paint = function () { head.classList.toggle('is-solid', window.scrollY > 24); };
    window.addEventListener('scroll', paint, { passive: true });
    paint();
  }

  /* Header scroll progress: the gold line fills as the page scrolls. */
  function scrollProgress() {
    var bar = document.querySelector('[data-progress]');
    if (!bar) return;
    var queued = false;
    var paint = function () {
      queued = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0).toFixed(4) + ')';
    };
    var onScroll = function () { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    paint();
  }

  /* Before ⇄ after compare: drag anywhere on the photo, or arrow keys on
     the hidden range input. */
  function compare(cmp) {
    var range = cmp.querySelector('[data-ba-range]');
    var stage = cmp.querySelector('[data-ba-stage]') || cmp;
    var set = function (v) {
      v = Math.max(0, Math.min(100, v));
      cmp.style.setProperty('--pos', v + '%');
      range.value = String(Math.round(v));
    };
    var fromX = function (x) {
      var r = stage.getBoundingClientRect();
      set(((x - r.left) / r.width) * 100);
    };
    cmp.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('.ba-arrow')) return;
      cmp.setPointerCapture(e.pointerId);
      cmp.dataset.dragging = '';
      fromX(e.clientX);
    });
    cmp.addEventListener('pointermove', function (e) { if ('dragging' in cmp.dataset) fromX(e.clientX); });
    var end = function () { delete cmp.dataset.dragging; };
    cmp.addEventListener('pointerup', end);
    cmp.addEventListener('pointercancel', end);
    range.addEventListener('input', function () { set(Number(range.value)); });
    return function () { set(50); };
  }

  /* "Our work" gallery: one before/after pair shows at a time, with arrows,
     dots and a shared caption. Without script every pair stacks instead. */
  function caseSlider() {
    var root = document.querySelector('[data-ba-set]');
    if (!root) return;
    var figs = $$('[data-ba-fig]', root);
    if (!figs.length) return;
    var resets = figs.map(function (f) { return compare(f.querySelector('[data-ba]')); });
    var titleEl = root.querySelector('[data-ba-title]');
    var roomEl = root.querySelector('[data-ba-room]');
    var titles = figs.map(function (f) { return f.dataset.title || ''; });
    var rooms = figs.map(function (f) { return f.dataset.room || ''; });
    var dots = [];
    var current = 0;

    function show(i) {
      current = (i + figs.length) % figs.length;
      figs.forEach(function (f, j) { f.hidden = j !== current; });
      resets[current]();
      if (titleEl) titleEl.textContent = titles[current];
      if (roomEl) roomEl.textContent = rooms[current];
      dots.forEach(function (d, j) {
        if (j === current) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      elapsed = 0; // each example gets a full 5 seconds
    }

    if (figs.length > 1) {
      var arrow = function (cls, label, path, d) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'ba-arrow ' + cls;
        b.setAttribute('aria-label', label);
        b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>';
        b.addEventListener('click', function (e) { e.stopPropagation(); show(current + d); });
        return b;
      };
      figs.forEach(function (f) {
        var cmp = f.querySelector('[data-ba]');
        cmp.appendChild(arrow('ba-prev', 'Previous photo', 'M15 5l-7 7 7 7', -1));
        cmp.appendChild(arrow('ba-next', 'Next photo', 'M9 5l7 7-7 7', 1));
      });
      var dotWrap = root.querySelector('[data-ba-dots]');
      if (dotWrap) {
        figs.forEach(function (_, j) {
          var dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'ba-dot';
          dot.setAttribute('aria-label', 'Photo ' + (j + 1) + ' of ' + figs.length);
          dot.addEventListener('click', function () { show(j); });
          dotWrap.appendChild(dot);
          dots.push(dot);
        });
      }
    }
    show(0);

    /* Timer: advances every 5 s on its own clock (not a CSS animation, so
       "reduce motion" and hover don't stop it). It holds only while a handle
       is being dragged (then restarts, so there's a full 5 s to look), while
       a control has keyboard focus, or while the gallery is off-screen or the
       browser tab is hidden. The gold line under the photo shows the
       countdown. */
    if (figs.length > 1) {
      var canObserve = typeof IntersectionObserver !== 'undefined';
      var STEP = 5000;
      var elapsed = 0, last = performance.now(), visible = !canObserve, kbFocus = false;
      root.setAttribute('data-ba-auto', '');
      var tick = function (now) {
        var dt = Math.min(now - last, 250);
        last = now;
        var dragging = !!root.querySelector('[data-dragging]');
        if (dragging) elapsed = 0;
        else if (visible && !kbFocus && !document.hidden) elapsed += dt;
        if (elapsed >= STEP) { show(current + 1); elapsed = 0; }
        root.style.setProperty('--ba-t', String(Math.min(elapsed / STEP, 1)));
        requestAnimationFrame(tick);
      };
      root.addEventListener('focusin', function (e) {
        kbFocus = e.target.matches(':focus-visible') || e.target.matches('[data-ba-range]');
      });
      root.addEventListener('focusout', function (e) { if (!root.contains(e.relatedTarget)) kbFocus = false; });
      if (canObserve) {
        new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; }, { threshold: 0.2 }).observe(root);
      }
      requestAnimationFrame(tick);
    }
  }

  /* Lead forms (investor list, free checklist): post to Netlify Forms
     without leaving the page. Each form on the page gets its own wiring. */
  function leadForms() {
    $$('[data-lead-form]').forEach(function (form) {
      var status = form.querySelector('[data-status]');
      var button = form.querySelector('[data-submit]');
      var email = form.dataset.email;
      var say = function (msg, ok) {
        status.textContent = msg;
        status.classList.add('is-shown');
        status.classList.toggle('is-ok', !!ok);
        status.classList.toggle('is-bad', !ok);
      };
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!form.reportValidity()) return;
        var data = new FormData(form);
        var label = button.innerHTML;
        button.disabled = true;
        button.textContent = 'Sending…';
        fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(data).toString()
        }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          form.classList.add('is-sent');
          say(form.dataset.success || 'Thank you.', true);
        }).catch(function () {
          button.disabled = false;
          button.innerHTML = label;
          say('That did not send. Try again, or email ' + email + '.', false);
        });
      });
    });
  }

  header();
  navSpy();
  scrollProgress();
  caseSlider();
  leadForms();
})();
