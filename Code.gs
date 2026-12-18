/**
 * Gidişat bildirim aracısı v2 (Google Apps Script web uygulaması).
 *
 * Neden var: ntfy.sh, başka web sitelerindeki sayfalardan gelen kayıt ve gönderim isteklerini 16 Aralık 2026'dan beri 403 ile reddediyor,
 * Google'ın ortak sunucu adreslerinden gelen gönderimleri de günlük kota doldu diye (429) reddediyor. Bu yüzden telefonlara bildirimi
 * bu araç KENDİSİ gönderir: Web Push standardı (RFC 8030 iletim, RFC 8291 şifreleme, RFC 8292 VAPID) doğrudan Apple / Google / Mozilla
 * bildirim servislerine. ntfy.sh gönderim için artık gerekmez.
 *
 * Üç iş yapar:
 *   reg  Telefon kaydı: abonelik (adres + anahtarlar) ve dinlediği konular saklanır (Script Properties).
 *   pub  Sayfa bir konuya haber yazar: o konuyu dinleyen kayıtlı telefonlara şifreli push gider.
 *   tick Dakikada bir (zaman tetikleyicisi): GitHub zamanlayıcısı (zamanlayici/) haberleri hâlâ ntfy.sh'a bırakır; "poll" konularını
 *        ntfy.sh'tan okuyup aynı telefonlara iletir. Zamanlayıcıya dokunulmaz.
 *
 * Güvenlik: yalnızca uygulamaların kullandığı konu biçimleri (gk-/sy-/syt- + 24 onaltılık hane), bilinen push servisi adresleri ve
 * kısa mesajlar kabul edilir. Konu başına ve genel hız sınırı, günlük gönderim tavanı vardır. Konu adları tahmin edilemez (96 bit).
 * VAPID özel anahtarı yalnızca bu projenin Script Properties'inde durur (setup() üretir); koda ve depoya yazılmaz.
 *
 * İstek (POST, gövde JSON metni, Content-Type: text/plain):
 *   {"op":"pub","topic":"gk-…","title":"…","msg":"…","tags":"bar_chart"}
 *   {"op":"reg","m":"POST","endpoint":"https://…","auth":"…","p256dh":"…","topics":["gk-…"],"poll":["gk-…"],"k":"<VAPID genel anahtarı>"}
 *   {"op":"reg","m":"DELETE","endpoint":"https://…"}
 * Cevap (her zaman JSON): {"ok":true|false,"status":<kod>,"err":"…", "sent":n}   GET: sağlık kontrolü + genel anahtar.
 *
 * Kurulum (bir kez, editörden): setup → VAPID anahtarı üretir. Sınama: selfTest (şifreleme), selfTestPush (gerçek push servisleri, sahte abonelik),
 * selfTestHttp (UrlFetchApp ikili gövde). Zaman tetikleyicisi: tick işlevi, her dakika. Ayrıntı: bildirim-araci/README.md
 */
