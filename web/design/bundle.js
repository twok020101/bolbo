/* Bolbo motion and player. Plain script, no library. Only transform and opacity move; the audio clock drives the stage. */
(function () {
  'use strict';
  const B = window.Bolbo = {};
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  B.still = () => still.matches;
  const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  B.el = $;
  B.esc = (s) => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  /* ---------- pictures: [width / height, share of the original frame's height] ---------- */
  B.meta = {
    'boy': [0.2949, 0.9164],
    'boy-run': [0.7304, 0.8176],
    'boy-tiptoe': [0.5422, 0.9003],
    'boy-down': [0.3608, 0.913],
    'brother': [0.245, 0.9375],
    'brother-scold': [0.3626, 0.9316],
    'brother-study': [1.0882, 0.6225],
    'books': [0.9087, 0.8877],
    'football': [1.0281, 0.8701],
    'butterflies': [1.002, 0.9912],
    'timetable': [0.7473, 0.9561],
    'noticeboard': [1.0312, 0.9395],
    'icon-kite': [1.0059, 0.9893],
    'icon-cricket': [0.3644, 0.9219],
    'icon-comic': [0.7671, 0.8721]
  };
  const pictures = new URL('../../stories/bade-bhai-sahab/pictures/', document.currentScript.src).href;
  B.pic = (n) => pictures + n + '.webp';

  /* ---------- motion tokens and the shared moves ---------- */
  const E = B.ease = { flick: 'cubic-bezier(.2,.9,.25,1)', swing: 'cubic-bezier(.45,0,.55,1)', leave: 'cubic-bezier(.6,0,.9,.4)' };
  const T = B.time = { tap: 120, swap: 240, enter: 420, settle: 640, show: 900, gap: 70 };
  const flick = d => [
    { transform: `translateX(${d * 160}cqw) rotate(${d * 9}deg)`, easing: E.flick }, { transform: `translateX(${d * -4}cqw) rotate(${d * -6}deg)`, offset: .55, easing: E.swing },
    { transform: `translateX(0) rotate(${d * 2.5}deg)`, offset: .78, easing: E.swing }, { transform: 'none' }];
  B.moves = {
    left: { k: flick(-1), t: 900 }, right: { k: flick(1), t: 900 },
    drop: { k: [{ transform: 'translateY(-90cqh) rotate(-3deg)', easing: 'cubic-bezier(.35,0,.9,.6)' }, { transform: 'translateY(0) scaleY(.93)', offset: .56, easing: E.flick }, { transform: 'translateY(-2cqh) rotate(1.5deg)', offset: .74, easing: E.leave }, { transform: 'none' }], t: 640 },
    press: { k: [{ transform: 'scale(1.7)', opacity: 0, easing: E.flick }, { transform: 'scale(.94)', opacity: 1, offset: .6, easing: E.swing }, { transform: 'none', opacity: 1 }], t: T.enter },
    hang: { k: [{ transform: 'translateY(-90cqh) rotate(-8deg)', easing: E.flick }, { transform: 'translateY(0) rotate(7deg)', offset: .5, easing: E.swing }, { transform: 'rotate(-3deg)', offset: .76, easing: E.swing }, { transform: 'none' }], t: 800 },
    lift: { k: [{ transform: 'none', opacity: 1, easing: E.leave }, { transform: 'scale(1.35)', opacity: 0 }], t: T.swap },
    hop: { k: [{ transform: 'none', easing: E.flick }, { transform: 'translateY(-9cqh) rotate(5deg)', offset: .38, easing: E.swing }, { transform: 'translateY(0) rotate(-3deg)', offset: .74, easing: E.swing }, { transform: 'none' }], t: T.settle },
    wag: { k: [{ transform: 'none' }, { transform: 'rotate(7deg)', offset: .2 }, { transform: 'rotate(-3deg)', offset: .4 }, { transform: 'rotate(6deg)', offset: .6 }, { transform: 'rotate(-2deg)', offset: .8 }, { transform: 'none' }], t: 760 },
    droop: { k: [{ transform: 'none', easing: E.swing }, { transform: 'rotate(8deg) scaleY(.96)', offset: .5, easing: E.swing }, { transform: 'rotate(3deg) scaleY(.98)' }], t: T.settle },
    lean: { k: [{ transform: 'none', easing: E.swing }, { transform: 'rotate(6deg)', offset: .5, easing: E.swing }, { transform: 'rotate(4deg)' }], t: T.settle },
    kick: { k: [{ transform: 'none', easing: E.flick }, { transform: 'translate(14cqw,-22cqh) rotate(200deg)', offset: .45, easing: E.leave }, { transform: 'translate(20cqw,0) rotate(330deg)', offset: .85 }, { transform: 'translate(22cqw,0) rotate(360deg)' }], t: 900 },
    slip: { k: [{ transform: 'none', easing: E.leave }, { transform: 'rotate(17deg)', offset: .4, easing: E.swing }, { transform: 'rotate(8deg)', offset: .7, easing: E.swing }, { transform: 'rotate(12deg)' }], t: T.settle },
    creep: { k: [{ transform: 'none' }, { transform: 'translateX(5cqw) rotate(3deg)', offset: .25 }, { transform: 'translateX(9cqw) rotate(-2deg)', offset: .5 }, { transform: 'translateX(14cqw) rotate(3deg)', offset: .75 }, { transform: 'translateX(18cqw)' }], t: 1100 },
    flutter: { k: [{ transform: 'none' }, { transform: 'translate(4cqw,-5cqh) rotate(9deg)', offset: .3 }, { transform: 'translate(-2cqw,-8cqh) rotate(-7deg)', offset: .65 }, { transform: 'translate(2cqw,-6cqh) rotate(3deg)' }], t: 1200 }
  };
  const enters = { left: 1, right: 1, press: 1, hang: 1, drop: 1 };
  /* two rod steps from just outside the cloth; the body leans the way it walks */
  const walk = (el, d) => { const D = d < 0 ? el.offsetLeft + el.offsetWidth + 24 : el.offsetParent.clientWidth - el.offsetLeft + 24; return [[1, 5, 0], [.48, -2, .3], [.12, 5, .6], [0, 4, .8], [0, 0, 1]].map(([x, r, offset]) => ({ transform: `translateX(${d * D * x}px) rotate(${-d * r}deg)`, offset, easing: E.swing })); };
  B.move = (el, name, o = {}) => {
    const m = B.moves[name]; if (!m || !el) return null;
    const held = enters[name] ? '' : getComputedStyle(el).transform.replace(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/, '');
    let k = name === 'left' || name === 'right' ? walk(el, name === 'left' ? -1 : 1) : m.k;
    if (held) k = k.map((f, i) => name === 'lift' ? { ...f, transform: held + ' ' + f.transform.replace('none', '') } : i ? f : { ...f, transform: held });
    if (still.matches) k = enters[name] ? [{ opacity: 0 }, { opacity: 1 }] : name === 'lift' ? [{ opacity: 1 }, { opacity: 0 }] : [k[k.length - 1], k[k.length - 1]];
    return el.animate(k, { duration: still.matches ? 150 : m.t * (o.rate || 1), delay: o.delay || 0, fill: 'both', easing: 'linear' });
  };

  /* ---------- actor: puppet or prop, with its own shadow ---------- */
  B.actor = (a) => {
    const [r, h] = B.meta[a.img] || [a.word ? 1.5 : 1, 1], H = a.h * h, puppet = /^b(oy|rother)/.test(a.img);
    const e = $(`<div class="b-actor"${a.hang ? ' data-hang' : ''} style="height:calc(${H} * var(--u,1%));aspect-ratio:${r};left:${a.x}%;${a.top != null ? `top:max(${a.top}%,var(--tl,0px))` : `bottom:calc(var(--fl) + ${(a.y == null ? 18 : a.y) - 20}%)`}"><div class="nod"></div></div>`);
    const n = e.firstChild; if (a.flip) n.style.scale = '-1 1';
    n.innerHTML = a.word ? `<span class="b-said">${B.esc(a.word)}</span>` : `${puppet ? '<i class="rod"></i>' : ''}<img class="sh" alt="" src="${B.pic(a.img + '.shadow')}" style="--shw:${(r * 150 + 36) / (r * 150) * 100}%;left:${-18 / (r * 150) * 100}%;top:-12%"><img alt="" src="${B.pic(a.img)}">`;
    e.nod = n; e.dataset.id = a.id; return e;
  };

  /* ---------- timing: words -> cues. Pure, no page access, so it can be tested on its own ----------
     words  [{w, s, e}] seconds, in order       lines [[firstWord, lastWord], ...]
     scenes [{line, actors:[{id, img, x, y, h, enter, on:[words], by, acts:[{act, on, by, line}]}]}]            */
  const norm = s => s.normalize('NFC').toLowerCase().replace(/[।?!.,:;"“”'’…]/g, '');
  B.cues = (show) => {
    const { words, lines, scenes } = show, out = [], told = scenes.map((s, i) => i).filter(i => lines[scenes[i].line]);
    const heard = (list, from, to) => { if (list) for (let i = from; i <= to; i++) if (list.some(k => norm(words[i].w).startsWith(norm(k)))) return words[i].s; return null; };
    told.forEach((i, n) => {
      const sc = scenes[i], next = scenes[told[n + 1]], from = n ? lines[sc.line][0] : 0, to = next ? lines[next.line][0] - 1 : words.length - 1;
      const t0 = n ? words[from].s - .12 : 0, t1 = next ? words[to + 1].s - .12 : Infinity;
      out.push({ t: t0, scene: i });
      sc.actors.forEach(a => {
        const hit = heard(a.on, from, to), t = Math.max(t0, Math.min(t1 - 1, a.on ? (hit == null ? t0 + (a.by || 1.2) : hit - .08) : t0 + (n ? .24 : 0) + (a.by || 0)));
        out.push({ t, scene: i, id: a.id, act: a.enter || 'press' });
        (a.acts || []).forEach(c => { const h = heard(c.on, from, to); if (h == null && c.by == null) return; const at = Math.max(h == null ? t0 + c.by : h - .08, t + .95); if (at < t1 - .3) out.push({ t: at, scene: i, id: a.id, act: c.act }); });
      });
    });
    return out.sort((a, b) => a.t - b.t);
  };
  /* Stand-in for speech timings: used only by demos. The app gets real times from speech-to-text. */
  B.fakeWords = (texts, gap = .5) => {
    const words = [], lines = []; let t = .5;
    texts.forEach(x => { const a = words.length; x.trim().split(/\s+/).forEach(w => { const d = .16 + Math.min(.5, w.length * .042); words.push({ w, s: t, e: t + d }); t += d + .03; }); lines.push([a, words.length - 1]); t += gap; });
    return { words, lines, end: t + .4 };
  };

  /* ---------- stage: plays a telling ---------- */
  B.stage = (el, show, o = {}) => {
    el.classList.add('b-stage'); if (!el.dataset.lamp) el.dataset.lamp = o.lamp || 'haldi';
    el.innerHTML = '<div class="cloth"></div><div class="floor"></div><div class="set"></div><p class="b-cap" data-quiet></p><span class="b-play" hidden><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 5L27 16L9 27Z"/></svg></span>';
    el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', o.label || 'Puppet video');
    const set = el.querySelector('.set'), cap = el.querySelector('.b-cap'), cues = B.cues(show), A = o.audio, W = show.words;
    /* With o.src, many stages share one <audio>: a phone that allowed the first video then allows the next. Whoever plays holds it. */
    const mine = () => A && (!o.src || A.holder === api), take = () => { if (!A || !o.src || A.holder === api) return; if (A.holder) A.holder.pause(); A.holder = api; A.src = o.src; A.currentTime = t; };
    /* a caption is at most about 9 words: break at a comma or a breath */
    const caps = show.lines.flatMap(([a, b]) => { const r = []; let s = a; if (b - a > 10) for (let i = a; i < b - 2; i++) { const n = i - s + 1; if (n > 8 || n > 3 && (/[,;:]$/.test(W[i].w) || W[i + 1].s - W[i].e > .35)) { r.push([s, i]); s = i + 1; } } r.push([s, b]); return r; });
    const all = show.scenes.map((sc, i) => sc.actors.map(a => { const e = B.actor(a); e.hidden = true; e.a = a; e.scene = i; if (i) e.querySelectorAll('img').forEach(m => { m.dataset.src = m.getAttribute('src'); m.removeAttribute('src'); }); set.append(e); return e; }));
    const sign = el.querySelector('.b-play');
    let t = 0, last = -1, raf = 0, prev = 0, playing = false, k = 0, ended = false, lineNow = -1, nod = 0, dir = 1, wordNow = -1;
    const find = c => all[c.scene].find(e => e.a.id === c.id);
    const run = (c, at) => {
      const age = (at - c.t) * 1000, go = a => { if (!a) return; live.add(a); if (age >= a.effect.getComputedTiming().endTime) return a.finish(); if (age > 30) a.currentTime = age; if (!playing) a.pause(); };
      if (c.id == null) { all.forEach((s, i) => { if (i < c.scene) s.forEach(e => { if (!e.hidden && !e.gone) { e.gone = 1; const a = B.move(e, 'lift'); go(a); if (age > T.swap) e.hidden = true; else a.finished.then(() => { if (e.gone) e.hidden = true; }, () => {}); } }); }); return; }
      const e = find(c); e.hidden = false; go(B.move(e, c.act));
    };
    const live = new Set();
    const frame = now => {
      if (!playing) return; const dt = Math.min(.1, (now - prev) / 1000); prev = now; const n = mine() ? A.currentTime : t + dt; if (n < t - .25) reset(n); t = n; step(dt); if (playing) raf = requestAnimationFrame(frame);
    };
    const step = dt => {
      while (k < cues.length && cues[k].t <= t) { const c = cues[k++]; if (!posed.has(c)) run(c, t); }
      let w = -1; for (let i = 0; i < show.words.length && show.words[i].s <= t; i++) w = i;
      if (w !== wordNow) {
        wordNow = w; const l = caps.findIndex(([a, b]) => w >= a && w <= b);
        if (l !== lineNow) { lineNow = l; dir = -dir; cap.toggleAttribute('data-quiet', l < 0); if (l >= 0) { const [a, b] = caps[l]; cap.replaceChildren(...show.words.slice(a, b + 1).flatMap(x => { const s = document.createElement('b'); s.textContent = x.w; return [s, ' ']; })); } }
        if (l >= 0) cap.querySelectorAll('b').forEach((s, i) => s.classList.toggle('now', i === w - caps[l][0]));
      }
      const cw = show.words[w], loud = cw && t < cw.e + .05 ? (o.level ? o.level(t) : .55 + .45 * Math.sin((t - cw.s) * 17)) : 0;
      nod += (loud - nod) * Math.min(1, dt * (loud > nod ? 18 : 7));
      if (!still.matches) { let sc = 0; for (const c of cues) if (c.id == null && c.t <= t) sc = c.scene; const on = all[sc] || [], sp = on.find(e => e.a.voice) || on[0]; if (sp && sp !== el.sp) { if (el.sp) el.sp.nod.style.rotate = ''; el.sp = sp; } if (sp) sp.nod.style.rotate = (nod * dir * 3.2).toFixed(2) + 'deg'; }
      if (!ended && (mine() ? A.ended : t >= show.end)) { ended = true; pause(); o.onEnd && o.onEnd(); }
    };
    const play = () => { if (playing) return; if (ended) api.seek(0); take(); playing = true; sign.hidden = true; prev = performance.now(); live.forEach(a => a.playState === 'paused' && a.play()); raf = requestAnimationFrame(frame); if (A) A.play().catch(e => { if (e.name === 'NotAllowedError') { pause(); o.onBlocked && o.onBlocked(); } }); };
    const pause = () => { playing = false; if (mine()) A.pause(); cancelAnimationFrame(raf); live.forEach(a => a.playState === 'running' && a.pause()); };
    const reset = x => { live.forEach(a => a.cancel()); live.clear(); all.flat().forEach(e => { e.hidden = true; e.gone = 0; }); t = x; k = 0; ended = false; lineNow = wordNow = -2; posed.clear(); };
    /* o.posed: whoever opens the first scene is already standing there, so a reel you swipe to is never an empty stage */
    const posed = new Set(), pose = () => { const c0 = cues[0]; cues.forEach(c => { const e = c.id != null && c.scene === c0.scene && all[c.scene].find(e => e.a.id === c.id); if (e && !e.a.on && !posed.has(c) && c.act === (e.a.enter || 'press')) { posed.add(c); run(c, 1e6); } }); };
    const api = {
      play, pause, el, cues, get t() { return t; }, get playing() { return playing; }, get ended() { return ended; },
      seek(x) { pause(); if (mine()) A.currentTime = x; reset(x); if (!x && o.posed) pose(); step(.016); }, set posed(v) { o.posed = v; }
    };
    /* the first scene's pictures come first; play once they are in, or after 4 seconds */
    api.ready = Promise.race([Promise.all(all[0].flatMap(e => [...e.querySelectorAll('img')]).map(m => m.decode().catch(() => 0))), new Promise(ok => setTimeout(ok, 4000))]).then(() => set.querySelectorAll('img[data-src]').forEach(m => { m.src = m.dataset.src; m.removeAttribute('data-src'); }));
    el.onclick = () => { if (playing) { pause(); sign.hidden = false; } else play(); };
    el.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); el.onclick(); } };
    api.seek(0); return api;
  };
  /* One still scene: posters, tiles, reading page art */
  B.poster = (el, actors, lamp) => { el.classList.add('b-stage'); el.dataset.lamp = lamp || 'haldi'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<div class="cloth"></div><div class="floor"></div>'; const out = actors.map(a => { const e = B.actor(a); el.append(e); return e; }); return out; };

  /* ---------- kite: the page folded on four creases ---------- */
  B.kite = (folded) => {
    const e = $(`<div class="b-kite" aria-hidden="true"${folded ? ' data-folded' : ''}><i class="base"></i>${[1, 2, 3, 4].map(i => `<div class="c c${i}"><i></i><i></i></div>`).join('')}
      <svg class="bones" viewBox="0 0 240 240"><path d="M120 0L0 120H120z" fill="var(--yellow)"/><path d="M120 0L240 120H120z" fill="var(--rani)"/><path d="M240 120L120 240V120z" fill="var(--yellow-shade)"/><path d="M0 120L120 240V120z" fill="var(--rani-shade)"/><path d="M120 236l-26 40h52z" fill="var(--rani)"/><g fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"><path d="M120 2V238"/><path d="M2 120Q120 22 238 120"/></g></svg></div>`);
    const ax = ['-1,1,0', '1,1,0', '-1,1,0', '1,1,0'];
    const sign = [1, 1, -1, -1];
    e.fold = (back) => {
      if (back) e.removeAttribute('data-folded');
      const D = still.matches ? 1 : 340, g = still.matches ? 0 : 110, a = [];
      e.querySelectorAll('.c').forEach((c, i) => a.push(c.animate([{ transform: `rotate3d(${ax[i]},0deg)` }, { transform: `rotate3d(${ax[i]},${sign[i] * 180}deg)` }], { duration: D, delay: back ? (3 - i) * g + 120 : i * g, easing: E.swing, fill: 'both', direction: back ? 'reverse' : 'normal' })));
      const b = e.querySelector('.bones'); a.push(b.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: still.matches ? 1 : 200, delay: back ? 0 : 3 * g + D, easing: E.flick, fill: 'both', direction: back ? 'reverse' : 'normal' }));
      return Promise.all(a.map(x => x.finished)).then(() => { e.toggleAttribute('data-folded', !back); a.forEach(x => x.cancel()); });
    };
    return e;
  };

  /* ---------- flight: the string answers the voice, the height keeps the time ----------
     feed(level 0-1) every frame or let demo() stand in. progress counts speech only. */
  B.flight = (box, o = {}) => {
    const kite = o.kite || B.kite(true), svg = $('<svg class="b-string" aria-hidden="true"><path/></svg>'), path = svg.firstChild;
    box.append(svg); if (!kite.isConnected) box.append(kite);
    let W, H, by, sc = o.scale || .8, top = 0, on = false, raf = 0, prev = 0, quiet = 0, said = o.said || 0, v = 0, sag = 1, tug = 0, was = 0, x = 0, y = 0, rot = 0, c = 0, phase = 0;
    const size = () => { W = box.clientWidth; H = box.clientHeight; const b = box.querySelector('.b-voice'); by = b ? b.offsetTop + 4 : H * .82; const h = box.querySelector('.sub') || box.querySelector('h1'); top = h ? h.offsetTop + h.offsetHeight : 0; sc = o.scale || Math.max(.5, Math.min(.8, (by - top) / 440)); };
    const lo = () => by - 120 * sc - 58, hi = () => Math.min(lo(), top + 120 * sc + 20);
    const max = o.max || 45;
    const draw = () => {
      const p = still.matches ? Math.floor(said / max * 5) / 5 : said / max;
      const calm = still.matches ? 0 : Math.sin(phase * 2) * 5 * sag;
      x = W / 2 + (still.matches ? 0 : Math.sin(phase * .9) * 9); y = lo() + (hi() - lo()) * p + calm - tug * 10; rot = (still.matches ? 0 : v * 9 + Math.sin(phase * .9) * 2.5) + 6;
      kite.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(2)})`;
      const r = rot * Math.PI / 180, s = 120 * sc, ax = x - Math.sin(r) * s, ay = y + Math.cos(r) * s, dx = W / 2 - ax, dy = by - ay, bow = 6 + sag * 46;
      path.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)}C${(ax + dx * .2 - bow).toFixed(1)} ${(ay + dy * .36).toFixed(1)} ${(ax + dx * .8 + bow * .8).toFixed(1)} ${(ay + dy * .66).toFixed(1)} ${W / 2} ${by}`);
      path.style.strokeWidth = said > max - 8 * max / 45 && on ? 4.5 : 2.5;
    };
    const tick = now => {
      raf = requestAnimationFrame(tick); const gone = Math.min(.25, (now - prev) / 1000), dt = Math.min(.05, (now - prev) / 1000); prev = now; phase += dt; const l = on ? (o.level ? o.level(now) : 0) : 0, talk = o.talk ? on && o.talk() : l > .06;
      if (talk) { if (quiet > .35) tug = 1; quiet = 0; said = Math.min(max, said + gone); } else quiet += dt;
      v += (l - v) * Math.min(1, dt * (l > v ? 20 : 6)); sag += ((talk ? .06 + (1 - v) * .16 : 1) - sag) * Math.min(1, dt * (talk ? 16 : 5)); tug += (0 - tug) * Math.min(1, dt * 7);
      if (kite.style.visibility !== 'hidden') draw(); if (on !== was) was = on; if (o.onTick) o.onTick({ said, quiet, talk, x, y, by }); if (on && said >= max && o.onFull) { on = false; o.onFull(); }
    };
    size(); draw(); const ro = new ResizeObserver(() => { size(); draw(); }); ro.observe(box);
    prev = performance.now(); raf = requestAnimationFrame(tick);
    return { kite, svg, start() { on = true; quiet = 0; }, stop() { on = false; }, destroy() { cancelAnimationFrame(raf); ro.disconnect(); svg.remove(); }, get said() { return said; }, reset(to = 0) { said = to; on = true; draw(); }, at: () => ({ x, y, rot, by, sc }) };
  };
  /* Stand-in for a microphone: talks and pauses on a script of seconds */
  B.fakeVoice = (plan) => { let t0 = null; const total = plan.reduce((a, b) => a + Math.abs(b), 0); return now => { if (t0 == null) t0 = now; let t = (now - t0) / 1000 % total; for (const p of plan) { if (t < Math.abs(p)) return p < 0 ? 0 : .35 + .3 * Math.abs(Math.sin(t * 6.1)) + .3 * Math.abs(Math.sin(t * 2.3 + 1)); t -= Math.abs(p); } return 0; }; };

  /* ---------- small ones ---------- */
  const heartPath = '<svg viewBox="0 0 32 30" aria-hidden="true"><path d="M16 27L4 15C0 10 2 3 9 3c3.500 0 6 2.500 7 5 1-2.500 3.500-5 7-5 7 0 9 7 5 12z"/></svg>';
  B.heartIcon = heartPath;
  B.heart = (o = {}) => {
    const b = $(`<button class="b-heart" type="button" aria-pressed="false" aria-label="${B.esc(o.label || 'Heart')}">${heartPath}<span hidden></span></button>`), s = b.lastChild;
    const put = on => { b.setAttribute('aria-pressed', on); s.hidden = !(on && o.after); s.textContent = o.after || ''; b.setAttribute('aria-label', (o.label || 'Heart') + (on && o.after ? ', ' + o.after : '')); };
    put(!!o.on);
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true'; put(on);
      if (on && !still.matches) { b.firstChild.animate([{ transform: 'none' }, { transform: 'scale(.72)', offset: .2 }, { transform: 'scale(1.3) rotate(-12deg)', offset: .5 }, { transform: 'rotate(6deg)', offset: .76 }, { transform: 'none' }], { duration: T.enter, easing: E.flick }); if (!s.hidden) s.animate([{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { duration: T.swap, easing: E.flick }); }
      o.onchange && o.onchange(on);
    }; return b;
  };
  B.follow = (words, o = {}) => { const b = $(`<button class="b-follow" type="button" aria-pressed="${!!o.on}">${B.esc(words[o.on ? 1 : 0])}</button>`); b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.textContent = words[on ? 1 : 0]; if (!still.matches) b.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-5deg)', offset: .35 }, { transform: 'rotate(2deg)', offset: .7 }, { transform: 'none' }], { duration: T.enter, easing: E.swing }); o.onchange && o.onchange(on); }; return b; };
  B.flap = (label, o = {}) => { const b = $(`<button class="b-flap" type="button"${o.down ? ' data-fold="down"' : ''}>${B.esc(label)}</button>`); if (o.go) b.onclick = o.go; return b; };
  /* New hearts travel into the button that opens the next page */
  B.heartsHome = (row, n = 3, from) => {
    const f = row.querySelector('.b-flap'), R = row.getBoundingClientRect(), F = f.getBoundingClientRect(); if (still.matches) return Promise.resolve();
    row.style.zIndex = 1; const P = (from || row).getBoundingClientRect(), x0 = P.left - R.left + P.width / 2 - 13, y0 = P.top - R.top + P.height * .3, dy = F.top - R.top + 30 - y0;
    const all = Array.from({ length: n }, (_, i) => { const h = $(`<span class="fly">${heartPath}</span>`), dx = R.width / 2 - 13 - x0, s = (i % 2 ? 1 : -1) * 12; h.style.cssText = `left:${x0}px;top:${y0}px`; row.append(h); return h.animate([{ transform: 'scale(0)', easing: E.flick }, { transform: `translate(${s}px,-14px) scale(1.25) rotate(${s / 2}deg)`, offset: .4, easing: E.leave }, { transform: `translate(${dx}px,${dy}px) scale(.8)` }], { duration: 560, delay: i * 280, fill: 'both' }).finished.then(() => h.remove()); });
    return Promise.all(all).then(() => f.animate([{ transform: 'none' }, { transform: 'scaleY(1.16)', offset: .4 }, { transform: 'none' }], { duration: T.enter, easing: E.flick }).finished);
  };
  /* Family: each answer swings in large, then takes its place on one string */
  B.family = (el, answers, o = {}) => {
    el.classList.add('b-stage'); el.dataset.lamp = o.lamp || 'haldi'; el.innerHTML = '<div class="cloth"></div><div class="floor"></div><div class="b-fam"><svg class="line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" style="stroke-width:3" d="M-2 12Q50 34 102 12"/></svg></div><p class="b-cap" data-quiet></p>';
    const fam = el.querySelector('.b-fam'), cap = el.querySelector('.b-cap'), pegs = []; let stop = false;
    const at = (i, n) => { const x = n === 1 ? 50 : 18 + 64 * i / (n - 1); const u = (x + 2) / 104; return [x, 12 * (1 - u) ** 2 + 68 * u * (1 - u) + 12 * u * u]; };
    const place = (p, i, n) => { const [x, y] = at(i, n), low = n > 3 && i % 2; fam.toggleAttribute('data-many', n > 3); p.toggleAttribute('data-low', !!low); p.style.left = x + '%'; p.style.top = y + (low ? 30 : 0) + '%'; };
    let voice = null; const speak = a => new Promise(r => { if (!a.audio) return setTimeout(r, o.say || 1500); voice = a.audio; voice.onended = voice.onpause = voice.onerror = r; voice.play().catch(r); });
    const add = async (a, i, quick) => {
      const p = $(`<div class="b-peg"><div class="p">${a.img ? `<img alt="${B.esc(a.line || a.name)}" src="${B.pic(a.img)}">` : `<span class="w">${B.esc(a.word)}</span>`}<b></b></div></div>`); p.querySelector('b').textContent = a.name;
      const old = pegs.map(q => q.getBoundingClientRect()); pegs.push(p); pegs.forEach((q, j) => place(q, j, pegs.length));
      if (!still.matches) pegs.slice(0, -1).forEach((q, j) => { const r = q.getBoundingClientRect(); q.animate([{ transform: `translate(${old[j].left - r.left}px,${old[j].top - r.top}px)` }, { transform: 'none' }], { duration: T.enter, easing: E.flick }); });
      fam.append(p); const R = el.getBoundingClientRect(), P = p.getBoundingClientRect(), dx = R.left + R.width / 2 - P.left - P.width / 2, z = Math.max(1.1, Math.min(2, R.height * .6 / P.height)).toFixed(2), dy = R.top + R.height * .13 - P.top, big = `translate(${dx}px,${dy}px) scale(${z})`;
      if (quick || a.quick) return;
      cap.textContent = a.line; cap.removeAttribute('data-quiet');
      if (still.matches) return speak(a);
      await p.animate([{ transform: `translate(${dx + R.width * 1.1}px,${dy}px) scale(${z}) rotate(9deg)`, easing: E.flick }, { transform: `${big} rotate(-6deg)`, offset: .55, easing: E.swing }, { transform: `${big} rotate(2deg)`, offset: .8, easing: E.swing }, { transform: big }], { duration: T.settle, fill: 'both' }).finished;
      const sway = p.animate([{ transform: big }, { transform: `${big} rotate(3deg)`, offset: .25 }, { transform: `${big} rotate(-2deg)`, offset: .5 }, { transform: `${big} rotate(2deg)`, offset: .7 }, { transform: big }], { duration: 1500, iterations: Infinity, easing: E.swing }); await speak(a); sway.cancel();
      await p.animate([{ transform: big, easing: E.swing }, { transform: 'rotate(-7deg)', offset: .7, easing: E.swing }, { transform: 'rotate(3deg)', offset: .86, easing: E.swing }, { transform: 'none' }], { duration: 700, fill: 'both' }).finished;
      p.getAnimations().forEach(x => x.cancel());
    };
    const run = (async () => { for (let i = 0; i < answers.length && !stop; i++) await add(answers[i], i); if (stop) return; cap.toggleAttribute('data-quiet', !o.end); if (o.end) cap.textContent = o.end; if (!still.matches) pegs.forEach((p, i) => p.animate([{ transform: 'none' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(2deg)' }, { transform: 'none' }], { duration: 1600, delay: i * 90, easing: E.swing })); o.onEnd && !stop && o.onEnd(); })();
    return { done: run, stop() { stop = true; if (voice) voice.pause(); }, add };
  };
  /* ---------- reels: one telling fills the screen, a swipe brings the next ----------
     fill(i, el) builds reel i inside el and returns { play, pause, reset, playing }. Only the reel on screen and its two
     neighbours exist, so 200 tellings cost the same as three. The scrolling is the browser's own. */
  B.reels = (el, count, o = {}) => {
    el.classList.add('b-reels'); el.setAttribute('role', 'feed'); if (o.label) el.setAttribute('aria-label', o.label);
    const slots = Array.from({ length: count }, (_, i) => $(`<article class="b-reel" aria-posinset="${i + 1}" aria-setsize="${count}"></article>`)), kit = []; el.replaceChildren(...slots);
    let at = -1, want = -1, idle = 0, dead = false, touched = false;
    const H = () => el.clientHeight || 1, clamp = i => Math.max(0, Math.min(count - 1, i));
    const make = i => { if (i >= 0 && i < count && !kit[i]) kit[i] = o.fill(i, slots[i], at < 0) || {}; return kit[i]; };
    const call = (i, f) => { const k = kit[i]; if (k && k[f]) k[f](); };
    const show = i => { if (i === at) return; const was = at; call(was, 'pause'); make(i); slots[i].inert = false; at = i; call(i, 'play'); if (o.onAt) o.onAt(i, was); };
    /* once it has settled: make the next one ready, rewind the last one, drop the rest */
    const land = () => {
      clearTimeout(idle); if (dead) return; want = -1; const had = el.contains(document.activeElement); make(at + 1); make(at - 1);
      slots.forEach((s, i) => { s.inert = i !== at; if (i === at || !kit[i]) return; if (Math.abs(i - at) > 1) { call(i, 'pause'); s.replaceChildren(); kit[i] = null; } else call(i, 'reset'); });
      if (had && !slots[at].contains(document.activeElement)) { const f = slots[at].querySelector('[role=button],h1'); if (f) { if (f.tabIndex < 0) f.tabIndex = -1; f.focus({ preventScroll: true }); } }
    };
    /* The puppets are on rods, and your swipe shakes them: they lag behind the cloth, swing past it, and stand still. */
    let x = 0, v = 0, y = 0, raf = 0, prev = 0;
    const swing = now => {
      const dt = Math.min(.032, Math.max(.004, (now - prev) / 1000)); prev = now; const s = el.scrollTop, speed = (s - y) / dt / H(); y = s;
      v += ((Math.max(-1, Math.min(1, speed * .4)) - x) * 190 - v * 10) * dt; x += v * dt; const rest = !speed && Math.abs(x) < .01 && Math.abs(v) < .08; if (rest) x = v = 0;
      for (let i = at - 1; i <= at + 1; i++) if (slots[i]) slots[i].querySelectorAll('.b-actor:not([hidden])').forEach((a, j) => { a.style.translate = rest ? '' : `0 ${(x * 12).toFixed(1)}px`; a.style.rotate = rest ? '' : (x * (j % 2 ? -7 : 7)).toFixed(2) + 'deg'; });
      raf = rest || dead ? 0 : requestAnimationFrame(swing);
    };
    const shake = push => { if (still.matches) return; v += push || 0; if (!raf) { prev = performance.now() - 16; raf = requestAnimationFrame(swing); } };
    el.addEventListener('scroll', () => { if (nudge) nudge.forEach(a => a.cancel()); touched = true; show(clamp(Math.round(el.scrollTop / H()))); shake(); clearTimeout(idle); idle = setTimeout(land, 160); }, { passive: true });
    const go = d => { const to = clamp((want < 0 ? at : want) + d); touched = true; if (to === (want < 0 ? at : want)) return false; want = to; slots[to].inert = false; if (still.matches) { el.scrollTo({ top: to * H(), behavior: 'instant' }); slots[to].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 }); } else el.scrollTo({ top: to * H(), behavior: 'smooth' }); return true; };
    /* A short flick is a swipe too. If the browser is taking the reel back anyway, go on in the flick's direction. */
    let f0 = null; el.addEventListener('touchstart', e => { want = -1; f0 = e.touches.length === 1 ? { y: e.touches[0].clientY, t: e.timeStamp, at } : null; }, { passive: true });
    el.addEventListener('touchend', e => {
      if (!f0) return; const { t: t0, at: from } = f0, d = f0.y - e.changedTouches[0].clientY, s = el.scrollTop; f0 = null; if (Math.abs(d) < 30 || Math.abs(d) / (e.timeStamp - t0) < .2) return;
      setTimeout(() => { const now = el.scrollTop; if (!dead && !f0 && at === from && ((now - s) * d <= 0 || (at * H() - now) * d > 1)) go(Math.sign(d)); }, 50);
    }, { passive: true });
    /* wheel and trackpad: one push, one reel, however long the trackpad keeps rolling */
    let hold = 0, big = 0, tick = 0;
    el.addEventListener('wheel', e => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); const d = Math.abs(e.deltaY) * (e.deltaMode ? 30 : 1), now = performance.now(), fresh = now - tick > 150 || d > big * 1.5 + 3; tick = now; big = d; if (now < hold || !fresh || d < 4) return; hold = now + 520; go(Math.sign(e.deltaY)); }, { passive: false });
    /* a mouse can drag like a thumb */
    let y0 = null, drag = 0; el.addEventListener('pointerdown', e => { y0 = e.pointerType === 'mouse' ? e.clientY : null; touched = true; }); el.addEventListener('pointerup', e => { const d = y0 == null ? 0 : y0 - e.clientY; y0 = null; if (Math.abs(d) > 40) { drag = performance.now(); go(Math.sign(d)); } });
    el.addEventListener('click', e => { if (performance.now() - drag < 300) { e.stopPropagation(); e.preventDefault(); } }, true); el.addEventListener('dragstart', e => e.preventDefault());
    const keys = e => { const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key]; if (!d || e.altKey || e.metaKey || e.ctrlKey || !(el.contains(e.target) || e.target === document.body)) return; e.preventDefault(); go(d); }; addEventListener('keydown', keys);
    let woke = false; const hide = () => { if (document.hidden) { woke = kit[at] && kit[at].playing; call(at, 'pause'); } else if (woke) call(at, 'play'); }; document.addEventListener('visibilitychange', hide);
    const ro = new ResizeObserver(() => { if (at >= 0 && want < 0) el.scrollTo({ top: at * H(), behavior: 'instant' }); }); ro.observe(el);
    /* For someone who hasn't swiped yet: the next reel looks in from below. */
    let nudge = null; const peek = o.nudge && count > 1 && !still.matches ? setTimeout(() => { if (touched || dead) return; const k = [{ transform: 'none', easing: E.flick }, { transform: 'translateY(-84px)', offset: .38, easing: E.swing }, { transform: 'translateY(-76px)', offset: .62, easing: E.leave }, { transform: 'translateY(6px)', offset: .88, easing: E.swing }, { transform: 'none' }]; nudge = slots.slice(at, at + 2).map(s => s.animate(k, { duration: 1300 })); shake(9); }, o.nudge) : 0;
    const first = clamp(o.at || 0); show(first); el.scrollTo({ top: first * H(), behavior: 'instant' }); y = el.scrollTop; idle = setTimeout(land, 60);
    return { go, get at() { return at; }, reel: i => kit[i == null ? at : i], destroy() { dead = true; clearTimeout(idle); clearTimeout(peek); cancelAnimationFrame(raf); removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', hide); ro.disconnect(); kit.forEach((k, i) => call(i, 'pause')); } };
  };
  /* Play only while on screen. Every loop in a list or a long page goes through this. */
  B.whenSeen = (el, on, off) => { const io = new IntersectionObserver(e => e[e.length - 1].isIntersecting ? on() : off && off(), { threshold: .35 }); io.observe(el); return io; };

  /* Wordmark */
  const b = 'M10 10A6 6 0 0 1 22 10V21.03A22 22 0 1 1 36 60H16A6 6 0 0 1 10 54Z', o = 'M22 16A22 22 0 1 1 22 60A22 22 0 1 1 22 16ZM22 29A9 9 0 1 0 22 47A9 9 0 1 0 22 29Z';
  const mouth = h => { const y = (34.5 + h * 1.333).toFixed(1); return `M26.5 34.5Q26.5 32 29 32H47Q49.5 32 49.5 34.5C49.5 ${y} 26.5 ${y} 26.5 34.5Z`; };
  B.mark = (o2 = {}) => {
    const s = $(`<svg class="b-mark" xmlns="http://www.w3.org/2000/svg" viewBox="-2 2 218 60" fill="currentColor" role="img" aria-label="Bolbo"><path class="m" fill-rule="evenodd" transform="translate(-10)"/><path fill-rule="evenodd" transform="translate(52)" d="${o}"/><path d="M100 10A6 6 0 0 1 112 10V54A6 6 0 0 1 100 54Z"/><path class="m" fill-rule="evenodd" transform="translate(108)"/><path fill-rule="evenodd" transform="translate(170)" d="${o}"/></svg>`);
    const m = s.querySelectorAll('.m'), set = (i, h) => m[i].setAttribute('d', b + mouth(h)); set(0, 12); set(1, 12);
    s.say = () => { if (still.matches) return; const t0 = performance.now(); const f = n => { const t = (n - t0) / 1000, p = i => { const u = (t - i * .34) / .34; return u > 0 && u < 1 ? 3 + 15 * Math.sin(u * Math.PI) : 12 - (t < i * .34 + .34 && t > i * .34 - .1 ? 6 : 0); }; if (t > .8) { set(0, 12); set(1, 12); return; } set(0, p(0)); set(1, p(1)); requestAnimationFrame(f); }; requestAnimationFrame(f); };
    return s;
  };
})();
