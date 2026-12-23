#!/usr/bin/env python3
# index_2.html -> onizleme-sade.html  (yalnız önizleme: canlı uygulama değişmez)
# İçerik: Sade görünüm + Adil sıralama (üst sınır %100, hak edilen madalya, kalem sayacı) + Kompakt giriş (kompakt.py / kompakt.css)
#         + Yalın düzen (oneri.py / oneri.css: Hızlı erişimde Kampanyalar karosu, üst sekmeler, kartta geride kalanlar, Kritik açıklaması (i) içinde)
#         + İstek 2 (istek2.py / istek2.css: yeni Tablo, Sadece kritik, MMA sekmesi, Veri Girişi yazısı, daha kompakt giriş)
# Kullanım: make_sade.py <repo klasörü>
import sys, os, re
sys.dont_write_bytecode = True

repo = sys.argv[1]
src = open(os.path.join(repo, 'index_2.html'), encoding='utf-8').read()
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import kompakt
import oneri
import istek2
css = open(os.path.join(here, 'sade.css'), encoding='utf-8').read().strip() + '\n' + open(os.path.join(here, 'adil.css'), encoding='utf-8').read().strip() + '\n' + kompakt.css() + '\n' + oneri.css() + '\n' + istek2.css()
out = src

def subN(old, new, what, cnt=1):
    global out
    n = out.count(old)
    if n != cnt:
        sys.exit('HATA: «%s» %d kez bulundu (%d olmalı)' % (what, n, cnt))
    out = out.replace(old, new)

def sub1(old, new, what):
    subN(old, new, what, 1)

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
     "hrk:'sakin', yz:'n', sk:'rahat', ac:'son', sp:'can', rk:false, yk:false, qs:false, qa:23, qb:7, ust:false, kut:false, soz:false, ozg:false, mfx:false, sd:true, adil:true,",
     'PF varsayılanları')
sub1("function prefLoad(){\n  var o = null;",
     "function sadeForce(){ PF.kut = false; PF.soz = false; PF.ozg = false; PF.mfx = false; PF.hrk = 'sakin'; }\nfunction prefLoad(){ prefLoad0(); if (PF.sd) sadeForce(); }\nfunction prefLoad0(){\n  var o = null;",
     'prefLoad')