var VER = 2;
var NTFY = 'https://ntfy.sh';
var SUBJECT = 'https://gidisatsondurum.github.io/Gidi-at/';
var TOPIC_RE = /^(?:(?:gk|sy)-[0-9a-f]{24}|syt-[0-9a-f]{24})$/;
var TAGS_RE = /^[A-Za-z0-9_,-]{0,80}$/;
var B64U_RE = /^[A-Za-z0-9_-]{16,200}$/;
var PUSH_HOST_RE = /^https:\/\/(?:web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\/[^\s]{1,500}$/;
var MAX_BODY = 6000;        /* istek gövdesi (karakter) */
var MAX_SUBS = 400;         /* kayıtlı telefon sayısı tavanı (Script Properties 500 KB sınırı); dolunca en eski kayıt silinir */
var MAX_POLL = 60;          /* ntfy'den her dakika okunacak en çok konu (fazlası dilimlenir) */
var DAY_LIMIT = 18000;      /* günlük en çok push (Apps Script günlük 20.000 UrlFetch sınırının altında) */
var STALE_DAYS = 90;        /* bu kadar gündür tazelenmeyen kayıt silinir */

/* ========================= baytlar ========================= */
function sg_(a) { var o = new Array(a.length), i; for (i = 0; i < a.length; i++) o[i] = a[i] > 127 ? a[i] - 256 : a[i]; return o; }
function us_(a) { var o = new Uint8Array(a.length), i; for (i = 0; i < a.length; i++) o[i] = a[i] & 255; return o; }
function cat_() {
  var n = 0, p = 0, i, o;
  for (i = 0; i < arguments.length; i++) n += arguments[i].length;
  o = new Uint8Array(n);
  for (i = 0; i < arguments.length; i++) { o.set(arguments[i], p); p += arguments[i].length; }
  return o;
}
function u8_(s) {
  var o = [], i, c, d;
  for (i = 0; i < s.length; i++) {
    c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { d = s.charCodeAt(i + 1); if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
    if (c < 0x80) o.push(c);
    else if (c < 0x800) o.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) o.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else o.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(o);
}
var B64_ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function b64u_(a) {
  var s = '', n = a.length, i, x;
  for (i = 0; i + 2 < n; i += 3) { x = (a[i] << 16) | (a[i + 1] << 8) | a[i + 2]; s += B64_[x >> 18] + B64_[(x >> 12) & 63] + B64_[(x >> 6) & 63] + B64_[x & 63]; }
  if (n - i === 1) { x = a[i] << 16; s += B64_[x >> 18] + B64_[(x >> 12) & 63]; }
  else if (n - i === 2) { x = (a[i] << 16) | (a[i + 1] << 8); s += B64_[x >> 18] + B64_[(x >> 12) & 63] + B64_[(x >> 6) & 63]; }
  return s;
}
function unb64u_(s) {
  var n = s.length, o, i, p = 0, x = 0, b = 0;
  if (!/^[A-Za-z0-9_-]*$/.test(s) || n % 4 === 1) return null;
  o = new Uint8Array(Math.floor(n * 3 / 4));
  for (i = 0; i < n; i++) {
    x = (x << 6) | B64_.indexOf(s.charAt(i)); b += 6;
    if (b >= 8) { b -= 8; o[p++] = (x >> b) & 255; x &= (1 << b) - 1; }
  }
  return o;
}
function hex_(a) { var s = '', i; for (i = 0; i < a.length; i++) s += (a[i] < 16 ? '0' : '') + a[i].toString(16); return s; }
function unhex_(h) { var o = new Uint8Array(h.length / 2), i; for (i = 0; i < o.length; i++) o[i] = parseInt(h.substr(i * 2, 2), 16); return o; }
function big_(a) { return BigInt('0x' + (a.length ? hex_(a) : '0')); }
function bytes_(n, len) { var h = n.toString(16); while (h.length < len * 2) h = '0' + h; return unhex_(h); }

/* ========================= SHA-256 / HMAC / HKDF ========================= */
function sha256_(a) { return us_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sg_(a))); }
function hmac_(key, data) { return us_(Utilities.computeHmacSha256Signature(sg_(data), sg_(key))); }
function hkdfExpand_(prk, info, len) {
  var out = new Uint8Array(0), t = new Uint8Array(0), i = 1;
  while (out.length < len) { t = hmac_(prk, cat_(t, info, new Uint8Array([i++]))); out = cat_(out, t); }
  return out.subarray(0, len);
}
/* güvenli rastgele baytlar: Utilities.getUuid() (Java SecureRandom) + zaman, SHA-256 ile karıştırılır */
function rnd_(n) {
  var out = new Uint8Array(n), got = 0, c = 0, h, i;
  while (got < n) {
    h = us_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + '|' + Utilities.getUuid() + '|' + (c++) + '|' + Date.now() + '|' + Math.random(), Utilities.Charset.UTF_8));
    for (i = 0; i < h.length && got < n; i++) out[got++] = h[i];
  }
  return out;
}

/* ========================= P-256 (BigInt, Jacobi koordinatları) ========================= */
var B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3), B4 = BigInt(4), B8 = BigInt(8), B127 = BigInt(127);
var CP = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
var CN = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
var CB = BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b');
var GX = BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296');
var GY = BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5');
var INF = [B0, B1, B0];
function md_(x) { x %= CP; return x < B0 ? x + CP : x; }
function inv_(a, m) {
  var t = B0, nt = B1, r = m, nr = ((a % m) + m) % m, q, x;
  while (nr !== B0) { q = r / nr; x = t - q * nt; t = nt; nt = x; x = r - q * nr; r = nr; nr = x; }
  return r !== B1 ? B0 : (t < B0 ? t + m : t);
}
function pd_(P) {
  var X = P[0], Y = P[1], Z = P[2], d, g, b, a, x3;
  if (Z === B0 || Y === B0) return INF;
  d = Z * Z % CP; g = Y * Y % CP; b = X * g % CP;
  a = md_(B3 * (X - d) * (X + d));
  x3 = md_(a * a - B8 * b);
  return [x3, md_(a * (B4 * b - x3) - B8 * g * g), md_((Y + Z) * (Y + Z) - g - d)];
}
function pa_(P, Q) {
  var z1, z2, u1, u2, s1, s2, h, r, hh, hhh, v, x3;
  if (P[2] === B0) return Q;
  if (Q[2] === B0) return P;
  z1 = P[2] * P[2] % CP; z2 = Q[2] * Q[2] % CP;
  u1 = P[0] * z2 % CP; u2 = Q[0] * z1 % CP;
  s1 = P[1] * Q[2] % CP * z2 % CP; s2 = Q[1] * P[2] % CP * z1 % CP;
  h = md_(u2 - u1); r = md_(s2 - s1);
  if (h === B0) return r === B0 ? pd_(P) : INF;
  hh = h * h % CP; hhh = h * hh % CP; v = u1 * hh % CP;
  x3 = md_(r * r - hhh - B2 * v);
  return [x3, md_(r * (v - x3) - s1 * hhh), P[2] * Q[2] % CP * h % CP];
}
function pm_(k, P) {
  var R = INF, bits = k.toString(2), i;
  for (i = 0; i < bits.length; i++) { R = pd_(R); if (bits.charAt(i) === '1') R = pa_(R, P); }
  return R;
}
function af_(P) {
  var zi, z2;
  if (P[2] === B0) return null;
  zi = inv_(P[2], CP); z2 = zi * zi % CP;
  return [P[0] * z2 % CP, P[1] * z2 % CP * zi % CP];
}
function onCurve_(x, y) { return x > B0 && y > B0 && x < CP && y < CP && md_(y * y) === md_(x * x * x - B3 * x + CB); }
function pubOf_(d) { var q = af_(pm_(d, [GX, GY, B1])); return cat_(new Uint8Array([4]), bytes_(q[0], 32), bytes_(q[1], 32)); }
/* 65 baytlık sıkıştırılmamış nokta → [x, y] ya da geçersizse null */
function point_(a) {
  var x, y;
  if (!a || a.length !== 65 || a[0] !== 4) return null;
  x = big_(a.subarray(1, 33)); y = big_(a.subarray(33, 65));
  return onCurve_(x, y) ? [x, y] : null;
}
function ecdh_(d, q) { var r = af_(pm_(d, [q[0], q[1], B1])); return r ? bytes_(r[0], 32) : null; }
function newKey_() { return big_(rnd_(32)) % (CN - B1) + B1; }
/* ECDSA P-256 / SHA-256, 64 baytlık r||s (JWT biçimi) */
function sign_(d, msg) {
  var z = big_(sha256_(msg)), h = sha256_(msg), t, k, r, s, R;
  for (t = 0; t < 16; t++) {
    k = big_(hmac_(bytes_(d, 32), cat_(rnd_(32), h))) % (CN - B1) + B1;
    R = af_(pm_(k, [GX, GY, B1]));
    r = R[0] % CN; if (r === B0) continue;
    s = inv_(k, CN) * ((z + r * d) % CN) % CN; if (s === B0) continue;
    return cat_(bytes_(r, 32), bytes_(s, 32));
  }
  throw new Error('imza');
}

