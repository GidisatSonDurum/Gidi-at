#!/usr/bin/env python3
# İSTEK 2 (24 Aralık): index_2.html metnine uygulanan kesin değiştirmeler (yalnız ÖNİZLEME; canlı uygulamaya «canlıya al» denmeden girmez).
# make_sade.py'de oneri.patch'ten SONRA çalışır (Yalın düzen açıkken geçerli; Ayarlar ▸ Görünüm ▸ «Yalın düzen» kapanınca eski yerleşim aynen döner).
#   patch(src)  -> değiştirilmiş metin (JS)
#   css()       -> eklenecek stil
#
#   1  Satış Girişi ▸ Tablo: tek sayfa, Şube en üstte, 14 kalemin hepsi ekrana sığar (yazı genişliğe göre ayarlanır), yana kaydırma yok
#   2  Kritik Başlıklar: varsayılan «Sadece kritik» (hedefin altındaki kutular tam görünür, hedefte olanlar küçük ✓); «Tümü» eski görünüm
#   3  MMA: Kritik'ten sonra gelen üst sekme (Gidişat altındaki «MMA» düğmesi yalın düzende kalkar)
#   4  Ana ekranın üstündeki yazı: «Excel» yerine «Veri Girişi»
#   5  Satış girişi daha kompakt: kişi kartında kutu ızgarası yerine «GEREKEN» özeti, «Giriş yapan» satırı karta katılır, diğer danışmanlar tek satırda
# Ad önekleri (uygulamadaki mevcut adlarla çakışmasın diye): nt2 / nt2- (Tablo), ik / ik- (Kritik), ig / ig- (Giriş)
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def css():
    return open(os.path.join(HERE, 'istek2.css'), encoding='utf-8').read().strip()


