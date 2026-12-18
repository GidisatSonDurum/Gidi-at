# Gidişat zamanlayıcı

GitHub Actions saatte 18 kez (yuvarlak olmayan dakikalarda) `zamanlayici.js` çalıştırır; gerektiğinde ntfy ile bildirim gönderir.
GitHub tetiklemeleri seyrek gelebildiği için gün sonu özetinin penceresi 3 saattir (gece yarısını geçmez).

- Saatlik iki hatırlatma (şubedeki herkese): her saat başı «MMA oylaması…», 10 dakika sonra «Google yorumu…».
  Cadde 09–20 (Pazar 11–19), AVM 10–22.
  GitHub tetiklemeleri seyrek gelebildiği için bu hatırlatmalar önümüzdeki 4 saat için ntfy'ye «şu saatte ilet» diye bırakılır
  (`delay`); ntfy saatinde iletir. Bırakılmış bir hatırlatma geri alınamaz: `saatlik: false` yapılsa bile en çok 4 saat içinde giden olabilir.
- «Son durum raporunu yükle» (yalnız müdür ve müdür yardımcısına, o gün yükleme yapılmadıysa):
  açılışta bir kez; yükleme saati (Cadde 10:30, Pazar 12:00, AVM 11:30) geçince kapanışa kadar 15 dakikada bir.
- Gün sonu özeti: mağaza kapandıktan 15 dakika sonra o mağazanın herkesine (Cadde 20:15, Pazar 19:15, AVM 22:15),
  22:20'de bölge müdürüne 8 şubenin tek mesajı.

Aynı bildirim ikinci kez gitmez: betik, ntfy'deki kayıtlara bakar.
Mağaza kodu, konu adı ve adres günlüklere hiçbir zaman yazdırılmaz.

## Gün sonu özeti nasıl çalışır

`gunsonu.js`, canlı uygulamayı başsız tarayıcıda Bölge kipinde açar ve `window.gkOzet()` ile «Bugün» ekranındaki kutuların yazısını
AYNEN okur. Rakamları hiçbir yerde yeniden hesaplamaz: bildirimdeki her sayı ekrandaki kutudan gelir, bu yüzden ikisi ayrışamaz.
Bir mağazanın verisi (Excel) gelmediyse o mağazaya özet gitmez. Bölge özeti, tüm şubeler hazır değilse 30 dakika bekler,
sonra «veri alınamadı» notuyla gider.

## Açma / kapama: `ayar.json`

Bu dosya gizli değildir; hangi bildirimlerin gideceğini belirler.

- `saatlik`: saatlik hatırlatmalar.
- `yukle`: «Son durum raporunu yükle» hatırlatması (uygulamanın müdür konusuna abone olan sürümü yayına çıkınca açılır).
- `gunsonu`: gün sonu özeti (canlı uygulamada `gkOzet` varken açılır).
- `yoklama`: gerçek veriyle bir deneme. Kimseye bildirim GİTMEZ; iki örnek özet yalnızca gizli bir deneme konusuna yazılır,
  günlüğe yalnız sayılar düşer. Açık kalsa da 30 dakikada en çok bir kez çalışır.

## Gizli ayar: `STORES_JSON`

Settings → Secrets and variables → Actions → New repository secret. Adı `STORES_JSON`, değeri:

```json
{
  "db": "https://<firebase-adresi>.firebasedatabase.app",
  "stores": [
    { "s": "akasya", "ad": "Akasya", "tur": "AVM", "k": "<mağaza kodu>" }
  ]
}
```

`tur`: `AVM` ya da `Cadde`. Kodu olmayan mağaza (`"k": ""`) bildirim almaz, ama Bölge bağlantısında sırası korunur.
Yeni bir mağazanın kodu gelince `STORES_JSON` ve Bölge bağlantısı birlikte güncellenir: Bölge özetinin konusu kodların listesinden türer.

## Yeni şube eklemek: ikinci gizli ayar `STORES_EXTRA_JSON`

GitHub, kaydedilmiş bir gizli ayarın değerini bir daha göstermez; bu yüzden `STORES_JSON` yeni şube için baştan yazılmak zorunda kalmasın diye
yalnız YENİ şubeler ikinci bir gizli ayara yazılır. Adı `STORES_EXTRA_JSON`, değeri `stores` ile aynı biçimde:

```json
{ "stores": [ { "s": "ifm", "ad": "İFM", "tur": "AVM", "k": "<mağaza kodu>" } ] }
```

- Bu şubeler `STORES_JSON`'daki şubelerin SONUNA eklenir (Bölge bağlantısında da sonda durur). Bölge özetinin konusu bütün kodlardan türediği için
  Bölge uygulamasına eklenen her yeni şube bu ayara da yazılmalıdır; yoksa Bölge'ye 22:20 özeti ulaşmaz.
- Ana ayarda zaten olan şube atlanır. Hatalı satır (kısa ad, `tur`, `ad` ya da 20–64 karakterlik küçük harf/rakam kodu bozuksa) yok sayılır ve günlüğe «Uyarı: …» yazılır;
  zamanlayıcı DURMAZ, mevcut şubelerin bildirimleri kesilmez. Ayar yoksa hiçbir şey değişmez.
- Çalıştığını görmek için günlükteki «mağaza N» sayısına bakılır (ek şube kodluysa N bir artar).

## Deneme

Actions → Zamanlayici → Run workflow → «Kuru çalışma» işaretli: hiçbir şey göndermez, kaç bildirim gideceğini yazar.