/* ========================= AES-128-GCM ========================= */
var SBOX_ = (function () {
  var s = new Array(256), p = 1, q = 1, x;
  do {
    p = (p ^ ((p << 1) & 255) ^ ((p & 128) ? 0x1b : 0)) & 255;
    q ^= (q << 1) & 255; q ^= (q << 2) & 255; q ^= (q << 4) & 255; if (q & 128) q ^= 9;
    x = q ^ (((q << 1) | (q >> 7)) & 255) ^ (((q << 2) | (q >> 6)) & 255) ^ (((q << 3) | (q >> 5)) & 255) ^ (((q << 4) | (q >> 4)) & 255);
    s[p] = (x ^ 0x63) & 255;
  } while (p !== 1);
  s[0] = 0x63;
  return s;
})();
function xt_(a) { return ((a << 1) ^ ((a & 128) ? 0x1b : 0)) & 255; }
function aesKeys_(key) {
  var w = new Uint8Array(176), i, t0, t1, t2, t3, x, rc = 1;
  w.set(key);
  for (i = 16; i < 176; i += 4) {
    t0 = w[i - 4]; t1 = w[i - 3]; t2 = w[i - 2]; t3 = w[i - 1];
    if (i % 16 === 0) { x = t0; t0 = SBOX_[t1] ^ rc; t1 = SBOX_[t2]; t2 = SBOX_[t3]; t3 = SBOX_[x]; rc = xt_(rc); }
    w[i] = w[i - 16] ^ t0; w[i + 1] = w[i - 15] ^ t1; w[i + 2] = w[i - 14] ^ t2; w[i + 3] = w[i - 13] ^ t3;
  }
  return w;
}
function aesBlock_(rk, inp) {
  var s = new Uint8Array(16), t = new Uint8Array(16), i, r, c, a0, a1, a2, a3;
  for (i = 0; i < 16; i++) s[i] = inp[i] ^ rk[i];
  for (r = 1; r <= 10; r++) {
    for (c = 0; c < 4; c++) for (i = 0; i < 4; i++) t[4 * c + i] = SBOX_[s[4 * ((c + i) % 4) + i]];
    if (r < 10) {
      for (c = 0; c < 4; c++) {
        a0 = t[4 * c]; a1 = t[4 * c + 1]; a2 = t[4 * c + 2]; a3 = t[4 * c + 3];
        s[4 * c] = xt_(a0) ^ xt_(a1) ^ a1 ^ a2 ^ a3;
        s[4 * c + 1] = a0 ^ xt_(a1) ^ xt_(a2) ^ a2 ^ a3;
        s[4 * c + 2] = a0 ^ a1 ^ xt_(a2) ^ xt_(a3) ^ a3;
        s[4 * c + 3] = xt_(a0) ^ a0 ^ a1 ^ a2 ^ xt_(a3);
      }
    } else for (i = 0; i < 16; i++) s[i] = t[i];
    for (i = 0; i < 16; i++) s[i] ^= rk[16 * r + i];
  }
  return s;
}
var GR_ = BigInt(0xe1) << BigInt(120);
function gmul_(x, y) {
  var z = B0, v = y, i;
  for (i = B127; i >= B0; i--) {
    if ((x >> i) & B1) z ^= v;
    v = (v & B1) ? (v >> B1) ^ GR_ : v >> B1;
  }
  return z;
}
/* AES-128-GCM, ek veri yok; çıktı: şifreli metin + 16 baytlık etiket */
function gcm_(key, iv, plain) {
  var rk = aesKeys_(key), h = big_(aesBlock_(rk, new Uint8Array(16))), ctr = new Uint8Array(16), n = plain.length, ct = new Uint8Array(n), y = B0, i, j, ks, m, blk, mask, tag;
  ctr.set(iv); ctr[15] = 1;
  mask = aesBlock_(rk, ctr);
  for (i = 0; i < n; i += 16) {
    for (j = 15; j >= 12; j--) { ctr[j] = (ctr[j] + 1) & 255; if (ctr[j] !== 0) break; }
    ks = aesBlock_(rk, ctr);
    m = Math.min(16, n - i);
    for (j = 0; j < m; j++) ct[i + j] = plain[i + j] ^ ks[j];
  }
  for (i = 0; i < n; i += 16) {
    blk = new Uint8Array(16); blk.set(ct.subarray(i, Math.min(i + 16, n)));
    y = gmul_(y ^ big_(blk), h);
  }
  y = gmul_(y ^ (BigInt(n) * B8), h);
  tag = bytes_(y, 16);
  for (i = 0; i < 16; i++) tag[i] ^= mask[i];
  return cat_(ct, tag);
}

