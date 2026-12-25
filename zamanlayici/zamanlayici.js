#!/usr/bin/env node
'use strict';
/* Gidişat zamanlayıcı — GitHub Actions her 5 dakikada bir çalıştırır, ntfy ile bildirim gönderir.

   Ne yapar (her çalışmada, şu anki saate göre):
     1) Saatlik iki hatırlatma — şubedeki herkese:  12:00 ve 17:00  «MMA oylaması …»   14:10 ve 18:10  «Google yorumu …»
        Günde toplam 4 bildirim.
        GitHub zamanlayıcısı seyrek çalışabildiği için (ilk gün ~2 saatte bir) bu iletiler saatini beklemeden, önümüzdeki 4 saatlik dilimler
        ntfy'ye «şu saatte ilet» (delay) diye bırakılır; ntfy saatinde iletir. Saati yeni gelmiş dilim (≤12 dk) hemen gönderilir, daha eskisi atlanır.
     2) «Son durum raporunu yükle» — yalnızca müdür ve müdür yardımcısına, yalnız o gün yükleme YAPILMADIYSA:
        açılışta bir kez, yükleme saati geçince kapanışa kadar saatte bir.
        Yükleme saati: Cadde 10:30 (Pazar 12:00), AVM 11:30.
     3) Gün sonu özeti — şube çalışanlarına (mağaza kapanışından 15 dk sonra) ve bölge müdürüne (22:20): metin uygulamanın «Bugün» ekranındaki
        kutulardan kurulur. Başsız tarayıcı gerektirdiği için ayrı dosyada (gunsonu.js) çalışır; bu dosya yalnız «şimdi gönderilecek bir özet var mı?» diye bakar
        ve GitHub Actions çıktısına ozet=1 yazar.

   Aynı bildirimin ikinci kez gitmesini ntfy'nin kendi kayıtlarına bakarak önler (kendi durum dosyası yok):
   o saat dilimi başladığından beri aynı metin konuya yazıldıysa tekrar yazmaz.

   GİZLİLİK: mağaza kodu, konu adı ve adres hiçbir yere YAZDIRILMAZ (bu depo herkese açık, kayıtlar da açık). Yalnız mağaza kısa adı (slug) ve sayılar yazılır.
   Gizli ayar: ortam değişkeni STORES_JSON (GitHub → Settings → Secrets → STORES_JSON). Biçimi README.md'de.
   Deneme için ortam değişkenleri: ZAM_NOW (ms), ZAM_DRY=1 (göndermeden say), ZAM_FAST=1 (istekler arası bekleme yok). */

const crypto = require('crypto');

const OFF = 3 * 3600e3;            /* Türkiye saati: UTC+3 (2016'dan beri yaz/kış saati yok) */
const DAY = 864e5, MIN = 6e4;
const NUDGE_GRACE = 12 * MIN;      /* hh:00 dilimi en geç hh:12'ye kadar gönderilebilir (Actions gecikmesi için) */
const PLAN_AHEAD = 4 * 60 * MIN;  /* saatlik hatırlatmalar bu kadar önceden ntfy'ye «şu saatte ilet» diye bırakılır: GitHub zamanlayıcısı seyrek çalışsa da saatinde gider */
const PLAN_MAX = 90;              /* bir çalışmada en çok bu kadar yeni plan (ntfy hız sınırına takılmamak için; kalanı sonraki çalışmada) */
const PLAN_LEAD = 20 * 1000;      /* ntfy gecikmeli iletiyi en az 10 sn ilerisine kabul eder; bundan yakın dilimler hemen gönderilir */
const REM_GRACE = 7 * MIN;         /* 15 dakikalık hatırlatma dilimi: en geç +7 dk */
const REM_STEP = 60 * MIN;       /* yükleme hatırlatması saatte bir */
const NUDGE_A_AT = [12 * 60, 17 * 60];            /* MMA hatırlatması: günde iki kez */
const NUDGE_B_AT = [14 * 60 + 10, 18 * 60 + 10];  /* Google yorumu: günde iki kez */
const SUM_AFTER = 15 * MIN;        /* gün sonu özeti: mağaza kapanışından 15 dk sonra */
const SUM_GRACE = 180 * MIN;       /* en geç üç saat sonra (gece yarısını geçmez): GitHub zamanlayıcısı seyrek çalışabildiği için geniş tutuldu */
const BOLGE_AT = 22 * 60 + 20;     /* bölge özeti: 22:20 (en geç kapanan AVM 22:00) */

