// Taşma denetimi: ekran × genişlik × yazı boyutu × yazı tipi × veri × rol
// kullanım: node aud_run.js BASE [dosya] --w 320,360,390 --fz n,b,x --font def,wide --data sample,gercek,asiri --role m,p --screens gid,gir,krt,hub,set --tag ilk
const { chromium, KEY, mkDb, phone, openStore } = require('./xg_lib.js'); const fs = require('fs'); const path = require('path');
const argv = process.argv.slice(2); const BASE = argv[0]; const FILE = argv[1] && !argv[1].startsWith('--') ? argv[1] : 'index_2.html';
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const WS = opt('w', '390').split(',').map(Number), FZ = opt('fz', 'n').split(','), FONT = opt('font', 'def').split(','), DATA = opt('data', 'gercek').split(','), ROLE = opt('role', 'm').split(','), SCR = opt('screens', 'gid,gir,krt,hub,set').split(',');
const FXS = opt('fx', '1').split(',').map(Number);
const TAG = opt('tag', 'run'); const HGT = +(opt('h', '844')); const SHOTS = opt('shots', '1') === '1'; const THEME = opt('theme', 'gece');
const OUT = (process.env.TASMA_CIKTI || path.join(__dirname, 'cikti')) + '/' + TAG; fs.mkdirSync(OUT + '/img', { recursive: true });
const LINT = fs.readFileSync(path.join(__dirname, 'aud_lint.js'), 'utf8');
const FZV = { k: ['k', null], n: ['n', null], b: ['b', null], x: ['b', 1.3] };   // x: büyük yazı + ek 1.3 çarpan
const NAMES = ['Muhammed Yusuf Abdülkadiroğlu', 'Fatma Zehra Nur Özdemir', 'Şeyma Nur Çakıroğlu Yıldırım', 'Ahmet Bahadır Küçükçalışkan', 'İlayda Ece Karakaya', 'Elif Su', 'Abdurrahmanoğlukaradeniz Ali', 'Bu Ö', 'Gülsüm Nehir Çelebioğlu Aksoy', 'Mehmet Emin Eyüpoğlu'];

// sayfa içinde çalışır: örnek modelden en kötü durum modeli üretir
function stressSrc() {
  return `(function(level){
    const V = JSON.parse(JSON.stringify(window.__T.V));
    const fi = (n) => Math.round(n).toLocaleString('tr-TR');
    const fT = (n) => '₺' + fi(n);
    const isTL = (k) => /tutar|ciro|vas|aksesuar|spTutmaz|spTutar|kasa.?k/i.test(k) && !/adet/i.test(k);
    const F = level === 'asiri' ? 40 : 3;
    const PS = level === 'asiri' ? [96, 1250, 12500, 4286, 143, 99999] : [96, 143, 571, 1250, 4286, 100];
    let pi = 0;
    const metric = (k, o, mult) => {
      if (!o || typeof o !== 'object' || o.h === undefined) return;
      o.h = o.h * mult; o.g = o.g * mult; o.t = o.t * mult;
      const p = PS[(pi++) % PS.length]; o.p = p; o.pn = p; if (o.pr !== undefined) o.pr = p / 100;
      const tl = isTL(k) || (o.hT && String(o.hT).indexOf('₺') === 0);
      const f = tl ? fT : fi;
      o.hT = f(o.h); o.gT = f(o.g); o.tT = f(o.t); o.pT = '%' + fi(p); o.x = tl ? (o.pT) : (o.tT + ' / ' + o.pT);
    };
    const person = (x, mult) => {
      Object.keys(x.m || {}).forEach(k => metric(k, x.m[k], mult));
      Object.keys(x.d || {}).forEach(k => { if (/T$/.test(k)) return; if (typeof x.d[k] === 'number') { x.d[k] = x.d[k] * mult; x.d[k + 'T'] = isTL(k) ? fT(x.d[k]) : fi(x.d[k]); } });
      Object.keys(x.dg || {}).forEach(k => { const g = x.dg[k]; if (!g) return; const tl = g.u === 'tl'; const f = tl ? fT : fi; g.d = g.d * mult; g.k = g.k * mult; g.dT = f(g.d); g.kT = f(g.k); });
    };
    const names = ${JSON.stringify(NAMES)};
    const base = V.kisiler.slice();
    while (V.kisiler.length < 9) { const c = JSON.parse(JSON.stringify(base[V.kisiler.length % base.length])); V.kisiler.push(c); }
    const gk = V.giris.gereken; const gb = gk.kisi.length;
    while (gk.kisi.length < V.kisiler.length) gk.kisi.push(JSON.parse(JSON.stringify(gk.kisi[gk.kisi.length % gb])));
    gk.kisi.forEach(o => Object.keys(o).forEach(k => { o[k] = o[k] * F; }));
    Object.keys(gk.sube).forEach(k => { gk.sube[k] = gk.sube[k] * F * (level === 'asiri' ? 9 : 5); });
    V.kisiler.forEach((x, i) => { x.ad = names[i % names.length].toLocaleUpperCase('tr-TR'); person(x, F); x.r = i + 1; });
    person(V.sube, F * (level === 'asiri' ? 9 : 5));
    V.meta.stamp = Date.now() + 5000; V.meta.src = 'ortak';
    return V;
  })`;
}