/* ========================= Web Push: RFC 8291 şifreleme, RFC 8292 VAPID ========================= */
/* uaPub: telefonun 65 bayt p256dh anahtarı, auth: 16 bayt. eph ({d, pub}) bir gönderimdeki bütün telefonlar için ortak kullanılır (her telefonun
   kendi anahtarı ve auth gizlisi olduğundan güvenlidir); salt her telefona ayrı rastgele. eph ve salt testte dışarıdan verilebilir. */
function encrypt_(uaPub, auth, plain, eph, salt) {
  var d, asPub, q = point_(uaPub), z = new Uint8Array([0]), prkKey, ikm, prk, cek, nonce;
  if (!q) throw new Error('anahtar');
  if (!eph) { eph = { d: newKey_() }; eph.pub = pubOf_(eph.d); }
  d = eph.d; asPub = eph.pub;
  salt = salt || rnd_(16);
  prkKey = hmac_(auth, ecdh_(d, q));
  ikm = hkdfExpand_(prkKey, cat_(u8_('WebPush: info'), z, uaPub, asPub), 32);
  prk = hmac_(salt, ikm);
  cek = hkdfExpand_(prk, cat_(u8_('Content-Encoding: aes128gcm'), z), 16);
  nonce = hkdfExpand_(prk, cat_(u8_('Content-Encoding: nonce'), z), 12);
  return cat_(salt, new Uint8Array([0, 0, 16, 0, 65]), asPub, gcm_(cek, nonce, cat_(plain, new Uint8Array([2]))));
}
function jwt_(aud, d, exp) {
  var m = b64u_(u8_('{"typ":"JWT","alg":"ES256"}')) + '.' + b64u_(u8_(JSON.stringify({ aud: aud, exp: exp || Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })));
  return m + '.' + b64u_(sign_(d, u8_(m)));
}
function keys_() {
  var P = PropertiesService.getScriptProperties(), d = P.getProperty('vd'), p = P.getProperty('vp');
  return d && p ? { d: BigInt('0x' + d), pub: p } : null;
}
/* bir kez elle çalıştırılır (Çalıştır → setup): VAPID anahtar çiftini üretir. Özel anahtar yalnızca Script Properties'te kalır. */
function setup() {
  var P = PropertiesService.getScriptProperties(), d;
  if (!P.getProperty('vd')) { d = newKey_(); P.setProperty('vd', d.toString(16)); P.setProperty('vp', b64u_(pubOf_(d))); }
  return P.getProperty('vp');
}
function vapid_(aud, K) {
  var c = CacheService.getScriptCache(), ck = 'j' + K.pub.slice(1, 9) + aud, t = c.get(ck);
  if (!t) { t = jwt_(aud, K.d); c.put(ck, t, 19800); }
  return 'vapid t=' + t + ', k=' + K.pub;
}

/* ========================= kayıt deposu ========================= */
function props_() { return PropertiesService.getScriptProperties(); }
function skey_(ep) { return 's' + hex_(sha256_(u8_(ep))).slice(0, 22); }
function subs_() {
  var all = props_().getProperties(), out = [], k, o;
  for (k in all) {
    if (k.length !== 23 || k.charAt(0) !== 's') continue;
    try { o = JSON.parse(all[k]); } catch (e) { continue; }
    if (o && o.e && o.t) { o.k = k; out.push(o); }
  }
  return out;
}
function has_(arr, v) { return Array.isArray(arr) && arr.indexOf(v) >= 0; }

/* ========================= istek karşılama ========================= */
function doGet() {
  var K = keys_();
  return out_({ ok: true, svc: 'gidisat-bildirim', ver: VER, t: Date.now(), pub: K ? K.pub : '' });
}

function doPost(e) {
  var o;
  try {
    var raw = (e && e.postData && e.postData.contents) || '';
    if (!raw || raw.length > MAX_BODY) return out_(bad_('boyut'));
    var b = JSON.parse(raw);
    if (!b || typeof b !== 'object') o = bad_('gövde');
    else if (b.op === 'pub') o = pub_(b);
    else if (b.op === 'reg') o = reg_(b);
    else o = bad_('işlem');
  } catch (x) {
    o = bad_('hata');
  }
  return out_(o);
}

