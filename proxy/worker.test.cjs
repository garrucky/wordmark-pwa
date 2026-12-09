const assert = require('assert');
const path = require('path');

(async () => {
  const modulePath = path.join(__dirname, 'worker.js');
  const { default: worker } = await import('file://' + modulePath.replace(/\\/g, '/'));

  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, headers: Object.fromEntries(new Headers(init.headers).entries()), method: init.method });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const origin = 'https://garrucky.github.io';
  const chatPath = '/compatible-mode/v1/chat/completions';

  const preflight = await worker.fetch(new Request('https://proxy.example' + chatPath, { method: 'OPTIONS', headers: { Origin: origin } }), {});
  assert.strictEqual(preflight.status, 204);
  assert.strictEqual(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  assert.ok(preflight.headers.get('Access-Control-Allow-Headers').includes('x-proxy-token'));

  const badOrigin = await worker.fetch(new Request('https://proxy.example' + chatPath, { method: 'POST', headers: { Origin: 'https://evil.example' } }), {});
  assert.strictEqual(badOrigin.status, 403);

  const badPath = await worker.fetch(new Request('https://proxy.example/v1/tools/tts', { method: 'POST', headers: { Origin: origin } }), {});
  assert.strictEqual(badPath.status, 404);

  const getMethod = await worker.fetch(new Request('https://proxy.example' + chatPath, { method: 'GET', headers: { Origin: origin } }), {});
  assert.strictEqual(getMethod.status, 405);

  const noToken = await worker.fetch(new Request('https://proxy.example' + chatPath, { method: 'POST', headers: { Origin: origin } }), { PROXY_TOKEN: 's3cret' });
  assert.strictEqual(noToken.status, 401);

  const passThrough = await worker.fetch(new Request('https://proxy.example' + chatPath, {
    method: 'POST',
    headers: { Origin: origin, Authorization: 'Bearer sk-sp-local', 'X-Proxy-Token': 's3cret', 'Content-Type': 'application/json' },
    body: '{"ping":1}',
  }), { PROXY_TOKEN: 's3cret' });
  assert.strictEqual(passThrough.status, 200);
  assert.strictEqual(passThrough.headers.get('Access-Control-Allow-Origin'), origin);
  const forwarded = calls[calls.length - 1];
  assert.strictEqual(forwarded.url, 'https://token-plan.cn-beijing.maas.aliyuncs.com' + chatPath);
  assert.strictEqual(forwarded.headers.authorization, 'Bearer sk-sp-local');

  calls.length = 0;
  const injected = await worker.fetch(new Request('https://proxy.example' + chatPath, {
    method: 'POST',
    headers: { Origin: origin, Authorization: 'Bearer sk-sp-local', 'Content-Type': 'application/json' },
    body: '{}',
  }), { DASHSCOPE_KEY: 'sk-sp-server' });
  assert.strictEqual(injected.status, 200);
  assert.strictEqual(calls[0].headers.authorization, 'Bearer sk-sp-server');

  const tooLarge = await worker.fetch(new Request('https://proxy.example' + chatPath, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Length': String(11 * 1024 * 1024) },
  }), {});
  assert.strictEqual(tooLarge.status, 413);

  globalThis.fetch = realFetch;
  console.log(JSON.stringify({ passed: 8, failed: 0 }));
})().catch(error => {
  console.error(error);
  process.exit(1);
});
