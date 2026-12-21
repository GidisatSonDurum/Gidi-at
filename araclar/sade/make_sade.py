#!/usr/bin/env python3
# index_2.html -> onizleme-sade.html  (yalnız önizleme: canlı uygulama değişmez)
# Kullanım: make_sade.py <repo klasörü>
import sys, os, re

repo = sys.argv[1]
src = open(os.path.join(repo, 'index_2.html'), encoding='utf-8').read()
css = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sade.css'), encoding='utf-8').read().strip()
out = src

def sub1(old, new, what):
    global out
    n = out.count(old)
    if n != 1:
        sys.exit('HATA: «%s» %d kez bulundu (1 olmalı)' % (what, n))
    out = out.replace(old, new)

# 1) Önizleme kipi: bu dosyada mağaza linki (gk=) ve Bölge linki her zaman «yalnız okuyan» önizlemedir; GSM kapısı çıkmaz.
sub1("var PRV = (function(){ var m = /[?&]onizle=(m|p)(?=[&#]|$)/.exec(String(location.search)); return m ? m[1] : ''; })();",
     "var PRV = (function(){ var s = String(location.search), m = /[?&]onizle=(m|p)(?=[&#]|$)/.exec(s); if (m) return m[1]; if (/[?&]bolge=/.test(s) || /[?&]s=bolge(?=[&#]|$)/.test(s)) return 'b'; return /[?&#]gk=/.test(s + String(location.hash)) ? 'm' : ''; })();",
     'PRV')

sub1("b.textContent = '👁 Önizleme · ' + (PRV === 'p' ? 'personel' : 'müdür') + ' görünümü · hiçbir şey kaydedilmez';",
     "b.textContent = '👁 Önizleme · ' + (PRV === 'p' ? 'personel' : (PRV === 'b' ? 'bölge' : 'müdür')) + ' görünümü · hiçbir şey kaydedilmez';",
     'önizleme çubuğu yazısı')

# 2) Sade sınıfı, sayfa çizilmeden önce (bu önizlemede varsayılan açık)
sub1("  window.__gkTema(t);\n})();",
     "  window.__gkTema(t);\n  try { var sq = JSON.parse(window.localStorage.getItem('gk_pref') || 'null'); if (!sq || sq.sd !== false) D.classList.add('sade'); } catch(e){ D.classList.add('sade'); }\n})();",
     'tema başlangıcı')

# 3) Tercih varsayılanları: sade açık; kutlama, söz, özel gün, madalya kapalı; hareket sakin
sub1("hrk:'normal', yz:'n', sk:'rahat', ac:'son', sp:'can', rk:false, yk:false, qs:false, qa:23, qb:7, ust:false, kut:true, soz:true, ozg:true, mfx:true,",
     "hrk:'sakin', yz:'n', sk:'rahat', ac:'son', sp:'can', rk:false, yk:false, qs:false, qa:23, qb:7, ust:false, kut:false, soz:false, ozg:false, mfx:false, sd:true,",
     'PF varsayılanları')
sub1("function prefLoad(){\n  var o = null;",
     "function sadeForce(){ PF.kut = false; PF.soz = false; PF.ozg = false; PF.mfx = false; PF.hrk = 'sakin'; }\nfunction prefLoad(){ prefLoad0(); if (PF.sd) sadeForce(); }\nfunction prefLoad0(){\n  var o = null;",
     'prefLoad')
sub1("var FUN_BOOL = ['rk', 'yk', 'qs', 'ust', 'soz', 'ozg', 'kut', 'mfx'];",
     "var FUN_BOOL = ['rk', 'yk', 'qs', 'ust', 'soz', 'ozg', 'kut', 'mfx', 'sd'];",
     'FUN_BOOL')
sub1("  c.toggle('mfx', !!PF.mfx);                                                 /* madalya efektleri */",
     "  c.toggle('mfx', !!PF.mfx);                                                 /* madalya efektleri */\n  c.toggle('sade', !!PF.sd);                                                 /* sade görünüm */",
     'funApply')
sub1("  if (k === 'mfx'){ funApply(); fxPref(); }",
     "  if (k === 'mfx'){ funApply(); fxPref(); }\n  if (k === 'sd'){                                                           /* sade görünüm: açılınca süsler kapanır; kapanınca eski varsayılanlar döner */\n    if (PF.sd) sadeForce(); else { PF.kut = true; PF.soz = true; PF.ozg = true; PF.mfx = true; PF.hrk = 'normal'; }\n    prefSave(); funApply(); try { fxPref(); } catch(e){} try { funDecoRefresh(); } catch(e){} funRelayout();\n  }",
     'funSw')

# 4) Ayarlar > Görünüm: «Sade görünüm» anahtarı en üstte
sub1("    + '</div><div class=\"swlist\">'\n    + swRow('rk', 'Renk körlüğü uyumlu renkler',",
     "    + '</div><div class=\"swlist\">'\n    + swRow('sd', 'Sade görünüm', 'Süsleri, parlamaları ve renk dolgularını kaldırır; hareketi sakinleştirir.')\n    + swRow('rk', 'Renk körlüğü uyumlu renkler',",
     'Görünüm anahtarları')

# 5) Stil
anchor = "white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.25)}\n</style>"
sub1(anchor, "white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.25)}\n" + css + "\n</style>", 'stil sonu')

# 6) Önizleme dosyasında «Yeni sürüm hazır» çıkmasın; başlık
sub1("var FUN_BUILD = 106;", "var FUN_BUILD = 99999;", 'FUN_BUILD')
sub1("<title>Şube Gidişat</title>", "<title>Şube Gidişat · Sade önizleme</title>", 'başlık')

# 7) Bu dosyanın ne olduğunu belli et
out = out.replace("<!DOCTYPE html>\n", "<!DOCTYPE html>\n<!-- ÖNİZLEME: index_2.html'den make_sade.py ile üretilir; hiçbir yerden bağlantı verilmez. Canlı uygulama değildir. -->\n", 1)

open(os.path.join(repo, 'onizleme-sade.html'), 'w', encoding='utf-8').write(out)
print('onizleme-sade.html yazıldı: %d bayt' % len(out.encode('utf-8')))
