/* PT 일일 스케줄 — 기본 서비스워커
 * 전략: network-first (네트워크에서 항상 최신 파일을 먼저 받고, 오프라인일 때만 캐시로 폴백)
 * - 이 출처(같은 도메인)의 정적 파일만 다룬다.
 * - Supabase API(supabase.co 등 외부 출처)와 인증/DB 요청은 가로채지도, 캐시하지도 않는다 (pass-through).
 * - 새 버전이 배포되면 skipWaiting + clients.claim 으로 바로 최신 셸로 바뀐다.
 */
const CACHE = 'pt-shell-20261229a';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './config.js',
  './supabase-shim.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;                       // 쓰기(POST/PATCH/DELETE)는 손대지 않음
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;        // Supabase·CDN 등 외부 요청은 절대 캐시하지 않음
  if (url.pathname.endsWith('/sw.js')) return;            // 서비스워커 스크립트 자체는 캐시하지 않음
  const p = url.pathname;
  if (/\/(rest|auth|storage|functions|realtime|graphql)(\/|$)/.test(p)) return;   // 혹시 같은 출처의 API 경로도 통과

  // network-first: 항상 네트워크 → 성공하면 같은 출처 정적 파일만 캐시에 최신본 저장 → 실패(오프라인) 시 캐시 폴백
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : null) || Response.error())
      )
  );
});
