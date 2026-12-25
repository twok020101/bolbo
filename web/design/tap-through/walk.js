/* The whole loop in one phone: open, read, tell, ask, your video, watch, next page, you, family.
   Listening, hearts and other tellers are stand-ins. Everything on screen is the real design. */
window.BolboWalk = (app, opt = {}) => {
  const B = Bolbo, D = BolboDemo, E = B.ease;
  let lang = opt.lang || 'hi', part = 1, live = [], gen = 0, moved = false;
  let own = 'icon-comic', word = 'comics', told = false, posted = false, invited = false, joined = null;
  const U = () => D.ui[lang], wait = ms => new Promise(r => setTimeout(r, ms)), note = k => opt.note && opt.note(k);
  app.classList.add('b-app'); app.lang = lang;
  const setLang = l => { lang = l; app.lang = l; };

  /* Every screen change goes through scr(): it stops what was running. alive() tells a waiting step if its screen is still there. */
  const alive = () => { const g = gen; return () => g === gen; };
  const scr = (cls = '') => {
    gen++; live.forEach(f => f()); live = []; const s = B.el(`<section class="w-scr ${cls}"></section>`); app.replaceChildren(s);
    if (moved) setTimeout(() => { const h = s.querySelector('h1,.b-stage[role=button],.b-page .by'); if (h && !s.contains(document.activeElement)) { if (h.tabIndex < 0) h.tabIndex = -1; h.focus({ preventScroll: true }); } });
    moved = true; return s;
  };
  const btn = (label, f, c = 'b-btn') => { const b = B.el(`<button type="button" class="${c}">${B.esc(label)}</button>`); b.onclick = f; return b; };
  const top = on => { const t = B.el(`<nav class="b-top">${['read', 'watch', 'me'].map(k => `<button type="button" data-k="${k}"${k === on ? ' aria-current="page"' : ''}>${U()[k]}</button>`).join('')}</nav>`); t.onclick = e => { const k = e.target.dataset.k; if (k && k !== on) k === 'read' ? S.read(part) : k === 'watch' ? S.watch() : told ? S.me() : S.none(); }; return t; };
  const closer = (f, label = '') => { const t = B.el(`<div class="b-top"><span class="w-from">${B.esc(label)}</span><button type="button" class="x">${U().close}</button></div>`); t.lastChild.onclick = f; return t; };
  /* One curved flight, sampled, so the speed never jumps. a and b are {x, y, r, s}. */
  const flight = (a, b, sway, lift, e = u => u * u * (3 - 2 * u)) => Array.from({ length: 19 }, (_, i) => { const u = i / 18, k = e(u), w = Math.sin(u * Math.PI * 2) * (1 - u * .4), n = (p, q) => p + (q - p) * k; return { transform: `translate(${n(a.x, b.x) - sway * w}px,${n(a.y, b.y) - lift * Math.sin(u * Math.PI)}px) rotate(${n(a.r, b.r) - sway * .4 * w}deg) scale(${n(a.s, b.s)})` }; });
  const pop = (e, from = 'translateY(16px)') => B.still() || e.animate([{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: B.time.swap, easing: E.flick });

  const S = {
    open() {
      const s = scr('w-open'), here = alive(), st = B.el('<div></div>'), u = U(); note('open');
      const foot = B.el(`<div class="foot"><h1><span lang="hi">${u.hello[0]}</span><br><span lang="en">${u.hello[1]}</span></h1><div class="b-pair"></div><small><span lang="hi">${u.demo[0]}</span><br><span lang="en">${u.demo[1]}</span></small></div>`), mark = B.mark(); s.append(st, foot, mark);
      const [elder, boy] = B.poster(st, [{ id: 'e', img: 'brother-scold', x: 14, y: 18, h: 64 }, { id: 'b', img: 'boy-down', x: 62, y: 18, h: 48 }]);
      let gone = false; const pick = l => () => { if (gone) return; gone = true; setLang(l); mark.say(); [elder, boy].forEach(e => B.move(e, 'lift', { delay: B.still() ? 0 : 420 })); setTimeout(() => here() && S.read(1), B.still() ? 150 : 700); };
      const h = btn('हिन्दी', pick('hi')), e = btn('English', pick('en')); h.lang = 'hi'; e.lang = 'en'; foot.querySelector('.b-pair').append(h, e);
      (async () => { const on = () => here() && !gone; elder.hidden = true; B.move(boy, 'right'); await wait(520); if (!on()) return; elder.hidden = false; B.move(elder, 'left'); await wait(1300); while (on()) { B.move(elder, 'wag'); await wait(460); if (!on()) return; B.move(boy, 'droop'); if (B.still()) return; await wait(2300); if (!on()) return; B.move(elder, 'lean'); await wait(1500); } })();
    },

    read(n = 1, from) {
      part = n; invited = false; const s = scr(); note(n === 1 ? 'read' : 'next'); s.append(top('read'));
      const bar = B.el(`<div class="w-bar"><span class="t"><span class="b-parts" aria-hidden="true">${[1, 2, 3].map(i => `<i${i === n ? ' class="on"' : ''}></i>`).join('')}</span><span>${U().part} ${n}</span></span></div>`), sw = btn(U().other, null, 'b-text'), box = B.el('<div class="w-scroll"></div>'); sw.lang = lang === 'hi' ? 'en' : 'hi'; bar.append(sw);
      const put = () => {
        const p = D.page(lang, n), f = B.flap(U().tellIt, { go: () => S.fold(s) }), w = B.el('<div class="sheetflap"></div>'); w.append(f);
        if (n === 2) p.append(btn(U().hear, () => S.watch('meera2'), 'b-text w-hear'));
        if (n === 3) p.append(B.el(`<a class="b-text w-hear" href="https://hi.wikisource.org/wiki/%E0%A4%AC%E0%A4%A1%E0%A4%BC%E0%A5%87_%E0%A4%AD%E0%A4%BE%E0%A4%88_%E0%A4%B8%E0%A4%BE%E0%A4%B9%E0%A4%AC" target="_blank" rel="noopener">${U().full}</a>`));
        const io = B.whenSeen(f, () => { f.classList.add('arrive'); io.disconnect(); }); live.push(() => io.disconnect()); box.replaceChildren(p, w);
      };
      /* the language changes under your finger: the same paragraph stays at the same height */
      sw.onclick = () => { const ps = [...box.querySelectorAll('p')], y = box.getBoundingClientRect().top, i = Math.max(0, ps.findIndex(p => p.getBoundingClientRect().bottom > y + 8)), was = ps[i].getBoundingClientRect().top; setLang(lang === 'hi' ? 'en' : 'hi'); put(); sw.textContent = U().other; sw.lang = lang === 'hi' ? 'en' : 'hi'; s.querySelector('.b-top').replaceWith(top('read')); bar.querySelector('.t').lastChild.textContent = `${U().part} ${n}`; if (box.scrollTop || i) box.scrollTop += box.querySelectorAll('p')[i].getBoundingClientRect().top - was; };
      s.append(bar, box); put(); if (from === 'kite' && !B.still()) unfold(s);
    },

    /* The sheet loses its words, shrinks to a square and folds into the kite. */
    async fold(s) {
      if (s.dataset.busy) return; s.dataset.busy = 1; note('fold'); if (B.still()) return S.tell();
      let here = alive(); const box = s.querySelector('.w-scroll'), view = box.getBoundingClientRect(), Y = view.top - app.getBoundingClientRect().top, W = app.clientWidth, H = app.clientHeight, h = H - Y;
      [...box.querySelectorAll('h1,p,.b-flap,.w-hear')].filter(p => { const r = p.getBoundingClientRect(); return r.bottom > view.top && r.top < view.bottom; }).forEach((p, i) => p.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-18px)' }], { duration: 260, delay: Math.min(i, 5) * 45, easing: E.leave, fill: 'forwards' }));
      await wait(470); if (!here()) return; const tell = S.tell(true); here = alive();
      const k = B.kite(false), sheet = B.el('<div class="w-sheet"></div>'), cx = W / 2, cy = H * .5, q = 240; sheet.style.cssText = `width:${W}px;height:${h}px`; app.append(sheet); live.push(() => { sheet.remove(); k.remove(); });
      await sheet.animate([{ transform: `translate(0,${Y}px)` }, { transform: `translate(${cx - q / 2}px,${cy - q / 2}px) scale(${q / W},${q / h})` }], { duration: 300, easing: E.swing, fill: 'both' }).finished; if (!here()) return;
      k.style.transform = `translate(${cx}px,${cy}px)`; app.append(k); sheet.remove(); await k.fold(); if (!here()) return; const p = tell.f.at();
      await k.animate(flight({ x: cx, y: cy, r: 0, s: 1 }, { x: p.x, y: p.y, r: p.rot, s: p.sc }, 38, 54), { duration: 900, fill: 'forwards' }).finished; if (!here()) return; const now = tell.f.at();
      k.remove(); tell.show(); tell.f.kite.animate([{ translate: `${p.x - now.x}px ${p.y - now.y}px` }, { translate: '0px 0px' }], { duration: 240, easing: E.swing });
    },

    tell(hidden) {
      const s = scr('b-tell'), here = alive(); if (!hidden) note('tell');
      s.append(closer(() => S.read(part)), B.el(`<h1>${U().prompt}</h1>`), B.el(`<p class="sub">${U().start[part - 1]}</p>`));
      const h1 = s.querySelector('h1'), sub = s.querySelector('.sub'), v = btn(U().talk, null, 'b-voice'), say = B.el(`<p class="b-foot">${U().safe}</p>`); s.append(v, say);
      const f = B.flight(s, { max: 14, level: B.fakeVoice([5, -5.4, 4, -.6, 5]), onTick: tick, onFull: finish }); live.push(() => f.destroy()); if (hidden) f.kite.style.visibility = f.svg.style.visibility = 'hidden';
      let on = false, over = false, hint = null, t0 = 0;
      function tick(x) {
        if (!on) return; const near = String(x.said > 11); if (sub.dataset.n !== near) { sub.dataset.n = near; sub.textContent = near === 'true' ? U().near : U().easy; }
        if (x.quiet > 4 && !hint) {
          note('hint'); hint = B.el(`<div class="b-hint" aria-hidden="true"><img alt="" src="${B.pic(part === 1 ? 'football' : 'icon-kite')}"></div>`); s.append(hint); const at = `translate(${Math.min(app.clientWidth / 2 + 112, app.clientWidth - 60)}px,${f.at().by - 50}px)`; hint.style.transform = at;
          hint.animate(B.still() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: at + ' scale(.3) rotate(-20deg)', opacity: 0, easing: E.flick }, { transform: at + ' scale(1.08) rotate(6deg)', opacity: 1, offset: .55, easing: E.swing }, { transform: at, opacity: 1 }], { duration: B.time.enter });
        }
        if (hint && !hint.gone && x.talk) { hint.gone = 1; note('talk'); hint.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.then(() => hint.remove(), () => {}); }
      }
      function finish() {
        if (over) return; over = true; note('done'); if (hint) hint.remove(); if (B.still()) return S.ask();
        const p = f.at(), k = f.kite, cut = f.svg.cloneNode(true); f.destroy(); s.append(cut); cut.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(70px)', opacity: 0 }], { duration: B.time.swap, easing: E.leave, fill: 'forwards' });
        k.animate(flight({ x: p.x, y: p.y, r: p.rot, s: p.sc }, { x: app.clientWidth + 120, y: p.y - 40, r: 50, s: p.sc * .8 }, 40, -22, u => u * u), { duration: 760, fill: 'forwards' }).finished.then(() => here() && S.ask(), () => {});
      }
      /* a second tap in the first second is a shaky hand, not "Done" */
      v.onclick = () => { if (!on) { on = true; t0 = performance.now(); v.textContent = U().done; h1.textContent = U().listening; say.style.visibility = 'hidden'; note('talk'); f.start(); } else if (performance.now() - t0 > 1000) finish(); };
      return { f, show() { f.kite.style.visibility = f.svg.style.visibility = ''; note('tell'); f.svg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: B.still() ? 1 : B.time.swap }); } };
    },

    ask() {
      const s = scr('b-ask'), here = alive(), q = U().ask[invited ? 0 : part - 1]; note('ask'); s.append(closer(() => invited ? S.invite() : S.read(part)), B.el(`<h1>${q}</h1>`)); if (invited) s.append(B.el(`<p class="sub">${U().only}</p>`));
      const box = B.el('<div class="b-asker" aria-hidden="true"></div>'), elder = B.actor({ id: 'e', img: 'brother-scold', x: 0, y: 20, h: 106 }), v = btn(U().talk, null, 'b-voice'), foot = B.el('<div class="b-foot"></div>'); box.append(elder);
      foot.append(btn(U().type, typed, 'b-text')); if (!invited) foot.append(btn(U().skip, () => { own = null; word = ''; S.mine(); }, 'b-text')); s.append(box, v, foot);
      B.move(elder, 'left'); const id = setTimeout(() => B.move(elder, 'wag'), 1000); live.push(() => clearTimeout(id)); let busy = false;
      v.onclick = async () => { if (busy) return; busy = true; v.textContent = U().listening; v.style.fontSize = '18px'; const lv = B.fakeVoice([1.7]), f = t => { if (!here() || !busy) return; v.style.scale = B.still() ? 1 : (1 + lv(t) * .14).toFixed(3); requestAnimationFrame(f); }; requestAnimationFrame(f); await wait(1700); if (here() && busy) { busy = false; answer(invited ? (lang === 'hi' ? 'क्रिकेट' : 'cricket') : part === 1 ? (lang === 'hi' ? 'कॉमिक्स' : 'comics') : (lang === 'hi' ? 'पतंग' : 'a kite')); } };
      function typed() { busy = false; v.style.visibility = 'hidden'; const f = B.el(`<form class="b-field"><input id="own" type="text" maxlength="40" autocomplete="off" aria-label="${B.esc(q)}" placeholder="${U().ph}"><button class="b-btn">${U().ok}</button></form>`); f.onsubmit = e => { e.preventDefault(); const t = f.firstChild.value.trim(); if (t) { f.remove(); answer(t); } }; foot.replaceChildren(); s.insertBefore(f, box); f.firstChild.focus(); }
      async function answer(w) {
        note('draw'); v.style.visibility = 'hidden'; const pic = D.match(w);
        const card = B.el(`<div class="b-card"${w.length > 12 ? ' data-long' : ''}></div>`), loop = B.el('<svg class="loop" viewBox="0 0 200 200" aria-hidden="true"><path pathLength="1" d="M100 6C168 2 198 40 195 98C192 164 150 196 94 194C34 192 4 156 6 96C8 40 46 6 108 9"/></svg>'); card.textContent = w; box.append(card, loop); box.removeAttribute('aria-hidden'); foot.innerHTML = `<p style="font-size:17px" role="status">${U().drawing}</p>`;
        if (!B.still()) card.animate([{ transform: 'scale(1.5) rotate(-6deg)', opacity: 0, easing: E.flick }, { transform: 'scale(.96) rotate(2deg)', opacity: 1, offset: .6, easing: E.swing }, { transform: 'none' }], { duration: B.time.enter }); B.move(elder, 'lean');
        await wait(3400); if (!here()) return; loop.remove(); foot.replaceChildren(); note('drawn');
        /* the same card turns over: word on one side, picture on the other */
        if (pic) { if (!B.still()) await card.animate([{ transform: 'none' }, { transform: 'scale(.02,1.06)' }], { duration: 170, easing: E.leave }).finished; card.replaceChildren(B.el(`<img alt="${B.esc(w)}" src="${B.pic(pic)}">`)); if (!B.still()) card.animate([{ transform: 'scale(.02,1.06)', easing: E.flick }, { transform: 'scale(1.06,.97)', offset: .5, easing: E.swing }, { transform: 'none' }], { duration: B.time.enter }); }
        await wait(260); if (!here()) return; B.move(elder, 'wag'); await wait(1300); if (!here()) return;
        if (invited) { joined = { img: pic, word: w }; S.joined(); } else { own = pic; word = w; S.mine(card); }
      }
    },

    /* Your video. It plays by itself; the choice sits under it from the start. */
    mine(card) {
      const s = scr(), here = alive(), show = D.show('you' + part, lang, own, word), st = B.el('<div class="w-mine"></div>'); told = true; posted = false; note('video'); s.append(st);
      const x = closer(() => S.me()); x.classList.add('w-over'); const head = B.el(`<div class="w-head"><h1>${U().who}</h1></div>`), pair = B.el('<div class="b-pair"></div>'), foot = B.el('<div class="w-ready"></div>'); head.append(btn(U().again, () => S.tell(), 'b-text')); pair.append(btn(U().all, () => post('me')), btn(U().fam, () => post('family'))); foot.append(head, pair); s.append(x, foot);
      const v = B.stage(st, show, { lamp: show.lamp, label: U().video }), post = to => { v.pause(); posted = to === 'me'; mineReel = posted ? { id: 'you' + part, by: 'you', own, word } : null; note('post'); S[to](true); }; live.push(() => v.pause());
      if (!B.still()) { st.animate([{ transform: 'scale(.59)', opacity: 0, easing: E.swing }, { transform: 'scale(1.02)', opacity: 1, offset: .7, easing: E.swing }, { transform: 'none' }], { duration: B.time.settle }); if (card) { const b = B.el('<div class="b-asker w-leave"></div>'); b.append(card); s.append(b); B.move(card, 'lift').finished.then(() => b.remove(), () => {}); } }
      const id = setTimeout(() => v.ready.then(() => here() && v.play()), B.still() ? 0 : 300); live.push(() => clearTimeout(id));
    },

    /* Reels: one telling fills the screen, a swipe brings the next. Most-liked first; someone you follow comes before that. */
    watch(id) {
      const s = scr('w-feed'), here = alive(), list = feed(id), box = B.el('<div></div>'), T = D.text[lang]; let from = list.findIndex(x => x.id === (id || seen)); if (!id && followed[list[0].by] && !heard[list[0].id]) from = 0; invited = false; s.append(top('watch'), box);
      const R = B.reels(box, list.length + 1, { at: Math.max(0, from), label: U().feed, nudge: swiped ? 0 : 2600, fill: (i, el, first) => i < list.length ? reel(list[i], el, first) : turn(el),
        onAt(i, was) { const x = list[i]; if (x) { seen = x.id; heard[x.id] = 1; if (S.at) S.at(x.id); } if (was >= 0) swiped = true; note(!x ? 'turn' : x.by === 'you' ? 'own' : was < 0 ? 'watch' : 'swipe'); } });
      live.push(() => R.destroy()); S.end = () => R.reel().end();

      function reel(x, el, first) {
        const n = +x.id.at(-1), own = x.by === 'you', name = own ? U().you : D.who[x.by][lang], show = own ? D.show(x.id, lang, x.own, x.word) : D.show(x.id, lang), to = n < 3 ? n + 1 : 1; el.setAttribute('aria-label', `${name}, ${T.title}, ${U().part} ${n}`);
        const w = B.el('<div class="b-watch"><div class="vid"><div></div></div><div class="floorpage"></div></div>'), vid = w.firstChild, pg = w.lastChild; el.append(w);
        const by = B.el(`<div class="b-byline"><div class="who"><b>${B.esc(name)}</b>${T.title}, ${U().part} ${n}</div></div>`); vid.append(by);
        if (!own) { by.append(B.follow(U().follow, { on: followed[x.by], onchange: on => { followed[x.by] = on; note(on ? 'follow' : 'watch'); } })); vid.append(B.heart({ label: U().heart, after: U().count(x.likes), on: hearted[x.id], onchange: on => hearted[x.id] = on })); }
        const f = B.flap(n < 3 ? U().next : U().startOver, { down: true }), peek = B.el(`<p class="peek" lang="${lang}">${n === 1 ? T.last : T['p' + n].at(-1)}</p>`), more = btn(U().nextVideo, () => R.go(1), 'b-text w-more'); pg.append(f, peek, more);
        const v = B.stage(vid.firstChild, show, { lamp: show.lamp, label: `${name}, ${T.title}, ${U().part} ${n}`, posed: !first, onEnd: end });
        /* the page under the video comes up with its words already on it */
        f.onclick = () => { v.pause(); note('next'); if (B.still()) return S.read(to); const lift = getComputedStyle(pg).transform, p = D.page(lang, to); p.style.minHeight = '100%'; pg.replaceChildren(p, f); f.style.position = 'absolute'; f.style.top = 0; f.onclick = null; f.animate([{ transform: 'none' }, { transform: 'scaleY(0)' }], { duration: B.time.swap, easing: E.swing, fill: 'forwards' }); pg.animate([{ transform: lift }, { transform: `translateY(${-(box.clientHeight - 140)}px)` }], { duration: B.time.settle, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' }).finished.then(() => here() && S.read(to), () => {}); };
        function end() {
          if (w.dataset.end) return; w.dataset.end = 1; note('end'); const h = vid.clientHeight, up = Math.min(more.offsetTop + more.offsetHeight + 6 - 80, h * .32), k = (h - up) / h; pg.style.transform = `translateY(${-up}px)`; vid.style.transform = `scale(${k})`;
          if (!B.still()) { pg.animate([{ transform: 'none' }, { transform: `translateY(${-up}px)` }], { duration: 480, easing: E.flick }); vid.animate([{ transform: 'none' }, { transform: `scale(${k})` }], { duration: 480, easing: E.flick }); setTimeout(() => f.animate([{ transform: 'none' }, { transform: 'scaleY(1.22)', offset: .35 }, { transform: 'scaleY(.95)', offset: .7 }, { transform: 'none' }], { duration: B.time.settle, easing: E.swing }), 560); }
        }
        const down = () => { delete w.dataset.end; pg.style.transform = vid.style.transform = ''; };
        vid.firstChild.addEventListener('click', () => v.t < .5 && down());
        let on = false;
        return { play() { on = true; v.ready.then(() => on && here() && v.play()); }, pause() { on = false; v.pause(); }, reset() { down(); v.posed = true; v.seek(0); }, get playing() { return v.playing; }, end() { v.seek(show.end - .6); v.play(); } };
      }

      /* The feed runs out on purpose. The big brother turns to you, and the button opens the book. */
      function turn(el) {
        const n = told ? part < 3 ? part + 1 : 1 : 1, t = B.el(`<div class="b-turn"><h1>${told ? U().all1 : U().turn}</h1><p>${U().order}</p><div class="b-asker" aria-hidden="true"></div></div>`), elder = B.actor({ id: 'e', img: 'brother-scold', x: 0, y: 20, h: 106 }); t.lastChild.append(elder); t.append(B.flap(told && part === 3 ? U().startOver : U().readPart(n), { go: () => S.read(n) })); el.append(t);
        let id = 0; return { play() { id = setTimeout(() => here() && B.move(elder, 'wag'), 500); }, pause() { clearTimeout(id); } };
      }
    },

    none() { const s = scr(), row = B.el(`<div class="b-row"><p>${U().none}</p></div>`); row.append(B.flap(U().readPart(part), { go: () => S.read(part) })); s.append(top('me'), B.el(`<h1 class="w-h">${U().mine}</h1>`), row); },

    /* Your page. The posted video shrinks into its place; the hearts it earns travel into the button that opens the next part. */
    me(fresh) {
      const s = scr(), n = part, box = B.el('<div class="w-scroll"></div>'), out = posted || !told; note('me'); s.append(top('me'), box);
      const row = B.el(`<div class="b-row"><p aria-live="polite">${out ? U().told(n) : U().unposted(n)}</p></div>`), g = B.el('<div class="w-grid"></div>'); row.append(n < 3 ? B.flap(U().readPart(n + 1), { go: () => S.read(n + 1, 'kite') }) : B.flap(U().others, { go: () => S.watch() })); box.append(B.el(`<h1 class="w-h">${U().mine}</h1>`), row, g);
      const t = B.el(`<button type="button" class="b-tile"><div></div><span class="lbl">${D.text[lang].title}, ${U().part} ${n}</span></button>`); B.poster(t.firstChild, [{ id: 'a', img: 'brother-scold', x: 6, y: 22, h: 58 }, n === 2 ? { id: 'b', img: 'boy', x: 60, y: 22, h: 44 } : { id: 'b', img: 'boy-down', x: 60, y: 22, h: 44 }]); t.onclick = () => S.mine();
      const f = B.el(`<button type="button" class="b-tile"><div></div><span class="lbl">${U().famT}</span></button>`); B.poster(f.firstChild, [{ id: 'a', img: 'icon-cricket', x: 10, top: 10, h: 34, hang: 1 }, { id: 'b', img: 'icon-comic', x: 44, top: 14, h: 32, hang: 1 }], 'parrot'); f.onclick = () => S.family(); g.append(t, f);
      if (fresh && !B.still()) { const R = app.getBoundingClientRect(), Q = t.getBoundingClientRect(), O = '0 0'; t.style.zIndex = 3; box.style.overflow = 'visible'; t.animate([{ transform: `translate(${R.left - Q.left}px,${R.top - Q.top}px) scale(${R.width / Q.width})`, transformOrigin: O, easing: E.swing }, { transform: 'scale(.94) rotate(-2deg)', transformOrigin: O, offset: .75, easing: E.swing }, { transform: 'none', transformOrigin: O }], { duration: B.time.show }).finished.then(() => { box.style.overflow = ''; t.style.zIndex = ''; }, () => {}); }
      if (out) { const here = alive(), id = setTimeout(() => { note('hearts'); B.heartsHome(row, 3, t).then(() => { if (here()) row.firstChild.textContent = U().liked(n); }); }, fresh ? 2400 : 1000); live.push(() => clearTimeout(id)); }
    },

    /* The family string: one card for each person, in the order they answered. */
    family(fresh) { const F = D.family[lang], mine = card(U().you, own, word); string(scr(), 'family', top(''), U().famT, U().famS, told ? (fresh ? [mine] : [{ ...F[0], quick: 1 }, { ...F[1], quick: 1 }, mine]) : F, U().send, () => S.invite(true)); },
    /* What a relative sees when they open the link: who asks, who will hear, then the microphone. */
    invite(sent) { string(scr(), 'invite', closer(() => S.family(), U().papa), U().from, U().only, [card(U().asha, told ? own : 'icon-comic', told ? word : lang === 'hi' ? 'कॉमिक्स' : 'comics')], U().join, () => S.ask()); invited = true; },
    joined() { invited = false; string(scr(), 'joined', top(''), U().famT, U().famS, [{ ...card(U().asha, told ? own : 'icon-comic', word), quick: 1 }, { ...D.family[lang][1], quick: 1 }, card(U().you, joined && joined.img, joined ? joined.word : '…')], U().send, () => S.invite(true)); }
  };
  /* The order is worked out when you open Watch and stays put while you are in it, so nothing jumps under your thumb. */
  const followed = {}, hearted = {}, heard = {}; let seen = null, swiped = false, mineReel = null;
  const feed = id => {
    const by = x => ({ ...x, by: x.by || x.id.slice(0, -1) }), L = D.feed.map(by), next = D.later.map(by).filter(x => followed[x.by] || x.id === id || x.id === seen);
    return [...next, ...L, ...(mineReel ? [mineReel] : [])];
  };
  const card = (name, img, w) => ({ name, img, word: w || '…', line: `${name}: ${w || '…'}` });
  function string(s, k, bar, title, sub, answers, label, next) {
    note(k); const st = B.el('<div class="w-string"></div>'), f = B.flap(label, { go: next }), b = B.el('<div class="w-flap"></div>'); b.append(f);
    s.append(bar, B.el(`<div class="w-fam"><h1>${B.esc(title)}</h1><p>${B.esc(sub)}</p></div>`), st, b); const r = B.family(st, answers, { lamp: 'parrot', end: U().ask[0] }); live.push(() => r.stop());
  }
  /* Phir kya hua, from your own page: the kite comes down and opens into the next part. */
  async function unfold(s) {
    const here = alive(), k = B.kite(true), sheet = B.el('<div class="w-sheet"></div>'), W = app.clientWidth, H = app.clientHeight, box = s.querySelector('.w-scroll'), Y = box.getBoundingClientRect().top - app.getBoundingClientRect().top, cy = H * .5, h = H - Y; note('unfold'); box.style.visibility = 'hidden'; app.append(k); live.push(() => { k.remove(); sheet.remove(); });
    await k.animate(flight({ x: W * .8, y: -140, r: 24, s: .6 }, { x: W / 2, y: cy, r: 0, s: 1 }, 46, 0, u => 1 - (1 - u) ** 2), { duration: 900, fill: 'both' }).finished; if (!here()) return;
    await k.fold(true); if (!here()) return; sheet.style.cssText = `width:${W}px;height:${h}px`; app.append(sheet); k.remove();
    await sheet.animate([{ transform: `translate(${W / 2 - 120}px,${cy - 120}px) scale(${240 / W},${240 / h})` }, { transform: `translate(0,${Y}px)` }], { duration: 300, easing: E.swing, fill: 'both' }).finished; if (!here()) return;
    box.style.visibility = ''; [...box.firstChild.children].forEach(e => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: B.time.swap })); sheet.remove();
  }

  /* The phone's back button goes back one screen, never out of the app. */
  if (opt.history) {
    let back = false; const keep = { read: a => a.slice(0, 1), watch: a => a.slice(0, 1) };
    S.at = id => { try { if (history.state) history.replaceState({ ...history.state, a: [id] }, ''); } catch (e) { /* the same */ } };
    ['open', 'read', 'tell', 'ask', 'mine', 'watch', 'none', 'me', 'family', 'invite', 'joined'].forEach(k => { const f = S[k]; S[k] = (...a) => { if (!back) try { history[history.state && history.state.k ? 'pushState' : 'replaceState']({ k, a: keep[k] ? keep[k](a) : [], invited }, ''); } catch (e) { /* a sandboxed page may refuse */ } return f(...a); }; });
    addEventListener('popstate', e => { const h = e.state; if (!h || !S[h.k]) return; back = true; invited = h.invited; S[h.k](...h.a); back = false; });
  }
  S[opt.start || 'open'](); return { S, go: k => (S[k] || S.read)(), setLang };
};