const NUDGE_A = '🗳️ MMA oylaması için müşterine Turkcell\'i değil seni değerlendireceğini söylemeyi unutma.. 😉';
const NUDGE_B = '⭐ Fırsat buldukça Google yorumu almayı unutma .. 🙏';
/* düzeltmeden önceki metinler: ntfy'ye «şu saatte ilet» diye bırakılmış iletiler geri alınamaz; aynı dilim ikinci kez bırakılmasın diye bunlar da «var» sayılır */
const NUDGE_OLD = {
  A: ['MMA oylaması için müşterine seni Turkcell\'i değil seni değerlendireceğini söylemeyi unutma..'],
  B: ['Fırsat buldukça Google yorumu almayı unutma ..']
};

/* dakika cinsinden gün içi saatler */
const PROFILES = {
  AVM:   { open: 600, close: 1320, dead: 690 },                                   /* 10:00 – 22:00, yükleme 11:30 */
  Cadde: { open: 540, close: 1200, dead: 630, sun: { open: 660, close: 1140, dead: 720 } }   /* 09:00 – 20:00 (Pazar 11–19), yükleme 10:30 (Pazar 12:00) */
};

/* ---------------- saat ---------------- */
function dayStartMs(now){ return Math.floor((now + OFF) / DAY) * DAY - OFF; }
function isSunday(now){ return new Date(now + OFF).getUTCDay() === 0; }
function hhmm(min){ return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2); }
function profile(tur, now){ const p = PROFILES[tur]; if (!p) return null; return (p.sun && isSunday(now)) ? p.sun : p; }

/* ---------------- konu adları (uygulamadaki tpHash ile AYNI olmalı) ---------------- */
function sha256hex(s){ return crypto.createHash('sha256').update(String(s), 'utf8').digest('hex'); }
function tpHash(s){ return 'gk-' + sha256hex(s).slice(0, 24); }
const tpDown = function(code){ return tpHash('gk-down:' + code); };     /* şubedeki bütün cihazlar dinler */
const tpMgr  = function(code){ return tpHash('gk-mgr:' + code); };      /* yalnız müdür ve müdür yardımcısının cihazı dinler (yeni, 25. sürüm) */
/* yalnız Bölge cihazı dinler: uygulamadaki bgSelfTopic() ile AYNI — bağlantıdaki kodlu şubelerin kodları sıralanıp virgülle birleştirilir.
   Kod listesi değişirse (yeni şube kodu eklenir/çıkarılırsa) hem Bölge linki hem STORES_JSON birlikte güncellenmeli. */
const tpBolge = function(codes){ const c = codes.filter(Boolean).slice().sort().join(','); return c ? tpHash('gk-ntfy:bolge:' + c) : ''; };

/* ---------------- ayar ---------------- */
/* Ek mağazalar: isteğe bağlı ikinci gizli ayar STORES_EXTRA_JSON. Ana ayar (STORES_JSON) kaydedildikten sonra GitHub'da okunamaz;
   yeni şubeyi eklemek için onu baştan yazmak yerine yalnız yeni şubeler bu ayara yazılır. Biçim, STORES_JSON'daki «stores» ile aynı:
   {"stores":[{"s":"ifm","ad":"İFM","tur":"AVM","k":"<mağaza kodu>"}]}  (doğrudan liste de olur).
   Ana ayarda zaten olan şube atlanır. Hatalı satır yok sayılır ve zamanlayıcı DURMAZ (mevcut şubelerin bildirimleri bu yüzden kesilmesin);
   sebep c.warn'a yazılır. Kod ve ad günlüklere yazılmaz, yalnız kısa ad. */