# 1) Yeni Tablo
TABLO_HELPERS = r"""/* ================= YENİ TABLO (Yalın düzen): tek sayfa, Şube en üstte, 14 kalemin hepsi ekrana sığar =================
   Rakamlar yine kartlardaki kutuların yazısından AYNEN okunur (etCell → ETL): büyük rakam yapılan, altındaki küçük yazı kutunun «gerek» şeridinin kısası (/3 · 8g/3 · ✓). */
var ETL = null;
var ET2_G = [['Ana kalemler', 4], ['Aktivasyon', 2], ['Cihaz ve hizmet', 5], ['Diğer', 1], ['Sorgu', 2]];
var ET2_GS = {}; (function(){ var n = 0, i; for (i = 0; i < ET2_G.length; i++){ ET2_GS[n] = 1; n += ET2_G[i][1]; } })();   /* her grubun ilk sütunu: sol çizgi */
var ET2_H = { sol:['SOL'], rekont:['Rekont'], post:['Post', 'top.'], prep:['Prep', 'top.'], aktAdet:['Adet'], aktPuan:['Puan'], smart:['SP'], akg:['AKG'], egyg:['EGYG'], iot:['IOT'], terminal:['Term.'], aksesuar:['Aksesuar', '₺'], tfs:['TFŞ'], sorSol:['SOL'] };
function et2Num(k, v){                                                       /* «₺20.340 44 adet» → «20.340» (₺ işareti başlıkta) */
  v = String(v == null ? '' : v).replace(/^\s+|\s+$/g, '');
  if (k === 'aksesuar') v = v.replace(/^₺\s*/, '').replace(/\s.*$/, '');
  return v;
}
function et2Short(v){                                                        /* «₺18.877» → «18.877» (₺ başlıkta); 100.000 ve üstü «452K», 1.000.000 ve üstü «10,8M» */
  var n;
  v = String(v == null ? '' : v).replace(/^\s*₺\s*/, '').replace(/^\s+|\s+$/g, '');
  n = parseInt(v.replace(/\./g, ''), 10);
  if (/^[\d.]+$/.test(v) && n >= 1000000) return (Math.round(n / 100000) / 10).toFixed(1).replace('.', ',') + 'M';
  if (/^[\d.]+$/.test(v) && n >= 100000) return Math.round(n / 1000) + 'K';
  return v;
}
function et2Need(d){                                                         /* kutunun «gerek» şeridi → kısa: «3 gerek» → «/3» · «8 günde 3» → «8g/3» · ay hedefi tamam → «✓» · hedef yok → «–» */
  var s = String(d && d.sub != null ? d.sub : '').replace(/\s+/g, ' ').replace(/^ | $/g, ''), m;
  if (!s) return '';
  if (s.indexOf('hedef yok') >= 0) return '\u2013';
  if (s.indexOf('tamam') >= 0) return '\u2713';
  m = /^(\d+) günde (.+?)(?: gerek)?$/.exec(s);
  if (m) return m[1] + 'g/' + et2Short(m[2]);
  m = /^(.+?) gerek$/.exec(s);
  if (m) return '/' + et2Short(m[1]);
  return s;
}
function et2Name(n){                                                         /* «Ad Soyad» → üstte ilk ad, altında kalanı; sığmazsa … ile kısalır (tam ad Giriş sekmesinde) */
  var t = String(n == null ? '' : n).replace(/\s+/g, ' ').replace(/^ | $/g, ''), i = t.indexOf(' ');
  return i > 0 ? '<span class="nt2-x"><b>' + hh(t.slice(0, i)) + '</b></span><span class="nt2-x"><small>' + hh(t.slice(i + 1)) + '</small></span>' : '<span class="nt2-x"><b>' + hh(t) + '</b></span>';
}
function et2Row(h, name, cls, sub){
  var r = '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th scope="row" class="nt2-n">' + (sub ? '<span class="nt2-x"><b>' + hh(name) + '</b></span><span class="nt2-x"><small>' + hh(sub) + '</small></span>' : et2Name(name)) + '</th>', i, k, d, nd;
  for (i = 0; i < ET_COLS.length; i++){
    k = ET_COLS[i][0]; ETL = null; etCell(h, k); d = ETL || { v:'', st:'' }; nd = et2Need(d);
    r += '<td class="nt2-c' + (ET2_GS[i] ? ' nt2-gs' : '') + (d.st ? ' nt2-' + d.st : '') + '"><b>' + hh(et2Num(k, d.v)) + '</b><i class="nt2-nd' + (nd === '\u2713' ? ' nt2-dn' : '') + '">' + hh(nd || '\u00a0') + '</i></td>';
  }
  return r + '</tr>';
}
function et2Fit(){                                                           /* yazı boyu, tablo tam genişliğe sığacak şekilde ayarlanır; en küçük boyutta bile sığmazsa yana kaydırma (ad sütunu sabit) */
  var w = $('#tblE'), p = w ? $('.nt2', w) : null, t, av, nat, fs, fz = 1, mn, k;
  if (!p || !p.clientWidth) return;
  t = $('.nt2t', p);
  if (!t) return;
  try { fz = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fz')) || parseFloat(getComputedStyle(document.body).getPropertyValue('--fz')) || 1; } catch(e){ fz = 1; }
  p.classList.remove('nt2s'); t.style.width = 'auto'; p.style.setProperty('--ef', '12px');
  av = p.clientWidth; nat = t.getBoundingClientRect().width;
  fs = nat > 0 ? 12 * av / nat : 12;
  fs = Math.min(fs, 14.5); mn = 9 * fz;
  if (fs < mn){ fs = mn; p.classList.add('nt2s'); }
  p.style.setProperty('--ef', (Math.floor(fs * 20) / 20) + 'px');
  t.style.width = '';
  for (k = 0; k < 8 && !p.classList.contains('nt2s') && t.getBoundingClientRect().width > av + 0.5; k++){ fs *= 0.97; p.style.setProperty('--ef', (Math.floor(fs * 20) / 20) + 'px'); }
}
function etBuild2(){
  var w = $('#tblE'), cs, i, c, body = '', n = 0, g = '<tr class="nt2-g"><th class="nt2-n"></th>', hd = '<tr class="nt2-h"><th scope="col" class="nt2-n">Danışman</th>', d = $('#eDate'), x = 0, sc;
  if (!w || w.hidden || !E.pn || !E.cards || !E.cards.length) return;
  cs = $$('#listE > .pc');
  for (i = 0; i < cs.length; i++){ c = E.cards[+cs[i].getAttribute('data-i')]; if (c){ n++; body += et2Row(c, V.kisiler[c.i].adT, 'nt2-p' + (c.i === E.me ? ' nt2-me' : '')); } }
  for (i = 0; i < ET2_G.length; i++) g += '<th colspan="' + ET2_G[i][1] + '" class="nt2-gh"><span>' + hh(ET2_G[i][0]) + '</span></th>';
  for (i = 0; i < ET_COLS.length; i++) hd += '<th scope="col"' + (ET2_GS[i] ? ' class="nt2-gs"' : '') + ' title="' + hh(ET_COLS[i][1]) + '">' + ET2_H[ET_COLS[i][0]].map(function(s){ return hh(s); }).join('<br>') + '</th>';
  sc = $('.nt2', w); if (sc) x = sc.scrollLeft;
  w.innerHTML = '<div class="nth"><b>Günlük Satış Girişi</b><span>' + hh(d ? d.textContent : '') + '</span></div>'
    + '<div class="nt2" role="region" aria-label="Günlük Satış Girişi tablosu" tabindex="0"><table class="nt2t"><thead>' + g + '</tr>' + hd + '</tr></thead><tbody>' + et2Row(E.pn, 'Şube', 'nt2-tot', n + ' kişi') + body + '</tbody></table></div>'
    + '<div class="nt2lg" aria-hidden="true"><span><i class="nt2-ok"></i>tamam</span><span><i class="nt2-wa"></i>eksik</span><span><i class="nt2-z"></i>hiç yok</span></div>'
    + '<p class="etnt">Büyük rakam yapılan, altındaki küçük yazı <b>' + (PER === 'ay' ? 'ay sonuna kadar gereken' : 'bugün gereken') + '</b> (8g/3 = 8 günde 3 · ✓ ay hedefi tamam). Rakamlar Giriş sekmesindeki kutularla aynıdır.</p>';
  et2Fit();
  sc = $('.nt2', w); if (sc && x) sc.scrollLeft = x;
}
try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ try { et2Fit(); } catch(e){} }); } catch(e){}
"""

