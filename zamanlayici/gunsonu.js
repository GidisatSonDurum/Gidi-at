#!/usr/bin/env node
'use strict';
/* Gidişat — gün sonu özeti (GitHub Actions; zamanlayici.js «ozet=1» yazdıysa çalışır).

   Ne yapar:
     • Uygulamayı (canlı sayfa) başsız tarayıcıda BÖLGE kipinde açar, window.gkOzet() ile «Bugün» ekranındaki kutuların yazısını AYNEN okur.
       Rakamları bu dosya hesaplamaz: bildirimdeki her sayı ekrandaki kutudan gelir (ekranla bildirim ayrışamaz).
     • Mağaza kapanışından 15 dk sonra: o mağazanın şube kanalına (tpDown) kısa özet.   Cadde 20:15 (Pazar 19:15), AVM 22:15.
     • 22:20'de: bölge müdürünün telefonuna (Bölge kanalı) 8 şubenin tek mesajlık özeti.
     • Aynı özet gün içinde ikinci kez gitmez (ntfy kaydında «gunsonu» etiketi aranır).

   GİZLİLİK: mağaza kodu, konu adı, adres ve sayfa adresi hiçbir yere YAZDIRILMAZ (bu depo herkese açık, kayıtlar da açık).
   Deneme için ortam değişkenleri: ZAM_NOW (ms), ZAM_DRY=1 (göndermeden say), ZAM_FAST=1,
     GUNSONU_APP (sayfa adresi; varsayılan canlı sayfa), GUNSONU_PW (playwright modül yolu), GUNSONU_CHROME (Chrome yolu), GUNSONU_ARGS (JSON: ek Chrome bayrakları). */

const Z = require('./zamanlayici.js');
const fs = require('fs');

const LIVE = 'https://gidisatsondurum.github.io/Gidi-at/index_2.html';
const STORE_MAX = 380;                /* mağaza bildirimi gövde sınırı (sw.js en çok 900 gösterir; telefonda ilk satırlar görünür) */
const BOLGE_MAX = 880;
const BOLGE_WAIT_PARTIAL = 30 * Z.MIN;/* bölge özeti: tüm şubeler gelmediyse bu süre geçince eksik şubeyi belirterek gönderilir */
const DENEME_WAIT = 12 * Z.MIN;       /* bekleyen özet için tarayıcı adımı en çok bu aralıkla yeniden denenir */
const DENEME_TAG = 'deneme';

