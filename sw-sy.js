/* SY Panel: telefona bildirim.
   Bu dosya tum-kalemler-sy.html ile AYNI klasörde durmalı ve adı sw-sy.js olmalı.
   Tek görevi: ntfy.sh'tan gelen kısa haberi bu uygulamanın adı ve simgesiyle göstermek.
   Hiçbir veri saklamaz, hiçbir yere göndermez, sayfa isteklerine karışmaz (fetch dinlemez).
   Ana Gidişat uygulamasının sw.js dosyasından AYRIDIR: kapsamı yalnızca tum-kalemler-sy.html olduğu için ikisi birbirinin kaydını bozmaz. */
'use strict';

var SCOPE = self.registration.scope;                 /* …/tum-kalemler-sy.html */
var BASE = new URL('./', SCOPE).href;                /* sayfanın bulunduğu klasör */
/* Haberin etiketi hangi başlığı açacağını söyler (yayınlayan uygulama etiketi koyar). */
var TABS = { 'sy-tk': 'tk', 'sy-cihaz': 'cihaz', 'sy-getiren': 'getiren', 'sy-tfs': 'tfs', 'sy-sol': 'sol' };

self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });

function clean(s, n){ return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]+/g, ' ').slice(0, n); }

function tabOf(m){
  var t = m && m.tags, i;
  if (Array.isArray(t)) for (i = 0; i < t.length; i++)
    if (typeof t[i] === 'string' && Object.prototype.hasOwnProperty.call(TABS, t[i])) return TABS[t[i]];
  return '';
}

function show(title, body, tag, tab){
  var o = { body: body, lang: 'tr', icon: BASE + 'icon-sy-panel.png', vibrate: [70, 60, 70], data: { tab: tab || '' } };   /* titreşimi yalnızca Android uygular */
  if (tag) o.tag = tag;
  return self.registration.showNotification(title, o);
}

function notice(data){
  var m = data && data.message;
  if (data && data.event === 'message' && m && (m.event === 'message' || m.event == null))
    return show(clean(m.title, 80) || 'SY Panel', clean(m.message, 300), m.id ? 'sy-' + clean(m.id, 40) : '', tabOf(m));
  if (data && data.event === 'subscription_expiring')
    return show('Bildirim süresi doluyor', 'SY Panel\'i bir kez açmanız yeter.', 'sy-sure', '');
  return show('SY Panel', 'Yeni bildirim', 'sy-yeni', '');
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
      .catch(function(){ return self.registration.showNotification('SY Panel', { body: 'Yeni bildirim' }); })
      .catch(function(){})
  );
});

/* Bildirime dokununca uygulama açılır: açık pencere varsa öne gelir ve ilgili başlığa geçer, yoksa o başlıkta açılır. */
function openApp(tab){
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
    var i;
    for (i = 0; i < list.length; i++)
      if (String(list[i].url).indexOf(SCOPE) === 0 && list[i].focus){
        if (tab){ try { list[i].postMessage({ sy: 'git', tab: tab }); } catch(x){} }
        return list[i].focus();
      }
    if (self.clients.openWindow) return self.clients.openWindow(SCOPE + (tab ? '#' + tab : ''));
  });
}
self.addEventListener('notificationclick', function(e){
  var d = e.notification && e.notification.data, tab = d && typeof d.tab === 'string' ? d.tab : '';
  e.notification.close();
  e.waitUntil(openApp(tab).catch(function(){}));
});