async function openPage(b, db, c) {
  const P = await phone(b, BASE, db, { dsf: 2, fontScale: c.fx });
  await P.addInitScript((pref) => { try { localStorage.setItem('gk_pref', JSON.stringify(Object.assign({ tema: 'gece', mfx: false, soz: false, kut: false, ozg: false, hrk: 'az' }, pref))); } catch (e) {} }, { yz: FZV[c.fz][0], tema: THEME });
  await P.setViewportSize({ width: c.w, height: HGT });
  if (c.data !== 'sample') {
    // ortak kayıt: sayfa açılmadan önce hazır olsun
    const v = await (async () => { const Q = await phone(b, BASE, mkDb(), { dsf: 1 }); await openStore(Q, BASE, FILE); const j = await Q.evaluate(`(${stressSrc()})('${c.data}')`); await Q.context().close(); return j; })();
    db.setAt(['g', KEY, 'v'], { t: v.meta.stamp, j: JSON.stringify(v) });
  }
  const extra = '&onizle=' + c.role;
  await openStore(P, BASE, FILE, extra); await P.waitForTimeout(900);
  // yazı tipi / ek ölçek
  await P.evaluate(([font, x]) => {
    const st = document.createElement('style'); st.id = 'aud-style';
    let css = ''; if (font === 'wide') css += ':root{--font:"DejaVu Sans",Verdana,sans-serif !important}'; if (font === 'roboto') css += ':root{--font:Roboto,sans-serif !important}';
    if (x) css += 'html{--fz:' + x + ' !important;--fzt:' + (1 + (x - 1) * 0.4).toFixed(2) + ' !important}';
    st.textContent = css; document.head.appendChild(st);
  }, [c.font, FZV[c.fz][1]]);
  if (c.data !== 'sample') { await P.evaluate(() => __T.pollSnap()); await P.waitForTimeout(1800); }
  await P.addScriptTag({ content: LINT });
  return P;
}

const clickText = (P, re, scope) => P.evaluate(([src, scope]) => { const r = new RegExp(src); const root = scope ? document.querySelector(scope) : document; if (!root) return false; const b = Array.from(root.querySelectorAll('button,[role=tab],a,.tab')).find(x => x.offsetParent !== null && r.test((x.innerText || '').trim().replace(/\s+/g, ' '))); if (b) { b.click(); return (b.innerText || '').trim(); } return false; }, [re.source, scope || '']);
const lint = (P, root) => P.evaluate((root) => window.__lint(root), root || '');