function reg_(b) {
  var del = b.m === 'DELETE', ep = s_(b.endpoint), key = PUSH_HOST_RE.test(ep) ? skey_(ep) : '', P = props_(), K, a, p, t, q, i, rec, subs, old;
  if (!key) return bad_('adres');
  if (del) { P.deleteProperty(key); return { ok: true, status: 200 }; }
  K = keys_();
  if (!K) return bad_('kurulum', 503);
  if (b.k !== undefined && b.k !== K.pub) return bad_('anahtar-uyumsuz', 409);
  a = s_(b.auth); p = s_(b.p256dh); t = b.topics; q = b.poll === undefined ? [] : b.poll;
  if (!B64U_RE.test(a) || !B64U_RE.test(p)) return bad_('anahtar');
  a = unb64u_(a); p = unb64u_(p);
  if (!a || a.length !== 16 || !point_(p)) return bad_('anahtar');
  if (!Array.isArray(t) || t.length < 1 || t.length > 50) return bad_('konular');
  for (i = 0; i < t.length; i++) if (typeof t[i] !== 'string' || !TOPIC_RE.test(t[i])) return bad_('konu');
  if (!Array.isArray(q) || q.length > 20) return bad_('konular');
  for (i = 0; i < q.length; i++) if (typeof q[i] !== 'string' || !/^gk-[0-9a-f]{24}$/.test(q[i]) || t.indexOf(q[i]) < 0) return bad_('konu');
  if (!hit_('rg', 60, 600) || !hit_('r:' + key, 20, 3600)) return bad_('sınır', 429);
  rec = { e: ep, p: b64u_(p), a: b64u_(a), t: t, q: q, u: Math.floor(Date.now() / 1000), f: 0 };
  old = P.getProperty(key);
  if (!old) {
    subs = subs_();
    if (subs.length >= MAX_SUBS) {                         /* dolu: en eski kaydı sil */
      subs.sort(function (x, y) { return (x.u || 0) - (y.u || 0); });
      P.deleteProperty(subs[0].k);
    }
  }
  P.setProperty(key, JSON.stringify(rec));
  return { ok: true, status: 200 };
}

function pub_(b) {
  var topic = s_(b.topic), title = str_(b.title, 100), msg = str_(b.msg, 1000), tags = s_(b.tags), m;
  if (!TOPIC_RE.test(topic)) return bad_('konu');
  if (!msg) return bad_('mesaj');
  if (!TAGS_RE.test(tags)) return bad_('etiket');
  if (!keys_()) return bad_('kurulum', 503);
  if (!hit_('g', 300, 600) || !hit_('t:' + topic, 60, 600)) return bad_('sınır', 429);
  m = { id: b64u_(rnd_(9)), time: Math.floor(Date.now() / 1000), event: 'message', topic: topic, message: msg };
  if (title) m.title = title;
  if (tags) m.tags = tags.split(',').filter(function (x) { return x; });
  return deliver_([m]);
}

/* iletilerin her biri: konusunu dinleyen kayıtlı telefonlara gider (aynı telefon aynı iletiyi bir kez alır) */
function deliver_(msgs) {
  var subs = subs_(), jobs = [], i, j, plain;
  for (i = 0; i < msgs.length; i++) {
    plain = u8_(JSON.stringify({ event: 'message', topic: msgs[i].topic, message: msgs[i] }));
    while (plain.length > 3800 && msgs[i].message.length > 20) {       /* push servisleri ~4 KB'a kadar kabul eder */
      msgs[i].message = msgs[i].message.slice(0, Math.floor(msgs[i].message.length * 0.8));
      plain = u8_(JSON.stringify({ event: 'message', topic: msgs[i].topic, message: msgs[i] }));
    }
    for (j = 0; j < subs.length; j++) if (has_(subs[j].t, msgs[i].topic)) jobs.push({ s: subs[j], plain: plain });
  }
  return send_(jobs);
}

