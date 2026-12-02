/* Motion for the Hani Hassan page. No dependencies, no build step.

   0. The intro: the sting plays once over the mark's slot, then hands
      the page back. Skipped under reduced motion, skipped on a reload in the
      same session, and skipped the moment anyone scrolls, taps or types.
   1. Rise-in: each block fades and lifts the first time it comes into view,
      once per element, never again.
   2. The lede types itself in. The caret is the mark's playhead, in the one
      red. Every character is laid out from the first frame and only its
      visibility changes, so the text never reflows while it types.
   3. The top bar fades in past the hero, and its playhead rides a hairline as
      a scroll position.

   Without JavaScript, or under prefers-reduced-motion, everything is simply
   there: the text is never hidden and nothing moves. */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var doc = document.documentElement;

  /* ---------- 0. will the intro run? ---------- */

  var markEl = document.querySelector('.mark');
  var heroEl = document.querySelector('.hero');
  var INTRO_KEY = 'hh-intro-seen';
  var introWanted = false;
  if (markEl && !reduce && (window.pageYOffset || 0) < 40) {
    try { introWanted = !sessionStorage.getItem(INTRO_KEY); } catch (e) { introWanted = true; }
  }
  var introHeld = [];   // hero blocks held back while the sting plays
  var startTyping = null;
  var finishTyping = null;

  /* ---------- 1. rise-in, once ---------- */

  var rises = Array.prototype.slice.call(document.querySelectorAll('[data-rise]'));
  if (introWanted) {
    rises = rises.filter(function (el) {
      // the mark stays: the sting plays on top of it and hands back to it
      if (el === markEl) return true;
      if (heroEl && heroEl.contains(el)) { introHeld.push(el); return false; }
      return true;
    });
  }
  function show(el) { el.classList.add('is-in'); }

  if (reduce || !('IntersectionObserver' in window)) {
    rises.forEach(show);
  } else {
    // anything already scrolled past is shown without animating
    rises.forEach(function (el) {
      if (el.getBoundingClientRect().bottom < 0) show(el);
    });
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        io.unobserve(entries[i].target);
        show(entries[i].target);
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    rises.forEach(function (el) {
      if (!el.classList.contains('is-in')) io.observe(el);
    });
  }

  /* ---------- 2. the lede types itself in ---------- */

  var host = document.querySelector('.lede');
  var typeEl = host && host.querySelector('.type');
  var shown = 0;
  var spans = [];

  function placeCaret() {
    if (!spans.length || !caret) return;
    var box = host.getBoundingClientRect();
    var last = spans[Math.max(0, shown - 1)].getBoundingClientRect();
    var h = caret.offsetHeight || 18;
    var x = (shown > 0 ? last.right : last.left) - box.left;
    var y = last.top - box.top + (last.height - h) / 2;
    caret.style.transform = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px)';
  }

  var caret = null;

  if (host && typeEl) {
    var full = typeEl.textContent;
    var i;

    caret = document.createElement('span');
    caret.className = 'caret';
    caret.setAttribute('aria-hidden', 'true');
    caret.innerHTML = '<svg viewBox="0 0 12 16" aria-hidden="true">' +
      '<path d="M0 0h12L6 7z" fill="currentColor"/>' +
      '<rect x="5.4" y="7" width="1.2" height="9" fill="currentColor"/></svg>';

    // every character in place from the start; only visibility changes
    var frag = document.createDocumentFragment();
    for (i = 0; i < full.length; i++) {
      var s = document.createElement('span');
      s.className = 'ch';
      s.textContent = full.charAt(i);
      frag.appendChild(s);
      spans.push(s);
    }
    typeEl.textContent = '';
    typeEl.appendChild(frag);

    // a plain copy for screen readers while it is typing; removed at the end
    var sr = document.createElement('span');
    sr.className = 'sr';
    sr.textContent = full;
    host.insertBefore(sr, typeEl);
    typeEl.setAttribute('aria-hidden', 'true');

    host.appendChild(caret);

    var n = spans.length;
    var total = 2000;   // the whole sentence, about two seconds
    var lead = 180;     // a beat with the playhead parked before the first letter
    var per = (total - lead) / n;
    var t0 = 0;
    var started = false;

    var reveal = function (k) {
      for (var j = shown; j < k; j++) spans[j].classList.add('on');
      if (k > shown) shown = k;
      placeCaret();
    };

    var finish = function () {
      reveal(n);
      if (sr.parentNode) sr.parentNode.removeChild(sr);
      typeEl.removeAttribute('aria-hidden');
      doc.setAttribute('data-type-ms', String(Math.round(performance.now() - t0)));
    };

    var step = function (now) {
      var k = Math.floor((now - t0 - lead) / per) + 1;
      if (k < 0) k = 0;
      if (k > n) k = n;
      if (k > 0) reveal(k);
      if (k < n) requestAnimationFrame(step);
      else finish();
    };

    var start = function () {
      if (started) return;
      started = true;
      t0 = performance.now();
      doc.setAttribute('data-type-start', String(Math.round(t0)));
      placeCaret();
      if (reduce) { finish(); return; }
      requestAnimationFrame(step);
    };

    var rt;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { placeCaret(); layoutBar(); }, 140);
    });

    startTyping = start;
    finishTyping = function () {
      if (!started) { started = true; t0 = performance.now(); }
      finish();
    };

    if (!introWanted) {
      if (document.readyState === 'complete') setTimeout(start, 380);
      else window.addEventListener('load', function () { setTimeout(start, 380); });
    }
  }

  /* ---------- 3. the bar and its playhead ---------- */

  var bar = document.querySelector('.bar');
  var hero = document.querySelector('.hero');
  var head = bar && bar.querySelector('.bar-head');
  var barOn = false;
  var ticking = false;

  function layoutBar() {
    if (!bar) return;
    var y = window.pageYOffset || doc.scrollTop;
    var trip = (hero ? hero.offsetHeight : window.innerHeight) * 0.86;
    var on = y > trip;
    if (on !== barOn) { barOn = on; bar.classList.toggle('is-on', on); }
    var max = doc.scrollHeight - window.innerHeight;
    var p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
    if (head && head.parentNode) {
      // keep the playhead fully inside the bar at both ends of the page
      var w = head.parentNode.clientWidth || 1;
      var hw = head.offsetWidth || 12;
      head.style.left = (hw / 2 + p * Math.max(0, w - hw)).toFixed(1) + 'px';
    }
  }

  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; layoutBar(); });
  }, { passive: true });

  layoutBar();

  /* ---------- 4. the intro ---------- */

  if (introWanted && startTyping) {
    var vid = document.createElement('video');
    vid.className = 'intro-vid';
    vid.muted = true;
    vid.defaultMuted = true;
    vid.playsInline = true;
    vid.setAttribute('muted', '');
    vid.setAttribute('playsinline', '');
    vid.setAttribute('preload', 'auto');
    vid.setAttribute('aria-hidden', 'true');
    vid.tabIndex = -1;
    var s = document.createElement('source');
    s.src = 'intro.webm';
    s.type = 'video/webm';
    vid.appendChild(s);

    var introDone = false;
    var watchdog = 0;

    var wordmark = document.querySelector('.wordmark');
    var roleEl = document.querySelector('.role');

    // The page takes over in the frame the clip goes: the mark is the same mark
    // (measured 443px wide against the page's 444, same top), so the swap is a
    // swap, not a fade. The sting's own name and role sit slightly off the
    // page's, so both are placed on the sting's last frame first, then settle
    // into the page's own geometry: nothing blinks out, nothing is on screen
    // twice, and no line jumps. Offsets are fractions of the wordmark's box, so
    // they hold at every breakpoint.
    var mk = markEl;

    // Where the sting puts its own lockup, as fractions of the mark's box. The
    // clip is sized in percentages of .mark, so these hold at every breakpoint;
    // the page's name and role do not, so the offsets are solved from the live
    // boxes rather than hard-coded pixels.
    var STING = {
      name: { l: 0.0199, t: 1.2034, w: 0.959 },
      role: { l: 0.2916, t: 1.5662, w: 0.4132 }
    };

    var inkBox = function (el) {
      var b;
      if (el === roleEl) {
        var r = document.createRange();
        r.selectNodeContents(el);
        b = r.getBoundingClientRect();
      } else {
        b = el.getBoundingClientRect();
      }
      return { l: b.left, t: b.top, w: b.width, h: b.height };
    };

    // put the page's line exactly where the sting left its own, then let it
    // settle into the page's geometry
    var land = function (el, spec) {
      if (!el) return;
      el.style.transition = 'none';
      el.style.opacity = '1';
      el.classList.add('is-in');          // clear the rise transform first
      void el.offsetHeight;
      var m = mk.getBoundingClientRect();
      var ink = inkBox(el);
      var tl = m.left + spec.l * m.width, tt = m.top + spec.t * m.height;
      var tw = spec.w * m.width, th = (spec.w * m.width) * (ink.h / ink.w);
      var sc = tw / ink.w;
      var dx = (tl + tw / 2) - (ink.l + ink.w / 2);
      var dy = (tt + th / 2) - (ink.t + ink.h / 2);
      // the origin has to be the ink's own centre, not the element's border box:
      // .role is a full-width block whose text sits at one end of it
      var er = el.getBoundingClientRect();
      el.style.transformOrigin = (ink.l - er.left + ink.w / 2).toFixed(2) + 'px ' +
        (ink.t - er.top + ink.h / 2).toFixed(2) + 'px';
      el.style.transform = 'translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) +
        'px) scale(' + sc.toFixed(4) + ')';
      void el.offsetHeight;
      el.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = '';
      setTimeout(function () {
        el.style.transition = '';
        el.style.transformOrigin = '';
        el.style.opacity = '';
      }, 380);
    };

    var revealPage = function (instant) {
      var i;
      if (instant) {
        for (i = 0; i < introHeld.length; i++) {
          introHeld[i].style.transition = 'none';
          introHeld[i].classList.add('is-in');
        }
        return;
      }
      land(wordmark, STING.name);
      land(roleEl, STING.role);
      for (i = 0; i < introHeld.length; i++) {
        if (introHeld[i] !== wordmark && introHeld[i] !== roleEl) introHeld[i].classList.add('is-in');
      }
    };

    var dropVid = function () {
      if (vid.parentNode) vid.parentNode.removeChild(vid);
    };

    var offInput = function () {
      window.removeEventListener('wheel', onInput);
      window.removeEventListener('touchstart', onInput);
      window.removeEventListener('pointerdown', onInput);
      window.removeEventListener('keydown', onInput);
      window.removeEventListener('scroll', onInput);
    };

    var endIntro = function (mode) {
      if (introDone) return;
      introDone = true;
      clearTimeout(watchdog);
      offInput();
      markEl.classList.remove('is-intro');
      initPointer();
      if (mode === 'skip') {
        // usable at once: no clip, no typing, the sentence simply there
        vid.style.opacity = '0';
        revealPage(true);
        if (finishTyping) finishTyping();
        setTimeout(dropVid, 80);
        return;
      }
      if (mode === 'fail') {
        dropVid();
        revealPage(false);
        startTyping();
        return;
      }
      // handoff: cut on the clip's last frame. It is the page's own mark, so the
      // swap is invisible; the name takes over at the sting's own position.
      dropVid();
      revealPage(false);
      startTyping();
    };

    var onInput = function (e) {
      if (e && e.type === 'keydown' && e.metaKey) return;
      endIntro('skip');
    };

    // the static mark stays until the clip has a frame on screen, then the two
    // swap in the same frame: only the clip shows, never both
    var clipShown = false;
    var showClip = function () {
      if (clipShown || introDone) return;
      clipShown = true;
      markEl.classList.add('is-intro');
      vid.classList.add('is-on');
    };

    vid.addEventListener('playing', function () {
      clearTimeout(watchdog);
      try { sessionStorage.setItem(INTRO_KEY, '1'); } catch (e) {}
      if (vid.requestVideoFrameCallback) vid.requestVideoFrameCallback(showClip);
      else setTimeout(showClip, 40);
    }, { once: true });

    vid.addEventListener('ended', function () { endIntro('handoff'); });
    vid.addEventListener('error', function () { endIntro('fail'); }, { once: true });

    markEl.appendChild(vid);
    vid.load();

    vid.addEventListener('canplay', function () {
      if (introDone) return;
      var pr = vid.play();
      if (pr && pr.catch) pr.catch(function () { endIntro('fail'); });
    }, { once: true });

    // if the file never becomes playable, drop it and show the page
    watchdog = setTimeout(function () {
      if (!clipShown) endIntro('fail');
    }, 2200);

    window.addEventListener('wheel', onInput, { passive: true });
    window.addEventListener('touchstart', onInput, { passive: true });
    window.addEventListener('pointerdown', onInput, { passive: true });
    window.addEventListener('keydown', onInput);
    window.addEventListener('scroll', onInput, { passive: true });
  }

  /* ---------- 5. pointer light and the playhead's drift ----------
     Fine pointers only, never during the intro, never under reduced motion.
     The card light is two gradients driven by custom properties; the drift is
     one lerp loop that parks itself when the pointer stops, so an idle page
     schedules no frames. The portrait gets a 2.5px parallax in the same loop;
     it is subtle enough that the fixed mask fade never shows. */

  var finePtr = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function initPointer() {
    if (!finePtr || reduce || doc.classList.contains('ptr')) return;
    doc.classList.add('ptr');

    var CARDSEL = '.card, .slot, .ac-card';
    var cur = null;
    var rafMove = 0;

    var play = document.querySelector('.mk-play');
    var portImg = document.querySelector('.portrait img');
    var tx = 0, ty = 0, cx = 0, cy = 0;     // playhead, SVG-local units
    var ptx = 0, pty = 0, pcx = 0, pcy = 0; // portrait, CSS px
    var rafDrift = 0;
    var MAXX = 4.5, MAXY = 3;               // playhead drift, CSS px on screen
    var PMAX = 2.5;                         // portrait parallax, CSS px

    function markUnits() {                  // CSS px per SVG-local unit
      var svg = play && play.ownerSVGElement;
      if (!svg) return 1;
      var w = svg.getBoundingClientRect().width || 1;
      return (w / 536) * 0.198529;
    }

    function tickDrift() {
      var k = 0.14, live = false;
      if (play) {
        cx += (tx - cx) * k;
        cy += (ty - cy) * k;
        if (Math.abs(tx - cx) > 0.02 || Math.abs(ty - cy) > 0.02) live = true;
        else { cx = tx; cy = ty; }
        play.style.transform = 'translate(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px)';
      }
      if (portImg) {
        pcx += (ptx - pcx) * k;
        pcy += (pty - pcy) * k;
        if (Math.abs(ptx - pcx) > 0.02 || Math.abs(pty - pcy) > 0.02) live = true;
        else { pcx = ptx; pcy = pty; }
        portImg.style.transform = 'translate(' + pcx.toFixed(2) + 'px,' + pcy.toFixed(2) + 'px)';
      }
      rafDrift = live ? requestAnimationFrame(tickDrift) : 0;
    }

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      if (rafMove) return;
      rafMove = requestAnimationFrame(function () {
        rafMove = 0;
        var el = e.target && e.target.closest ? e.target.closest(CARDSEL) : null;
        if (el !== cur) {
          if (cur) cur.classList.remove('glow-on');
          cur = el;
          if (cur) cur.classList.add('glow-on');
        }
        if (cur) {
          var b = cur.getBoundingClientRect();
          cur.style.setProperty('--mx', (e.clientX - b.left).toFixed(1) + 'px');
          cur.style.setProperty('--my', (e.clientY - b.top).toFixed(1) + 'px');
        }
        if (markEl) {
          var m = markEl.getBoundingClientRect();
          var u = markUnits();
          var dx = (e.clientX - (m.left + m.width / 2)) / Math.max(1, m.width / 2);
          var dy = (e.clientY - (m.top + m.height / 2)) / Math.max(1, window.innerHeight / 2);
          dx = Math.max(-1, Math.min(1, dx));
          dy = Math.max(-1, Math.min(1, dy));
          tx = dx * MAXX / u;
          ty = dy * MAXY / u;
          ptx = dx * PMAX;
          pty = dy * PMAX * 0.6;
          if (!rafDrift) rafDrift = requestAnimationFrame(tickDrift);
        }
      });
    }, { passive: true });

    document.addEventListener('pointerleave', function () {
      tx = 0; ty = 0; ptx = 0; pty = 0;
      if (!rafDrift && (play || portImg)) rafDrift = requestAnimationFrame(tickDrift);
      if (cur) { cur.classList.remove('glow-on'); cur = null; }
    });
  }

  if (!introWanted) initPointer();
}());