const SCREENS = {
  async gid(P, run) {
    await P.evaluate(() => { try { __T.setTab('gid'); } catch (e) {} }); await P.waitForTimeout(900);
    await clickText(P, /^Kartlar$/); await P.waitForTimeout(500);
    await run('gid.kapali');
    await clickText(P, /Tümünü aç/); await P.waitForTimeout(900);
    await run('gid.acik');
    for (const [nm, re] of [['gid.tablo', /^Tablo$/], ['gid.mma', /^MMA$/], ['gid.excel', /^Excel$/]]) {
      const ok = await clickText(P, re, '#segrow, #gseg, .seg'); if (!ok) continue; await P.waitForTimeout(800); await run(nm);
    }
    await clickText(P, /^Kartlar$/);
  },
  async gir(P, run) {
    await P.evaluate(() => { try { __T.setTab('gir'); } catch (e) {} }); await P.waitForTimeout(900);
    await clickText(P, /^Giriş$/, '#esegrow, .seg'); await P.waitForTimeout(400);
    await run('gir.giris');
    await P.evaluate(() => { const b = document.querySelector('#listE .ec.me .pbtn'); const body = document.querySelector('#listE .ec.me .ebody'); if (b && body && body.hidden) b.click(); }); await P.waitForTimeout(300);
    await run('gir.acik');
    if (await clickText(P, /^Tablo$/, '#esegrow, .seg')) { await P.waitForTimeout(700); await run('gir.tablo'); }
  },
  async krt(P, run) { await P.evaluate(() => { try { __T.setTab('krt'); } catch (e) {} }); await P.waitForTimeout(1000); await run('krt'); },
  async hub(P, run) {
    const hubOpen = () => P.evaluate(() => { const h = document.getElementById('hub'); return !!h && !h.hidden; });
    const back = async () => { await P.evaluate(() => { const b = document.querySelector('#hub [data-hb=back]'); if (b) b.click(); }); await P.waitForTimeout(450); };
    await P.evaluate(() => { document.getElementById('btnHub').click(); }); await P.waitForTimeout(1200); await run('hub', '#hub');
    const tiles = await P.evaluate(() => Array.from(document.querySelectorAll('#hub .hb-tile')).map(t => ((t.querySelector('.hb-tx b') || t).textContent || '').trim().replace(/\s+/g, ' ')));
    for (let i = 0; i < tiles.length; i++) {
      await P.evaluate((i) => { const t = document.querySelectorAll('#hub .hb-tile')[i]; if (t) t.click(); }, i); await P.waitForTimeout(1000);
      await run('hub.' + tiles[i].replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]+/g, '_').slice(0, 16), '#hub');
      await back();
      if (!(await hubOpen())) { await P.evaluate(() => { document.getElementById('btnHub').click(); }); await P.waitForTimeout(900); }
    }
    for (let k = 0; k < 4 && (await hubOpen()); k++) await back();
  },
  async set(P, run) {
    await P.evaluate(() => { const b = document.getElementById('btnSet') || document.querySelector('[aria-label*=yarlar]'); if (b) b.click(); }); await P.waitForTimeout(1100);
    const sel = (await P.evaluate(() => { const c = document.querySelector('#sheetw:not([hidden]) #sheet'); return c ? '#sheet' : ''; })) || '#sheet';
    await run('set', sel);
    const n = await P.evaluate(() => document.querySelectorAll('#sheet .acch').length);
    for (let i = 0; i < Math.min(n, 12); i++) {
      await P.evaluate((i) => { const b = document.querySelectorAll('#sheet .acch')[i]; if (b) { b.click(); b.scrollIntoView({ block: 'nearest' }); } }, i); await P.waitForTimeout(450);
      await run('set.acc' + i, sel);
      await P.evaluate((i) => { const b = document.querySelectorAll('#sheet .acch')[i]; if (b && b.parentElement.classList.contains('open')) b.click(); }, i); await P.waitForTimeout(250);
    }
    await P.keyboard.press('Escape'); await P.waitForTimeout(300);
    await P.evaluate(() => { const x = document.querySelector('#sheet .shx'); if (x) x.click(); }); await P.waitForTimeout(300);
  },
};

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const all = []; const seen = new Map(); let shotN = 0;
  const combos = []; for (const w of WS) for (const fz of FZ) for (const font of FONT) for (const data of DATA) for (const role of ROLE) for (const fx of FXS) combos.push({ w, fz, font, data, role, fx });
  for (const c of combos) {
    const label = `w${c.w}-fz${c.fz}-${c.font}-${c.data}-${c.role}` + (c.fx !== 1 ? `-fx${Math.round(c.fx * 100)}` : '');
    const db = mkDb(); let P;
    try { P = await openPage(b, db, c); } catch (e) { console.log('AÇILAMADI', label, String(e).slice(0, 160)); continue; }
    const run = async (name, root) => {
      const r = await lint(P, root); if (r.err) { console.log('  ! ' + label + ' ' + name + ': ' + r.err); return; }
      if (opt('debug', '0') === '1') { console.log('  · ' + name + ' metin parçası=' + r.n + ' bulgu=' + r.issues.length); await P.screenshot({ path: OUT + '/dbg_' + label + '_' + name + '.png', fullPage: true }).catch(() => {}); }
      for (const it of r.issues) {
        const key = it.type + '|' + it.sig + '|' + (it.sig2 || it.txtSig || '');
        const rec = { label, screen: name, ...it };
        all.push(rec);
        if (!seen.has(key)) { seen.set(key, { n: 0, first: rec, labels: new Set(), screens: new Set() }); }
        const s = seen.get(key); s.n++; s.labels.add(label); s.screens.add(name);
        if (SHOTS && s.n === 1 && it.type !== 'tiny' && shotN < 400) {
          shotN++; const id = String(shotN).padStart(3, '0'); s.img = id;
          try {
            await P.evaluate(([rects, id]) => { const wrap = document.createElement('div'); wrap.id = 'aud-ov'; wrap.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none'; (rects || []).forEach(r => { if (!r) return; const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:' + (r[0] + scrollX - 1) + 'px;top:' + (r[1] + scrollY - 1) + 'px;width:' + (r[2] + 2) + 'px;height:' + (r[3] + 2) + 'px;outline:1.5px solid #ff2d55;background:rgba(255,45,85,.12)'; wrap.appendChild(d); }); document.body.appendChild(wrap); }, [[it.rect, it.rect2 || null], id]);
            const rr = it.rect; const x0 = Math.max(0, Math.min(rr[0], (it.rect2 || rr)[0], it.box ? it.box[0] : rr[0]) - 14), y0 = Math.max(0, Math.min(rr[1], (it.rect2 || rr)[1], it.box ? it.box[1] : rr[1]) - 14);
            const x1 = Math.min(c.w, Math.max(rr[0] + rr[2], (it.rect2 ? it.rect2[0] + it.rect2[2] : 0), it.box ? it.box[0] + it.box[2] : 0) + 14), y1 = Math.max(rr[1] + rr[3], (it.rect2 ? it.rect2[1] + it.rect2[3] : 0), it.box ? it.box[1] + it.box[3] : 0) + 14;
            const layer = !!root;
            const clip = { x: x0, y: y0, width: Math.max(40, x1 - x0), height: Math.min(300, Math.max(30, y1 - y0)) };
            if (layer) await P.screenshot({ path: OUT + '/img/' + id + '.png', clip }).catch(() => {});
            else await P.screenshot({ path: OUT + '/img/' + id + '.png', fullPage: true, clip }).catch(() => {});
          } catch (e) { }
          await P.evaluate(() => { const o = document.getElementById('aud-ov'); if (o) o.remove(); window.scrollTo(0, 0); });
        }
      }
    };
    for (const sname of SCR) { try { await SCREENS[sname](P, run); } catch (e) { console.log('  ! ' + label + ' ' + sname + ' hata: ' + String(e).slice(0, 140)); } }
    if (P.__errs.length) console.log('  sayfa hatası ' + label + ': ' + JSON.stringify(P.__errs).slice(0, 200));
    console.log('bitti ' + label + ' · toplam bulgu ' + all.length);
    await P.context().close();
  }
  await b.close();
  const rows = Array.from(seen.entries()).map(([k, s]) => ({ key: k, n: s.n, sc: s.labels.size, screens: Array.from(s.screens).join(','), img: s.img || '', type: s.first.type, sig: s.first.sig, txt: s.first.txt, sig2: s.first.sig2 || s.first.txtSig || '', txt2: s.first.txt2 || '', by: s.first.by, label: s.first.label }));
  rows.sort((a, b) => ({ overlap: 0, 'icon-overlap': 0, spill: 1, clip: 1, tokenbreak: 2, offscreen: 2, 'page-hscroll': 2, ellipsis: 3, tiny: 4 }[a.type] - { overlap: 0, 'icon-overlap': 0, spill: 1, clip: 1, tokenbreak: 2, offscreen: 2, 'page-hscroll': 2, ellipsis: 3, tiny: 4 }[b.type]) || b.sc - a.sc || b.n - a.n);
  fs.writeFileSync(OUT + '/rows.json', JSON.stringify(rows, null, 1)); fs.writeFileSync(OUT + '/all.json', JSON.stringify(all));
  const byType = {}; rows.forEach(r => byType[r.type] = (byType[r.type] || 0) + 1);
  console.log('\nBENZERSİZ SORUN TÜRLERİ:', JSON.stringify(byType), '· ham bulgu', all.length);
  rows.filter(r => r.type !== 'tiny').slice(0, 60).forEach(r => console.log(`${r.img || '---'} ${r.type.padEnd(12)} x${String(r.n).padEnd(4)} sc${String(r.sc).padEnd(3)} ${r.sig} «${r.txt}»` + (r.sig2 ? ` ↔ ${r.sig2} «${r.txt2}»` : '') + ` by=${r.by} [${r.screens}]`));
})().catch(e => { console.error('HARNESS FAIL', e); process.exit(2); });