/* şifrele, VAPID ile imzala, push servislerine gönder; ölü kayıtları temizle */
function send_(jobs) {
  var res = { ok: true, status: 200, sent: 0, gone: 0, fail: 0, n: jobs.length }, K = keys_(), P = props_(), reqs = [], who = [], i, j, c, r, code, job, ep, aud, body, rec, out, upd = {}, eph, o2, kk;
  if (!jobs.length) return res;
  if (!dayOk_(jobs.length)) return bad_('günlük-sınır', 429);
  eph = { d: newKey_() }; eph.pub = pubOf_(eph.d);
  for (i = 0; i < jobs.length; i++) {
    job = jobs[i]; ep = job.s.e;
    try {
      aud = /^https:\/\/[^\/]+/.exec(ep)[0];
      body = encrypt_(unb64u_(job.s.p), unb64u_(job.s.a), job.plain, eph);
      reqs.push({ url: ep, method: 'post', contentType: 'application/octet-stream', payload: Utilities.newBlob(sg_(body), 'application/octet-stream', 'p'),
        headers: { Authorization: vapid_(aud, K), 'Content-Encoding': 'aes128gcm', TTL: '3600' }, muteHttpExceptions: true, followRedirects: false });
      who.push(job.s);
    } catch (x) { res.fail++; }
  }
  for (i = 0; i < reqs.length; i += 20) {
    c = reqs.slice(i, i + 20);
    try { out = UrlFetchApp.fetchAll(c); }
    catch (x) {
      out = [];
      for (j = 0; j < c.length; j++) {
        o2 = {}; for (kk in c[j]) if (kk !== 'url') o2[kk] = c[j][kk];
        try { out.push(UrlFetchApp.fetch(c[j].url, o2)); } catch (y) { out.push(null); }
      }
    }
    for (j = 0; j < c.length; j++) {
      r = out[j]; rec = who[i + j];
      code = r ? r.getResponseCode() : 0;
      if (code >= 200 && code < 300) { res.sent++; if (rec.f) { rec.f = 0; upd[rec.k] = rec; } }
      else if (code === 404 || code === 410) { res.gone++; delete upd[rec.k]; P.deleteProperty(rec.k); rec.dead = 1; }
      else {
        res.fail++;
        if (code >= 400 && code < 500 && code !== 429) { rec.f = (rec.f || 0) + 1; if (rec.f >= 5) { P.deleteProperty(rec.k); rec.dead = 1; } else upd[rec.k] = rec; }
        if (!res.err) res.err = 'push-' + code;
      }
    }
  }
  for (j in upd) if (!upd[j].dead) { rec = upd[j]; P.setProperty(j, JSON.stringify({ e: rec.e, p: rec.p, a: rec.a, t: rec.t, q: rec.q, u: rec.u, f: rec.f })); }
  if (res.sent === 0 && res.n > 0) { res.ok = false; res.status = 502; if (!res.err) res.err = 'teslim'; }
  return res;
}

/* günlük gönderim sayacı */
function dayOk_(n) {
  var c = CacheService.getScriptCache(), k = 'd' + Math.floor(Date.now() / 86400000), v = parseInt(c.get(k) || '0', 10) || 0;
  if (v + n > DAY_LIMIT) return false;
  c.put(k, String(v + n), 90000);
  return true;
}

/* ========================= tick: zamanlayıcının ntfy.sh haberlerini telefonlara ilet ========================= */
/* Zaman tetikleyicisi (her dakika) bunu çalıştırır. Yalnızca kayıtların "poll" dediği konular okunur (zamanlayıcının yazdığı konular). */
function tick() {
  var P = props_(), subs = subs_(), cnt = {}, all, topics, cyc, now = Math.floor(Date.now() / 1000), seen, msgs = [], i, j, c, r, lines, m, chunk, sinceT, k, txt, note;
  for (i = 0; i < subs.length; i++) for (j = 0; j < (subs[i].q || []).length; j++) cnt[subs[i].q[j]] = (cnt[subs[i].q[j]] || 0) + 1;
  all = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || (a < b ? -1 : 1); });
  if (!all.length) return 'konu-yok';
  /* konu çoksa her dakika bir dilim (en çok MAX_POLL konu) okunur; her konuya en geç cyc dakikada bir uğranır, hiçbiri aç kalmaz.
     Okuma penceresi (since) uğrama aralığından uzun tutulur: ntfy'deki ileti bir sonraki uğrayışta mutlaka bulunur (aynı ileti iki kez gitmez: seen). */
  cyc = Math.ceil(all.length / MAX_POLL);
  topics = all.slice((Math.floor(now / 60) % cyc) * MAX_POLL, (Math.floor(now / 60) % cyc) * MAX_POLL + MAX_POLL);
  sinceT = now - Math.max(300, (cyc + 3) * 60);
  try { seen = JSON.parse(P.getProperty('seen') || '{}'); } catch (e) { seen = {}; }
  for (c = 0; c < topics.length; c += 40) {
    chunk = topics.slice(c, c + 40);
    try { r = UrlFetchApp.fetch(NTFY + '/' + chunk.join(',') + '/json?poll=1&since=' + sinceT, { muteHttpExceptions: true, followRedirects: false }); }
    catch (e) { continue; }
    if (r.getResponseCode() !== 200) { note = 'ntfy-' + r.getResponseCode(); continue; }
    lines = r.getContentText().split('\n');
    for (i = 0; i < lines.length; i++) {
      if (!lines[i]) continue;
      try { m = JSON.parse(lines[i]); } catch (e) { continue; }
      if (!m || m.event !== 'message' || typeof m.id !== 'string' || !/^[A-Za-z0-9_-]{4,40}$/.test(m.id) || seen[m.id] || chunk.indexOf(m.topic) < 0) continue;
      txt = typeof m.message === 'string' ? m.message.slice(0, 1500) : '';
      if (!txt) continue;
      seen[m.id] = now;
      k = { id: m.id, time: typeof m.time === 'number' ? m.time : now, event: 'message', topic: m.topic, message: txt };
      if (typeof m.title === 'string' && m.title) k.title = m.title.slice(0, 200);
      if (Array.isArray(m.tags)) k.tags = m.tags.filter(function (x) { return typeof x === 'string' && x.length <= 60; }).slice(0, 10);
      msgs.push(k);
    }
  }
  for (k in seen) if (seen[k] < now - 3600) delete seen[k];
  P.setProperty('seen', JSON.stringify(seen));
  if (msgs.length) { r = deliver_(msgs); note = 'iletildi ' + msgs.length + ' ileti, ' + r.sent + ' telefon'; }
  prune_(now);
  note = note || 'haber-yok';
  if (note !== 'haber-yok') console.log('tick: ' + note);      /* yalnızca bir şey olduysa (iletildi / ntfy hatası) Çalıştırma günlüğüne yazar */
  return note;
}