function extraStores(rawExtra, have, warn){
  if (rawExtra == null || !String(rawExtra).trim()) return [];
  let x;
  try { x = JSON.parse(rawExtra); } catch (e) { warn.push('STORES_EXTRA_JSON geçerli bir JSON değil, yok sayıldı'); return []; }
  const xs = Array.isArray(x) ? x : (x && Array.isArray(x.stores) ? x.stores : null);
  if (!xs) { warn.push('STORES_EXTRA_JSON içinde «stores» listesi yok, yok sayıldı'); return []; }
  const out = [];
  xs.forEach(function(s, i){
    const no = 'STORES_EXTRA_JSON ' + (i + 1) + '. satır';
    if (!s || typeof s !== 'object') { warn.push(no + ': nesne değil, atlandı'); return; }
    if (!/^[a-z0-9-]{1,40}$/.test(String(s.s || ''))) { warn.push(no + ': kısa ad geçersiz, atlandı'); return; }
    if (!PROFILES[s.tur]) { warn.push(no + ' («' + s.s + '»): tur AVM ya da Cadde olmalı, atlandı'); return; }
    if (!s.ad) { warn.push(no + ' («' + s.s + '»): ad yok, atlandı'); return; }
    if (s.k != null && s.k !== '' && !/^[a-z0-9]{20,64}$/.test(String(s.k))) { warn.push(no + ' («' + s.s + '»): kod geçersiz (20–64 küçük harf ya da rakam olmalı), atlandı'); return; }
    if (have[s.s]) { warn.push(no + ' («' + s.s + '»): zaten tanımlı, atlandı'); return; }
    have[s.s] = 1;
    out.push(s);
  });
  return out;
}
function loadConfig(raw, rawExtra){
  let c;
  try { c = JSON.parse(raw); } catch (e) { throw new Error('STORES_JSON geçerli bir JSON değil'); }
  if (!c || typeof c !== 'object') throw new Error('STORES_JSON boş');
  c.ntfy = String(c.ntfy || 'https://ntfy.sh').replace(/\/+$/, '');
  c.db = String(c.db || '').replace(/\/+$/, '');
  if (!c.db) throw new Error('STORES_JSON içinde «db» (Firebase adresi) yok');
  if (!Array.isArray(c.stores) || !c.stores.length) throw new Error('STORES_JSON içinde «stores» listesi yok');
  c.warn = [];
  const have = {};
  c.stores.forEach(function(s){ if (s && typeof s === 'object') have[String(s.s)] = 1; });
  c.stores = c.stores.concat(extraStores(rawExtra, have, c.warn));        /* ek şubeler listenin sonuna eklenir (Bölge bağlantısında da sonda durur) */
  const seen = {};
  c.all = [];
  c.stores = c.stores.filter(function(s){
    if (!s || typeof s !== 'object') return false;
    if (!/^[a-z0-9-]{1,40}$/.test(String(s.s || ''))) throw new Error('mağaza kısa adı geçersiz');
    if (!PROFILES[s.tur]) throw new Error('«' + s.s + '» için tur AVM ya da Cadde olmalı');
    if (!s.ad) throw new Error('«' + s.s + '» için ad yok');
    if (seen[s.s]) throw new Error('«' + s.s + '» iki kez yazılmış');
    seen[s.s] = 1;
    c.all.push({ s: s.s, k: s.k ? String(s.k) : '' });                    /* Bölge bağlantısı için sıra korunur (kodsuz şube de listede durur) */
    return !!s.k;                                                         /* kodu henüz olmayan mağazaya bildirim gitmez */
  });
  return c;
}

