# Taşma denetimi (yazı kayması / üst üste binme)

Uygulamayı gerçek telefon genişliklerinde, uzun isimler ve büyük rakamlarla açıp taşan, kesilen, üst üste binen yerleri bulur.
Firebase sahtelenir (bellekte); canlı veriye hiç dokunmaz, yazma isteği olursa sayar.

Kullanım (Playwright + Chrome gerekir):

    node aud_run.js http://127.0.0.1:8000 index_2.html --w 320,360,390,430 --font def,roboto --fz n,b,x \
        --data gercek,asiri --role m,p --screens gid,gir,krt,set,hub --tag deneme

- `--w` genişlik (px) · `--fz` yazı boyutu (n normal, b büyük, x çok büyük) · `--font` yazı tipi
- `--data` sample (kısa örnek) / gercek (rakamlar ×3) / asiri (rakamlar ×40, en uzun isimler)
- `--role` m müdür, p personel · `--screens` gid Gidişat, gir Giriş, krt Kritik, set Ayarlar, hub Hızlı erişim
- çıktı: `cikti/<tag>/` (TASMA_CIKTI ile değişir); bulgular `aud_lint.js` ile üretilir (taşma, kesilme, üst üste binme, dar dokunma alanı)