# 2) Kritik: Sadece kritik | Tümü
KRITIK_HELPERS = r"""/* ================= KRİTİK BAŞLIKLAR (Yalın düzen): «Sadece kritik | Tümü» =================
   Varsayılan «Sadece kritik»: hedefin altındaki (sarı, kırmızı) kutular tam görünür; hedefte olanlar küçük ✓ olur; hiçbiri kritik olmayan satır tek satıra iner. «Tümü» eski görünümdür. */
var IKR = { all:false };
function ikKrt(v){
  var ch = v.children, i, j, row, cs, c, k, nCrit = 0, all = IKR.all, bd, bar;
  v.classList.remove('ik-c');
  if (!yalin()) return;
  v.classList.toggle('ik-c', !all);
  for (i = 0; i < ch.length; i++){
    row = ch[i];
    if (!row.classList || !row.classList.contains('brow')) continue;
    cs = row.querySelectorAll('.bc'); k = 0;
    for (j = 0; j < cs.length; j++){ if (cs[j].classList.contains('bad') || cs[j].classList.contains('warn')) k++; }
    nCrit += k;
    if (all) continue;
    for (j = 0; j < cs.length; j++){
      c = cs[j];
      if (c.classList.contains('good')){ c.className = 'bc ik-o'; c.innerHTML = '<span class="ik-t" role="img" aria-label="hedefte">✓</span>'; }
    }
    if (!k){ row.classList.add('ik-0'); row.insertAdjacentHTML('beforeend', '<span class="ik-a">' + IC.check + 'Tüm başlıklar hedefte</span>'); }
  }
  bd = $('.bhd', v);
  bar = '<div class="ik-bar"><span class="ik-seg" role="tablist" aria-label="Gösterim">'
    + '<button type="button" role="tab" class="' + (all ? '' : 'on') + '" aria-selected="' + (all ? 'false' : 'true') + '" data-ik="c">Sadece kritik' + (nCrit ? '<i class="ik-n">' + nCrit + '</i>' : '') + '</button>'
    + '<button type="button" role="tab" class="' + (all ? 'on' : '') + '" aria-selected="' + (all ? 'true' : 'false') + '" data-ik="a">Tümü</button></span></div>';
  if (bd) bd.insertAdjacentHTML('afterend', bar);
  if (!v.ikb){
    v.ikb = 1;
    v.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-ik]') : null;
      if (!b) return;
      IKR.all = b.getAttribute('data-ik') === 'a';
      try { buildKrt(); fitAll(); } catch(x){}                                 /* yeniden çizilen kutular hemen ölçülüp küçültülür (büyük rakamlar taşmasın) */
    });
  }
}
"""

# 3) MMA üst sekmesi
MMA_HELPERS = r"""/* ================= MMA ÜST SEKMESİ (Yalın düzen): Kritik'ten sonra gelir; Gidişat ▸ MMA görünümünü açar ================= */
function yrTabGo(){ if (TAB !== 'gid') setTab('gid'); setGView('yorum'); }
function gidTabGo(){                                                         /* Gidişat sekmesine (dokunma ya da ok tuşu) geçerken, MMA / Bölge görünümü açık kalmışsa Kartlar/Tablo'ya dönülür */
  if (yalin() && (GVIEW === 'yorum' || GVIEW === 'bolge')) setGView(xgvGv(LS.get('gk_gv')));
}
function tabYrKey(e, k){                                                     /* ok tuşları: Kritik ▸ MMA ve geri; Home / End */
  var yy = $('#tabYr');
  if (!yy || !yalin()) return false;
  if (TAB === 'gid' && GVIEW === 'yorum'){
    e.preventDefault();
    if (k === 'ArrowLeft'){ setTab('krt'); $('#tabKrt').focus(); }
    else if (k === 'Home'){ setTab('gir'); $('#tabGir').focus(); }
    return true;
  }
  if ((TAB === 'krt' && k === 'ArrowRight') || k === 'End'){ e.preventDefault(); yrTabGo(); yy.focus(); return true; }
  return false;
}
"""

