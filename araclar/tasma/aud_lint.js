// Taşma / üst üste binme denetleyicisi (sayfa içinde çalışır). window.__lint(rootSelector) → sorun listesi
(function () {
  const STATE_CLS = /^(good|bad|mid|warn|ok|on|open|me|ro|stg|r\d|x\d|cu|fxm|fxmw|has|done|hot|dim|lock|sel|act|cur|first|last|show|hide|anim|tmp|new|old|big|sm|nb|zero|neg|pos|up|dn|hi|lo|k\d|g\d|n\d|i\d)$/;
  const num = (s) => parseFloat(s) || 0;
  const alpha = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return 0; const p = m[1].split(',').map(s => s.trim()); return p.length > 3 ? parseFloat(p[3]) : 1; };

  window.__lint = function (rootSel) {
    const root = rootSel ? document.querySelector(rootSel) : document.body;
    if (!root) return { err: 'kök yok: ' + rootSel };
    const vw = document.documentElement.clientWidth;
    const issues = [];
    const csCache = new WeakMap();
    const CS = (e) => { let c = csCache.get(e); if (!c) { c = getComputedStyle(e); csCache.set(e, c); } return c; };
    const visCache = new WeakMap();
    const vis = (e) => {
      if (!e || e === document.documentElement) return true;
      if (visCache.has(e)) return visCache.get(e);
      let v = true;
      if (e.hidden) v = false;
      else {
        const c = CS(e);
        if (c.display === 'none' || c.visibility === 'hidden' || c.visibility === 'collapse' || +c.opacity === 0) v = false;
        else if (/^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/.test(c.clip) || /inset\((50|100)%\)/.test(c.clipPath || '') || c.fontSize === '0px') v = false;
        else if (c.position === 'absolute' && c.overflowX !== 'visible' && num(c.width) <= 1.5 && num(c.height) <= 1.5) v = false;
        else v = vis(e.parentElement);
      }
      visCache.set(e, v); return v;
    };
    const fixedCache = new WeakMap();
    const layerOf = (e) => {
      if (!e || e === document.documentElement) return 'flow';
      if (fixedCache.has(e)) return fixedCache.get(e);
      const c = CS(e); let l;
      if (c.position === 'fixed') l = 'fixed:' + (e.id || e.className || e.tagName);
      else l = layerOf(e.parentElement);
      fixedCache.set(e, l); return l;
    };
    const sig = (el) => {
      const parts = []; let e = el, k = 0;
      while (e && e.nodeType === 1 && e !== document.body && k < 4) {
        let s = e.tagName.toLowerCase();
        const cls = (e.getAttribute('class') || '').split(/\s+/).filter(c => c && !STATE_CLS.test(c) && !/^\d/.test(c));
        if (e.id && !/^\w*\d{3,}/.test(e.id)) s += '#' + e.id; else if (cls.length) s += '.' + cls.slice(0, 2).join('.');
        parts.unshift(s); e = e.parentElement; k++;
      }
      return parts.join('>');
    };
    const inSvg = (e) => !!e.closest('svg');
    const scroller = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const c = CS(a); if ((c.overflowX === 'auto' || c.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 2) return a; } return null; };
    const isBox = (e) => {
      const c = CS(e);
      if (c.overflowX !== 'visible' || c.overflowY !== 'visible') return true;
      if (alpha(c.backgroundColor) > 0.04 || (c.backgroundImage && c.backgroundImage !== 'none')) return true;
      if (num(c.borderTopWidth) > 0 && c.borderTopStyle !== 'none' && alpha(c.borderTopColor) > 0.05) return true;
      return false;
    };

    // ---- kırpma kutusu: ata zincirindeki overflow != visible kutuların kesişimi (mutlak konumlu öğeler konum bağlamına kadar kırpılmaz)
    const clipBox = (el) => {
      let L = -1e9, T = -1e9, R = 1e9, B = 1e9, skip = false;
      for (let a = el; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
        const c = CS(a);
        if (c.position === 'fixed') break;
        if (skip) { if (c.position !== 'static' || c.transform !== 'none') skip = false; else continue; }
        if (c.overflowX !== 'visible' || c.overflowY !== 'visible') {
          if (a !== el || true) {
            const q = a.getBoundingClientRect();
            const bl = num(c.borderLeftWidth), bt = num(c.borderTopWidth), br = num(c.borderRightWidth), bb = num(c.borderBottomWidth);
            if (c.overflowX !== 'visible') { L = Math.max(L, q.left + bl); R = Math.min(R, q.right - br); }
            if (c.overflowY !== 'visible') { T = Math.max(T, q.top + bt); B = Math.min(B, q.bottom - bb); }
          }
        }
        if (c.position === 'absolute') skip = true;
      }
      return { L, T, R, B };
    };
    const vrect = (q, cb) => {
      const l = Math.max(q.left, cb.L), t = Math.max(q.top, cb.T), r = Math.min(q.right, cb.R), b = Math.min(q.bottom, cb.B);
      if (r - l < 0.6 || b - t < 0.6) return null;
      return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
    };

    // ---- metin parçaları
    const runs = [];
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const n = tw.currentNode; const raw = n.nodeValue; if (!raw || !raw.trim()) continue;
      const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION)$/.test(p.tagName)) continue;
      if (!vis(p)) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const rects = Array.from(r.getClientRects()).filter(q => q.width > 0.6 && q.height > 0.6);
      if (!rects.length) continue;
      const cb = clipBox(p); const vrects = rects.map(q => vrect(q, cb)).filter(Boolean);
      runs.push({ n, p, t: raw.trim().replace(/\s+/g, ' '), rects, vrects, svg: inSvg(p), layer: layerOf(p) });
    }
    const add = (o) => issues.push(Object.assign({ w: vw }, o));
    const R4 = (q) => [Math.round(q.left * 10) / 10, Math.round(q.top * 10) / 10, Math.round(q.width * 10) / 10, Math.round(q.height * 10) / 10];

    const seenOwner = new Set();
    for (const a of runs) {
      if (a.svg) continue;
      const cs = CS(a.p);
      // A) kırpılma / üç nokta / çerçeve taşması
      for (const q of a.rects) {
        let anc = a.p, depth = 0, clipped = null, spilled = null;
        while (anc && anc !== document.body && depth < 6) {
          const ac = CS(anc);
          const ar = anc.getBoundingClientRect();
          if (ar.width > 0 && ar.height > 0) {
            const clipX = ac.overflowX === 'hidden' || ac.overflowX === 'clip', clipY = ac.overflowY === 'hidden' || ac.overflowY === 'clip';   // kaydırılabilir kutu (auto/scroll) taşma sayılmaz
            const ox = Math.max(ar.left - q.left, q.right - ar.right), oy = Math.max(ar.top - q.top, q.bottom - ar.bottom);
            if ((clipX && ox > 2.2) || (clipY && oy > 2.6)) { clipped = { anc, ac, ox, oy, ar }; break; }   // dikeyde ≤2.6px: satır kutusu ile harf mürekkebi farkı   // yatayda ≤2.2px: harf kenar boşluğu, gözle görünmez
            const scX = ac.overflowX === 'auto' || ac.overflowX === 'scroll', scY = ac.overflowY === 'auto' || ac.overflowY === 'scroll';   // kaydırılan kutuda ekran dışına çıkan içerik taşma değildir
            if (!spilled && isBox(anc) && depth > 0 && ((ox > 1.2 && !scX) || (oy > 1.5 && !scY))) spilled = { anc, ox, oy, ar };
          }
          anc = anc.parentElement; depth++;
        }
        if (clipped && a.vrects.length === 0 && !(clipped.ox > 0.8)) { clipped = null; spilled = null; }   // kapalı akordeon vb.: tümüyle dikey kırpılmış = görünmez
        if (clipped) {
          const ell = (CS(a.p).textOverflow === 'ellipsis') || (clipped.ac.textOverflow === 'ellipsis');
          add({ type: ell ? 'ellipsis' : 'clip', sig: sig(a.p), txt: a.t.slice(0, 40), rect: R4(q), box: R4(clipped.ar), by: Math.round(Math.max(clipped.ox, clipped.oy) * 10) / 10 });
          break;
        } else if (spilled) {
          add({ type: 'spill', sig: sig(a.p), txt: a.t.slice(0, 40), rect: R4(q), box: R4(spilled.ar), by: Math.round(Math.max(spilled.ox, spilled.oy) * 10) / 10, boxSig: sig(spilled.anc) });
          break;
        }
      }
      // E) ekran dışı
      if (a.layer === 'flow' && !scroller(a.p) && a.vrects.length) {
        const q = a.vrects[0];
        if (q.right > vw + 1.5 || q.left < -1.5) add({ type: 'offscreen', sig: sig(a.p), txt: a.t.slice(0, 40), rect: R4(q), by: Math.round(Math.max(q.right - vw, -q.left) * 10) / 10 });
      }
      // F) tek kelimenin satır kırması
      if (!/\s/.test(a.t) && a.rects.length > 1) {
        const tops = a.rects.map(q => q.top).sort((x, y) => x - y);
        if (tops[tops.length - 1] - tops[0] > a.rects[0].height * 0.6) add({ type: 'tokenbreak', sig: sig(a.p), txt: a.t.slice(0, 40), rect: R4(a.rects[0]) });
      }
      // S) metin kendi kutusundan taşıyor (kırpma yok: komşuya kadar uzanır)
      {
        let ow = a.p; while (ow && ow !== document.body && /^(inline|contents)$/.test(CS(ow).display)) ow = ow.parentElement;
        if (ow && ow !== document.body && !seenOwner.has(ow)) {
          seenOwner.add(ow);
          const oc = CS(ow);
          if (oc.overflowX === 'visible' && ow.clientWidth > 0 && ow.scrollWidth > ow.clientWidth + 1.5 && !/^(table|table-row|table-cell|inline-table)/.test(oc.display) && !scroller(ow)) {
            add({ type: 'selfspill', sig: sig(ow), txt: (ow.innerText || a.t).trim().replace(/\s+/g, ' ').slice(0, 40), rect: R4(ow.getBoundingClientRect()), by: ow.scrollWidth - ow.clientWidth });
          }
        }
      }
      // G) çok küçük yazı
      const fs = num(cs.fontSize);
      if (fs && fs < 7.6) add({ type: 'tiny', sig: sig(a.p), txt: a.t.slice(0, 30), rect: R4(a.rects[0]), by: Math.round(fs * 10) / 10 });
    }

    // C) metin–metin üst üste binme
    const flat = [];
    runs.forEach((a, i) => { if (a.svg) return; a.vrects.forEach(q => flat.push({ i, q, a })); });
    flat.sort((x, y) => x.q.top - y.q.top);
    for (let x = 0; x < flat.length; x++) {
      const A = flat[x];
      for (let y = x + 1; y < flat.length; y++) {
        const B = flat[y];
        if (B.q.top > A.q.bottom) break;
        if (A.a === B.a || A.a.p === B.a.p) continue;
        if (A.a.layer !== B.a.layer) continue;
        const iw = Math.min(A.q.right, B.q.right) - Math.max(A.q.left, B.q.left);
        const ih = Math.min(A.q.bottom, B.q.bottom) - Math.max(A.q.top, B.q.top);
        const rowOv = Math.min(A.q.bottom, B.q.bottom) - Math.max(A.q.top, B.q.top);
        if (iw <= 1.6 && rowOv > 0.55 * Math.min(A.q.height, B.q.height) && iw > -1.5) {
          const oa = A.a.p, ob = B.a.p;
          let ca = oa, cb = ob; while (ca && /^(inline|contents)$/.test(CS(ca).display)) ca = ca.parentElement; while (cb && /^(inline|contents)$/.test(CS(cb).display)) cb = cb.parentElement;
          if (ca && cb && ca !== cb && ca.parentElement === cb.parentElement && /flex|grid/.test(CS(ca.parentElement).display)) {
            add({ type: 'touch', sig: sig(ca), txt: A.a.t.slice(0, 30), rect: R4(A.q), sig2: sig(cb), txt2: B.a.t.slice(0, 30), rect2: R4(B.q), by: Math.round(-iw * 10) / 10 });
          }
        }
        if (iw > 1.6 && ih > 0.4 * Math.min(A.q.height, B.q.height) && ih > 2.2) {
          add({ type: 'overlap', sig: sig(A.a.p), txt: A.a.t.slice(0, 30), rect: R4(A.q), sig2: sig(B.a.p), txt2: B.a.t.slice(0, 30), rect2: R4(B.q), by: Math.round(Math.min(iw, ih) * 10) / 10 });
        }
      }
    }

    // D) küçük simge – metin üst üste binme (tik, ok, rozet)
    const icons = Array.from(root.querySelectorAll('svg, img')).filter(e => vis(e) && !e.closest('[data-lint-skip]'));
    const smalls = [];
    for (const ic of icons) {
      const r = ic.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.width > 34 || r.height > 34) continue;
      if (ic.closest('.medal, .fxmw, .ring, .bdg, .marq, .fxcr')) continue;
      smalls.push({ ic, r, layer: layerOf(ic) });
    }
    for (const s of smalls) {
      for (const a of runs) {
        if (a.svg || a.layer !== s.layer) continue;
        if (a.p.contains(s.ic) || s.ic.contains(a.p)) continue;
        for (const q of a.vrects) {
          if (q.bottom < s.r.top - 1 || q.top > s.r.bottom + 1) continue;
          const iw = Math.min(q.right, s.r.right) - Math.max(q.left, s.r.left);
          const ih = Math.min(q.bottom, s.r.bottom) - Math.max(q.top, s.r.top);
          if (iw > 1.8 && ih > 2.2) { add({ type: 'icon-overlap', sig: sig(s.ic.parentElement || s.ic), txt: a.t.slice(0, 30), txtSig: sig(a.p), rect: R4(s.r), rect2: R4(q), by: Math.round(Math.min(iw, ih) * 10) / 10 }); break; }
        }
      }
    }

    // sayfa yatay kaydırma
    const sw = document.documentElement.scrollWidth;
    if (sw > vw + 1) add({ type: 'page-hscroll', sig: 'html', txt: 'scrollWidth ' + sw + ' > ' + vw, rect: [0, 0, sw, 0], by: sw - vw });
    return { n: runs.length, issues };
  };
})();
