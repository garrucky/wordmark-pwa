const DEFAULT_UPSTREAM = 'https://token-plan.cn-beijing.maas.aliyuncs.com';
const ALLOWED_PATHS = new Set([
  '/compatible-mode/v1/chat/completions',
  '/api/v1/services/aigc/multimodal-generation/generation',
  '/api/v1/services/audio/tts/SpeechSynthesizer',
]);
const ALLOWED_ORIGINS = new Set([
  'https://garrucky.github.io',
  'http://127.0.0.1:8765',
  'http://127.0.0.1:8766',
  'http://127.0.0.1:8767',
  'http://localhost:8765',
  'http://localhost:8766',
  'null',
]);
const MAX_BODY = 10 * 1024 * 1024;
const UPSTREAM_TIMEOUT = 20000;

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, content-type, x-proxy-token',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function deny(status, origin) {
  return new Response(null, { status, headers: corsHeaders(origin) });
}

export default {
  async fetch(request, env = {}) {
    const origin = request.headers.get('Origin') || '';
    if (!ALLOWED_ORIGINS.has(origin)) return deny(403, origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== 'POST') return deny(405, origin);

    const url = new URL(request.url);
    if (!ALLOWED_PATHS.has(url.pathname)) return deny(404, origin);

    if (env.PROXY_TOKEN && request.headers.get('X-Proxy-Token') !== env.PROXY_TOKEN) {
      return deny(401, origin);
    }
    if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return deny(413, origin);

    const headers = new Headers();
    headers.set('Content-Type', request.headers.get('Content-Type') || 'application/json');
    if (env.DASHSCOPE_KEY) headers.set('Authorization', 'Bearer ' + env.DASHSCOPE_KEY);
    else if (request.headers.get('Authorization')) headers.set('Authorization', request.headers.get('Authorization'));

    const upstream = (env.UPSTREAM || DEFAULT_UPSTREAM) + url.pathname + url.search;
    const response = await fetch(upstream, {
      method: 'POST',
      headers,
      body: request.body,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT),
    });

    const out = new Response(response.body, {
      status: response.status,
      headers: { 'Content-Type': response.headers.get('Content-Type') || 'application/json' },
    });
    for (const [key, value] of Object.entries(corsHeaders(origin))) out.headers.set(key, value);
    return out;
  },
};