/* ---------------- metin ---------------- */
/* kutunun alt yazısı → { k: 'bugun' | 'donem' | 'ay' | 'yok', t: metin } */
function needOf(t){
  const s = String(t && t.s || '').replace(/\s+/g, ' ').trim();
  let m;
  if (/ay hedefi tamam/.test(s)) return { k: 'ay', t: 'ay hedefi tamam' };
  m = /^(\d+) günde (.+) gerek$/.exec(s); if (m) return { k: 'donem', t: m[1] + ' günde ' + m[2] };
  m = /^bugün (.+) gerek$/.exec(s); if (m) return { k: 'bugun', t: m[1] };
  return { k: 'yok', t: '' };
}
function piece(t, withNeed){
  const nd = needOf(t), base = t.l + ' ' + t.v;
  if (!withNeed || nd.k === 'yok') return base;
  if (nd.k === 'bugun') return base + ' / ' + nd.t;
  return base + ' (' + nd.t + ')';
}
/* kutuları üç gruba ayırır: tamam (ekranda «tamam» işaretli), eksik (hedefi var, tamam değil), bilgi (hedefi olmayan: Post, Prep, Sorgu) */
function groups(tiles){
  const g = { tamam: [], eksik: [], bilgi: [] };
  tiles.forEach(function(t){
    const nd = needOf(t);
    if (nd.k === 'yok') g.bilgi.push(t);
    else if (t.g) g.tamam.push(t);
    else g.eksik.push(t);
  });
  g.hedefli = g.tamam.length + g.eksik.length;
  return g;
}
function joinSorgu(bilgi){
  const a = bilgi.filter(function(t){ return t.k !== 'tfs' && t.k !== 'sorSol'; }).map(function(t){ return t.l + ' ' + t.v; });
  const tf = bilgi.filter(function(t){ return t.k === 'tfs'; })[0], so = bilgi.filter(function(t){ return t.k === 'sorSol'; })[0];
  if (tf && so) a.push('Sorgu TFŞ ' + tf.v + ', SOL ' + so.v);
  return a.join(' · ');
}
/* şube çalışanlarına: { title, text } */
function fmtStore(o){
  const title = o.ad + ' · Gün sonu';
  if (!o.e) return { title: title, text: 'Bugün giriş yapılmadı.' };
  const g = groups(o.t), head = o.n + (o.son ? ' · son giriş ' + o.son : '');
  const build = function(withNeed, withInfo){
    const L = [head + (withNeed ? ' · yapılan / gereken' : '')];
    if (g.tamam.length) L.push('Tamam: ' + g.tamam.map(function(t){ return piece(t, withNeed); }).join(' · '));
    if (g.eksik.length) L.push('Eksik: ' + g.eksik.map(function(t){ return piece(t, true); }).join(' · '));
    else if (g.hedefli) L.push('Eksik yok.');
    if (withInfo) { const b = joinSorgu(g.bilgi); if (b) L.push(b); }
    return L.join('\n');
  };
  let x = build(true, true);
  if (x.length > STORE_MAX) x = build(true, false);
  if (x.length > STORE_MAX) x = build(false, false);
  if (x.length > STORE_MAX) x = x.slice(0, STORE_MAX - 1) + '…';
  return { title: title, text: x };
}
/* bölge müdürüne: z = gkOzet() sonucu → { title, text } */
function fmtBolge(z, opt){
  opt = opt || {};
  const title = 'Gün sonu · ' + z.gun;
  const build = function(detail, maxEksik){
    const okN = z.st.filter(function(o){ return o.d === 'ok'; }).length;
    const L = [okN ? z.ent + '/' + z.top + ' şubede giriş var' : 'Hiçbir şubenin verisi yok.'];
    z.st.forEach(function(o){
      if (o.d === 'kod') return;                                              /* bağlı olmayan şube: ekranda da yok */
      if (o.d === 'yok') {
        L.push(o.ad + ': ' + (/Excel henüz yüklenmemiş/.test(o.m) ? 'Excel yüklenmedi' : String(o.m).replace(/\s+/g, ' ')));
        return;
      }
      if (!o.e) { L.push(o.ad + ': bugün giriş yok'); return; }
      const g = groups(o.t);
      let s = o.ad + ' (' + o.n + ') ' + g.tamam.length + '/' + g.hedefli + ' tamam';
      if (g.eksik.length) {
        const sh = g.eksik.slice(0, maxEksik).map(function(t){ return detail ? piece(t, true) : t.l; });
        s += ' · Eksik: ' + sh.join(', ') + (g.eksik.length > maxEksik ? ' +' + (g.eksik.length - maxEksik) : '');
      }
      L.push(s);
    });
    if (detail && L.some(function(l){ return / \/ /.test(l) && /Eksik:/.test(l); })) L.push('Eksik rakamlar: yapılan / gereken.');
    if (opt.partial) L.push('Not: bazı şubelerin verisi alınamadı.');
    return L.join('\n');
  };
  let x = build(true, 6);
  if (x.length > BOLGE_MAX) x = build(true, 3);
  if (x.length > BOLGE_MAX) x = build(false, 4);
  if (x.length > BOLGE_MAX) x = x.slice(0, BOLGE_MAX - 1) + '…';
  return { title: title, text: x };
}