# 5) Giriş: daha kompakt
GIRIS_HELPERS = r"""/* ================= DAHA KOMPAKT GİRİŞ (Yalın düzen) =================
   Kişi kartında 14 kutuluk ızgara yerine yalnız bugün hâlâ GEREKEN kalemler (kutulardaki rakam AYNEN; «gerek» sözü başlıkta zaten var); hepsi tamamsa «Hepsi tamam».
   «Giriş yapan» satırı karta katılır; diğer iletişim danışmanları (Tablo hepsini gösterir) tek satırda açılır/kapanır. */
var IGO = { open:false };
var IGL = [['sol', 'SOL'], ['rekont', 'Rekont'], ['sw', 'SW'], ['aktAdet', 'Akt. adet'], ['aktPuan', 'Akt. puan'], ['smart', 'SP'], ['akg', 'AKG'], ['egyg', 'EGYG'], ['iot', 'IOT'], ['terminal', 'Terminal'], ['aksesuar', 'Aksesuar']];
function igNeed(c){                                                          /* bugün hâlâ GEREKEN kalemler, kutu sırasıyla; kutunun kendi durumuna uyar: hedef yok / ay hedefi tamam / bugünkü gereken karşılandı → listede yok */
  var a = [], ay = PER === 'ay', i, k, t, s, fr, nd, rem, part, far, d;
  for (i = 0; i < IGL.length; i++){
    k = IGL[i][0]; t = k === 'sw' ? c.sw : c.tiles[k];
    if (!t || !t.ts) continue;
    if ((' ' + t.r.className + ' ').indexOf(' nt ') >= 0) continue;           /* hedef yok */
    s = etVis(t.ts).replace(/\s+/g, ' ').replace(/^ | $/g, '').replace(/\s*gerek$/, '');
    if (!s || s.indexOf('tamam') >= 0) continue;                              /* ay hedefi tamam */
    far = s.indexOf('günde') >= 0; part = false;
    nd = Math.round(needOf(c.i, k));
    fr = parseFloat(t.fill.getAttribute('data-s')) || 0;
    if (k === 'sw'){ d = calcP(c.i).sw; fr = far ? (d > 0 ? 1 : 0) : (nd > 0 ? Math.min(1, d / nd) : 1); }   /* SW kutusu yalnız gösterim; giriş «Switch&Data» alanında → onunla karşılaştırılır */
    if (!ay){
      if (fr >= 1) continue;                                                  /* bugünkü gereken karşılandı (çizgi dolu; «N günde 1» kutusunda bir kez yapılmış) */
      if (fr > 0 && !far){                                                    /* kısmen girilmiş: KALAN miktar */
        rem = Math.ceil(nd - nd * fr - 1e-9);
        if (rem > 0) s = fNeed(k, rem);
        part = true;
      }
    }
    a.push('<span class="ig-n' + (part ? ' wa' : '') + '">' + hh(IGL[i][1]) + ' <b>' + hh(s) + '</b></span>');
  }
  return a;
}
function igStrip(c){
  var s = c && c.ig, a, n, h;
  if (!s || !yalin() || !c.root.classList.contains('me')) return;
  a = igNeed(c); n = a.length;
  if (!n){ s.innerHTML = '<span class="ig-ok">' + IC.check + 'Hepsi tamam</span>'; return; }
  h = '<i class="ig-l">' + (PER === 'ay' ? 'AY SONUNA GEREKEN' : 'BUGÜN GEREKEN') + '</i>' + a.join('');         /* hepsi görünür; sığmayan alt satıra geçer */
  s.innerHTML = h;
}
function igSync(){                                                           /* kimlik / sıra değişince: giriş yapan satırı, diğer danışmanlar satırı, kutu özeti */
  var list = $('#listE'), eb = $('#entryBar'), rl = E.rolab, me = E.me != null, n = 0, i, on = yalin() && me;
  if (eb) eb.classList.toggle('ig-h', !!(on && $('#whoN', eb)));
  if (list){
    list.classList.toggle('ig-c', !!(on && !IGO.open));
    for (i = 0; i < list.children.length; i++) if (list.children[i].classList.contains('ro')) n++;
  }
  if (rl){
    if (on && rl.parentNode){
      rl.setAttribute('role', 'button'); rl.tabIndex = 0; rl.setAttribute('aria-expanded', IGO.open ? 'true' : 'false'); rl.setAttribute('data-n', String(n));
      if (!rl.igb){
        rl.igb = 1;
        rl.addEventListener('click', igToggle);
        rl.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ' || e.keyCode === 13 || e.keyCode === 32){ e.preventDefault(); igToggle(); } });
      }
    } else { rl.removeAttribute('role'); rl.removeAttribute('tabindex'); rl.removeAttribute('aria-expanded'); rl.removeAttribute('data-n'); }
  }
  if (E.cards) for (i = 0; i < E.cards.length; i++) igStrip(E.cards[i]);
}
function igToggle(){
  if (!yalin() || E.me == null) return;
  IGO.open = !IGO.open; igSync();
}
/* Aksesuar ve VAS tek satır: satırın başındaki «Aksesuar | VAS» seçimi hangi «Satış ekle» kutusunun görüneceğini belirler.
   İki kutu da (tutar · adet · Ekle · Geri al) aynen durur; yalnız biri gösterilir. */
function igAv(gw, grid){
  var ws = [], i, t, h;
  if (!gw.classList.contains('egx')) return;
  for (i = 0; i < grid.children.length; i++) if (grid.children[i].classList.contains('eadd')) ws.push(grid.children[i]);
  if (ws.length < 2) return;
  gw.setAttribute('data-eat', 'aks');
  for (i = 0; i < ws.length; i++){
    t = ws[i].classList.contains('ea-vas') ? 'vas' : 'aks'; h = $('.eah', ws[i]);
    if (h) h.insertAdjacentHTML('beforeend', '<span class="eaty" role="group" aria-label="Satış türü">'
      + '<button type="button" data-eat="aks" aria-pressed="' + (t === 'aks') + '"' + (t === 'aks' ? ' class="on"' : '') + '><span class="w">Aksesuar</span><span class="n">Aks.</span></button>'
      + '<button type="button" data-eat="vas" aria-pressed="' + (t === 'vas') + '"' + (t === 'vas' ? ' class="on"' : '') + '>VAS</button></span>');
  }
}
document.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('button[data-eat]') : null, g, w;
  if (!b) return;
  g = b.closest ? b.closest('.egx') : null;
  if (!g) return;
  g.setAttribute('data-eat', b.getAttribute('data-eat'));
  w = $('.eadd.ea-' + b.getAttribute('data-eat') + ' .eat', g);
  try { if (w) w.focus(); } catch(x){}
}, false);
"""

