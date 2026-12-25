#!/usr/bin/env node
/* bolge-ek.json üreticisi (Bölge şube listesini kendiliğinden tamamlayan şifreli ek liste).

   Girdi  : gizli dosya, her satır "şube-adı kod"  (örn. "istinyepark rqm…"). Bu dosya DEPOYA GİRMEZ; bu betikte hiçbir kod yoktur.
   Çıktı  : bolge-ek.json  → {"v":1,"w":{ "<kimlik>": "<base64: iv(12) | şifreli | etiket(16)>", … }}
   Şema   : her kayıt, ÜÇ şubenin kodundan türeyen anahtarla AES-256-GCM ile şifrelenir.
              madde   = üç şubenin "ad.kod" değerleri, ada göre sıralı, "|" ile birleşik
              kimlik  = sha256("gk-bolge-ek-id|"  + madde) ilk 12 onaltılık karakter
              anahtar = sha256("gk-bolge-ek-key|" + madde)  (32 bayt)
              içerik  = "ad.kod,ad.kod,…"  (listedeki bütün şubeler; uygulamadaki bgParse biçimi)
            Uygulama (index_2.html ▸ bgEkRun) telefondaki kodlu şubelerden üçlüler kurar, kimliği eşleşen kaydı açar.
            Tek şubenin kodunu bilen kimse (müdür, personel) dosyayı AÇAMAZ; üç şubenin kodunu yalnız Bölge müdürü taşır.
   Çapalar: yalnız ilk kurulumdaki şubeler (sabit kalır, dosya büyümesin). Yeni şube eklenince yalnız İÇERİK büyür; çapa listesi değişmez.
   Kullanım: node araclar/bolge-ek/uret.js --in /yol/gizli-bolge.txt --out bolge-ek.json [--capa a,b,c,…] */
'use strict';
const fs = require('fs'), crypto = require('crypto');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const IN = arg('in', ''), OUT = arg('out', 'bolge-ek.json');
const CAPA = arg('capa', 'uskudar-extra,istinyepark,akasya,uskudar-carsi,umraniye-carsi,capitol,sariyer,ozdilek').split(',');
if (!IN) { console.error('--in gerekli (gizli şube kodu dosyası)'); process.exit(2); }
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest();
const hex = (s) => sha(s).toString('hex');
const kod = {}; const sira = [];
fs.readFileSync(IN, 'utf8').split(/\r?\n/).forEach((l) => {
  const m = /^\s*([a-z0-9-]{1,40})\s+([a-z0-9]{20,64})\s*$/.exec(l);
  if (m) { kod[m[1]] = m[2]; sira.push(m[1]); }
});
if (sira.length < 4) { console.error('en az 4 şube gerekli'); process.exit(2); }
const capa = CAPA.filter((s) => kod[s]);
if (capa.length < 3) { console.error('en az 3 çapa şube gerekli'); process.exit(2); }
const icerik = sira.map((s) => s + '.' + kod[s]).join(',');
const w = {};
for (let i = 0; i < capa.length; i++) for (let j = i + 1; j < capa.length; j++) for (let l = j + 1; l < capa.length; l++) {
  const madde = [capa[i], capa[j], capa[l]].sort().map((s) => s + '.' + kod[s]).join('|');
  const id = hex('gk-bolge-ek-id|' + madde).slice(0, 12);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', sha('gk-bolge-ek-key|' + madde), iv);
  const ct = Buffer.concat([c.update(icerik, 'utf8'), c.final()]);
  w[id] = Buffer.concat([iv, ct, c.getAuthTag()]).toString('base64');
}
fs.writeFileSync(OUT, JSON.stringify({ v: 1, w }) + '\n');
console.log('yazıldı: ' + OUT + ' · ' + Object.keys(w).length + ' kayıt · ' + sira.length + ' şube içerikte · ' + capa.length + ' çapa');
