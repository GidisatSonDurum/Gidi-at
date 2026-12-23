#!/usr/bin/env python3
# Yalın düzen (beş sadeleştirme önerisi): index_2.html metnine uygulanan kesin değiştirmeler.
# Önizleme (make_sade.py) ve ileride canlıya alma AYNI kodu kullanır; her değiştirme tam olarak 1 kez eşleşmezse durur.
# make_sade.py'nin Sade + Adil sıralama değiştirmelerinden SONRA çalışır (onların eklediği metne dayanır).
#   patch(src)  -> değiştirilmiş metin (JS)
#   css()       -> eklenecek stil
#
#   1  Hızlı erişim: Yarışmalar + Çalışan + Müşteri kampanyaları tek «Kampanyalar» karosu; sayfasında üç türlü seçici (Bölge'de iki grup)
#   2  Personelde içi boş karolar (yayını olmayan bölümler) Hızlı erişimde görünmez
#   3  Üst sekmeler: «Günlük» kalkar, Hızlı erişim simge olur (CSS + düğme içeriği)
#   4  Gidişat kartı: kapalıyken yalnız geride kalan (en çok 3) kalem; dokununca şimdiki tam ızgara ve ayrıntılar
#   5  Kritik Başlıklar: üç satırlık açıklama gizlenir, (i) penceresinin başında okunur
#   +  Önizlemede personel görünümünde «Son Durum Yükle» kartı çıkmasın (gerçek personelde de çıkmaz)
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def css():
    return open(os.path.join(HERE, 'oneri.css'), encoding='utf-8').read().strip()


# Yardımcı işlevler (Hızlı erişim: Kampanyalar karosu, boş karo, kampanya türü seçici)
HUB_HELPERS = r"""/* ================= YALIN DÜZEN (Hızlı erişim) =================
   Yarışmalar (sy) + Çalışan (tk) + Müşteri (mk) kampanyaları tek «Kampanyalar» karosunda toplanır; veri, yayın ve bildirim yine üç ayrı bölümdür. */
var KMP_K = ['sy', 'tk', 'mk'], KMP_N = { sy:'Yarışmalar', tk:'Çalışan', mk:'Müşteri' };
function yalin(){ try { return !!PF.yd; } catch(e){ return false; } }
function kmpIs(k){ return k === 'sy' || k === 'tk' || k === 'mk'; }
function hubEmpty(ks, ts){                                                   /* bölümlerin hepsi başarıyla yoklandı ve hiçbir şubede içerik yok mu (ağ hatası «boş» sayılmaz) */
  var i, j, s, L, k;
  if (!ts.length) return false;
  for (j = 0; j < ks.length; j++){
    k = ks[j];
    for (i = 0; i < ts.length; i++){
      s = hubSt(ts[i].id);
      if (k === 'vd'){ if (!s.vd.got || !s.vd.pk || (typeof s.vd.pt === 'number' && s.vd.pt > 0)) return false; }
      else { L = s[k]; if (!L.got || !L.pk || L.n > 0 || L.kl.length) return false; }
    }
  }
  return true;
}
function kmpTile(ts){
  var i, j, k, s, n = 0, last = 0, got = 0, x, any = false, pick = '', sub;
  if (lgRole() === 'p' && hubEmpty(KMP_K, ts)) return '';                    /* personelde üçü de boşsa karo görünmez */
  for (j = 0; j < ts.length; j++){
    s = hubSt(ts[j].id);
    for (i = 0; i < KMP_K.length; i++){
      k = KMP_K[i];
      if (s[k].got) got++;
      n += s[k].n;
      if (s[k].kl.length){ x = hubIdT(s[k].kl[0]); if (x > last) last = x; }
      if (hubIsNew(ts[j].id, k)){ any = true; if (!pick) pick = k; }
    }
  }
  for (i = 0; i < KMP_K.length && !pick; i++) for (j = 0; j < ts.length; j++) if (hubSt(ts[j].id)[KMP_K[i]].n > 0 || hubSt(ts[j].id)[KMP_K[i]].kl.length){ pick = KMP_K[i]; break; }
  if (!pick) pick = KMP_K[0];                                                /* yeni olan, yoksa içeriği olan ilk tür açılır */
  sub = got < ts.length * KMP_K.length ? 'Yükleniyor…' : (n ? n + ' yayın · son: ' + hubWhen(last) : 'Henüz yayın yok');
  return '<button type="button" class="hb-tile" data-hb="sec" data-k="' + pick + '"><span class="hb-ti">' + HB_IC.tk + '</span><span class="hb-tx"><b>Kampanyalar</b><i>' + esc(sub) + '</i></span>'
    + (any ? '<span class="hb-nw">Yeni</span>' : '') + '<span class="hb-go">' + IC.hchev + '</span></button>';
}
function kmpSeg(t){                                                          /* Kampanyalar sayfasının üstündeki tür seçici: Yarışmalar | Çalışan | Müşteri */
  var i, k, on, nw, h = '<div class="hb-vt"><span class="hb-seg kmp" role="tablist" aria-label="Kampanya türü">';
  for (i = 0; i < KMP_K.length; i++){
    k = KMP_K[i]; on = k === HUB.sec; nw = !on && hubIsNew(t.id, k);
    h += '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="' + (on ? 'on' : '') + '" data-hb="kmp" data-k="' + k + '">' + KMP_N[k] + (nw ? '<i class="hb-sdot" aria-label="yeni var"></i>' : '') + '</button>';
  }
  return h + '</span></div>';
}
function hubKmp(k){                                                          /* tür değişti: şube aynı kalır, sayfa yeni türün yayınlarını gösterir */
  var id = HUB.tid, nk;
  if (!kmpIs(k) || k === HUB.sec || !hubTgt(id)) return;
  hubNote('', true);
  HUB.sec = k; HUB.vi = 0; PL.q = '';
  nk = hubNewKinds(id, k);
  HUB.sd = !!(nk.s && !nk.p);
  hubPickTid(id, true);
}
"""

