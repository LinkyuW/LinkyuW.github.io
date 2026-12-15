/*
 * Xiaoqiao Peng (Linkyu) — 1-bit pixel academic & technical homepage.
 * Inspired by xinrui-z.github.io (MIT) and geezer565.github.io.
 * Zero dependencies, no build step.
 */
(() => {
  'use strict';

  const SITE = window.SITE || {};
  const USER = SITE.github || 'LinkyuW';
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ───────── Helpers ───────── */
  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const utc = iso => new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
  const fmtDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* unavailable */ } },
  };
  const el = (tag, attrs = {}, text) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null) node.setAttribute(k, v);
    }
    if (text != null) node.textContent = text;
    return node;
  };
  const svgEl = (tag, attrs = {}, text) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  };
  function pixelIcon(rows) {
    let rects = '';
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '#') rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }));
    return `<svg class="px" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
  }
  function bitmapSVG(rows, label) {
    const w = rows[0].length, h = rows.length;
    let rects = '';
    rows.forEach((row, y) => {
      for (let x = 0; x < w; x++) {
        if (row[x] !== '#') continue;
        let end = x;
        while (row[end + 1] === '#') end++;
        rects += `<rect x="${x}" y="${y}" width="${end - x + 1}" height="1"/>`;
        x = end;
      }
    });
    const node = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': label });
    node.innerHTML = rects;
    return node;
  }

  const PAGES = [
    ['about', 'About me'],
    ['research', 'Research'],
    ['projects', 'Projects'],
    ['blogs', 'Blogs'],
    ['games', 'Games'],
  ];
  const PAGE_NAME = Object.fromEntries(PAGES.map(([k, v]) => [`#/${k}`, v]));

  /* ───────── Timeline & Walker ───────── */
  const PATTERNS = [
    ['tl-p0', 4, [[0, 0, 4, 4]]],
    ['tl-p1', 4, [[0, 0, 2, 2], [2, 2, 2, 2]]],
    ['tl-p2', 4, [[0, 0, 4, 2]]],
    ['tl-p3', 8, [[0, 0, 2, 2], [2, 2, 2, 2], [4, 4, 2, 2], [6, 6, 2, 2]]],
    ['tl-p4', 4, [[0, 0, 2, 2]]],
    ['tl-p5', 4, [[0, 0, 2, 4]]],
  ];
  const CHAPTER_FILL = ['tl-p1', 'tl-p2', 'tl-p3', 'tl-p5', 'tl-p1'];
  const HABIT_DASH = ['6 2', '2 2', '8 2 2 2', '4 4'];
  const FADE_MS = 450;
  const SETTLE_MS = 200;

  function geometry(width) {
    const W = Math.max(280, width);
    return W < 600
      ? { compact: true, W, X0: 14, X1: W - 14, TOP: 64, LANE: 60, AXIS_GAP: 50, V_GAP: 54, V_STEP: 30 }
      : { compact: false, W, X0: 232, X1: W - 34, TOP: 52, LANE: 44, AXIS_GAP: 36, V_GAP: 42, V_STEP: 26 };
  }

  const WALK_PX = 2;
  const STEP_MS = 160;
  const BLINK_MS = 150;
  const DOZE_MS = 8000;
  const HEADROOM = 7;
  const ZED = ['####', '..#.', '.#..', '####'];
  const ZED_AT = [9, -5];

  function createWalker(sprite) {
    const frames = (sprite && Array.isArray(sprite.frames) ? sprite.frames : []).filter(f => Array.isArray(f) && f.length);
    const w = frames.length ? Math.max(...frames.flat().map(r => r.length)) * WALK_PX : 0;
    const h = frames.length ? Math.max(...frames.map(f => f.length)) * WALK_PX : 0;
    const eye = frames.length && Array.isArray(sprite.eye) && sprite.eye.every(Number.isFinite) ? sprite.eye : null;
    const cover = frames.length && sprite.umbrella && Array.isArray(sprite.umbrella.rows) && sprite.umbrella.rows.length ? sprite.umbrella : null;
    const coverAt = cover && Array.isArray(cover.at) && cover.at.every(Number.isFinite) ? cover.at : [0, -HEADROOM];
    const room = Math.max(eye ? HEADROOM : 0, cover ? -coverAt[1] : 0, 0) * WALK_PX;
    let node = null, poses = [], lid = null, brolly = null, zed = null, from = 0, to = 0, feet = 0;
    let shown = false, p = 1, goal = 1, facing = 1, walked = 0, ms = 0, raf = 0, last = 0;
    let wet = false, night = false, asleep = false, shut = false, dozeTimer = 0, blinkTimer = 0;

    function bitmap(rows, dx = 0, dy = 0) {
      const g = svgEl('g');
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const c = row[x];
          if (c !== '#' && c !== 'o') continue;
          let end = x;
          while (row[end + 1] === c) end++;
          g.append(svgEl('rect', {
            class: c === '#' ? 'tl-me-ink' : 'tl-me-paper',
            x: (x + dx) * WALK_PX, y: (y + dy) * WALK_PX,
            width: (end - x + 1) * WALK_PX, height: WALK_PX,
          }));
          x = end;
        }
      });
      return g;
    }

    function place() {
      if (!node) return;
      const x = from + Math.round(p * Math.max(0, to - from) / WALK_PX) * WALK_PX;
      node.setAttribute('transform', facing < 0 ? `translate(${x + w} ${feet - h}) scale(-1 1)` : `translate(${x} ${feet - h})`);
      node.setAttribute('visibility', shown ? 'visible' : 'hidden');
      const f = p !== goal ? Math.floor(walked / STEP_MS) % poses.length : poses.length - 1;
      poses.forEach((g, i) => g.setAttribute('visibility', i === f ? 'inherit' : 'hidden'));
      if (lid) lid.setAttribute('visibility', shut || asleep ? 'inherit' : 'hidden');
      if (brolly) brolly.setAttribute('visibility', wet ? 'inherit' : 'hidden');
      zed.setAttribute('transform', `translate(${x} ${feet - h})`);
      zed.setAttribute('visibility', shown && asleep && !(wet && brolly) ? 'visible' : 'hidden');
    }

    function rest() {
      clearTimeout(dozeTimer);
      dozeTimer = 0;
      if (!night) { if (asleep) { asleep = false; place(); } return; }
      if (eye && shown && !asleep && p === goal) dozeTimer = setTimeout(() => { dozeTimer = 0; asleep = true; place(); }, DOZE_MS);
    }

    function blinkSoon() {
      clearTimeout(blinkTimer);
      if (!eye) return;
      blinkTimer = setTimeout(() => {
        if (shown && !asleep && !shut && !reduceMotion.matches && !document.hidden) {
          shut = true;
          place();
          setTimeout(() => { shut = false; place(); }, BLINK_MS);
        }
        blinkSoon();
      }, 2500 + Math.random() * 3500);
    }

    function tick(now) {
      const dt = last ? Math.min(100, now - last) : 0;
      last = now;
      walked += dt;
      const step = dt / ms, left = goal - p;
      p = Math.abs(left) <= step ? goal : p + Math.sign(left) * step;
      place();
      if (p !== goal) { raf = requestAnimationFrame(tick); return; }
      raf = 0;
      rest();
    }

    function head() {
      const walking = raf !== 0;
      cancelAnimationFrame(raf);
      raf = 0;
      if (goal !== p) {
        facing = goal < p ? -1 : 1;
        clearTimeout(dozeTimer);
        dozeTimer = 0;
        asleep = false;
      }
      if (reduceMotion.matches || !(ms > 0)) p = goal;
      if (p === goal) { place(); rest(); return; }
      if (!walking) { walked = 0; last = 0; }
      place();
      raf = requestAnimationFrame(tick);
    }

    return {
      height: h ? h + room : 0,
      mount(layer, x0, x1, y) {
        if (!frames.length) return;
        from = x0; to = x1 - w; feet = y;
        ms = clamp(Math.max(0, to - from) / 160, 2.2, 4.5) * 1000;
        node = svgEl('g', { class: 'tl-me', 'aria-hidden': 'true', 'shape-rendering': 'crispEdges' });
        poses = frames.map(rows => bitmap(rows));
        node.append(...poses);
        lid = eye ? svgEl('rect', { class: 'tl-me-paper', x: eye[0] * WALK_PX, y: eye[1] * WALK_PX, width: WALK_PX, height: WALK_PX / 2 }) : null;
        brolly = cover ? bitmap(cover.rows, coverAt[0], coverAt[1]) : null;
        if (lid) node.append(lid);
        if (brolly) node.append(brolly);
        zed = bitmap(ZED, ZED_AT[0], ZED_AT[1]);
        zed.setAttribute('class', 'tl-me tl-me-zed');
        zed.setAttribute('aria-hidden', 'true');
        layer.append(node, zed);
        place();
      },
      walk() {
        if (!frames.length) return;
        if (!shown) blinkSoon();
        shown = true;
        p = 0; goal = 1;
        head();
      },
      go(x) {
        if (!frames.length || !shown || to <= from) return;
        goal = clamp((x - w / 2 - from) / (to - from), 0, 1);
        head();
      },
      weather(state) {
        if (!frames.length) return;
        const was = night;
        wet = !!(state && state.wet);
        night = !!(state && state.night);
        place();
        if (night !== was) rest();
      },
    };
  }

  function createTimeline(svg, lens) {
    let items = [];
    let started = null;
    let wantShow = false;
    let tlData = null;
    let lastW = 0;
    let stripTimer = 0;
    let goTimer = 0;
    const seen = new Set();
    const walker = createWalker(SITE.walker);

    const lensK = lens.querySelector('.lens-kicker');
    const lensT = lens.querySelector('.lens-title');
    const lensM = lens.querySelector('.lens-meta');
    const lensMore = lens.querySelector('.lens-more');

    function setLens(kicker, title, meta, more, on = true) {
      lensK.textContent = kicker;
      lensT.textContent = title;
      lensM.textContent = meta;
      lensMore.hidden = !more;
      if (more) {
        lensMore.href = more;
        lensMore.textContent = `More on ${PAGE_NAME[more] || 'this'} →`;
      }
      lens.classList.toggle('on', on);
    }

    function resetLens() {
      setLens('Up close', 'Hover over or tap the timeline.',
        'Each bar is an academic or engineering chapter. The dashed lines track ongoing threads.', null, false);
    }

    function clear() {
      clearTimeout(goTimer);
      svg.classList.remove('dim');
      svg.querySelectorAll('.on, .lit').forEach(n => n.classList.remove('on', 'lit'));
      resetLens();
    }

    function highlight(lit, on, kicker, title, meta, more, at) {
      clear();
      svg.classList.add('dim');
      for (const n of lit) n.classList.add('lit');
      on.classList.add('on');
      setLens(kicker, title, meta, more);
      if (at != null) goTimer = setTimeout(() => walker.go(at), SETTLE_MS);
    }

    function examine(node, show, label) {
      node.setAttribute('tabindex', '0');
      node.setAttribute('role', 'button');
      if (label) node.setAttribute('aria-label', label);
      node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
      node.addEventListener('focus', show);
      node.addEventListener('blur', e => { if (!lens.contains(e.relatedTarget)) clear(); });
      node.addEventListener('click', show);
    }

    function prep(list) {
      for (const { node } of list) { node.classList.remove('tl-in'); node.classList.add('tl-pre'); }
    }

    function run(list) {
      if (!list.length) return;
      if (reduceMotion.matches) { for (const { node } of list) node.classList.remove('tl-pre'); return; }
      void svg.getBoundingClientRect();
      let longest = 0;
      for (const { node, delay } of list) {
        node.style.setProperty('--d', `${Math.round(delay)}ms`);
        node.classList.add('tl-in');
        node.classList.remove('tl-pre');
        longest = Math.max(longest, delay);
      }
      clearTimeout(stripTimer);
      stripTimer = setTimeout(() => svg.querySelectorAll('.tl-in').forEach(n => n.classList.remove('tl-in')), longest + FADE_MS + 60);
    }

    function start() {
      started = performance.now();
      for (const it of items) seen.add(it.key);
      run(items);
      walker.walk();
    }

    function build(data) {
      tlData = data;
      const width = Math.round(svg.getBoundingClientRect().width);
      if (!width) return;
      lastW = width;
      const G = geometry(width);
      const { X0, X1, TOP, LANE, W } = G;
      svg.replaceChildren();
      clear();
      items = [];
      const r = seeded(20230901);
      const tStart = utc(data.start || '2023-09-01').getTime();
      const tEnd = data.end ? utc(data.end).getTime() : Date.now();
      const tNow = clamp(Date.now(), tStart, tEnd);
      const xOf = d => Math.round(X0 + clamp((d.getTime() - tStart) / (tEnd - tStart), 0, 1) * (X1 - X0));
      const xNow = xOf(new Date(tNow));
      const track = (node, key, delay) => items.push({ node, key, delay });

      const chapters = (data.chapters || [])
        .map(l => ({ ...l, startDate: utc(l.start), endDate: l.end === 'now' ? new Date(tNow) : utc(l.end) }));
      const vines = data.vines || [];
      const marks = data.marks || [];
      const walkRoom = walker.height ? walker.height + 2 + (G.compact ? 30 : 12) : 0;
      const axisY = TOP + (chapters.length - 1) * LANE + 16 + Math.max(G.AXIS_GAP, walkRoom);
      const vTop = axisY + G.V_GAP;
      const height = vTop + Math.max(0, vines.length - 1) * G.V_STEP + 24;
      svg.setAttribute('viewBox', `0 0 ${W} ${height}`);

      const defs = svgEl('defs');
      for (const [id, size, rects] of PATTERNS) {
        const p = svgEl('pattern', { id, width: size, height: size, patternUnits: 'userSpaceOnUse' });
        p.append(svgEl('rect', { class: 'pp', width: size, height: size }));
        for (const [x, y, w, h] of rects) p.append(svgEl('rect', { class: 'pk', x, y, width: w, height: h }));
        defs.append(p);
      }
      svg.append(defs);

      const layers = {};
      for (const name of ['grid', 'rows', 'leaves', 'vines', 'marks', 'walker', 'now']) {
        layers[name] = svgEl('g', { class: `layer-${name}` });
        svg.append(layers[name]);
      }

      const lastYear = new Date(tEnd).getUTCFullYear();
      for (let yr = new Date(tStart).getUTCFullYear(); yr <= lastYear; yr++) {
        const d = new Date(Date.UTC(yr, 0, 1));
        if (d.getTime() < tStart) continue;
        const x = xOf(d);
        layers.grid.append(svgEl('line', { class: 'tl-grid', x1: x, y1: TOP - 26, x2: x, y2: axisY }));
        layers.grid.append(svgEl('text', { class: 'tl-year', x, y: axisY + 22, 'text-anchor': 'middle' }, String(yr)));
      }
      layers.grid.append(svgEl('line', { class: 'tl-axis', x1: X0, y1: axisY, x2: X1, y2: axisY }));

      chapters.forEach((ch, i) => {
        const cy = TOP + i * LANE + 16;
        const xs = xOf(ch.startDate);
        const xe = xOf(ch.endDate);
        const leaves = ch.leaves || [];
        const span = ch.span || '';
        const g = svgEl('g', { class: 'ch' });
        const [nameAt, spanAt] = G.compact
          ? [{ x: X0, y: cy + 20 }, { x: X0, y: cy + 35 }]
          : [{ x: X0 - 22, y: cy - 1, 'text-anchor': 'end' }, { x: X0 - 22, y: cy + 15, 'text-anchor': 'end' }];
        const fill = ch.future ? 'tl-p4' : (ch.end === 'now' ? 'tl-p0' : CHAPTER_FILL[i % CHAPTER_FILL.length]);
        g.append(
          svgEl('rect', { class: 'tl-hit', x: 0, y: cy - 20, width: W, height: G.compact ? 58 : 42 }),
          svgEl('text', { class: 'ch-name', ...nameAt }, ch.name),
          svgEl('text', { class: 'ch-span', ...spanAt }, span),
          svgEl('rect', {
            class: ch.future ? 'ch-bar future' : 'ch-bar',
            x: xs, y: cy - 4, width: Math.max(10, xe - xs), height: 8, fill: `url(#${fill})`,
          }));
        layers.rows.append(g);
        track(g, `ch:${ch.key}`, 60 + i * 75);

        const lit = [g];
        const count = leaves.length > 1 ? ' Click ticks above the bar for details.' : '';
        examine(g, () => highlight(lit, g, `Chapter · ${span}`, ch.name, `${ch.blurb || ''}${count}`.trim(), ch.more, (xs + xe) / 2),
          `${ch.name}, ${span}. ${ch.blurb || ''}`);

        const barW = Math.max(10, xe - xs);
        const gap = leaves.length ? barW / leaves.length : 0;
        const leafXs = leaves.map((leaf, j) => {
          const base = leaf.date ? xOf(utc(leaf.date)) : Math.round(xs + gap * (j + 0.5));
          return clamp(base, xs + 3, xs + barW - 3);
        });
        leaves.forEach((leaf, j) => {
          const lx = leafXs[j];
          const len = 8 + Math.round(r() * 2) * 2;
          const top = cy - 4 - len;
          let minNeighbor = Infinity;
          leafXs.forEach((ox, k) => { if (k !== j) minNeighbor = Math.min(minNeighbor, Math.abs(ox - lx)); });
          const hitW = Number.isFinite(minNeighbor) ? clamp(Math.round(minNeighbor - 2), 8, 18) : 16;
          const node = svgEl('g', { class: 'ch-leaf' });
          node.append(
            svgEl('rect', { class: 'tl-hit', x: Math.round(lx - hitW / 2), y: top - 6, width: Math.round(hitW), height: len + 8 }),
            svgEl('rect', { class: 'leaf-stem', x: lx - 1, y: top, width: 2, height: len }),
            svgEl('rect', { class: 'leaf-tip', x: lx - 2, y: top - 4, width: 4, height: 4 }));
          layers.leaves.append(node);
          lit.push(node);
          track(node, `leaf:${ch.key}:${leaf.title}`, 220 + i * 75 + j * 30);
          const show = () => highlight(lit, node, leaf.year || span, leaf.title, leaf.text || '', ch.more, lx);
          node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
          node.addEventListener('click', e => { e.stopPropagation(); show(); });
        });
      });

      const vineAt = {};
      vines.forEach((vine, i) => {
        const y = vTop + i * G.V_STEP;
        const g = svgEl('g', { class: 'tl-vine-g' });
        g.append(
          svgEl('rect', { class: 'tl-hit', x: 0, y: y - (G.compact ? 22 : 12), width: W, height: G.compact ? 28 : 24 }),
          svgEl('line', { class: 'tl-vine-line', x1: X0, y1: y, x2: xNow, y2: y, 'stroke-dasharray': HABIT_DASH[i % HABIT_DASH.length] }),
          svgEl('path', { class: 'tl-vine-tail', d: `M${X0 - 6} ${y}l5 -4v8z` }),
          svgEl('text', G.compact ? { class: 'tl-vine-label', x: X0, y: y - 8 }
            : { class: 'tl-vine-label', x: X0 - 22, y: y + 4, 'text-anchor': 'end' }, vine.label));
        layers.vines.append(g);
        vineAt[vine.label] = { y, g };
        track(g, `vine:${vine.label}`, 300 + i * 60);
        examine(g, () => highlight([g, ...(g._marks || [])], g, 'Ongoing track', vine.title, vine.text, vine.more),
          `Track: ${vine.title}. ${vine.text}`);
      });

      marks.forEach((mark, i) => {
        const vine = vineAt[mark.vine];
        if (!vine) return;
        const date = utc(mark.date);
        const x = xOf(date), y = vine.y;
        const g = svgEl('g', { class: 'tl-mark-g' });
        g.append(
          svgEl('rect', { class: 'tl-hit', x: x - 12, y: y - 12, width: 24, height: 24 }),
          svgEl('rect', { class: 'tl-mark', x: x - 5, y: y - 5, width: 10, height: 10 }),
          svgEl('rect', { class: 'tl-mark-dot', x: x - 1, y: y - 1, width: 2, height: 2 }));
        layers.marks.append(g);
        (vine.g._marks ||= []).push(g);
        track(g, `mark:${mark.vine}:${mark.date}`, 480 + i * 60);
        const when = fmtDate.format(date);
        examine(g, () => highlight([vine.g, g], g, `Milestone · ${when}`, mark.title, mark.text || '', null, x),
          `Milestone, ${when}: ${mark.title}. ${mark.text || ''}`);
      });

      const nowG = svgEl('g', { class: 'tl-now', 'aria-hidden': 'true' });
      nowG.append(
        svgEl('line', { class: 'tl-today-line', x1: xNow, y1: TOP - 26, x2: xNow, y2: axisY }),
        svgEl('rect', { class: 'tl-now-cur', x: xNow - 3, y: axisY - 12, width: 6, height: 11 }),
        svgEl('text', { class: 'tl-now-label', x: xNow, y: TOP - 32, 'text-anchor': 'middle' }, 'now'));
      layers.now.append(nowG);
      track(nowG, 'now', 560);

      walker.mount(layers.walker, X0, xNow - 5, axisY - 1);

      if (started === null) { prep(items); if (wantShow) start(); return; }
      const t = performance.now();
      const fresh = items
        .filter(it => !seen.has(it.key) || started + it.delay + FADE_MS > t)
        .map(it => ({ ...it, delay: Math.max(0, started + it.delay - t) }));
      for (const it of items) seen.add(it.key);
      prep(fresh);
      run(fresh);
    }

    const offTimeline = n => !svg.contains(n) && !lens.contains(n);
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && offTimeline(e.relatedTarget)) clear(); });
    lens.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && offTimeline(e.relatedTarget)) clear(); });
    lensMore.addEventListener('blur', e => { if (offTimeline(e.relatedTarget)) clear(); });
    svg.addEventListener('keydown', e => {
      if (e.key === 'Escape') { clear(); document.activeElement?.blur?.(); }
    });
    lens.querySelector('.lens-close')?.addEventListener('click', clear);
    document.addEventListener('pointerdown', e => {
      if (lens.classList.contains('on') && offTimeline(e.target)) clear();
    });

    let pending = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        const w = Math.round(svg.getBoundingClientRect().width);
        if (tlData && w && Math.abs(w - lastW) >= 2) build(tlData);
      });
    }).observe(svg);

    return {
      build,
      reset: clear,
      show() { wantShow = true; if (started === null && items.length) start(); },
      weather(state) { walker.weather(state); },
      replay() {
        if (!items.length) return;
        clear();
        started = performance.now();
        prep(items);
        run(items);
        walker.walk();
      },
    };
  }

  /* ───────── Shared Chrome: Masthead, Avatar, Now, Footer ───────── */
  function buildMastheads() {
    for (const head of document.querySelectorAll('[data-masthead]')) {
      const nav = el('nav', { class: 'site-nav', 'aria-label': 'Primary' });
      for (const [key, label] of PAGES) nav.append(el('a', { href: `#/${key}`, 'data-page': key }, label));
      head.replaceChildren(
        el('a', { class: 'wordmark', href: '#/' }, SITE.name || 'Home'),
        nav);
    }
  }

  function renderAvatar() {
    const card = document.querySelector('[data-avatar]');
    const a = SITE.avatar;
    if (!card) return;
    if (!a || !(a.rows || []).length) { card.remove(); return; }
    const head = el('div', { class: 'avatar-head' });
    head.append(el('span', {}, a.title || ''));
    const screen = el('div', { class: 'avatar-screen' });
    screen.append(bitmapSVG(a.rows, a.alt || SITE.name || 'Portrait'));
    card.replaceChildren(head, screen);
  }

  function renderNow() {
    const list = document.querySelector('[data-now]');
    if (list) {
      list.replaceChildren(...(SITE.now || []).map(([label, text]) => {
        const row = el('div');
        row.append(el('dt', {}, label), el('dd', {}, text));
        return row;
      }));
    }
    const stamp = SITE.updated ? `Updated ${SITE.updated}` : '';
    for (const n of document.querySelectorAll('[data-updated]')) n.textContent = stamp;
  }

  /* ───────── Section Renderers ───────── */
  function renderAbout() {
    const host = document.querySelector('[data-about]');
    const data = SITE.about || {};
    if (!host) return;
    host.replaceChildren();

    const top = el('div', { class: 'about-top' });
    const prose = el('div', { class: 'prose' });
    for (const p of data.intro || []) prose.append(el('p', {}, p));

    const newsBox = el('aside', { class: 'news-box' });
    newsBox.append(el('h2', {}, 'Latest News'));
    const newsUl = el('ul', { class: 'news-list' });
    for (const [when, text] of data.news || []) {
      const li = el('li');
      li.append(el('time', {}, when), el('span', {}, text));
      newsUl.append(li);
    }
    newsBox.append(newsUl);
    top.append(prose, newsBox);
    host.append(top);

    // Education
    const eduSec = el('section', { class: 'sec-block' });
    const eduTitle = el('h2', { class: 'sec-title' });
    eduTitle.append(el('span', { class: 'sec-letter' }, 'EDU'), document.createTextNode(' Education'));
    eduSec.append(eduTitle);
    const eduGrid = el('div', { class: 'edu-grid' });
    for (const item of data.education || []) {
      const card = el('article', { class: 'px-card shadow' });
      const head = el('div', { class: 'card-head' });
      head.append(el('h3', {}, item.school), el('span', { class: 'pixel-tag solid' }, item.badge));
      card.append(head, el('p', { class: 'card-sub' }, item.degree), el('p', { class: 'card-meta' }, `${item.when} · ${item.location}`));
      if ((item.notes || []).length) {
        const ul = el('ul', { class: 'entries' });
        for (const n of item.notes) ul.append(el('li', {}, n));
        card.append(ul);
      }
      eduGrid.append(card);
    }
    eduSec.append(eduGrid);
    host.append(eduSec);

    // Research Affiliations
    const affSec = el('section', { class: 'sec-block' });
    const affTitle = el('h2', { class: 'sec-title' });
    affTitle.append(el('span', { class: 'sec-letter' }, 'LAB'), document.createTextNode(' Research Affiliations'));
    affSec.append(affTitle);
    const affGrid = el('div', { class: 'affil-grid' });
    for (const item of data.affiliations || []) {
      const card = el('article', { class: 'px-card' });
      card.append(el('h3', {}, item.org), el('p', { class: 'card-meta' }, `${item.role} · ${item.when}`), el('p', { class: 'card-sub' }, item.summary));
      affGrid.append(card);
    }
    affSec.append(affGrid);
    host.append(affSec);

    // Honors & Awards
    const awSec = el('section', { class: 'sec-block' });
    const awTitle = el('h2', { class: 'sec-title' });
    awTitle.append(el('span', { class: 'sec-letter' }, 'AWD'), document.createTextNode(' Honors & Awards'));
    awSec.append(awTitle);
    const awList = el('ul', { class: 'entries timeline' });
    for (const [when, text] of data.awards || []) {
      const li = el('li');
      li.append(el('span', { class: 'mono' }, when), document.createTextNode(text));
      awList.append(li);
    }
    awSec.append(awList);
    host.append(awSec);

    // Skills
    const skSec = el('section', { class: 'sec-block' });
    const skTitle = el('h2', { class: 'sec-title' });
    skTitle.append(el('span', { class: 'sec-letter' }, 'STK'), document.createTextNode(' Skills & Interests'));
    skSec.append(skTitle);
    const skGrid = el('div', { class: 'skills-grid' });
    for (const group of data.skills || []) {
      const box = el('section', { class: 'skill-group' });
      const ul = el('ul');
      for (const s of group.items || []) ul.append(el('li', {}, s));
      box.append(el('h3', {}, group.title), ul);
      skGrid.append(box);
    }
    skSec.append(skGrid);
    host.append(skSec);
  }

  function renderResearch() {
    const host = document.querySelector('[data-research]');
    const data = SITE.research || {};
    if (!host) return;
    host.replaceChildren();

    // Focus Areas
    const areaSec = el('section', { class: 'sec-block' });
    const areaTitle = el('h2', { class: 'sec-title' });
    areaTitle.append(el('span', { class: 'sec-letter' }, '01'), document.createTextNode(' Research Focus'));
    areaSec.append(areaTitle);
    const focusGrid = el('div', { class: 'focus-grid' });
    for (const a of data.areas || []) {
      const card = el('article', { class: 'focus-card' });
      card.append(el('span', { class: 'focus-num' }, a.num), el('h3', {}, a.title), el('p', {}, a.text));
      focusGrid.append(card);
    }
    areaSec.append(focusGrid);
    host.append(areaSec);

    // Publications
    const pubSec = el('section', { class: 'sec-block' });
    const pubTitle = el('h2', { class: 'sec-title' });
    pubTitle.append(el('span', { class: 'sec-letter' }, '02'), document.createTextNode(' Publications'));
    pubSec.append(pubTitle);

    const filterBar = el('div', { class: 'filter-bar', role: 'group', 'aria-label': 'Filter publications by status' });
    const pubList = el('div', { class: 'pub-list' });
    const filters = [
      ['all', 'All'],
      ['accepted', 'Accepted'],
      ['review', 'Under Review'],
    ];

    function drawPubs(activeFilter) {
      const items = (data.publications || []).filter(p => activeFilter === 'all' || p.status === activeFilter);
      pubList.replaceChildren(...items.map(pub => {
        const card = el('article', { class: 'pub-card' });
        const badges = el('div', { class: 'pub-badges' });
        badges.append(
          el('span', { class: 'pixel-tag solid' }, pub.role),
          el('span', { class: 'pixel-tag' }, pub.venueTag),
          el('span', { class: 'mono' }, pub.year)
        );
        const authors = el('p', { class: 'pub-authors' });
        authors.innerHTML = pub.authorsHtml;
        const venue = el('p', { class: 'pub-venue' }, pub.venue);
        const summary = el('p', { class: 'pub-summary' }, pub.summary);

        const actions = el('div', { class: 'pub-actions' });
        const bibBtn = el('button', { type: 'button', class: 'px-btn' }, 'BibTeX');
        const copyBtn = el('button', { type: 'button', class: 'px-btn', hidden: '' }, 'Copy BibTeX');
        const bibBox = el('pre', { class: 'bibtex-box', hidden: '' }, pub.bibtex);

        bibBtn.addEventListener('click', () => {
          const open = !bibBox.hidden;
          bibBox.hidden = open;
          copyBtn.hidden = open;
          bibBtn.classList.toggle('active', !open);
        });
        copyBtn.addEventListener('click', () => {
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(pub.bibtex).then(() => {
              copyBtn.textContent = 'Copied!';
              setTimeout(() => { copyBtn.textContent = 'Copy BibTeX'; }, 1600);
            }).catch(() => {});
          }
        });

        actions.append(bibBtn, copyBtn);
        card.append(badges, el('h3', {}, pub.title), authors, venue, summary, actions, bibBox);
        return card;
      }));
    }

    filters.forEach(([key, label], idx) => {
      const btn = el('button', { type: 'button', class: idx === 0 ? 'px-btn active' : 'px-btn' }, label);
      btn.addEventListener('click', () => {
        filterBar.querySelectorAll('.px-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        drawPubs(key);
      });
      filterBar.append(btn);
    });
    drawPubs('all');
    pubSec.append(filterBar, pubList);
    host.append(pubSec);

    // Research Projects & Labs
    const labSec = el('section', { class: 'sec-block' });
    const labTitle = el('h2', { class: 'sec-title' });
    labTitle.append(el('span', { class: 'sec-letter' }, '03'), document.createTextNode(' Research Projects'));
    labSec.append(labTitle);
    const labList = el('div', { class: 'lab-list' });
    for (const lab of data.labs || []) {
      const card = el('article', { class: 'px-card' });
      card.append(el('h3', {}, lab.title), el('p', { class: 'card-meta' }, `${lab.role} · ${lab.when}`));
      const ul = el('ul', { class: 'entries' });
      for (const b of lab.bullets || []) ul.append(el('li', {}, b));
      const tags = el('div', { class: 'tag-list' });
      for (const t of lab.tags || []) tags.append(el('span', { class: 'tag-chip' }, t));
      card.append(ul, tags);
      labList.append(card);
    }
    labSec.append(labList);
    host.append(labSec);
  }

  function renderProjects() {
    const host = document.querySelector('[data-projects]');
    const list = SITE.projects || [];
    if (!host) return;
    host.replaceChildren();

    const filterBar = el('div', { class: 'filter-bar', role: 'group', 'aria-label': 'Filter projects by category' });
    const grid = el('div', { class: 'project-grid' });
    const cats = [
      ['all', 'All'],
      ['agents', 'AI Agents'],
      ['tools', 'Apps & Tools'],
    ];

    function draw(cat) {
      const items = list.filter(p => cat === 'all' || p.category === cat);
      grid.replaceChildren(...items.map(proj => {
        const card = el('article', { class: 'project-card' });
        const head = el('div', { class: 'card-head' });
        head.append(el('span', { class: 'pixel-tag solid' }, proj.category), el('span', { class: 'mono' }, proj.when));
        card.append(head, el('h3', {}, proj.title), el('p', { class: 'card-meta' }, proj.subtitle), el('p', { class: 'project-desc' }, proj.description));

        if ((proj.highlights || []).length) {
          const ul = el('ul', { class: 'entries' });
          for (const h of proj.highlights) ul.append(el('li', {}, h));
          card.append(ul);
        }

        const foot = el('div', { class: 'project-footer' });
        const tags = el('div', { class: 'tag-list' });
        for (const t of proj.tags || []) tags.append(el('span', { class: 'tag-chip' }, t));
        foot.append(tags);

        if ((proj.links || []).length) {
          const linksDiv = el('div', { class: 'pub-actions', style: 'margin-top:0' });
          for (const lk of proj.links) {
            linksDiv.append(el('a', { class: 'px-btn', href: lk.url, target: '_blank', rel: 'noopener noreferrer' }, `${lk.label} ↗`));
          }
          foot.append(linksDiv);
        }
        card.append(foot);
        return card;
      }));
    }

    cats.forEach(([key, label], idx) => {
      const btn = el('button', { type: 'button', class: idx === 0 ? 'px-btn active' : 'px-btn' }, label);
      btn.addEventListener('click', () => {
        filterBar.querySelectorAll('.px-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        draw(key);
      });
      filterBar.append(btn);
    });
    draw('all');
    host.append(filterBar, grid);
  }

  let blogIndexCache = null;
  let blogRenderSeq = 0;

  async function loadBlogIndex() {
    if (blogIndexCache) return blogIndexCache;
    const res = await fetch('posts/index.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = await res.json();
    blogIndexCache = [...list].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    return blogIndexCache;
  }

  function stripFrontmatter(md) {
    return String(md || '').replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '');
  }

  function renderMarkdownInto(container, mdText) {
    const bodyMd = stripFrontmatter(mdText);
    if (window.marked && typeof window.marked.parse === 'function') {
      container.innerHTML = window.marked.parse(bodyMd, { gfm: true, breaks: false });
      for (const ul of container.querySelectorAll('ul')) ul.classList.add('entries');
      for (const ol of container.querySelectorAll('ol')) ol.classList.add('blog-ol');
      for (const tbl of container.querySelectorAll('table')) {
        tbl.classList.add('blog-table');
        const wrap = el('div', { class: 'blog-table-wrap' });
        tbl.parentNode.insertBefore(wrap, tbl);
        wrap.append(tbl);
      }
      for (const a of container.querySelectorAll('a[href]')) {
        const href = a.getAttribute('href') || '';
        if (/^https?:\/\//i.test(href)) {
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
        }
      }
    } else {
      container.append(el('pre', {}, bodyMd));
    }
  }

  async function renderBlogs(slug) {
    const host = document.querySelector('[data-blogs]');
    if (!host) return;
    const seq = ++blogRenderSeq;
    host.replaceChildren(el('p', { class: 'mono' }, 'Loading posts…'));

    let posts = [];
    try {
      posts = await loadBlogIndex();
    } catch {
      if (seq !== blogRenderSeq) return;
      host.replaceChildren(
        el('p', { class: 'eyebrow' }, 'Writing & Notes'),
        el('h1', {}, 'Blogs'),
        el('p', { class: 'lede' }, 'Unable to load posts/index.json. If previewing locally, serve via HTTP (e.g. python -m http.server) instead of file://.')
      );
      return;
    }
    if (seq !== blogRenderSeq) return;
    host.replaceChildren();

    if (slug) {
      const post = posts.find(p => p.slug === slug);
      if (post) {
        document.title = `${post.title} · ${SITE.name}`;
        const navRow = el('div', { class: 'pub-actions', style: 'margin-top:0; margin-bottom:14px;' });
        navRow.append(el('a', { class: 'px-btn', href: '#/blogs' }, '← Back to Blogs'));
        if (post.externalUrl) {
          navRow.append(el('a', {
            class: 'px-btn',
            href: post.externalUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
          }, `${post.externalLabel || 'Read Original'} ↗`));
        }
        const art = el('article', { class: 'blog-article' });
        const meta = el('div', { class: 'blog-meta' });
        meta.append(el('span', { class: 'pixel-tag solid' }, post.tag), el('time', {}, post.date), el('span', {}, post.readTime));
        art.append(el('h1', {}, post.title), meta);
        const body = el('div', { class: 'prose' });
        if (post.bodyLang) body.setAttribute('lang', post.bodyLang);
        body.append(el('p', { class: 'mono' }, 'Loading article…'));
        art.append(body);
        host.append(navRow, art);

        try {
          const res = await fetch(post.file || `posts/${post.slug}.md`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const mdText = await res.text();
          if (seq !== blogRenderSeq) return;
          body.replaceChildren();
          renderMarkdownInto(body, mdText);
        } catch {
          if (seq !== blogRenderSeq) return;
          body.replaceChildren(el('p', {}, 'Failed to load this Markdown post.'));
        }
        return;
      }
    }

    document.title = TITLES.blogs || `Blogs · ${SITE.name}`;
    host.append(
      el('p', { class: 'eyebrow' }, 'Writing & Notes'),
      el('h1', {}, 'Blogs'),
      el('p', { class: 'lede' }, 'Technical notes on multimodal LLM safety, LLM deployment, temporal graph learning, and complex networks.')
    );

    const tags = ['All', ...new Set(posts.map(p => p.tag))];
    const filterBar = el('div', { class: 'filter-bar', role: 'group', 'aria-label': 'Filter blog posts by topic' });
    const list = el('div', { class: 'blog-list' });

    function draw(activeTag) {
      const filtered = posts.filter(p => activeTag === 'All' || p.tag === activeTag);
      list.replaceChildren(...filtered.map(post => {
        const card = el('article', { class: 'blog-card' });
        const meta = el('div', { class: 'blog-meta' });
        meta.append(el('span', { class: 'pixel-tag solid' }, post.tag), el('time', {}, post.date), el('span', {}, post.readTime));
        const h2 = el('h2');
        h2.append(el('a', { href: `#/blogs/${post.slug}` }, post.title));
        const readBtn = el('a', { class: 'px-btn', href: `#/blogs/${post.slug}` }, 'Read post →');
        const actions = el('div', { class: 'pub-actions' });
        actions.append(readBtn);
        if (post.externalUrl) {
          actions.append(el('a', {
            class: 'px-btn',
            href: post.externalUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
          }, `${post.externalLabel || 'External Doc'} ↗`));
        }
        card.append(meta, h2, el('p', {}, post.excerpt), actions);
        return card;
      }));
    }

    tags.forEach((tag, idx) => {
      const btn = el('button', { type: 'button', class: idx === 0 ? 'px-btn active' : 'px-btn' }, tag);
      btn.addEventListener('click', () => {
        filterBar.querySelectorAll('.px-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        draw(tag);
      });
      filterBar.append(btn);
    });
    draw('All');
    host.append(filterBar, list);
  }

  function renderGames() {
    const host = document.querySelector('[data-games]');
    const data = SITE.games || {};
    if (!host) return;
    host.replaceChildren();

    // Section 1: Built & Playable
    const builtSec = el('section', { class: 'sec-block', style: 'margin-top:24px' });
    const builtTitle = el('h2', { class: 'sec-title' });
    builtTitle.append(el('span', { class: 'sec-letter' }, 'PLAY'), document.createTextNode(' Built & Interactive'));
    builtSec.append(builtTitle);

    const gamesGrid = el('div', { class: 'games-grid' });

    // Embedded Pokemon Battle
    const pokeHost = el('div');
    if (window.mountPokemonGame) window.mountPokemonGame(pokeHost);
    gamesGrid.append(pokeHost);

    // Watermelon Slicer (birthday2026)
    const wm = (data.built || []).find(g => g.id === 'watermelon-slicer');
    if (wm) {
      const card = el('article', { class: 'px-card shadow' });
      const head = el('div', { class: 'card-head' });
      head.append(el('h3', {}, wm.title), el('span', { class: 'pixel-tag solid' }, 'HTML5 Canvas'));
      card.append(head, el('p', { class: 'card-meta' }, wm.subtitle), el('p', { class: 'project-desc' }, wm.description));

      const actions = el('div', { class: 'pub-actions' });
      actions.append(
        el('a', { class: 'px-btn', href: wm.liveUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Play Live ↗'),
        el('a', { class: 'px-btn', href: wm.repo, target: '_blank', rel: 'noopener noreferrer' }, 'Source ↗')
      );
      const inlineBtn = el('button', { type: 'button', class: 'px-btn' }, 'Preview Inline');
      const frameHost = el('div', { hidden: '' });
      inlineBtn.addEventListener('click', () => {
        const show = frameHost.hidden;
        frameHost.hidden = !show;
        inlineBtn.classList.toggle('active', show);
        inlineBtn.textContent = show ? 'Hide Preview' : 'Preview Inline';
        if (show && !frameHost.childElementCount) {
          frameHost.append(el('iframe', {
            class: 'watermelon-frame',
            src: wm.liveUrl,
            title: 'Watermelon Slicer (birthday2026)',
            loading: 'lazy',
          }));
        }
      });
      actions.append(inlineBtn);
      card.append(actions, frameHost);
      gamesGrid.append(card);
    }

    builtSec.append(gamesGrid);
    host.append(builtSec);

    // Section 2: Favorite Games Shelf
    const favSec = el('section', { class: 'sec-block' });
    const favTitle = el('h2', { class: 'sec-title' });
    favTitle.append(el('span', { class: 'sec-letter' }, 'FAV'), document.createTextNode(' Games I Love'));
    favSec.append(favTitle);

    const shelf = el('div', { class: 'games-shelf' });
    for (const g of data.favorites || []) {
      const card = el('article', { class: 'game-fav-card' });
      card.append(el('h3', {}, g.title), el('p', { class: 'game-fav-meta' }, g.meta), el('p', { class: 'game-fav-note' }, g.note));
      shelf.append(card);
    }
    favSec.append(shelf);
    host.append(favSec);
  }

  /* ───────── Footers & Theme ───────── */
  const ICONS = {
    github: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.11-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.49 5.92.43.37.82 1.1.82 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 24 12c0-6.63-5.37-12-12-12z"/></svg>',
    scholar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zm-7 9.18V16c0 2.76 3.13 5 7 5s7-2.24 7-5v-3.82L12 16l-7-3.82z"/></svg>',
    rednote: '<span class="red-badge" aria-hidden="true">RED</span>',
    x: '<span aria-hidden="true">𝕏</span>',
    email: pixelIcon([
      '##########',
      '##......##',
      '#.#....#.#',
      '#..#..#..#',
      '#...##...#',
      '#........#',
      '##########',
    ]),
    moon: pixelIcon([
      '..####..',
      '.##.....',
      '##......',
      '##......',
      '##......',
      '##.....#',
      '.##..##.',
      '..####..',
    ]),
    sun: pixelIcon([
      '....#....',
      '.#.....#.',
      '...###...',
      '..#####..',
      '#.#####.#',
      '..#####..',
      '...###...',
      '.#.....#.',
      '....#....',
    ]),
  };

  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => {
    const forced = document.documentElement.dataset.theme;
    return forced ? forced === 'dark' : darkQuery.matches;
  };
  const savedTheme = store.get('theme');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;

  function buildFooters() {
    const links = SITE.links || {};
    const items = [
      ['Email', links.email ? `mailto:${links.email}` : '', ICONS.email],
      ['GitHub', links.github || `https://github.com/${USER}`, ICONS.github],
      ['Google Scholar', links.scholar || '', ICONS.scholar],
      ['RedNote (Xiaohongshu)', links.rednote || '', ICONS.rednote],
      ['X', links.x || '', ICONS.x],
    ];
    const toggles = [];
    const paint = () => {
      const dark = isDark();
      for (const t of toggles) {
        t.innerHTML = `${dark ? ICONS.sun : ICONS.moon}<span>${dark ? 'light' : 'dark'}</span>`;
        t.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      }
    };
    for (const footer of document.querySelectorAll('[data-social]')) {
      const nav = el('nav', { class: 'social', 'aria-label': 'Contact and profiles' });
      for (const [label, href, icon] of items) {
        if (href) {
          const a = el('a', { href, 'aria-label': label, title: label });
          if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
          a.innerHTML = icon;
          nav.append(a);
        } else {
          const span = el('span', {
            class: 'social-soon',
            title: `${label} (add link in data.js)`,
            'aria-label': `${label} link coming soon`,
          });
          span.innerHTML = icon;
          nav.append(span);
        }
      }
      const stamp = el('span', { class: 'mono footer-stamp' }, SITE.updated ? `Updated ${SITE.updated}` : '');
      const toggle = el('button', { class: 'theme-toggle', type: 'button' });
      toggle.addEventListener('click', () => {
        const next = isDark() ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        store.set('theme', next);
        paint();
      });
      toggles.push(toggle);
      footer.replaceChildren(nav, stamp, toggle);
    }
    darkQuery.addEventListener('change', paint);
    paint();
  }

  /* ───────── Guangzhou 1-Bit Weather Sky ───────── */
  const WEATHER_TTL = 30 * 60 * 1000;
  const WEATHER_STALE = 3 * 60 * 60 * 1000;
  const SKY_PREVIEWS = {
    clear: 0, 'clear-night': 0, cloudy: 2, overcast: 3, fog: 45, drizzle: 53,
    rain: 63, 'heavy-rain': 65, snow: 73, 'heavy-snow': 75, storm: 95,
  };
  const weatherKey = ({ lat, lon }) => `weather:${lat},${lon}`;

  function keptWeather(cfg) {
    try {
      const kept = JSON.parse(store.get(weatherKey(cfg)));
      const age = Date.now() - kept.at;
      if (!Number.isFinite(kept.now.code) || !(age >= 0 && age < WEATHER_STALE)) return null;
      return { now: kept.now, fresh: age < WEATHER_TTL };
    } catch { return null; }
  }

  function daylight(data) {
    const d = data.daily || {};
    const offset = Number(data.utc_offset_seconds);
    if (!Array.isArray(d.sunrise) || !Array.isArray(d.sunset) || !Number.isFinite(offset)) return null;
    const at = local => Date.parse(`${local}Z`) - offset * 1000;
    const sun = d.sunrise.map((rise, i) => [at(rise), at(d.sunset[i])])
      .filter(([rise, set]) => Number.isFinite(rise) && Number.isFinite(set) && rise < set);
    return sun.length ? sun : null;
  }

  function isDayNow(now, t = Date.now()) {
    if (!Array.isArray(now.sun) || !now.sun.length) return now.isDay;
    return now.sun.some(([rise, set]) => t >= rise && t < set);
  }

  function fetchWeather(cfg) {
    const { lat, lon } = cfg;
    const key = weatherKey(cfg);
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lat}&longitude=${lon}&timezone=auto`
      + '&current=temperature_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m'
      + '&daily=sunrise,sunset&forecast_days=2';
    return fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(data => {
        const c = data.current || {};
        if (!Number.isFinite(c.weather_code)) throw new Error('no weather code');
        const now = {
          code: c.weather_code, isDay: c.is_day !== 0, temp: c.temperature_2m,
          windSpeed: c.wind_speed_10m, windDir: c.wind_direction_10m,
          sun: daylight(data),
        };
        store.set(key, JSON.stringify({ at: Date.now(), now }));
        return now;
      });
  }

  function createSky(tell) {
    const host = document.querySelector('[data-sky]');
    const cfg = SITE.weather;
    const list = document.querySelector('[data-now]');
    if (!host || !list || !window.createWeather || !cfg || !Number.isFinite(+cfg.lat) || !Number.isFinite(+cfg.lon)) {
      return { setActive() {} };
    }
    const sky = window.createWeather(host);
    const place = cfg.place || '';
    const lead = place ? `${place} · ` : '';
    const text = el('span', {}, `${lead}looking outside…`);
    const toggle = el('button', { class: 'wx-toggle', type: 'button', hidden: '' });
    const row = el('div');
    const dd = el('dd');
    dd.append(text, toggle);
    row.append(el('dt', {}, 'Weather'), dd);
    list.append(row);

    let enabled = store.get('weather') !== 'off';
    const paintToggle = () => {
      toggle.textContent = enabled ? 'hide' : 'show';
      toggle.setAttribute('aria-label', enabled ? 'Hide the weather drawn behind this page' : 'Show the weather behind this page');
    };
    toggle.addEventListener('click', () => {
      enabled = !enabled;
      store.set('weather', enabled ? 'on' : 'off');
      sky.setEnabled(enabled);
      paintToggle();
    });
    sky.setEnabled(enabled);
    paintToggle();

    const home = host.closest('.view');
    const hero = home.querySelector('.hero');
    const masthead = home.querySelector('.masthead');
    const fit = () => {
      if (home.hidden || !hero) return;
      const top = masthead ? Math.ceil(masthead.getBoundingClientRect().bottom + window.scrollY) : 0;
      const bottom = Math.ceil(hero.getBoundingClientRect().bottom + window.scrollY + 48);
      host.style.top = `${top}px`;
      host.style.height = `${Math.max(0, bottom - top)}px`;
    };
    let fitRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(fitRaf);
      fitRaf = requestAnimationFrame(fit);
    });
    for (const node of [hero, masthead]) if (node) ro.observe(node);

    const show = (now, note = '') => {
      const d = window.createWeather.describe(now.code);
      if (tell) tell({ wet: !!d && (d.rain > 0 || d.snow > 0), night: !isDayNow(now) });
      if (!d) { text.textContent = place; toggle.hidden = true; return; }
      const t = Number(now.temp);
      const temp = Number.isFinite(t) && now.temp !== null ? `${Math.round(t)}°C (${Math.round(t * 9 / 5 + 32)}°F), ` : '';
      text.textContent = `${lead}${temp}${d.text}${note}`;
      toggle.hidden = !sky.set({ ...now, isDay: isDayNow(now) });
    };

    const preview = new URLSearchParams(location.search).get('weather');
    if (preview && Object.hasOwn(SKY_PREVIEWS, preview)) {
      show({ code: SKY_PREVIEWS[preview], isDay: !preview.endsWith('-night'), windSpeed: 15, windDir: 260 }, ' (preview)');
    } else {
      let fetching = false;
      let shown = false;
      const refresh = () => {
        if (fetching || document.hidden) return;
        const kept = keptWeather(cfg);
        if (kept && (!shown || kept.fresh)) { show(kept.now); shown = true; }
        if (kept?.fresh) return;
        fetching = true;
        fetchWeather(cfg)
          .then(now => { show(now); shown = true; }, () => {
            if (!shown) text.textContent = place;
          })
          .finally(() => { fetching = false; });
      };
      refresh();
      setInterval(refresh, 5 * 60 * 1000);
      document.addEventListener('visibilitychange', refresh);
      window.addEventListener('online', refresh);
    }

    return {
      setActive(on) {
        if (on) fit();
        sky.setActive(on);
      },
    };
  }

  /* ───────── Wiring & Router ───────── */
  buildMastheads();
  renderAvatar();
  renderNow();
  renderAbout();
  renderResearch();
  renderProjects();
  renderGames();
  buildFooters();

  const timeline = createTimeline(document.getElementById('timeline'), document.getElementById('lens'));
  document.getElementById('replay')?.addEventListener('click', () => timeline.replay());
  const weather = createSky(state => timeline.weather(state));

  const TITLES = { '': SITE.name || 'Home' };
  for (const [key, label] of PAGES) TITLES[key] = `${label} · ${SITE.name}`;
  const views = [...document.querySelectorAll('[data-route]')];
  let first = true;

  function route() {
    const hash = location.hash;
    if (hash && hash !== '#' && !hash.startsWith('#/')) return;
    const raw = hash.replace(/^#\/?/, '').replace(/\/$/, '');
    const parts = raw.split('/');
    let section = parts[0] || '';
    const sub = parts[1] || '';
    if (!(section in TITLES)) section = '';

    if (section === 'blogs') {
      document.title = TITLES.blogs;
      renderBlogs(sub);
    } else {
      document.title = TITLES[section];
    }

    for (const v of views) v.hidden = v.dataset.route !== section;
    for (const a of document.querySelectorAll('.site-nav a')) {
      if (a.dataset.page === section) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }

    if (section === '') timeline.show(); else timeline.reset();
    weather.setActive(section === '');
    if (!first) {
      window.scrollTo(0, 0);
      document.getElementById('content').focus({ preventScroll: true });
    }
    first = false;
  }

  window.addEventListener('hashchange', route);
  route();
  timeline.build(SITE.timeline || {});
})();