# 6) Yatay kenar payı (çentikli iPhone) ve Excel görünümü: düğmeler kalkar, iki parmakla büyütme iPhone'da da çalışır
SIDE_HELPERS = r"""/* ================= YATAY KENAR PAYI (çentikli iPhone) =================
   iPhone'da sayfa yatayda çoğu kez çentik payı kadar içeriden zaten başlar (iOS 26 Safari), ama env(safe-area-inset-*) yine aynı payı bildirir; gövdeye bir kez daha eklenince
   içerik iki kat içeriden başlıyordu. Ekranın uzun kenarı ile sayfa genişliği arasındaki fark bildirilen payları zaten karşılıyorsa pay 0 yapılır (sayfa zaten çentiğin dışında başlıyor).
   Eski iPhone'larda sayfa kenardan kenara açılır, fark 0 çıkar, pay aynen uygulanır. */
var SIN = { p:null, k:'' };
function sideInset(){
  var p = SIN.p, rt = document.documentElement, cs, l, r, iw = window.innerWidth, ih = window.innerHeight, sw = 0, skip, k;
  if (!document.body) return;
  if (!p){
    p = SIN.p = document.createElement('div');
    p.setAttribute('aria-hidden', 'true');
    p.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px)';
    document.body.appendChild(p);
  }
  cs = window.getComputedStyle(p); l = parseFloat(cs.paddingLeft) || 0; r = parseFloat(cs.paddingRight) || 0;
  try { sw = Math.max(window.screen.width || 0, window.screen.height || 0); } catch(e){ sw = 0; }
  skip = iw > ih && l + r > 0 && sw > 0 && /iPhone|iPad|iPod/.test(navigator.userAgent || '') && sw - iw + 1 >= l + r;
  k = skip ? '0' : '';
  if (k === SIN.k) return;
  SIN.k = k;
  if (skip){ rt.style.setProperty('--sal', '0px'); rt.style.setProperty('--sar', '0px'); }
  else { rt.style.removeProperty('--sal'); rt.style.removeProperty('--sar'); }
  try { movePill(true); } catch(e){}                                           /* kenar payı değişince sekmelerin genişliği de değişir: etkin sekmenin zemini yeniden konumlanır */
}
"""