# Yardımcı işlevler (Gidişat kartı: geride kalan kalemler)
KART_HELPERS = r"""/* YALIN DÜZEN: kişi kartı kapalıyken yalnız geride kalan (kırmızı, sonra sarı) en çok 3 kalem; hepsi hedefteyse tek satır */
function gerideHTML(o){
  var a = [], ks = ROWA.concat(ROWB, ['aksesuar']), i, k, m, s, n = 0, ch = function(x){ return '<span class="pgc ' + x.s + '">' + esc(x.l) + ' <b>' + esc(x.v) + '</b></span>'; };
  for (i = 0; i < ks.length; i++){
    k = ks[i];
    if (k === 'pterm') continue;
    if (k === 'mma'){
      m = o.mm;
      if (m && m.ok){ n++; if (m.s === 'bad' || m.s === 'warn') a.push({ s:m.s, l:'MMA', v:m.o, f:m.sc }); }
      continue;
    }
    m = o.m[k];
    if (!m || m.nt) continue;
    s = stOf(k, m); n++;
    if (s === 'bad' || s === 'warn') a.push({ s:s, l:GR[k].lb, v:m.pT, f:Math.min(1, Math.max(0, pv(k, m) / 100)) });
  }
  a.sort(function(x, y){ return (x.s === y.s ? 0 : (x.s === 'bad' ? -1 : 1)) || x.f - y.f; });
  if (!n) return '<span class="pgeri"><i class="pgl">HEDEF GİRİLMEMİŞ</i></span>';
  if (!a.length) return '<span class="pgeri"><span class="pgok good">' + IC.check + 'Tüm kalemler hedefte</span></span>';
  return '<span class="pgeri" data-t="' + a.length + '"><i class="pgl">GERİDE</i>' + a.slice(0, 3).map(ch).join('') + '<b class="pgm' + (a.length > 3 ? '' : ' pgx') + '">+' + Math.max(0, a.length - 3) + '</b></span>';
}
function gerideWrap(cs, mo, vis){                                           /* satır ikinci satıra taştı mı: son görünen öğe ilk kutunun altında mı */
  var l = mo.classList.contains('pgx') ? cs[vis - 1] : mo, f = cs[0].getBoundingClientRect();
  return l.getBoundingClientRect().top > f.bottom - 2;
}
function gerideFit(){                                                        /* «geride» satırı tek satıra sığar; sığmayan kalemler «+n» sayısına katılır */
  var rows = document.querySelectorAll('#list .pgeri'), i, j, r, cs, mo, tot, vis;
  for (i = 0; i < rows.length; i++){
    r = rows[i]; mo = r.querySelector('.pgm'); cs = r.querySelectorAll('.pgc');
    if (!mo || !cs.length || !r.offsetWidth) continue;                       /* kart açıkken satır gizli: kapanınca yeniden sığdırılır */
    tot = +r.getAttribute('data-t') || cs.length; vis = cs.length;
    for (j = 0; j < cs.length; j++) cs[j].classList.remove('pgx');
    mo.textContent = '+' + Math.max(0, tot - vis); mo.classList.toggle('pgx', tot <= vis);
    while (vis > 1 && gerideWrap(cs, mo, vis)){
      vis--; cs[vis].classList.add('pgx'); mo.textContent = '+' + (tot - vis); mo.classList.remove('pgx');
    }
  }
}
try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ try { gerideFit(); } catch(e){} }); } catch(e){}
"""