/* ---------------- tarayıcı ---------------- */
function scrub(e){                                                            /* hata iletisinden adres / kod benzeri uzun dizgileri at */
  return String(e && e.message ? e.message : e).replace(/https?:\/\/\S+/g, '<adres>').replace(/[A-Za-z0-9]{20,}/g, '<k>').replace(/\s+/g, ' ').slice(0, 160);
}
async function collect(cfg, waitMs){
  const pw = require(process.env.GUNSONU_PW || 'playwright-core');
  const list = cfg.all.map(function(x){ return x.k ? x.s + '.' + x.k : x.s; }).join(',');
  const url = (process.env.GUNSONU_APP || LIVE) + '?bolge=' + list + '&s=bolge';
  let extra = []; try { extra = JSON.parse(process.env.GUNSONU_ARGS || '[]'); } catch (e) { extra = []; }
  const lo = { headless: true, args: ['--no-sandbox'].concat(extra) };
  if (process.env.GUNSONU_CHROME) lo.executablePath = process.env.GUNSONU_CHROME; else lo.channel = 'chrome';
  const browser = await pw.chromium.launch(lo);
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', ignoreHTTPSErrors: !!process.env.GUNSONU_INSECURE });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const t0 = Date.now();
    let last = '', same = 0, z = null, nofn = 0;
    while (Date.now() - t0 < waitMs) {
      const r = await page.evaluate(function(){ return typeof window.gkOzet === 'function' ? window.gkOzet() : 'YOK'; });
      if (r === 'YOK') { if (++nofn >= 8) return { z: null, missing: true }; }
      else if (r && r.st) {
        z = r;
        if (r.ready) { const sig = JSON.stringify(r); if (sig === last) { if (++same >= 2) return { z: z, ready: true }; } else { last = sig; same = 0; } }
      }
      await Z.sleep(700);
    }
    return { z: z, ready: false };
  } finally { await browser.close(); }
}

/* ---------------- gönderim ---------------- */
async function sendOnce(nt, topic, title, text, d0){
  const h = await nt.hasTag(topic, Z.SUM_TAG, d0);
  if (h === null) { nt.unk++; return 'unk'; }
  if (h) { nt.skip++; return 'skip'; }
  return (await nt.send(topic, title, text, 'bar_chart,' + Z.SUM_TAG)) ? 'sent' : 'fail';
}

/* yoklama (ayar.json: yoklama:true): gerçek veriyle bir kez denemek için. Kimseye bildirim GİTMEZ: örnek iki özet (bir mağaza + bölge) yalnızca yoklama konusuna
   yazılır (konu adı kodlardan türer, yalnız geliştirici bilir); günlüğe yalnız sayılar yazılır. */
async function yoklama(cfg, now, nt){
  const topic = Z.tpHash('gk-yoklama:' + cfg.stores.map(function(s){ return s.k; }).sort().join(','));
  const recent = await nt.hasTag(topic, 'yoklama', now - 30 * Z.MIN);          /* ayar açık kalsa da 30 dakikada en çok bir kez */
  if (recent) { out('Yoklama: son 30 dakikada zaten yapıldı.'); return; }
  let res;
  try { res = await collect(cfg, Number(process.env.GUNSONU_WAIT || 60000)); }
  catch (e) { out('Yoklama: tarayıcı adımı başarısız (' + scrub(e) + ').'); return; }
  if (res.missing) { out('Yoklama: canlı uygulamada gkOzet yok (uygulama henüz güncel değil).'); return; }
  if (!res.z) { out('Yoklama: uygulama veri vermedi.'); return; }
  const z = res.z, c = { ok: 0, yok: 0, kod: 0 };
  z.st.forEach(function(o){ c[o.d] = (c[o.d] || 0) + 1; });
  let sent = 0;
  const first = z.st.filter(function(o){ return o.d === 'ok'; })[0];
  const msgs = [fmtBolge(z, { partial: !res.ready })];
  if (first) msgs.unshift(fmtStore(first));
  for (let i = 0; i < msgs.length; i++) { if (await nt.send(topic, msgs[i].title, msgs[i].text, 'bar_chart,yoklama')) sent++; }
  out('Yoklama: hazır ' + (res.ready ? 'evet' : 'hayır') + ' · ' + z.gun + ' · şube ' + z.st.length + ' (veri ' + c.ok + ', Excel yok/hata ' + c.yok + ', kod yok ' + c.kod + ') · girişli ' + z.ent + '/' + z.top +
      ' · yoklama bildirimi ' + sent + (nt.dry ? ' · KURU ÇALIŞMA' : ''));
}