XGV_GS = r"""function xgvGs(e){                                                           /* iPhone: WebKit'in kendi iki parmak olayları; dokunma olayları gelmese ya da iptal edilse de büyütme çalışır */
  var ty = e.type, p = XGV.pz, g = XGV.gz, cx, cy, c;
  try {
    if (!XGV.api || !XGV.m) return;
    if (ty === 'gesturestart'){
      if (!XGV.root || !XGV.root.contains(e.target) || xgvInUi(e.target)){ XGV.gz = null; return; }
      if (e.cancelable) e.preventDefault();
      XGV.gz = { b:1 };
      return;
    }
    if (!g) return;
    if (e.cancelable) e.preventDefault();
    if (ty === 'gestureend'){ XGV.gz = null; if (p && p.src === 'g') xgvPzEnd(); return; }
    if (p && p.src === 't') return;                                           /* dokunma olayları zaten yönetiyor */
    cx = e.clientX; cy = e.clientY;
    if (!(isFinite(cx) && isFinite(cy)) || (!cx && !cy)){ c = XGV.mid || xgvCenter(); cx = c.x; cy = c.y; }
    if (!p){
      xgvPzStart(cx, cy, 100, 'g'); p = XGV.pz;
      if (!p) return;
      g.b = e.scale > 0 ? e.scale : 1;
    }
    xgvPzMove((e.scale > 0 ? e.scale : 1) / g.b, cx, cy);
  } catch(x){}
}
"""


