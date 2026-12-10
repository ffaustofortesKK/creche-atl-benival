/* Service worker: permite instalar a app e usá-la sem internet.
   Ao publicar uma versão nova, mude o número em VERSAO para os telemóveis atualizarem. */
const VERSAO = 'atl-benival-v5';
const FICHEIROS = [
  './', './index.html', './admin.html', './css/style.css',
  './js/db.js', './js/ui.js', './js/exportar.js', './js/app.js',
  './js/modulos/administracao.js', './js/modulos/viaturas.js', './js/modulos/tesouraria.js', './js/modulos/caixa.js', './js/modulos/contabilidade.js', './js/modulos/estoque.js',
  './js/modulos/rh.js', './js/modulos/administrador.js',
  './manifest.json', './manifest-admin.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/admin-192.png', './icons/admin-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(FICHEIROS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Tenta a internet primeiro (para receber atualizações); sem internet usa a cópia guardada
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(r => {
      if (r && r.ok) { const copia = r.clone(); caches.open(VERSAO).then(c => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