async function main(){
  const raw = process.env.STORES_JSON;
  if (!raw) { console.log('STORES_JSON tanımlı değil: yapılacak bir şey yok.'); return; }
  let cfg;
  try { cfg = Z.loadConfig(raw, process.env.STORES_EXTRA_JSON); } catch (e) { console.log('Ayar hatası: ' + e.message); process.exitCode = 1; return; }
  const now = process.env.ZAM_NOW ? Number(process.env.ZAM_NOW) : Date.now();
  let ay = {}; try { ay = JSON.parse(fs.readFileSync(__dirname + '/ayar.json', 'utf8')); } catch (e) { ay = {}; }
  const dry = process.env.ZAM_DRY === '1', nt = new Z.Ntfy(cfg.ntfy, dry), d0 = Z.dayStartMs(now);
  if (ay.yoklama === true) { await yoklama(cfg, now, nt); return; }
  if (ay.gunsonu !== true) { console.log('Gün sonu özeti kapalı (ayar.json).'); return; }
  const pend = await Z.pendingSummaries(cfg, now, nt);
  if (!pend.stores.length && !pend.bolge) { console.log('Gün sonu: bekleyen özet yok.'); return; }
  /* sık çalışma koruması: bir özet bekliyorsa (ör. bir mağazanın Excel'i gelmedi) tarayıcı en çok 12 dakikada bir açılır.
     Deneme işareti, kimsenin dinlemediği gizli bir konuya yazılır (konu adı kodlardan türer). */
  const dtopic = Z.tpHash('gk-deneme:' + cfg.stores.map(function(s){ return s.k; }).sort().join(','));
  if (await nt.hasTag(dtopic, DENEME_TAG, now - DENEME_WAIT) === true) { out('Gün sonu: son ' + (DENEME_WAIT / Z.MIN) + ' dakikada denendi, sonraki çalışma bekleniyor.'); return; }

  let res;
  try { res = await collect(cfg, Number(process.env.GUNSONU_WAIT || 60000)); }
  catch (e) { out('Gün sonu: tarayıcı adımı başarısız (' + scrub(e) + '). Sonraki çalışmada yeniden denenir.'); return; }
  if (res.missing) { out('Gün sonu: canlı uygulamada gkOzet yok (uygulama henüz güncel değil). Gönderilmedi.'); return; }
  if (!res.z) { out('Gün sonu: uygulama veri vermedi. Sonraki çalışmada yeniden denenir.'); return; }

  const by = {}; res.z.st.forEach(function(o){ by[o.s] = o; });
  const rep = { sent: 0, bolge: 0, noData: 0 };
  for (let i = 0; i < pend.stores.length; i++) {
    const st = pend.stores[i], o = by[st.s];
    if (!o || o.d !== 'ok') { rep.noData++; continue; }                     /* verisi gelmeyen mağazaya özet gitmez; sonraki çalışmada yeniden denenir */
    const m = fmtStore(o);
    const r = await sendOnce(nt, Z.tpDown(st.k), m.title, m.text, d0);
    if (r === 'sent') rep.sent++;
  }
  if (pend.bolge) {
    const at = d0 + Z.BOLGE_AT * Z.MIN;
    /* «tamam»: her şube ya veri verdi ya da gerçekten Excel yüklemedi. Bir şubede okuma hatası varsa (sunucu / ağ) 5 dakika sonra yeniden denenir;
       30 dakika geçerse eksik şubeyi belirten notla gönderilir. */
    const hasErr = res.z.st.some(function(o){ return o.d === 'yok' && !/^Excel henüz yüklenmemiş/.test(String(o.m)); });
    const complete = res.ready && !hasErr;
    if (complete || now >= at + BOLGE_WAIT_PARTIAL) {
      const m = fmtBolge(res.z, { partial: !complete });
      const r = await sendOnce(nt, Z.tpBolge(cfg.stores.map(function(s){ return s.k; })), m.title, m.text, d0);
      if (r === 'sent') rep.bolge++;
    }
  }
  if (rep.noData > 0 || (pend.bolge && rep.bolge === 0)) await nt.send(dtopic, 'deneme', 'bekleyen özet var', DENEME_TAG);   /* hâlâ bekleyen var: 12 dakika sonra yeniden */
  out('Gün sonu: mağaza gönderilen ' + rep.sent + ' · bölge gönderilen ' + rep.bolge + ' · verisi gelmeyen ' + rep.noData + ' · zaten gönderilmiş ' + nt.skip +
      ' · hata ' + nt.fail + ' · öğrenilemedi ' + nt.unk + (dry ? ' · KURU ÇALIŞMA' : ''));
}
function out(line){
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n'); } catch (e) {} }
}

module.exports = { fmtStore, fmtBolge, needOf, groups, collect, scrub, STORE_MAX, BOLGE_MAX };

if (require.main === module) {
  main().catch(function(e){ console.log('Beklenmeyen hata: ' + scrub(e)); });
}
