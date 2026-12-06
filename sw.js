/* Gidişat: telefona bildirim.
   Bu dosya index_2.html ile AYNI klasörde durmalı ve adı sw.js olmalı.
   Tek görevi: ntfy.sh'tan gelen haberi bu uygulamanın adı ve simgesiyle göstermek.
   Hiçbir veri saklamaz, hiçbir yere göndermez, sayfa isteklerine karışmaz (fetch dinlemez). */
'use strict';

var CACHE = 'gk-app';

self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });

function clean(s, n){ return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]+/g, ' ').slice(0, n); }

/* Sayfanın önbelleğe yazdığı iki küçük not: uygulamanın adresi ve simgesi (mağaza kodu içermez). */
function saved(name){
  try {
    return caches.open(CACHE).then(function(c){ return c.match(self.registration.scope + name); })
      .then(function(r){ return r ? r.text() : ''; })
      .catch(function(){ return ''; });
  } catch(e){ return Promise.resolve(''); }
}

/* Sessiz saatler: sayfa iki saat sayısını (başlangıç, bitiş) 'app-quiet' notuna yazar. O saatlerde bildirim yine görünür ama ses ve titreşim olmaz. */
function quietNow(q){
  var h;
  try { q = JSON.parse(q); } catch(e){ return false; }
  if (!q || typeof q.a !== 'number' || typeof q.b !== 'number' || q.a === q.b || q.a < 0 || q.a > 23 || q.b < 0 || q.b > 23) return false;
  h = new Date().getHours();
  return q.a < q.b ? (h >= q.a && h < q.b) : (h >= q.a || h < q.b);
}

function show(title, body, tag){
  return Promise.all([saved('app-icon'), saved('app-quiet')]).then(function(r){
    var ic = r[0], o = { body: body, lang: 'tr', vibrate: [70, 60, 70] };   /* titreşimi yalnızca Android uygular */
    if (quietNow(r[1])){ o.silent = true; delete o.vibrate; }            /* silent ile vibrate birlikte verilemez */
    if (tag) o.tag = tag;
    if (ic && ic.indexOf(self.registration.scope) === 0) o.icon = ic;    /* yalnızca bu uygulamanın kendi simgesi */
    return self.registration.showNotification(title, o);
  });
}

/* Etiket: aynı etiketli bildirimler birbirinin yerine geçer.
   Normalde her haber ayrıdır (ntfy kimliği). Bölge müdürünün mesajı ise birden çok şubenin konusuna aynı anda gider;
   hepsine kayıtlı tek telefonda (müdürün kendi telefonu) sekiz ayrı bildirim yığılmasın diye, aynı gönderimin etiketi ortaktır. */
function tagOf(m){
  var t = m.tags, i;
  if (Array.isArray(t)) for (i = 0; i < t.length; i++)
    if (typeof t[i] === 'string' && /^gk-bm-[0-9a-z]{10,40}$/.test(t[i])) return t[i];
  return m.id ? 'gk-' + clean(m.id, 40) : '';
}

/* Sessiz sohbet: gönderen cihaz sohbet haberlerine «gk-c-…» etiketi koyar (şube grubu: gk-c-ch, Bölge: gk-c-rc, Müdürler: gk-c-md, kişiye özel: gk-c-<12 karakter>).
   Sayfa, bu telefonda sessize alınan sohbetleri { etiket: bitiş (ms) | -1 (her zaman) } olarak 'app-mute' notuna yazar. Etiket orada varsa bildirim ses ve titreşimsiz,
   en sade hâliyle açılır ve birkaç saniye sonra kendiliğinden kapanır: iPhone, her haber için bir bildirim gösterilmesini ister; göstermeyen aboneliği iptal eder. */
function chatTag(m){
  var t = m && m.tags, i;
  if (Array.isArray(t)) for (i = 0; i < t.length; i++)
    if (typeof t[i] === 'string' && /^gk-c-[0-9a-z]{2,12}$/.test(t[i])) return t[i];
  return '';
}
function mutedChat(note, tag){
  var o;
  if (!tag || !note) return false;
  try { o = JSON.parse(note); } catch(e){ return false; }
  if (!o || typeof o !== 'object' || !Object.prototype.hasOwnProperty.call(o, tag)) return false;
  return o[tag] === -1 || (typeof o[tag] === 'number' && o[tag] > Date.now());
}
function showMuted(){
  var tag = 'gk-sessiz';
  return saved('app-icon').then(function(ic){
    var o = { body: 'Sessiz sohbette yeni mesaj', lang: 'tr', silent: true, tag: tag };
    if (ic && ic.indexOf(self.registration.scope) === 0) o.icon = ic;
    return self.registration.showNotification('Gidişat', o);
  }).then(function(){
    return new Promise(function(res){ setTimeout(res, 2500); });
  }).then(function(){
    return self.registration.getNotifications({ tag: tag }).then(function(l){
      var i;
      for (i = 0; i < l.length; i++){ try { l[i].close(); } catch(e){} }
    });
  });
}
function showMsg(m){ return show(clean(m.title, 80) || 'Gidişat', clean(m.message, 900), tagOf(m)); }

function notice(data){
  var m = data && data.message, ct;
  if (data && data.event === 'message' && m && (m.event === 'message' || m.event == null)){
    ct = chatTag(m);
    if (!ct) return showMsg(m);
    return saved('app-mute').then(function(q){ return mutedChat(q, ct) ? showMuted() : showMsg(m); });
  }
  if (data && data.event === 'subscription_expiring')
    return show('Bildirim süresi doluyor', 'Uygulamayı bir kez açman yeter.', 'gk-sure');
  return show('Yeni bildirim', 'Uygulamayı açıp bak.', 'gk-yeni');
}

/* Her push için MUTLAKA bir bildirim gösterilir (iPhone, göstermeyen abonelikleri iptal eder);
   bir şey ters giderse bile en sade bildirim yine çıkar. */
self.addEventListener('push', function(e){
  var data = null, t;
  try { data = e.data ? e.data.json() : null; }
  catch(x){
    try { t = e.data ? e.data.text() : ''; } catch(y){ t = ''; }
    data = t ? { event: 'message', message: { event: 'message', message: t } } : null;
  }
  e.waitUntil(
    Promise.resolve().then(function(){ return notice(data); })
      .catch(function(){ return self.registration.showNotification('Gidişat', { body: 'Yeni bildirim' }); })
      .catch(function(){})
  );
});

/* Bildirime dokununca uygulama açılır: açık pencere varsa öne gelir, yoksa uygulamanın adresi açılır. */
function openApp(){
  var scope = self.registration.scope;
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
    var i;
    for (i = 0; i < list.length; i++)
      if (String(list[i].url).indexOf(scope) === 0 && list[i].focus) return list[i].focus();
    return saved('app-url').then(function(u){
      if (self.clients.openWindow) return self.clients.openWindow(u && u.indexOf(scope) === 0 ? u : scope);
    });
  });
}
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  e.waitUntil(openApp().catch(function(){}));
});