sub1("var FUN_BOOL = ['rk', 'yk', 'qs', 'ust', 'soz', 'ozg', 'kut', 'mfx'];",
     "var FUN_BOOL = ['rk', 'yk', 'qs', 'ust', 'soz', 'ozg', 'kut', 'mfx', 'sd', 'adil'];",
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
_fb = re.search(r"var FUN_BUILD = (\d+);", out)                           # canlı sürüm numarası değişse de önizleme hep 99999 sayılır (güncelleme çubuğu çıkmaz)
if not _fb: sys.exit('HATA: FUN_BUILD bulunamadı')
sub1(_fb.group(0), "var FUN_BUILD = 99999;", 'FUN_BUILD')
sub1("<title>Şube Gidişat</title>", "<title>Şube Gidişat · Yeni sürüm önizleme</title>", 'başlık')

# 8) ADİL SIRALAMA -------------------------------------------------------------------------------------------------------
#    (a) Genel %'de her başlık en fazla %100 sayılır (fazla satış başka başlığın eksiğini kapatmaz)
#    (b) madalya · taç · podyum · bölge ödülü yalnız Genel % >= MEDAL_MIN (90) olana; altındakilerde sıra numarası düz görünür
#    (c) kartta «n/11 hedefte» satırı ve Genel % durum rengiyle (hedefte / sınırda / geride)
sub1("function score(p, keys){",
     "/* ADİL SIRALAMA (önizleme): üst sınır %100; madalya/taç/podyum/ödül yalnız Genel % >= MEDAL_MIN olana */\n"
     "var MEDAL_MIN = 90;\n"
     "function adil(){ try { return !!PF.adil; } catch(e){ return false; } }\n"
     "function gcap(){ return adil() ? 100 : GCAP; }\n"
     "function okAv(av){ return !adil() || av >= MEDAL_MIN - 1e-9; }              /* av: Genel % sayı */\n"
     "function earned(S, n){ return okAv(n ? S / n : 0); }\n"
     "function gstat(S, n){ return n ? (S / n >= 99.95 ? 'good' : (S / n >= MEDAL_MIN ? 'warn' : 'bad')) : ''; }\n"
     "function score(p, keys){",
     'adil yardımcıları')
sub1("S += Math.min(GCAP, m.p); n++;", "S += Math.min(gcap(), m.p); n++;", 'score üst sınır')

# rozet: ok === false ise sıra numarası görünür, madalya/altın yok
sub1("function setBadge(w, rank, frac){\n  var label, ring = frac == null ? '' : ringHTML(frac);\n  w.innerHTML = ring + '<span class=\"rk' + (rank >= 1 && rank <= 3 ? ' t' + rank : '') + '\">' + rank + '</span>'; label = rank + '. sıra';",
     "function setBadge(w, rank, frac, ok){                                       /* ok === false: sıra numarası görünür ama madalya/altın yok (adil sıralama) */\n  var label, ring = frac == null ? '' : ringHTML(frac), top = ok !== false && rank >= 1 && rank <= 3;\n  w.innerHTML = ring + '<span class=\"rk' + (top ? ' t' + rank : '') + '\">' + rank + '</span>'; label = rank + '. sıra';",
     'setBadge 1')
sub1("w.setAttribute('data-rank', rank);\n  fxBadge(w, rank);\n}",
     "w.setAttribute('data-rank', rank);\n  if (ok === false) w.setAttribute('data-e', '0'); else w.removeAttribute('data-e');\n  fxBadge(w, top ? rank : 0);\n}",
     'setBadge 2')

# kart başlığı: Genel % durum rengi + «n/11 hedefte»
sub1("  var g = score(o, ALL);\n  setCu(c.score, fg(g), g.n ? g.S / g.n : 0, 'pct1');",
     "  var g = score(o, ALL);\n  setCu(c.score, fg(g), g.n ? g.S / g.n : 0, 'pct1');\n  if (adil() && g.n){ c.score.classList.add(gstat(g.S, g.n)); $('.psc', btn).insertAdjacentHTML('beforeend', '<span class=\"phit\">' + g.c.good + '/' + g.n + ' hedefte</span>'); }",
     'kart başlığı')

# sıra haberi (personel): hak edilmemiş yükselişte «Birinci oldun / N. sıraya çıktın» denmez
sub1("function funRankNote(was, now, names){\n  var up = now < was, t, s;\n  if (up){",
     "function funRankNote(was, now, names){\n  var up = now < was, t, s, me0 = (E.me != null && V.kisiler[E.me]) ? V.kisiler[E.me] : null, g0;\n  if (up && me0){ g0 = score(me0, ALL); if (!earned(g0.S, g0.n)) return; }          /* adil sıralama: Genel %90 altındaki kişiye yükseliş tebriği çıkmaz */\n  if (up){",
     'sıra haberi')

# şube genel gidişat kutusu: Genel % durum rengi (kartlarla aynı kural)
sub1("  setCu($('#stscore'), fg(g), g.n ? g.S / g.n : 0, 'pct1');\n  kpInit('#store');",
     "  setCu($('#stscore'), fg(g), g.n ? g.S / g.n : 0, 'pct1');\n  if (adil() && g.n) $('#stscore').classList.add(gstat(g.S, g.n));\n  kpInit('#store');",
     'şube kutusu rengi')

# Gidişat kartları (şube) ve Bölge personel bölümleri: madalya + r1/r2/r3 yalnız hak edene
subN("    setBadge(c.bdg, o.rank, g.n ? g.S / g.n / 100 : 0);\n    if (o.rank >= 1 && o.rank <= 3) c.root.classList.add('r' + o.rank);",
     "    setBadge(c.bdg, o.rank, g.n ? g.S / g.n / 100 : 0, earned(g.S, g.n));\n    if (earned(g.S, g.n) && o.rank >= 1 && o.rank <= 3) c.root.classList.add('r' + o.rank);",
     'kart sırası (şube + Bölge)', 2)

# Günlük (yapılması gereken) kartları
sub1("    var p = V.kisiler[o.i];\n    var root = el('section', 'pc dc stg' + (o.rank <= 3 ? ' r' + o.rank : ''));",
     "    var p = V.kisiler[o.i], gg = score(p, ALL), okg = earned(gg.S, gg.n);\n    var root = el('section', 'pc dc stg' + (okg && o.rank <= 3 ? ' r' + o.rank : ''));",
     'günlük kartlar 1')
sub1("    setBadge($('.bdg', root), o.rank);\n    list.appendChild(root); phMark(root, p.adT, '');",
     "    setBadge($('.bdg', root), o.rank, null, okg);\n    list.appendChild(root); phMark(root, p.adT, '');",
     'günlük kartlar 2')

# Tablo
sub1("rank:bg ? (+bg.getAttribute('data-rank') || 0) : 0, name:dtxt(card, '.pname'),",
     "rank:bg ? (+bg.getAttribute('data-rank') || 0) : 0, ok:!(bg && bg.getAttribute('data-e') === '0'), name:dtxt(card, '.pname'),",
     'tablo okuma')
sub1("var bd = isS ? '<span class=\"bd sb\">' + (o.sico || '') + '</span>' : '<span class=\"bd r' + (rk <= 3 ? rk : 0) + '\">' + rk + '</span>';",
     "var tp = rk <= 3 && o.ok !== false, bd = isS ? '<span class=\"bd sb\">' + (o.sico || '') + '</span>' : '<span class=\"bd r' + (tp ? rk : 0) + '\">' + rk + '</span>';",
     'tablo rozet')
sub1("(!isS && rk <= 3 ? ' top' + rk : '')", "(!isS && tp ? ' top' + rk : '')", 'tablo satır sınıfı')

# Kritik Başlıklar
sub1("return { name:name, avg:fg(g), cells:K5.map(", "return { name:name, avg:fg(g), ok:earned(g.S, g.n), cells:K5.map(", 'kritik satır')
sub1("(rk <= 3 ? ' t' + rk : '')", "(rk <= 3 && r.ok !== false ? ' t' + rk : '')", 'kritik rozet')

# Açılış podyumu: ilk üçün hepsi hak etmediyse çıkmaz
sub1("  for (i = 0; i < 3; i++){ if (!score(V.kisiler[gi[i].i], ALL).n) return false; }          /* hedefi girilmemiş kişiler podyuma çıkmaz */",
     "  for (i = 0; i < 3; i++){ if (!score(V.kisiler[gi[i].i], ALL).n) return false; }          /* hedefi girilmemiş kişiler podyuma çıkmaz */\n"
     "  for (i = 0; i < 3; i++){ var pg = score(V.kisiler[gi[i].i], ALL); if (!earned(pg.S, pg.n)) return false; }          /* adil sıralama: ilk üçün hepsi Genel %90+ değilse podyum çıkmaz */",
     'podyum')

# Tüm Bölge Geneli: Genel % ve hedefte sayısı kayıttaki başlık yüzdelerinden bu cihazda hesaplanır (yayını yapan cihazın sınırından bağımsız)
sub1("    out.push({ i:i, ad:tgStr(r[0], 40), gt:tgStr(r[1], 8) || '–', av:(typeof r[2] === 'number' && isFinite(r[2])) ? r[2] : 0, gd:(typeof r[3] === 'number' && isFinite(r[3])) ? r[3] : 0,\n      mm:tgArr(r[4]) ? [tgStr(r[4][0], 6), tgStr(r[4][1], 6), /^[gwb]$/.test(r[4][2]) ? r[4][2] : ''] : null, h:h });",
     "    out.push(tgFix({ i:i, ad:tgStr(r[0], 40), gt:tgStr(r[1], 8) || '–', av:(typeof r[2] === 'number' && isFinite(r[2])) ? r[2] : 0, gd:(typeof r[3] === 'number' && isFinite(r[3])) ? r[3] : 0,\n      mm:tgArr(r[4]) ? [tgStr(r[4][0], 6), tgStr(r[4][1], 6), /^[gwb]$/.test(r[4][2]) ? r[4][2] : ''] : null, h:h }));",
     'tgParse')
sub1("/* kayıttan gelen özet yabancı veridir: tür ve uzunluk denetlenir; metinler ekrana yalnız esc() ile basılır */",
     "function tgFix(q){                                                           /* adil sıralama: Genel % ve hedefte sayısı, kayıttaki başlık yüzdelerinden bu cihazda yeniden hesaplanır */\n"
     "  var S = 0, n = 0, g = 0, i, c, x;\n"
     "  if (!adil()) return q;\n"
     "  for (i = 0; i < q.h.length; i++){\n"
     "    c = q.h[i]; if (!c) continue;\n"
     "    x = parseFloat(String(c[0]).replace('%', '').replace(/\\./g, '').replace(',', '.'));\n"
     "    if (!isFinite(x)) continue;\n"
     "    S += Math.min(gcap(), x); n++; if (c[1] === 'g') g++;\n"
     "  }\n"
     "  if (n){ q.av = Math.round(S / n * 1000) / 1000; q.gd = g; q.gt = f1(S, n); }\n"
     "  return q;\n"
     "}\n"
     "/* kayıttan gelen özet yabancı veridir: tür ve uzunluk denetlenir; metinler ekrana yalnız esc() ile basılır */",
     'tgFix')
sub1("  var r = o.rank, top = r <= TG_TOP, open = !!TG.open[o.key], st = bgName(o.sl);\n  return '<div class=\"pc tg-pc' + (top ? ' tg-top' : '') + (r <= 3 ? ' stg r' + r : '') + (o.me ? ' tg-me' : '')",
     "  var r = o.rank, ok = okAv(o.p.av), top = r <= TG_TOP && ok, open = !!TG.open[o.key], st = bgName(o.sl);\n  return '<div class=\"pc tg-pc' + (top ? ' tg-top' : '') + (r <= 3 && ok ? ' stg r' + r : '') + (o.me ? ' tg-me' : '')",
     'tgRowHTML 1')
sub1("    + (r === 1 ? '<div class=\"marq\" aria-hidden=\"true\"></div>' : '')", "    + (r === 1 && ok ? '<div class=\"marq\" aria-hidden=\"true\"></div>' : '')", 'tgRowHTML 2')
sub1("<span class=\"bdg\" data-r=\"' + r + '\" data-f=\"'", "<span class=\"bdg\" data-r=\"' + r + '\" data-e=\"' + (ok ? 1 : 0) + '\" data-f=\"'", 'tgRowHTML 3')
sub1("if (o.rank <= TG_TOP) topN++; });", "if (o.rank <= TG_TOP && okAv(o.p.av)) topN++; });", 'tgRender topN')
sub1("'<p class=\"tg-go\">' + (mine.rank <= TG_TOP ? 'Ödül sırasındasın, tebrikler!' : 'Ödül sırasına ' + (mine.rank - TG_TOP) + ' sıra kaldı.') + '</p>';",
     "'<p class=\"tg-go\">' + (!okAv(mine.p.av) ? 'Ödül sırası için Genel %' + MEDAL_MIN + ' ve üstü gerekir.' : (mine.rank <= TG_TOP ? 'Ödül sırasındasın, tebrikler!' : 'Ödül sırasına ' + (mine.rank - TG_TOP) + ' sıra kaldı.')) + '</p>';",
     'tgRender mesaj')
sub1("  h += '<p class=\"tg-lbl\"><span class=\"tg-cup\" aria-hidden=\"true\">🏆</span>İlk ' + TG_TOP + ' — ödül sırası</p>';",
     "  if (topN || !adil()) h += '<p class=\"tg-lbl\"><span class=\"tg-cup\" aria-hidden=\"true\">🏆</span>İlk ' + TG_TOP + ' — ödül sırası' + (adil() ? '<small class=\"tg-min\">Genel %' + MEDAL_MIN + ' ve üstü</small>' : '') + '</p>';",
     'tgRender etiket')
sub1("    var r = +w.getAttribute('data-r'), f = +w.getAttribute('data-f');\n    if (r > 3 && r <= TG_TOP){",
     "    var r = +w.getAttribute('data-r'), f = +w.getAttribute('data-f'), ok = w.getAttribute('data-e') !== '0';\n    if (ok && r > 3 && r <= TG_TOP){",
     'tgRender rozet 1')
sub1("    else setBadge(w, r, f);\n  });\n}\nfunction tgUp(", "    else setBadge(w, r, f, ok);\n  });\n}\nfunction tgUp(", 'tgRender rozet 2')

# (i) bilgi penceresi: sayılar koddan
sub1("ex = [120, 90, GCAP + 20], cnt = [], S = 0, i;\n  for (i = 0; i < ex.length; i++){ cnt.push(Math.min(GCAP, ex[i])); S += cnt[i]; }",
     "ex = [120, 90, gcap() + 20], cnt = [], S = 0, i;\n  for (i = 0; i < ex.length; i++){ cnt.push(Math.min(gcap(), ex[i])); S += cnt[i]; }",
     'bilgi örnek')
sub1("'<li><b>Üst sınır:</b> bir başlık %' + GCAP + '’ı geçse bile hesapta en fazla %' + GCAP + ' sayılır.</li>'",
     "'<li><b>Üst sınır:</b> bir başlık %' + gcap() + (gcap() === 100 ? '’ü' : '’ı') + ' geçse bile hesapta en fazla %' + gcap() + ' sayılır.</li>'",
     'bilgi üst sınır')
sub1("    + '<li><b>Kritik Başlıklar:</b> aynı yöntem, yalnız '",
     "    + (adil() ? '<li><b>Madalya ve ödül:</b> madalya, taç, podyum ve bölge ödülü yalnız Genel %' + MEDAL_MIN + ' ve üstündekilere verilir. Altındakilerde sıra numarası görünür ama madalya çıkmaz. Kartta «3/11 hedefte» kaç başlığın hedefte olduğunu gösterir.</li>' : '')\n    + '<li><b>Kritik Başlıklar:</b> aynı yöntem, yalnız '",
     'bilgi madalya')

# anahtar: Ayarlar > Görünüm > Adil sıralama (açıp kapatınca ekranlar yeniden kurulur)
sub1("    prefSave(); funApply(); try { fxPref(); } catch(e){} try { funDecoRefresh(); } catch(e){} funRelayout();\n  }",
     "    prefSave(); funApply(); try { fxPref(); } catch(e){} try { funDecoRefresh(); } catch(e){} funRelayout();\n  }\n"
     "  if (k === 'adil'){                                                         /* adil sıralama: hesap değiştiği için ekranlar yeniden kurulur */\n"
     "    prefSave();\n"
     "    if (BG.on){ try { window.location.reload(); } catch(e){} }\n"
     "    else { try { buildViews(); } catch(e){ try { window.location.reload(); } catch(e2){} } }\n"
     "  }",
     'funSw adil')
sub1("    + swRow('sd', 'Sade görünüm', 'Süsleri, parlamaları ve renk dolgularını kaldırır; hareketi sakinleştirir.')\n",
     "    + swRow('sd', 'Sade görünüm', 'Süsleri, parlamaları ve renk dolgularını kaldırır; hareketi sakinleştirir.')\n"
     "    + swRow('adil', 'Adil sıralama', 'Genel %’de her başlık en fazla %100 sayılır. Madalya ve ödül yalnız Genel %90 ve üstüne verilir; kartta kaç başlığın hedefte olduğu yazar.')\n",
     'adil anahtarı')

# 9) KOMPAKT GİRİŞ: Günlük satış girişi tek ekranda (3 sütun; Aksesuar ve VAS tek satır) — kod kompakt.py'de
out = kompakt.patch(out)

# 10) YALIN DÜZEN: Hızlı erişim (Kampanyalar karosu, boş karo, Bölge grupları), üst sekmeler, kartta geride kalanlar, Kritik açıklaması — kod oneri.py'de
out = oneri.patch(out)

# 11) İSTEK 2: yeni Tablo (tek sayfa, Şube en üstte), Kritik «Sadece kritik», MMA üst sekmesi, «Veri Girişi» yazısı, daha kompakt giriş — kod istek2.py'de
out = istek2.patch(out)

# 7) Bu dosyanın ne olduğunu belli et
out = out.replace("<!DOCTYPE html>\n", "<!DOCTYPE html>\n<!-- ÖNİZLEME: index_2.html'den make_sade.py ile üretilir; hiçbir yerden bağlantı verilmez. Canlı uygulama değildir. -->\n", 1)

open(os.path.join(repo, 'onizleme-sade.html'), 'w', encoding='utf-8').write(out)
print('onizleme-sade.html yazıldı: %d bayt' % len(out.encode('utf-8')))
