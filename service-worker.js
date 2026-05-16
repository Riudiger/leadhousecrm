// LeadHouse CRM — Service Worker
// Versão do cache — altere para forçar atualização
const CACHE_NAME = 'leadhouse-v1.2';

// Recursos para cache offline
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  'https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:wght@300;400;500;600&display=swap',
];

// ── INSTALL: pre-cache assets ──
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(PRECACHE_URLS.map(url => {
        return new Request(url, { mode: 'no-cors' });
      })).catch(() => {
        // Ignora falhas individuais no pre-cache
        return cache.addAll(['./index.html']);
      });
    }).then(() => self.skipWaiting())
  );
});

// ── ACTIVATE: limpar caches antigos ──
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// ── FETCH: estratégia Network First com fallback ──
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Requisições Backendless: sempre network (dados em tempo real)
  if (url.hostname.includes('backendless.com')) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return new Response(JSON.stringify({ error: 'offline', message: 'Sem conexão com o servidor' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  // Google Fonts: cache first
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return response;
        }).catch(() => cached || new Response('', { status: 404 }));
      })
    );
    return;
  }

  // App principal: Network First com fallback para cache
  event.respondWith(
    fetch(event.request)
      .then(response => {
        // Salva no cache se for uma boa resposta
        if (response && response.status === 200 && event.request.method === 'GET') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => {
        // Offline: serve do cache
        return caches.match(event.request).then(cached => {
          if (cached) return cached;
          // Fallback para index.html (SPA)
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Conteúdo indisponível offline', { status: 503 });
        });
      })
  );
});

// ── SYNC: background sync para salvar quando voltar online ──
self.addEventListener('sync', event => {
  if (event.tag === 'sync-leads') {
    event.waitUntil(syncPendingData());
  }
});

async function syncPendingData() {
  // Placeholder para sincronização em background
  console.log('[SW] Sincronizando dados pendentes...');
}

// ── PUSH NOTIFICATIONS ──
self.addEventListener('push', event => {
  let data = { title: 'LeadHouse CRM', body: 'Você tem novidades!' };
  try { data = event.data.json(); } catch(e) {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: './icon-192.png',
      badge: './icon-192.png',
      vibrate: [200, 100, 200],
      data: data.url || './',
      actions: [
        { action: 'open', title: 'Abrir App' },
        { action: 'close', title: 'Fechar' }
      ]
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  if (event.action === 'open' || !event.action) {
    event.waitUntil(
      clients.matchAll({ type: 'window' }).then(clientList => {
        for (const client of clientList) {
          if (client.url.includes('index.html') && 'focus' in client) return client.focus();
        }
        return clients.openWindow(event.notification.data || './');
      })
    );
  }
});

console.log('[LeadHouse SW] Service Worker ativo — v1.2');
