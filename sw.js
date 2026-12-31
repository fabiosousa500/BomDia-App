const C = 'precos-inv-v57';
const FICHEIROS = ['./', 'index.html', 'pos.html', 'config.js', 'acesso.js', 'caixas.js', 'faturas.js', 'etiquetas.js', 'compras.js', 'folhas.js', 'volta.jpg', 'pdf.min.mjs', 'pdf.worker.min.mjs', 'manifest.json', 'logo.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  // guarda cada ficheiro à parte: se um faltar no servidor, os outros ficam guardados na mesma
  e.waitUntil(caches.open(C).then(c => Promise.all(FICHEIROS.map(f => c.add(f).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// rede primeiro (apanha atualizações), cache se estiver sem internet
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r && r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : new Response('', { status: 503 }))))
  );
});
