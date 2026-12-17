const CACHE_PREFIX = 'focus-flow-pages-' + self.registration.scope + '-';
const CACHE = CACHE_PREFIX + 'v23.1';
const shell = ['index.html','pages/class.js','pages/class.css','pages/model.js', 'pages/install.css', 'pages/install.js', 'manifest.webmanifest', 'static/studio-small.png', 'static/studio-icon.png'];
const root = new URL(self.registration.scope);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(shell.map(path => new Request(new URL(path, root), {cache: 'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function fetchShell(request, path) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.status === 200 && response.type === 'basic' && !response.redirected) {
      await cache.put(path, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const saved = await cache.match(path);
    if (saved) return saved;
    throw error;
  }
}

async function media(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request.url);
  const range = request.headers.get('range');
  if (!saved) {
    const response = await fetch(request);
    if (response.status === 200 && !response.redirected &&
        /^(image|video)\//.test(response.headers.get('content-type') || '')) {
      await cache.put(request.url, response.clone()).catch(() => {});
    }
    return response;
  }
  if (!range) return saved;
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!match) return fetch(request);
  const file = await saved.blob();
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), file.size-1) : file.size-1;
  if (start > end) return new Response(null, {status: 416, headers: {'Content-Range': 'bytes */' + file.size}});
  return new Response(file.slice(start, end+1), {status: 206, headers: {
    'Content-Type': file.type,
    'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes ' + start + '-' + end + '/' + file.size,
    'Content-Length': String(end-start+1)
  }});
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
  const path = url.pathname.slice(root.pathname.length) || 'index.html';
  if (shell.includes(path)) event.respondWith(fetchShell(req, path));
  else if (/^seed\/[a-z0-9-]+\.(jpg|mp4)$/.test(path)) event.respondWith(media(req));
});