/* ---------------- ağ ---------------- */
const FAST = process.env.ZAM_FAST === '1';
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
async function http(method, url, body, tries){
  tries = tries || 3;
  let last = { ok: false, status: 0, text: '' };
  for (let i = 0; i < tries; i++) {
    const ac = new AbortController(), tm = setTimeout(function(){ ac.abort(); }, 15000);
    try {
      const r = await fetch(url, { method: method, body: body, signal: ac.signal, headers: body != null ? { 'Content-Type': 'text/plain; charset=utf-8' } : {} });
      const text = await r.text();
      last = { ok: r.ok, status: r.status, text: text };
      if (r.ok) return last;
      if (r.status === 429 || r.status >= 500) { clearTimeout(tm); if (!FAST) await sleep(r.status === 429 ? 8000 : 2000); continue; }
      return last;                                                        /* 4xx: tekrar denemenin anlamı yok */
    } catch (e) {
      last = { ok: false, status: 0, text: '' };
      if (!FAST) await sleep(1500);
    } finally { clearTimeout(tm); }
  }
  return last;
}

/* ---------------- ntfy ---------------- */
function Ntfy(base, dry){ this.base = base; this.dry = !!dry; this.sent = 0; this.planned = 0; this.fail = 0; this.skip = 0; this.unk = 0; }
/* konuda, sinceMs'ten beri aynı metin var mı?  true / false / null (öğrenilemedi) */
Ntfy.prototype.has = async function(topic, text, sinceMs){
  const r = await http('GET', this.base + '/' + topic + '/json?poll=1&since=' + Math.max(0, Math.floor(sinceMs / 1000) - 1));
  if (!r.ok) return null;
  const lines = r.text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]) continue;
    let m; try { m = JSON.parse(lines[i]); } catch (e) { continue; }
    if (m && m.event === 'message' && m.message === text && m.time * 1000 >= sinceMs) return true;
  }
  return false;
};
/* konuda, sinceMs'ten beri bu etiketle bir haber var mı?  true / false / null (öğrenilemedi) — metni her gün değişen özetler için */
Ntfy.prototype.hasTag = async function(topic, tag, sinceMs){
  const r = await http('GET', this.base + '/' + topic + '/json?poll=1&since=' + Math.max(0, Math.floor(sinceMs / 1000) - 1));
  if (!r.ok) return null;
  const lines = r.text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]) continue;
    let m; try { m = JSON.parse(lines[i]); } catch (e) { continue; }
    if (m && m.event === 'message' && Array.isArray(m.tags) && m.tags.indexOf(tag) >= 0 && m.time * 1000 >= sinceMs) return true;
  }
  return false;
};
/* konudaki iletiler (gönderilmiş + bekleyen «gecikmeli»): [{time (ms), message, tags}] ya da null (öğrenilemedi) */
Ntfy.prototype.list = async function(topic, sinceMs){
  const r = await http('GET', this.base + '/' + topic + '/json?poll=1&scheduled=1&since=' + Math.max(0, Math.floor(sinceMs / 1000) - 1));
  if (!r.ok) return null;
  const out = [], lines = r.text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]) continue;
    let m; try { m = JSON.parse(lines[i]); } catch (e) { continue; }
    if (m && m.event === 'message') out.push({ time: m.time * 1000, message: m.message, tags: Array.isArray(m.tags) ? m.tags : [] });
  }
  return out;
};
/* belirli saatte iletilmek üzere bırak (atMs: ileti saati) */
Ntfy.prototype.plan = async function(topic, title, text, tag, atMs){
  if (this.dry) { this.planned++; return true; }
  const url = this.base + '/' + topic + '?title=' + encodeURIComponent(title) + '&tags=' + encodeURIComponent(tag || 'bell') + '&delay=' + Math.floor(atMs / 1000);
  const r = await http('POST', url, text);
  if (r.ok) { this.planned++; return true; }
  this.fail++; return false;
};
Ntfy.prototype.send = async function(topic, title, text, tag){
  if (this.dry) { this.sent++; return true; }
  const url = this.base + '/' + topic + '?title=' + encodeURIComponent(title) + '&tags=' + encodeURIComponent(tag || 'bar_chart');
  const r = await http('POST', url, text);
  if (r.ok) { this.sent++; return true; }
  this.fail++; return false;
};
/* bir dilim için: zamanı geldiyse ve daha önce gönderilmediyse gönder.  sonuç: 'sent' | 'skip' | 'fail' | 'unk' */
Ntfy.prototype.once = async function(topic, title, text, tag, sinceMs){
  if (!FAST) await sleep(150);
  const h = await this.has(topic, text, sinceMs);
  if (h === null) { this.unk++; return 'unk'; }
  if (h) { this.skip++; return 'skip'; }
  return (await this.send(topic, title, text, tag)) ? 'sent' : 'fail';
};