def patch(src):
    out = src

    def sub1(old, new, what):
        nonlocal out
        n = out.count(old)
        if n != 1:
            sys.exit('HATA (istek2): «%s» %d kez bulundu (1 olmalı)' % (what, n))
        out = out.replace(old, new)

    # 4) Ana ekranın üstündeki yazı: «Excel» → «Veri Girişi»
    sub1("(M.src === 'excel' || M.src === 'ortak' ? ' · Excel ' + fmtStamp(M.stamp) : ' · Örnek veri')",
         "(M.src === 'excel' || M.src === 'ortak' ? ' · Veri Girişi ' + fmtStamp(M.stamp) : ' · Örnek veri')",
         'üst yazı Veri Girişi')

    # 1) Yeni Tablo: kutu verisi (ETL), yeni çizici, genişliğe sığdırma
    sub1("  u = fr >= 0 && isFinite(fr) ? '<u><s style=\"width:'",
         "  ETL = { v:v, sub:sub, st:st, fr:fr };\n  u = fr >= 0 && isFinite(fr) ? '<u><s style=\"width:'",
         'etCell ETL')
    sub1("function etBuild(){\n", TABLO_HELPERS + "function etBuild(){\n  if (yalin()){ etBuild2(); return; }\n", 'etBuild başı')
    sub1("  var w = $('#tblE'), t = w ? $('.ntb', w) : null, r1, r2;\n  if (!t || !t.tHead) return;\n",
         "  var w = $('#tblE'), t = w ? $('.ntb', w) : null, r1, r2;\n  if (yalin()){ try { et2Fit(); } catch(e){} return; }\n  if (!t || !t.tHead) return;\n",
         'etOv yalın')

    # 2) Kritik: Sadece kritik | Tümü
    sub1("function buildKrt(){\n", KRITIK_HELPERS + "function buildKrt(){\n", 'buildKrt başı')
    sub1("  v.innerHTML = h;\n}\n\n/* ---------- Günün özeti: tek mesaj, WhatsApp'a tek dokunuşla ---------- */",
         "  v.innerHTML = h;\n  ikKrt(v);\n}\n\n/* ---------- Günün özeti: tek mesaj, WhatsApp'a tek dokunuşla ---------- */",
         'buildKrt sonu')

    # 3) MMA üst sekmesi
    sub1('        <button class="tab crit" id="tabKrt" type="button" role="tab" aria-selected="false" aria-controls="viewKrt" tabindex="-1">Kritik Başlıklar</button>\n',
         '        <button class="tab crit" id="tabKrt" type="button" role="tab" aria-selected="false" aria-controls="viewKrt" tabindex="-1" aria-label="Kritik Başlıklar">Kritik<span class="tw"> Başlıklar</span></button>\n'
         '        <button class="tab" id="tabYr" type="button" role="tab" aria-selected="false" aria-controls="viewGid" tabindex="-1">MMA<span class="tbd" id="yrBdT2" hidden></span></button>\n',
         'MMA sekmesi işaretlemesi')
    sub1("function tgTabSync(){",
         MMA_HELPERS + "function tgTabSync(){", 'tgTabSync başı')
    sub1("  var tt = $('#tabTg'), g = $('#tabGid'), on = !!tt && !tt.hidden && TAB === 'gid' && GVIEW === 'bolge';\n  if (!tt) return;\n",
         "  var tt = $('#tabTg'), g = $('#tabGid'), on = !!tt && !tt.hidden && TAB === 'gid' && GVIEW === 'bolge', yy = $('#tabYr'), yon = !!yy && yalin() && TAB === 'gid' && GVIEW === 'yorum';\n"
         "  if (yy){ yy.setAttribute('aria-selected', yon ? 'true' : 'false'); yy.tabIndex = yon ? 0 : -1; }\n"
         "  if (g && TAB === 'gid' && yon){ g.setAttribute('aria-selected', 'false'); g.tabIndex = -1; }\n"
         "  if (!tt) return;\n",
         'tgTabSync MMA')
    sub1("  if (g && TAB === 'gid'){ g.setAttribute('aria-selected', on ? 'false' : 'true'); g.tabIndex = on ? -1 : 0; }\n}\nfunction tgTabGo(){",
         "  if (g && TAB === 'gid' && !yon){ g.setAttribute('aria-selected', on ? 'false' : 'true'); g.tabIndex = on ? -1 : 0; }\n}\nfunction tgTabGo(){",
         'tgTabSync Gidişat')
    sub1("  if (sg) sg.hidden = TAB !== 'gid';\n  etSync();\n",
         "  if (sg) sg.hidden = TAB !== 'gid' || (yalin() && GVIEW === 'yorum');\n  etSync();\n",
         'syncSide MMA satırı')
    sub1("  TABALL.forEach(function(x){ $(TABID[x][0]).addEventListener('click', function(){ setTab(x); }); });\n",
         "  TABALL.forEach(function(x){ $(TABID[x][0]).addEventListener('click', function(){ if (x === 'gid') gidTabGo(); setTab(x); }); });\n"
         "  if ($('#tabYr')) $('#tabYr').addEventListener('click', yrTabGo);\n",
         'initTabs MMA')
    sub1("    e.preventDefault();\n    var i = TABS.indexOf(TAB);\n",
         "    if (tabYrKey(e, k)) return;\n    e.preventDefault();\n    var i = TABS.indexOf(TAB);\n",
         'initTabs ok tuşları')
    sub1("    setTab(TABS[i]); $(TABID[TABS[i]][0]).focus();\n",
         "    if (TABS[i] === 'gid') gidTabGo();\n    setTab(TABS[i]); $(TABID[TABS[i]][0]).focus();\n",
         'initTabs ok tuşu Gidişat')
    sub1("  var n = V && V.yr ? yrUnseen(yrList(V)).length : 0, t = $('#yrBdT'), s = $('#yrBdS'), b = $('#segYr');\n  if (t){ t.hidden = !n; t.textContent = n ? yrNum(n) : ''; }\n",
         "  var n = V && V.yr ? yrUnseen(yrList(V)).length : 0, t = $('#yrBdT'), s = $('#yrBdS'), b = $('#segYr'), t2 = $('#yrBdT2');\n  if (t){ t.hidden = !n; t.textContent = n ? yrNum(n) : ''; }\n  if (t2){ t2.hidden = !n; t2.textContent = n ? yrNum(n) : ''; }\n",
         'yrBadge MMA sekmesi')

    # 5) Daha kompakt giriş
    sub1("function buildCards(){\n", GIRIS_HELPERS + "function buildCards(){\n", 'buildCards başı')
    sub1("    btn.appendChild(coll);\n    var body = el('div', 'ebody'); body.hidden = true;\n",
         "    btn.appendChild(coll);\n    c.ig = el('span', 'ig-g'); btn.appendChild(c.ig);\n    var body = el('div', 'ebody'); body.hidden = true;\n",
         'kart kutu özeti')
    sub1("  eaRefresh(p);\n}\nfunction refreshPanel(){",
         "  eaRefresh(p);\n  igStrip(c);\n}\nfunction refreshPanel(){",
         'refreshCard özeti')
    sub1("    w = el('div', 'eadd'); w.innerHTML = eaBox(i, d, nm);\n",
         "    w = el('div', 'eadd ea-' + d.id); w.innerHTML = eaBox(i, d, nm);\n",
         'eaBuild sınıfı')
    sub1("      kgFold(gw, h, grid);                                                   /* kompakt giriş: toplam kutuları ✎ ile açılan bölmeye alınır */\n",
         "      kgFold(gw, h, grid);                                                   /* kompakt giriş: toplam kutuları ✎ ile açılan bölmeye alınır */\n      igAv(gw, grid);                                                        /* yalın düzen: Aksesuar ve VAS tek satır */\n",
         'igAv çağrısı')
    sub1("  funAfterBuild();\n  etBuild();\n}\nfunction setMe(i){",
         "  funAfterBuild();\n  igSync();\n  etBuild();\n}\nfunction setMe(i){",
         'reorder igSync')
    sub1("  if (n) n.textContent = lgShown() || '—';\n  if (w) w.className = 'who' + (lgShown() ? '' : ' todo');\n}\n",
         "  if (n) n.textContent = lgShown() || '—';\n  if (w) w.className = 'who' + (lgShown() ? '' : ' todo');\n  try { igSync(); } catch(e){}\n}\n",
         'identBar igSync')

    # 6) Yatay kenar payı + Excel görünümü
    sub1("body{padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)}",
         ":root{--sal:env(safe-area-inset-left,0px);--sar:env(safe-area-inset-right,0px)}\nbody{padding-left:var(--sal);padding-right:var(--sar)}",
         'gövde yan payı')
    sub1("function layoutWide(){\n  kpLayout();\n",
         SIDE_HELPERS + "function layoutWide(){\n  try { sideInset(); } catch(e){}\n  kpLayout();\n",
         'layoutWide yan payı')
    sub1("    + '<div class=\"seg xgv-z\" role=\"group\" aria-label=\"Boyut\"><button type=\"button\" data-xg=\"z\" data-z=\"all\">Tümü</button><button type=\"button\" data-xg=\"z\" data-z=\"read\">Okunur</button><button type=\"button\" data-xg=\"z\" data-z=\"big\">Büyük</button></div></div>'\n",
         "    + '</div>'\n", 'Excel: Tümü/Okunur/Büyük kalktı')
    sub1("    + '<div class=\"xgv-zp\" role=\"group\" aria-label=\"Büyüt ya da küçült\"><button type=\"button\" data-xg=\"zo\" aria-label=\"Küçült\">−</button><button type=\"button\" class=\"xgv-zv\" id=\"xgvPct\" data-xg=\"zf\" aria-label=\"Tümünü sığdır\">100%</button><button type=\"button\" data-xg=\"zi\" aria-label=\"Büyüt\">+</button></div>'\n",
         "", 'Excel: − % + kalktı')
    sub1("İki parmakla ya da + / − ile büyüt, küçült;", "İki parmakla büyüt, küçült;", 'Excel notu')
    sub1("function xgvPzStart(cx, cy, d){\n", "function xgvPzStart(cx, cy, d, src){\n", 'xgvPzStart src')
    sub1("  XGV.pz = { d0:d > 8 ? d : 8,", "  XGV.pz = { src:src || 't', d0:d > 8 ? d : 8,", 'xgvPzStart nesne')
    sub1("function xgvTs(e){\n", XGV_GS + "function xgvTs(e){\n", 'xgvGs')
    sub1("      m = xgvMid(t); xgvPzStart(m.x, m.y, xgvDist(t));\n", "      m = xgvMid(t); XGV.mid = m; xgvPzStart(m.x, m.y, xgvDist(t), 't');\n", 'xgvTs orta nokta')
    sub1("      m = xgvMid(t); xgvPzMove(xgvDist(t) / p.d0, m.x, m.y);\n", "      if (p.src === 't'){ m = xgvMid(t); xgvPzMove(xgvDist(t) / p.d0, m.x, m.y); }\n", 'xgvTm kaynak')
    sub1("    if (XGV.pz && t.length < 2){ xgvPzEnd(); XGV.tp = null; XGV.lt = 0; return; }\n",
         "    if (XGV.pz && (XGV.pz.src === 'g' ? t.length === 0 : t.length < 2)){ xgvPzEnd(); XGV.tp = null; XGV.lt = 0; return; }\n", 'xgvTe kaynak')
    sub1("function xgvTc(){ try { xgvPzEnd(); } catch(x){} XGV.tp = null; XGV.lt = 0; }",
         "function xgvTc(){ try { if (!XGV.pz || XGV.pz.src !== 'g') xgvPzEnd(); } catch(x){} XGV.tp = null; XGV.lt = 0; }", 'xgvTc kaynak')
    sub1("    s.addEventListener('touchcancel', xgvTc, { passive:true });\n",
         "    s.addEventListener('touchcancel', xgvTc, { passive:true });\n    s.addEventListener('gesturestart', xgvGs, { passive:false });\n    s.addEventListener('gesturechange', xgvGs, { passive:false });\n    s.addEventListener('gestureend', xgvGs, { passive:false });\n",
         'Excel gesture dinleyicileri')
    return out


if __name__ == '__main__':
    sys.exit('Bu dosya make_sade.py tarafından kullanılır.')
