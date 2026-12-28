const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 3102;
const BASE = `http://localhost:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), GEMINI_API_KEY: '' },
    stdio: 'ignore',
  });
  // espera o servidor responder
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('servidor não subiu para o teste');
});

after(() => {
  if (server) server.kill();
});

test('GET /health responde ok com o banco de questões', async () => {
  const res = await fetch(`${BASE}/health`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.status, 'ok');
  assert.ok(body.questoes_cache > 0, 'banco de questões deveria ter itens');
});

test('GET / serve a página inicial', async () => {
  const res = await fetch(`${BASE}/`);
  assert.strictEqual(res.status, 200);
  const html = await res.text();
  assert.match(html, /<html/i);
});

test('arquivo fora de public/ é bloqueado', async () => {
  const res = await fetch(`${BASE}/..%2fserver.js`);
  assert.notStrictEqual(res.status, 200);
});
