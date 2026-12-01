# Gidişat zamanlayıcı

GitHub Actions her 5 dakikada bir `zamanlayici.js` çalıştırır; gerektiğinde ntfy ile bildirim gönderir.

- Saatlik iki hatırlatma (şubedeki herkese): her saat başı «MMA oylaması…», 10 dakika sonra «Google yorumu…».
  Cadde 09–20 (Pazar 11–19), AVM 10–22.
- «Son durum raporunu yükle» (yalnız müdür ve müdür yardımcısına, o gün yükleme yapılmadıysa):
  açılışta bir kez; yükleme saati (Cadde 10:30, Pazar 12:00, AVM 11:30) geçince kapanışa kadar 15 dakikada bir.

Aynı bildirim ikinci kez gitmez: betik, ntfy'deki kayıtlara bakar.
Mağaza kodu, konu adı ve adres günlüklere hiçbir zaman yazdırılmaz.

## Açma / kapama: `ayar.json`

Bu dosya gizli değildir; hangi bildirimlerin gideceğini belirler. `saatlik`: saatlik hatırlatmalar. `yukle`: «Son durum raporunu yükle» hatırlatması
(uygulamanın müdür konusuna abone olan sürümü yayına çıkınca açılır).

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

`tur`: `AVM` ya da `Cadde`. Kodu olmayan mağaza (`"k": ""`) atlanır.

## Deneme

Actions → Zamanlayici → Run workflow → «Kuru çalışma» işaretli: hiçbir şey göndermez, kaç bildirim gideceğini yazar.
