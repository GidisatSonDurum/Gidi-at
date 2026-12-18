# Gidişat Bildirim Aracı (v2)

Uygulamaların telefon bildirimlerini gönderen küçük bir Google Apps Script web uygulaması. Kaynağı `Code.gs`. Bildirimi **kendisi** gönderir (Web Push: RFC 8030 iletim, RFC 8291 şifreleme, RFC 8292 VAPID), doğrudan Apple / Google / Mozilla bildirim servislerine. Ücretsizdir, hesap açtırmaz.

## Neden var?

16 Aralık 2026'dan itibaren ntfy.sh, başka sitelerin sayfalarından (tarayıcıdan) yapılan yayın ve Web Push kaydı isteklerini reddediyor (HTTP 403); Google'ın ortak sunucu adreslerinden gelen gönderimleri de kota doldu diye (429) geri çeviriyor. Uygulamalar GitHub Pages'te çalıştığı için eski yol işlemez oldu. Bu araç ntfy.sh'a gönderim için bağımlı değildir.

## Ne yapar?

Tek adres (`/exec`). İstek `text/plain` gövdesinde JSON gelir (tarayıcıda ön kontrol isteği gerekmez). Cevap her zaman JSON: `{"ok":true|false,"status":<kod>,"err":"…","sent":n}`.

- **reg**: telefonun bildirim aboneliğini kaydeder / siler.
  `{"op":"reg","m":"POST","endpoint":…,"auth":…,"p256dh":…,"topics":[…],"poll":[…],"k":"<VAPID genel anahtarı>"}` ve `{"op":"reg","m":"DELETE","endpoint":…}`.
  `topics`: telefonun dinlediği konular (en çok 50). `poll`: bunların içinden zamanlayıcının ntfy.sh'a bıraktığı konular (en çok 20). `k`: istemcinin bildiği anahtar; araçtakiyle uyuşmazsa `409 anahtar-uyumsuz` döner (telefon eski anahtarla abone kalmış demektir; uygulama bunu kendisi onarır).
- **pub**: bir konuya haber yazar; o konuyu dinleyen kayıtlı telefonlara şifreli push gider.
  `{"op":"pub","topic":…,"title":…,"msg":…,"tags":…}`. Dinleyen telefon yoksa `ok:true, sent:0`; telefonlara hiç ulaşılamazsa `ok:false, status:502`.
- **tick**: her dakika çalışan zaman tetikleyicisi. GitHub zamanlayıcısı (`zamanlayici/`) hatırlatma ve özetleri hâlâ ntfy.sh'a bırakır (değişmedi). Araç, kayıtlardaki `poll` konularını ntfy.sh'tan okur (`poll=1&since=şimdi-5dk`) ve aynı telefonlara iletir. Aynı haber iki kez gitmez. 60'tan fazla konu varsa her dakika bir dilim okunur, hiçbir konu aç kalmaz.

Telefona giden içerik ntfy biçimindedir (`{event:"message", topic, message:{id,time,topic,message,title,tags}}`); bu yüzden `sw.js` ve `sw-sy.js` aynen çalışır.

## Güvenlik ve sınırlar

- Konu adı yalnızca uygulamanın ürettiği biçimde olabilir: `gk-<24 hex>`, `sy-<24 hex>`, `syt-<24 hex>` (tahmin edilemez, 96 bit).
- Push adresi yalnızca bilinen servislerden olabilir (Apple, Google FCM, Mozilla, Windows). Anahtarlar eğri üstünde olmalı.
- VAPID **özel** anahtarı yalnızca bu projenin Script Properties'inde durur (`setup` üretir); koda ve depoya yazılmaz. Genel anahtar GET ile okunur ve istemcilerde (`PUSH_VAPID`, SY Panel `VAPID`) yazılıdır.
- Başlık en çok 100, mesaj en çok 1000 karakter; gövde en çok 6000 karakter.
- Hız sınırı: toplam 600 sn'de 300 yayın, konu başına 600 sn'de 60 yayın; kayıt için toplam 600 sn'de 60, adres başına saatte 20. Günlük en çok 18.000 push (Apps Script günlük 20.000 UrlFetch sınırının altında).
- En çok 400 telefon kaydı; dolunca en eski silinir. 90 gündür tazelenmeyen kayıt silinir. Servis "yok / süresi doldu" (404, 410) derse kayıt hemen silinir.
- `/exec` adresi sayfa kaynağında görünür (herkese açık). Kötüye kullanım yukarıdaki doğrulama ve sınırlarla sınırlıdır.

