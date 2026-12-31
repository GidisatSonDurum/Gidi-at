// Ortak test kitaplığı: sahte Firebase (bellekte, durumlu) + telefon açıcı + iç işlevleri dışarı veren sayfa yeniden yazımı
const { chromium } = require('playwright');
const KEY = 'abcdefghij0123456789abcd';
function mkDb() {
  const DB = {}, log = [];
  const getAt = (p) => { let o = DB; for (const k of p) { if (o == null || typeof o !== 'object') return null; o = o[k]; } return o === undefined ? null : o; };
  const setAt = (p, v) => { let o = DB; for (let i = 0; i < p.length - 1; i++) { if (o[p[i]] == null || typeof o[p[i]] !== 'object') o[p[i]] = {}; o = o[p[i]]; } if (v === null) delete o[p[p.length - 1]]; else o[p[p.length - 1]] = v; };
  return { DB, log, getAt, setAt };
}
/* Android «yazı boyutu» / iOS Safari «aA» ölçeği benzetimi: sayfa CSS'indeki tüm font-size değerleri k ile çarpılır (yerleşim px'leri aynı kalır) */
function scaleFonts(html, k) {
  return html.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, a, css, c) => {
    css = css.replace(/font-size\s*:\s*calc\(\s*([\d.]+)px\s*\*\s*var\(--fz,\s*1\)\s*\)/g, (x, n) => 'font-size:calc(' + n + 'px*var(--fz,1)*' + k + ')');
    css = css.replace(/font-size\s*:\s*([\d.]+)px/g, (x, n) => 'font-size:calc(' + n + 'px*' + k + ')');
    css = css.replace(/(\{|;)font\s*:\s*([^;}]*?)([\d.]+)px/g, (x, p0, mid, n) => p0 + 'font:' + mid + 'calc(' + n + 'px*' + k + ')');
    return a + css + c;
  });
}
async function phone(browser, BASE, db, opt = {}) {
  const ORIGIN = new URL(BASE).origin;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: opt.dsf || 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const errs = []; p.__errs = errs; p.__ext = [];
  if (!opt.fx) await p.addInitScript(() => { try { if (!localStorage.getItem('gk_pref')) localStorage.setItem('gk_pref', JSON.stringify({ tema: 'gece', mfx: false, soz: false, kut: false, ozg: false, hrk: 'az' })); } catch (e) {} });
  p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/*', async r => {
    const q = r.request(); const u = q.url();
    if (u.startsWith(ORIGIN + '/')) {
      if (/\/(index_2|onizleme[\w-]*)\.html/.test(u.split('?')[0])) {
        const resp = await r.fetch(); let t = await resp.text();
        if (opt.fontScale && opt.fontScale !== 1) t = scaleFonts(t, opt.fontScale);
        t = t.replace('\ninit();\n', '\ninit();\nwindow.__T = { get V(){ return V; }, XGV: XGV, E: E, LG: LG, BG: BG, xgvSan: xgvSan, xgvBuild: xgvBuild, xgvAttach: xgvAttach, xgvNorm: xgvNorm, xgvShared: xgvShared, xgvLoad: xgvLoad, installData: installData, setGView: setGView, setTab: setTab, lgCanXl: lgCanXl, pollSnap: pollSnap, publishSnap: publishSnap, fetchSnap: fetchSnap, applyDeferred: applyDeferred, checkV: checkV, xgvApplyG: xgvApplyG, xgvPaint: xgvPaint, xgvShow: xgvShow, xgvEl: xgvEl, xgvApply: xgvApply, xgvFit: xgvFit, XL: window.XL, hqScan: hqScan, HUB: HUB, get GVIEW(){ return GVIEW; } };\n');
        return r.fulfill({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: t });
      }
      return r.continue();
    }
    if (/firebasedatabase\.app/.test(u)) {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,PUT,PATCH,POST,DELETE,OPTIONS', 'access-control-allow-headers': '*' };
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      const U = new URL(u); const path = decodeURIComponent(U.pathname).replace(/^\/+/, '').replace(/\.json$/, '').split('/').filter(Boolean);
      if (q.method() === 'GET') { const v = U.search.includes('orderBy') ? null : db.getAt(path); return r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(v) }); }
      if (q.method() === 'PUT' || q.method() === 'POST' || q.method() === 'PATCH') {
        let v = null; try { v = JSON.parse(q.postData() || 'null'); } catch (e) { v = q.postData(); }
        if (opt.denyWrites) { db.log.push({ m: q.method(), path: path.join('/'), denied: true }); return r.fulfill({ status: 403, headers: cors, body: '{"error":"Permission denied"}' }); }
        db.log.push({ m: q.method(), path: path.join('/'), bytes: (q.postData() || '').length });
        if (q.method() === 'PUT') db.setAt(path, v);
        return r.fulfill({ status: 204, headers: cors, body: '' });
      }
      return r.fulfill({ status: 200, headers: cors, body: 'null' });
    }
    p.__ext.push(u.slice(0, 80)); return r.abort();
  });
  return p;
}
async function openStore(p, BASE, file, extra = '') {
  await p.goto(BASE + '/' + file + '?gk=' + KEY + '&s=uskudar-extra' + extra); await p.waitForTimeout(2500);
  const k1 = p.locator('#ident .idlist button').first(); if (await k1.count()) { await k1.click({ force: true }).catch(() => {}); await p.waitForTimeout(900); }
  const ev = p.getByText('Evet, benim', { exact: true }).first(); if (await ev.count()) { await ev.click({ force: true }).catch(() => {}); await p.waitForTimeout(900); }
}
module.exports = { chromium, KEY, mkDb, phone, openStore };