# Kritik Başlıklar: açıklama (i) penceresinin başında
KRITIK_HELPER = r"""function fxKritikNote(s, from){                                                /* yalın düzen: Kritik Başlıklar'daki üç satırlık açıklama (i) penceresinin başında okunur */
  var n = from && from.closest ? from.closest('#viewKrt') : null, p, h;
  if (!yalin() || !n) return;
  p = $('.bnote', n); h = $('.shh', s);
  if (!p || !h) return;
  h.insertAdjacentHTML('afterend', '<p class="shs fxnote">' + p.innerHTML + '</p>');
}
"""


def patch(src):
    out = src

    def sub1(old, new, what):
        nonlocal out
        n = out.count(old)
        if n != 1:
            sys.exit('HATA (oneri): «%s» %d kez bulundu (1 olmalı)' % (what, n))
        out = out.replace(old, new)

    # 0) Tercih: «Yalın düzen» (varsayılan açık), html sınıfı «yalin» sayfa çizilmeden önce
    sub1("if (!sq || sq.sd !== false) D.classList.add('sade'); } catch(e){ D.classList.add('sade'); }",
         "if (!sq || sq.sd !== false) D.classList.add('sade'); if (!sq || sq.yd !== false) D.classList.add('yalin'); } catch(e){ D.classList.add('sade'); D.classList.add('yalin'); }",
         'yalin sınıfı (başlangıç)')
    sub1("sd:true, adil:true,", "sd:true, adil:true, yd:true,", 'PF yd')
    sub1("'mfx', 'sd', 'adil'];", "'mfx', 'sd', 'adil', 'yd'];", 'FUN_BOOL yd')
    sub1("  c.toggle('sade', !!PF.sd);                                                 /* sade görünüm */\n",
         "  c.toggle('sade', !!PF.sd);                                                 /* sade görünüm */\n"
         "  c.toggle('yalin', !!PF.yd);                                                /* yalın düzen */\n",
         'funApply yalin')
    sub1("    else { try { buildViews(); } catch(e){ try { window.location.reload(); } catch(e2){} } }\n  }\n",
         "    else { try { buildViews(); } catch(e){ try { window.location.reload(); } catch(e2){} } }\n  }\n"
         "  if (k === 'yd'){                                                           /* yalın düzen: yalnız yerleşim; açık Hızlı erişim yeniden çizilir */\n"
         "    prefSave(); funApply();\n"
         "    try { if (HUB.open) hubRender(); } catch(e){}\n"
         "    try { stickyAdjust(); } catch(e){}\n"
         "    try { movePill(true); } catch(e){}\n"
         "    fitSoon();\n"
         "  }\n",
         'funSw yd')
    sub1("    + swRow('adil', 'Adil sıralama', ",
         "    + swRow('yd', 'Yalın düzen', 'Hızlı erişimde kampanyalar tek karo, üst sekmeler üç yazı ve bir simge, kartlarda yalnız geride kalan kalemler, Kritik Başlıklar açıklaması (i) içinde.')\n"
         "    + swRow('adil', 'Adil sıralama', ",
         'yd anahtarı')

    # 2) Boş karo kararı için yoklamanın başarılı olup olmadığı (ağ hatası «boş» sayılmasın): pk bayrağı
    sub1("    if (gen === HUB.gen){ s.vd.got = true; if (st === 200) s.vd.pt = typeof j === 'number' && isFinite(j) ? j : 0; }\n",
         "    if (gen === HUB.gen){ s.vd.got = true; s.vd.pk = st === 200; if (st === 200) s.vd.pt = typeof j === 'number' && isFinite(j) ? j : 0; }\n",
         'hubProbe vd pk')
    sub1("        s[k].got = true;\n        if (st === 200){ a = hubKeys(j);",
         "        s[k].got = true; s[k].pk = st === 200;\n        if (st === 200){ a = hubKeys(j);",
         'hubProbe liste pk')

    # 3) Üst sekmeler: Hızlı erişim düğmesi hem simge hem yazı taşır; hangisinin görüneceğini CSS seçer
    sub1("  b.innerHTML = 'Hızlı Erişim<i class=\"hdot\" id=\"hubDot\" hidden></i>';\n",
         "  b.innerHTML = '<span class=\"hbi\" aria-hidden=\"true\">' + IC.hub + '</span><span class=\"hbt\">Hızlı Erişim</span><i class=\"hdot\" id=\"hubDot\" hidden></i>';\n",
         'Hızlı erişim düğmesi')

    # 1 + 2) Hızlı erişim ana sayfası
    sub1("function hubHome(ts){\n  var h = '', g = '', i, k, any, j;\n",
         HUB_HELPERS + "function hubHome(ts){\n  var h = '', g = '', gt = '', i, k, any, j, kd = false, ky;\n",
         'hubHome başı')
    sub1("  if (BG.on && FEAT_GV) g += ozTile();\n  for (i = 0; i < HB_SEC.length; i++){\n    k = HB_SEC[i].k; any = false;\n    if (!hubRowOn(k, ts)) continue;\n",
         "  gt = g; g = '';                                                              /* yalın düzen (Bölge): «takip ve raporlar» ile «yayınlar» ayrı gruplar */\n"
         "  if (BG.on && FEAT_GV) g += ozTile();\n"
         "  for (i = 0; i < HB_SEC.length; i++){\n"
         "    k = HB_SEC[i].k; any = false;\n"
         "    if (!hubRowOn(k, ts)) continue;\n"
         "    if (yalin()){\n"
         "      if (kmpIs(k)){ if (kd) continue; kd = true; ky = kmpTile(ts); if (ky) g += ky; continue; }          /* yarışma + çalışan + müşteri kampanyaları tek karo */\n"
         "      if (lgRole() === 'p' && hubEmpty(k === 'pf' && plSee('mf') ? ['pf', 'mf'] : [k], ts)) continue;   /* personelde içi boş karo görünmez */\n"
         "    }\n",
         'hubHome döngüsü')
    sub1("  if (!h && !g) h = '<p class=\"hb-em\">' + (hubLoaded(ts) ? 'Şimdilik gösterilecek bir şey yok.' : 'Yükleniyor…') + '</p>';\n"
         "  return h + (g ? '<div class=\"hb-grid\">' + g + '</div>' : '');",
         "  if (!h && !g && !gt) h = '<p class=\"hb-em\">' + (hubLoaded(ts) ? 'Şimdilik gösterilecek bir şey yok.' : 'Yükleniyor…') + '</p>';\n"
         "  if (yalin() && BG.on && gt && g) return h + '<p class=\"hb-gh\">TAKİP VE RAPORLAR</p><div class=\"hb-grid\">' + gt + '</div><p class=\"hb-gh\">YAYINLAR</p><div class=\"hb-grid\">' + g + '</div>';\n"
         "  g = gt + g;\n"
         "  return h + (g ? '<div class=\"hb-grid\">' + g + '</div>' : '');",
         'hubHome sonu')
    sub1("  else if (a === 'sdtab'){ HUB.sd = b.getAttribute('data-v') === '1'; hubRender(); }\n",
         "  else if (a === 'sdtab'){ HUB.sd = b.getAttribute('data-v') === '1'; hubRender(); }\n"
         "  else if (a === 'kmp') hubKmp(b.getAttribute('data-k'));\n",
         'hubClick kmp')
    sub1("    sp = hubSec(HUB.sec); title = sp.n; sub = t.name;\n",
         "    sp = hubSec(HUB.sec); title = yalin() && kmpIs(HUB.sec) ? 'Kampanyalar' : sp.n; sub = t.name;\n",
         'hubRender başlık')
    sub1("    h = HUB.sec === 'vd' ? hubVdView(t) : (sp.pl ? plView(t, HUB.sec) : hubPubView(t, HUB.sec));\n",
         "    h = (yalin() && kmpIs(HUB.sec) ? kmpSeg(t) : '') + (HUB.sec === 'vd' ? hubVdView(t) : (sp.pl ? plView(t, HUB.sec) : hubPubView(t, HUB.sec)));\n",
         'hubRender içerik')

    # 4) Gidişat kartı
    sub1("function buildCard(o, idx, store){\n", KART_HELPERS + "function buildCard(o, idx, store){\n", 'buildCard başı')
    sub1("'</span></span>' + IC.chev + '</span><span class=\"pcoll\">' + tilesHTML(o, false) + '</span>');",
         "'</span></span>' + IC.chev + '</span>' + gerideHTML(o) + '<span class=\"pcoll\">' + tilesHTML(o, false) + '</span>');",
         'buildCard gövde')
    sub1("  c.body.hidden = !open;\n  if (open) playIn(c.body);\n  $('#btnAll').textContent",
         "  c.body.hidden = !open;\n  if (open) playIn(c.body);\n"
         "  if (yalin() && c.root.closest && c.root.closest('#list')){ if (open) playIn($('.pcoll', c.btn)); fitSoon(); }   /* yalın düzen: kutular yeni görünür, doluluk ve yazı ölçüsü yeniden kurulur; kapanınca «geride» satırı yeniden sığar */\n"
         "  $('#btnAll').textContent",
         'setOpen')
    sub1("function fitAll(){\n  Array.prototype.forEach.call(document.querySelectorAll('.t .tl, .t .tv, .tx .txn, .tx .txv, .tx .txs, .t .ts'), fitOne);\n",
         "function fitAll(){\n  Array.prototype.forEach.call(document.querySelectorAll('.t .tl, .t .tv, .tx .txn, .tx .txv, .tx .txs, .t .ts'), fitOne);\n"
         "  try { gerideFit(); } catch(e){}                                              /* yalın düzen: «geride» satırı tek satıra sığar */\n",
         'fitAll')

    # 5) Kritik Başlıklar: (i) penceresi
    sub1("function fxInfoOpen(from){\n  var w = fxInfoEl(), s = w.querySelector('.sheet');\n  FX.from = from || document.activeElement; FX.info = true;\n  s.innerHTML = fxInfoHTML();\n",
         KRITIK_HELPER + "function fxInfoOpen(from){\n  var w = fxInfoEl(), s = w.querySelector('.sheet');\n  FX.from = from || document.activeElement; FX.info = true;\n  s.innerHTML = fxInfoHTML();\n  fxKritikNote(s, FX.from);\n",
         'fxInfoOpen')

    # +) Önizlemede personel görünümü gerçek personel gibi: Excel yükleme ve yayın düğmesi yok
    sub1("function lgCanXl(){ return !LG.sess || LG.sess.r !== 'p'; }",
         "function lgCanXl(){ return PRV ? PRV !== 'p' : (!LG.sess || LG.sess.r !== 'p'); }",
         'lgCanXl önizleme')
    return out


if __name__ == '__main__':
    sys.exit('Bu dosya make_sade.py tarafından kullanılır.')