## Kurulum / yeniden dağıtım

1. <https://script.google.com> adresinde yeni proje aç (ad: Gidişat Bildirim Aracı), `Code.gs` içeriğini yapıştır. Proje ayarlarında saat dilimi: Europe/Istanbul.
2. Editörde `setup` işlevini bir kez çalıştır (VAPID anahtarını üretir; çıkan genel anahtar istemcilerdeki `PUSH_VAPID` / `VAPID` ile aynı olmalı).
3. Dağıt → Yeni dağıtım → Web uygulaması: "Şu kullanıcı olarak çalıştır: Ben", "Erişimi olanlar: Herkes". İlk seferde Google izin ister (yalnızca "harici bir hizmete bağlan"). Onayla.
4. Tetikleyiciler → Tetikleyici ekle: işlev `tick`, dağıtım "Ana (Head)", olay kaynağı "Zamana dayalı", "Dakika zamanlayıcı", "Her dakika".
5. Çıkan `https://script.google.com/macros/s/…/exec` adresini şu dosyalara yaz:
   - `index_2.html`: `var RELAY = '…';`
   - `tum-kalemler-sy.html`: `const RELAY='…';`
   - `aylik-cihaz-gelirleri.html`, `gelir-getirenler.html`, `sorgu.html`, `tk-sy-icerik.html`: `var SY_RELAY='…';`
6. Kodu değiştirirsen aynı dağıtımı "Dağıtımı yönet → düzenle → Yeni sürüm" ile güncelle; **adres değişmez**. Yeni dağıtım oluşturursan adres değişir ve yukarıdaki 6 dosyayı güncellemen gerekir. Anahtarı (`vd`/`vp` Script Properties) silersen tüm telefonlar yeniden kaydolmak zorunda kalır (uygulama açılınca bunu kendisi yapar).

Sağlık kontrolü: adresi tarayıcıda aç, `{"ok":true,"svc":"gidisat-bildirim","ver":2,"pub":"B…"}` görmelisin.

## Sınama işlevleri (editörden elle: işlevi seç, Çalıştır, sonucu Yürütme günlüğünde oku)

- `selfTest`: şifreleme ve imza (RFC 8291 Ek A örneğini birebir üretmeli). Sonunda `HEPSİ TAMAM`.
- `selfTestHttp`: ikili gövde ve başlıkların UrlFetchApp'ten bozulmadan çıktığı.
- `selfTestPush`: sahte abonelikle gerçek push servisleri; VAPID imzası kabul ediliyorsa 400/404/410 gibi "abonelik geçersiz" cevapları döner (imza hatası 401/403 olurdu).
- `selfTestNtfy`: ntfy.sh'tan okumanın çalıştığını gösterir (`OKUMA TAMAM`): zamanlayıcı haberlerinin yolu. Rastgele bir konuya ileti bırakmayı da dener; Google'ın ortak adreslerinden bırakma günlük kota yüzünden reddedilebilir (429), bu araç için sorun değildir.

`tick` yalnızca bir şey olunca (haber iletildi ya da ntfy.sh hata verdi) Yürütme günlüğüne yazar. Çalıştığını editörde «Yürütmeler» sayfasından da görürsün (her dakika bir satır, durum «Tamamlandı»).

## Bilinen sınırlar

- ntfy.sh uygulamasıyla (eski yöntem) dinleyen telefonlar, sayfalardan yayınlanan haberleri artık almaz; zamanlayıcının haberlerini almaya devam eder. Uygulamanın kendi bildirimi (Ayarlar → «Uygulama kapalıyken de haber gelsin») bu araçla çalışır.
- Zamanlayıcı haberleri en çok bir dakika gecikmeyle gelir (tick her dakika). Sayfalardan yayınlanan haberler (pub) anında gider.
- iPhone'da bildirim yalnızca ana ekrana eklenmiş uygulamadan çalışır (iOS 16.4+). Güncellemeden sonra uygulamayı bir kez açmak yeter: eski kayıt kendiliğinden yenilenir.