/* ---------------- dilimler ---------------- */
/* saatlik iki hatırlatma */
function nudgeSlots(store, now){
  const p = profile(store.tur, now), d0 = dayStartMs(now), out = [];
  const add = function(list, text, k){ list.forEach(function(m){ if (m >= p.open && m <= p.close + 10) out.push({ at: d0 + m * MIN, text: text, id: k + Math.floor(m / 60) }); }); };
  add(NUDGE_A_AT, NUDGE_A, 'A'); add(NUDGE_B_AT, NUDGE_B, 'B');
  return out.sort(function(x, y){ return x.at - y.at; });
}
/* bu dilim konuda var mı (gönderilmiş ya da bırakılmış)?  ileti saati dilimin başı (planlı) ya da en geç +NUDGE_GRACE (gecikmeli hemen gönderim) */
function slotHave(lst, x){
  const alt = [x.text].concat(NUDGE_OLD[String(x.id).charAt(0)] || []);
  return lst.some(function(m){ return alt.indexOf(m.message) >= 0 && m.time >= x.at - PLAN_LEAD - 2000 && m.time < x.at + NUDGE_GRACE + 2000; });
}
function dueNudges(store, now){
  return nudgeSlots(store, now).filter(function(s){ return now >= s.at && now < s.at + NUDGE_GRACE; });
}
/* yükleme hatırlatması: [{at, text}] ya da null (şimdi dilim yok) */
function dueReminder(store, now){
  const p = profile(store.tur, now), d0 = dayStartMs(now);
  const open = d0 + p.open * MIN, dead = d0 + p.dead * MIN, close = d0 + p.close * MIN;
  if (now >= open && now < open + REM_GRACE)
    return { at: open, text: 'Günlük son durum raporunu saat ' + hhmm(p.dead) + '\'a kadar yüklemeyi unutma.' };
  if (now >= dead && now <= close + REM_GRACE) {
    const n = Math.floor((now - dead) / REM_STEP), at = dead + n * REM_STEP;
    if (at <= close && now < at + REM_STEP)      /* zamanlayıcı seyrek çalışsa da o saatin hatırlatması atlanmaz; once() ikinciyi engeller */
      return { at: at, text: 'Günlük son durum raporu henüz yüklenmedi (' + hhmm(p.dead) + '\'a kadardı). Lütfen yükle.' };
  }
  return null;
}