/* günde bir: uzun süredir tazelenmeyen kayıtları sil */
function prune_(now) {
  var P = props_(), last = parseInt(P.getProperty('prune') || '0', 10) || 0, subs, i;
  if (now - last < 86400) return;
  P.setProperty('prune', String(now));
  subs = subs_();
  for (i = 0; i < subs.length; i++) if ((subs[i].u || 0) < now - STALE_DAYS * 86400) P.deleteProperty(subs[i].k);
}

/* ========================= kendini sınama (Apps Script editöründen elle: işlev seçip Çalıştır) ========================= */
/* ECDSA doğrulama: yalnızca sınamalarda kullanılır */
function verify_(q, msg, sig) {
  var r = big_(sig.subarray(0, 32)), s = big_(sig.subarray(32, 64)), z = big_(sha256_(msg)), w, R;
  if (r <= B0 || r >= CN || s <= B0 || s >= CN) return false;
  w = inv_(s, CN);
  R = af_(pa_(pm_(z * w % CN, [GX, GY, B1]), pm_(r * w % CN, [q[0], q[1], B1])));
  return !!R && R[0] % CN === r;
}
/* Gerçek Apps Script ortamında şifreleme ve imzayı doğrular: RFC 8291 Ek A örnek iletisini birebir üretmeli. Sonuç: Çalıştırma günlüğü. */
function selfTest() {
  var log = [], ok = true, t, d, mine, kd, kp, sg, ua = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', au = 'BTBZMqHH6r4Tts7J_aSIgg';
  function chk(n, c) { log.push((c ? 'TAMAM ' : 'HATA  ') + n); if (!c) ok = false; }
  t = Date.now();
  d = big_(unb64u_('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'));
  chk('geçici genel anahtar (RFC)', b64u_(pubOf_(d)) === 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  chk('ECDH gizlisi (RFC)', b64u_(ecdh_(d, point_(unb64u_(ua)))) === 'kyrL1jIIOHEzg3sM2ZWRHDRB62YACZhhSlknJ672kSs');
  mine = encrypt_(unb64u_(ua), unb64u_(au), u8_('When I grow up, I want to be a watermelon'), { d: d, pub: pubOf_(d) }, unb64u_('DGv6ra1nlYgDCS1FRnbzlw'));
  chk('RFC 8291 Ek A şifreli ileti', b64u_(mine) === 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  kd = newKey_(); kp = point_(pubOf_(kd)); sg = sign_(kd, u8_('deneme'));
  chk('rastgele anahtar eğri üstünde', !!kp);
  chk('ECDSA imzası doğrulanır', !!kp && verify_(kp, u8_('deneme'), sg));
  chk('bozulmuş ileti reddedilir', !!kp && !verify_(kp, u8_('denemf'), sg));
  chk('rastgele baytlar farklı', hex_(rnd_(16)) !== hex_(rnd_(16)));
  log.push('ilk bölüm: ' + (Date.now() - t) + ' ms');
  t = Date.now(); pm_(newKey_(), [GX, GY, B1]); log.push('P-256 çarpma: ' + (Date.now() - t) + ' ms');
  t = Date.now(); encrypt_(unb64u_(ua), unb64u_(au), u8_('x'.repeat(300))); log.push('1 telefon için şifreleme (ortak geçici anahtar yok): ' + (Date.now() - t) + ' ms');
  t = Date.now(); d = { d: newKey_() }; d.pub = pubOf_(d.d); encrypt_(unb64u_(ua), unb64u_(au), u8_('x'.repeat(300)), d); log.push('ortak geçici anahtarla 1 telefon: ' + (Date.now() - t) + ' ms');
  log.push(ok ? 'HEPSİ TAMAM' : 'BAŞARISIZ');
  console.log(log.join('\n'));
  return log.join('\n');
}
/* Sahte abonelikler (rastgele adres ve anahtar) ile gerçek push servislerine bir deneme: VAPID imzasının kabul edilip edilmediği cevap kodlarından anlaşılır. */
function selfTestPush() {
  var K = keys_(), uaD = newKey_(), uaPub = pubOf_(uaD), auth = rnd_(16), hosts = ['https://web.push.apple.com/' + b64u_(rnd_(48)), 'https://fcm.googleapis.com/fcm/send/' + b64u_(rnd_(60)), 'https://updates.push.services.mozilla.com/wpush/v2/' + b64u_(rnd_(80))], out = [], jobs = [], i, r, aud, plain = u8_('{"event":"message","topic":"gk-000000000000000000000000","message":{"id":"deneme","event":"message","message":"deneme"}}');
  if (!K) return 'önce setup() çalıştırın';
  for (i = 0; i < hosts.length; i++) {
    aud = /^https:\/\/[^\/]+/.exec(hosts[i])[0];
    r = UrlFetchApp.fetch(hosts[i], { method: 'post', contentType: 'application/octet-stream', payload: Utilities.newBlob(sg_(encrypt_(uaPub, auth, plain)), 'application/octet-stream', 'p'),
      headers: { Authorization: vapid_(aud, K), 'Content-Encoding': 'aes128gcm', TTL: '60' }, muteHttpExceptions: true, followRedirects: false });
    out.push(aud + ' -> ' + r.getResponseCode() + ' ' + String(r.getContentText()).slice(0, 200));
    jobs.push({ s: { e: hosts[i], p: b64u_(uaPub), a: b64u_(auth), t: ['gk-000000000000000000000000'], k: 'sinama' }, plain: plain });
  }
  out.push('send_ -> ' + JSON.stringify(send_(jobs)));
  console.log(out.join('\n'));
  return out.join('\n');
}
/* Zamanlayıcı yolunu canlı sınar: tick() ile aynı biçimde ntfy.sh'tan okur; ayrıca rastgele bir konuya bir ileti bırakıp geri okumayı dener.
   «OKUMA TAMAM» çıkarsa GitHub zamanlayıcısının bıraktığı haberler bu araç tarafından da okunabilir demektir (asıl önemli olan budur).
   Bırakma reddedilirse (ör. Google'ın ortak adreslerine ntfy.sh kota uygular) sorun değildir: bu araç ntfy.sh'a yayın yapmaz. Sonuç: Çalıştırma günlüğü. */
function selfTestNtfy() {
  var t = 'gk-' + hex_(rnd_(12)), out = [], since = Math.floor(Date.now() / 1000) - 60, found = false, r, pc, rc, lines, i, m;
  r = UrlFetchApp.fetch(NTFY + '/' + t + '?title=' + encodeURIComponent('Araç sınaması') + '&tags=bar_chart', { method: 'post', contentType: 'text/plain; charset=utf-8', payload: 'sınama iletisi', muteHttpExceptions: true, followRedirects: false });
  pc = r.getResponseCode();
  out.push('ntfy.sh yayın -> ' + pc + ' ' + String(r.getContentText()).slice(0, 120));
  r = UrlFetchApp.fetch(NTFY + '/' + t + '/json?poll=1&since=' + since, { muteHttpExceptions: true, followRedirects: false });
  rc = r.getResponseCode();
  out.push('ntfy.sh okuma -> ' + rc + ' ' + (rc === 200 ? '' : String(r.getContentText()).slice(0, 120)));
  lines = String(r.getContentText()).split('\n');
  for (i = 0; i < lines.length; i++) {
    try { m = JSON.parse(lines[i]); } catch (e) { continue; }
    if (m && m.event === 'message' && m.topic === t && m.message === 'sınama iletisi') found = true;
  }
  out.push(rc === 200 ? 'OKUMA TAMAM: zamanlayıcı haberleri bu araçtan okunabilir' : 'OKUMA HATA: ' + rc);
  out.push(found ? 'TAMAM: bırakılan ileti geri okundu' : 'bırakıp geri okuma yapılamadı (yayın ' + pc + '); bu araç için gerekmez');
  console.log(out.join('\n'));
  return out.join('\n');
}
/* İkili gövde ve başlıkların UrlFetchApp'ten bozulmadan çıkıp çıkmadığını bir yansıtma servisiyle sınar. */
function selfTestHttp() {
  var body = encrypt_(unb64u_('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'), unb64u_('BTBZMqHH6r4Tts7J_aSIgg'), u8_('yansıma sınaması')), r, j, h, got, res = [];
  r = UrlFetchApp.fetch('https://httpbin.org/post', { method: 'post', contentType: 'application/octet-stream', payload: Utilities.newBlob(sg_(body), 'application/octet-stream', 'p'),
    headers: { Authorization: 'vapid t=abc, k=def', 'Content-Encoding': 'aes128gcm', TTL: '3600' }, muteHttpExceptions: true, followRedirects: false });
  res.push('durum ' + r.getResponseCode());
  try {
    j = JSON.parse(r.getContentText()); h = j.headers || {};
    got = String(j.data || '').replace(/^data:[^,]*;base64,/, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    res.push('gövde aynı: ' + (got === b64u_(body)) + ' (' + body.length + ' bayt gönderildi)');
    res.push('başlıklar: Authorization=' + h.Authorization + ' | Content-Encoding=' + h['Content-Encoding'] + ' | Ttl=' + (h.Ttl || h.TTL) + ' | Content-Type=' + h['Content-Type']);
  } catch (e) { res.push('cevap çözülemedi: ' + String(r.getContentText()).slice(0, 200)); }
  console.log(res.join('\n'));
  return res.join('\n');
}

/* ========================= yardımcılar ========================= */
function str_(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
function s_(v) { return typeof v === 'string' ? v : ''; }
function bad_(err, status) { return { ok: false, status: status || 400, err: err }; }
/* zaman dilimli sayaç: dilim bitince kendiliğinden silinir */
function hit_(key, limit, seconds) {
  var c = CacheService.getScriptCache(), k = key + '@' + Math.floor(Date.now() / (seconds * 1000)), n = parseInt(c.get(k) || '0', 10) || 0;
  if (n >= limit) return false;
  c.put(k, String(n + 1), seconds + 60);
  return true;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
