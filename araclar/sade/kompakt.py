#!/usr/bin/env python3
# Kompakt giriş: index_2.html metnine uygulanan kesin değiştirmeler.
# Önizleme (make_sade.py) ve ileride canlıya alma AYNI kodu kullanır; her değiştirme tam olarak 1 kez eşleşmezse durur.
#   patch(src)  -> değiştirilmiş metin (JS)
#   css()       -> eklenecek stil
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def css():
    return open(os.path.join(HERE, 'kompakt.css'), encoding='utf-8').read().strip()


def patch(src):
    out = src

    def sub1(old, new, what):
        nonlocal out
        n = out.count(old)
        if n != 1:
            sys.exit('HATA (kompakt): «%s» %d kez bulundu (1 olmalı)' % (what, n))
        out = out.replace(old, new)

    # 1) Kişi kartının grupları: grup sırası sınıfı (renk), Aksesuar ve VAS'ta toplam kutuları katlanır
    sub1("""    GROUPS.forEach(function(g){
      var gw = el('div', 'egrp'), h = el('div', 'egh', '<span>' + esc(g.n) + '</span><small></small>'), grid = el('div', 'egrid');
      gsum[g.n] = $('small', h);
      g.f.forEach(function(a){ grid.appendChild(buildField(i, p, a, inputs, fields)); });
      eaBuild(i, grid, c, g, fields);                                        /* 88. sürüm: Aksesuar ve VAS «Satış ekle» */
      gw.appendChild(h); gw.appendChild(grid); body.appendChild(gw);
    });""",
         """    GROUPS.forEach(function(g, gi){
      var gw = el('div', 'egrp g' + (gi % 4)), h = el('div', 'egh', '<span>' + esc(g.n) + '</span><small></small>'), grid = el('div', 'egrid');
      gsum[g.n] = $('small', h);
      g.f.forEach(function(a){ grid.appendChild(buildField(i, p, a, inputs, fields)); });
      eaBuild(i, grid, c, g, fields);                                        /* 88. sürüm: Aksesuar ve VAS «Satış ekle» */
      kgFold(gw, h, grid);                                                   /* kompakt giriş: toplam kutuları ✎ ile açılan bölmeye alınır */
      gw.appendChild(h); gw.appendChild(grid); body.appendChild(gw);
    });""",
         'buildCards grup döngüsü')

    # 2) «Satış ekle» kutusu: tek satır (Ad · tutar · adet · Ekle)
    sub1("""function eaBox(i, d, nm){
  var one = !d.ak, ai = ' data-ch="' + d.id + '" data-p="' + i + '"';
  return '<div class="eaw' + (one ? ' one' : '') + '"><div class="eah"><b>' + esc(d.t) + '</b><small>yazdığın toplama eklenir</small></div>'
    + '<div class="egrid">'
    + '<div class="et tl"><div class="eti"><span class="el"><span class="en">Satış tutarı</span></span><span class="ec2"><span class="eu" aria-hidden="true">₺</span>'
    + '<input class="ev eat" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" spellcheck="false" data-ea="in"' + ai + ' value="" placeholder="0" aria-label="' + esc(nm + ' ' + d.lb + ' satış tutarı, lira') + '"></span></div></div>'
    + (one ? '' : '<div class="et"><div class="eti"><span class="el"><span class="en">Satış adedi</span></span><span class="ec2">'
      + '<button type="button" class="eb m" data-ea="m"' + ai + ' aria-label="' + esc(nm + ' satış adedini azalt') + '">−</button>'
      + '<input class="ev ean" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" data-ea="nin"' + ai + ' value="1" aria-label="' + esc(nm + ' ' + d.lb + ' satış adedi') + '">'
      + '<button type="button" class="eb p" data-ea="p"' + ai + ' aria-label="' + esc(nm + ' satış adedini artır') + '">+</button></span></div></div>')
    + '</div>'
    + '<button type="button" class="eab" data-ea="add"' + ai + '><span class="eabt">+ Ekle</span></button>'
    + '<p class="eam" role="status" aria-live="polite" hidden></p>'
    + '<div class="eal" hidden><span class="ealt"></span><button type="button" data-ea="undo"' + ai + '>Geri al</button></div></div>';
}
""",
         """function eaBox(i, d, nm){                                                    /* kompakt giriş: tek satır — Ad · tutar · (adet) · Ekle */
  var one = !d.ak, ai = ' data-ch="' + d.id + '" data-p="' + i + '"', hd = d.lb.charAt(0).toUpperCase() + d.lb.slice(1);
  return '<div class="eaw' + (one ? ' one' : '') + '"><span class="eah"><b>' + esc(hd) + '</b></span>'
    + '<span class="eati"><span class="eu" aria-hidden="true">₺</span>'
    + '<input class="ev eat" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" spellcheck="false" data-ea="in"' + ai + ' value="" placeholder="Tutar" aria-label="' + esc(nm + ' ' + d.lb + ' satış tutarı, lira') + '"></span>'
    + (one ? '' : '<span class="eats">'
      + '<button type="button" class="eb m" data-ea="m"' + ai + ' aria-label="' + esc(nm + ' satış adedini azalt') + '">−</button>'
      + '<i class="eau" aria-hidden="true">adet</i>'
      + '<input class="ev ean" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" data-ea="nin"' + ai + ' value="1" aria-label="' + esc(nm + ' ' + d.lb + ' satış adedi') + '">'
      + '<button type="button" class="eb p" data-ea="p"' + ai + ' aria-label="' + esc(nm + ' satış adedini artır') + '">+</button></span>')
    + '<button type="button" class="eab" data-ea="add"' + ai + '><span class="eabt">+ Ekle</span></button>'
    + '<p class="eam" role="status" aria-live="polite" hidden></p>'
    + '<div class="eal" hidden><span class="ealt"></span><button type="button" data-ea="undo"' + ai + '>Geri al</button></div></div>';
}
var KG_PEN = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6 13.4l.7-3 7.4-7.4a1.4 1.4 0 0 1 2 0l.3.3a1.4 1.4 0 0 1 0 2L5.6 12.7z"/><path d="M9.6 3.8l2.6 2.6"/></svg>';
function kgFold(gw, h, grid){                                                /* kompakt giriş: «Satış ekle» satırları görünür kalır; toplam kutuları (Aksesuar, Aks. adet, VAS) başlıktaki ✎ ile açılır */
  var tot, tg, n = 0;
  if (!$('.eadd', grid)) return;
  tot = el('div', 'eatot'); tg = el('button', 'eatg');
  Array.prototype.slice.call(grid.children).forEach(function(x){ if (x.classList.contains('et')){ tot.appendChild(x); n++; } });
  if (!n) return;
  gw.classList.add('egx');
  tot.hidden = true;
  tg.type = 'button'; tg.setAttribute('aria-expanded', 'false'); tg.setAttribute('aria-label', 'Toplamları düzelt'); tg.innerHTML = KG_PEN;
  tg.addEventListener('click', function(){ var on = tot.hidden; tot.hidden = !on; tg.setAttribute('aria-expanded', on ? 'true' : 'false'); tg.classList.toggle('on', on); });
  h.appendChild(tg); grid.appendChild(tot);
}
""",
         'eaBox')
    return out


if __name__ == '__main__':
    sys.exit('Bu dosya make_sade.py tarafından kullanılır.')