/* gün sonu özeti: mağaza için kapanış + 15 dk (Pazar Cadde 19:15).  [at, min(at + SUM_GRACE, gece yarısı)) içindeyse dilim başlangıcını döndürür, değilse null */
function dueSummary(store, now){
  const p = profile(store.tur, now), d0 = dayStartMs(now), at = d0 + p.close * MIN + SUM_AFTER;
  return (now >= at && now < Math.min(at + SUM_GRACE, d0 + DAY)) ? at : null;
}
function dueBolge(now){
  const d0 = dayStartMs(now), at = d0 + BOLGE_AT * MIN;
  return (now >= at && now < Math.min(at + SUM_GRACE, d0 + DAY)) ? at : null;
}
const SUM_TAG = 'gunsonu';
/* şu an gönderilmesi gereken VE bugün henüz gönderilmemiş özetler: { stores: [mağaza…], bolge: bool, unk: sayı } */
async function pendingSummaries(cfg, now, nt){
  const d0 = dayStartMs(now), out = { stores: [], bolge: false, unk: 0 };
  for (let i = 0; i < cfg.stores.length; i++) {
    const st = cfg.stores[i];
    if (dueSummary(st, now) === null) continue;
    if (!FAST) await sleep(150);
    const h = await nt.hasTag(tpDown(st.k), SUM_TAG, d0);
    if (h === null) out.unk++; else if (!h) out.stores.push(st);
  }
  if (dueBolge(now) !== null) {
    const tp = tpBolge(cfg.stores.map(function(s){ return s.k; }));
    if (tp) {
      if (!FAST) await sleep(150);
      const h = await nt.hasTag(tp, SUM_TAG, d0);
      if (h === null) out.unk++; else if (!h) out.bolge = true;
    }
  }
  return out;
}

/* Firebase: bu mağazanın son yükleme damgası (ms) — null: hiç yok, undefined: okunamadı */
async function lastUpload(cfg, store){
  const r = await http('GET', cfg.db + '/g/' + encodeURIComponent(store.k) + '/v/t.json');
  if (!r.ok) return undefined;
  let v; try { v = JSON.parse(r.text); } catch (e) { return undefined; }
  return typeof v === 'number' ? v : null;
}

/* ---------------- ana akış ---------------- */
async function run(cfg, now, opt){
  opt = opt || {};
  const nt = new Ntfy(cfg.ntfy, opt.dry);
  const d0 = dayStartMs(now), rep = { nudge: 0, plan: 0, planLeft: 0, remind: 0, fbErr: 0, stores: cfg.stores.length }, plans = [];
  for (let i = 0; i < cfg.stores.length; i++) {
    const st = cfg.stores[i];
    /* 1) saatlik hatırlatmalar: saati yeni geldiyse (kısa gecikmeyle) hemen; yaklaşıyorsa ntfy'ye «şu saatte ilet» diye bırakılır (aşağıda) */
    const sl = opt.saatlik === false ? [] : nudgeSlots(st, now).filter(function(x){ return x.at > now - NUDGE_GRACE && x.at <= now + PLAN_AHEAD; });
    if (sl.length) {
      if (!FAST) await sleep(150);
      const lst = await nt.list(tpDown(st.k), d0);
      if (lst === null) nt.unk++;
      else for (let j = 0; j < sl.length; j++) {
        const x = sl[j];
        if (slotHave(lst, x)) { nt.skip++; continue; }
        if (x.at - now < PLAN_LEAD) { if (await nt.send(tpDown(st.k), st.ad, x.text, 'bell')) rep.nudge++; }
        else plans.push({ topic: tpDown(st.k), title: st.ad, text: x.text, at: x.at });
      }
    }
    /* 2) son durum yükleme hatırlatması (yalnız müdür ve yardımcı) */
    const dr = opt.yukle === false ? null : dueReminder(st, now);
    if (dr) {
      const t = await lastUpload(cfg, st);
      if (t === undefined) rep.fbErr++;
      else if (t === null || t < d0) {
        const r = await nt.once(tpMgr(st.k), st.ad, dr.text, 'inbox_tray', dr.at);
        if (r === 'sent') rep.remind++;
      }
    }
  }
  /* gecikmeli bırakılacaklar: en yakın saat önce; bir çalışmada PLAN_MAX'e kadar (kalanı sonraki çalışmada) */
  plans.sort(function(a, b){ return a.at - b.at; });
  for (let k = 0; k < plans.length && k < PLAN_MAX; k++) {
    if (!FAST) await sleep(150);
    if (await nt.plan(plans[k].topic, plans[k].title, plans[k].text, 'bell', plans[k].at)) rep.plan++;
  }
  rep.planLeft = Math.max(0, plans.length - PLAN_MAX);
  rep.skip = nt.skip; rep.fail = nt.fail; rep.unk = nt.unk;
  return rep;
}

module.exports = { run, loadConfig, dueNudges, nudgeSlots, dueReminder, dueSummary, dueBolge, pendingSummaries, Ntfy, http, sleep, profile, dayStartMs, isSunday,
  tpDown, tpMgr, tpBolge, tpHash, sha256hex, hhmm, NUDGE_A, NUDGE_B, NUDGE_OLD, slotHave, SUM_TAG, SUM_AFTER, SUM_GRACE, BOLGE_AT, PROFILES, OFF, MIN };

if (require.main === module) {
  (async function(){
    const raw = process.env.STORES_JSON;
    if (!raw) { console.log('STORES_JSON tanımlı değil: yapılacak bir şey yok.'); return; }
    let cfg;
    try { cfg = loadConfig(raw, process.env.STORES_EXTRA_JSON); } catch (e) { console.log('Ayar hatası: ' + e.message); process.exitCode = 1; return; }
    (cfg.warn || []).forEach(function(w){ console.log('Uyarı: ' + w); });
    const now = process.env.ZAM_NOW ? Number(process.env.ZAM_NOW) : Date.now();
    /* özellik anahtarları: depodaki ayar.json (gizli değil; ben değiştiririm). Dosya yoksa yalnız saatlik hatırlatma açık. */
    let ay = {};
    try { ay = JSON.parse(require('fs').readFileSync(__dirname + '/ayar.json', 'utf8')); } catch (e) { ay = {}; }
    const rep = await run(cfg, now, { dry: process.env.ZAM_DRY === '1', saatlik: ay.saatlik !== false, yukle: ay.yukle === true });
    /* gün sonu özeti: yalnız «gönderilecek özet var mı» diye bakılır; tarayıcı adımı (gunsonu.js) workflow'da ozet=1 ise çalışır */
    let ozet = '';
    if (ay.yoklama === true && process.env.GITHUB_OUTPUT) { try { require('fs').appendFileSync(process.env.GITHUB_OUTPUT, 'ozet=1\n'); } catch (e) {} ozet = ' · yoklama istendi'; }
    if (ay.gunsonu === true) {
      const pend = await pendingSummaries(cfg, now, new Ntfy(cfg.ntfy, false));
      ozet = ' · gün sonu bekleyen: mağaza ' + pend.stores.length + ', bölge ' + (pend.bolge ? 1 : 0) + (pend.unk ? ' (öğrenilemedi ' + pend.unk + ')' : '');
      if ((pend.stores.length || pend.bolge) && process.env.GITHUB_OUTPUT) { try { require('fs').appendFileSync(process.env.GITHUB_OUTPUT, 'ozet=1\n'); } catch (e) {} }
    }
    const t = new Date(now + OFF);
    const line = 'Saat ' + ('0' + t.getUTCHours()).slice(-2) + ':' + ('0' + t.getUTCMinutes()).slice(-2) + ' (TR) · mağaza ' + rep.stores +
      ' · saatlik: gönderilen ' + rep.nudge + ', bırakılan ' + rep.plan + (rep.planLeft ? ' (' + rep.planLeft + ' sonraya)' : '') + ' · yükleme ' + rep.remind + ' · zaten gönderilmiş ' + rep.skip + ' · hata ' + rep.fail +
      ' · öğrenilemedi ' + rep.unk + ' · Firebase okunamadı ' + rep.fbErr + ozet + (process.env.ZAM_DRY === '1' ? ' · KURU ÇALIŞMA' : '');
    console.log(line);
    if (process.env.GITHUB_STEP_SUMMARY) { try { require('fs').appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n'); } catch (e) {} }
  })().catch(function(e){ console.log('Beklenmeyen hata: ' + (e && e.message ? e.message : e)); });
}
