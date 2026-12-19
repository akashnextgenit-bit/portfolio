import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/test';
process.env.JWT_ACCESS_SECRET ||= 'test-access-secret';
process.env.JWT_REFRESH_SECRET ||= 'test-refresh-secret';

const enquiry = { id: 'abc123', name: 'Priya', email: 'priya@example.com', subject: 'Website', message: 'We need a booking site for our salon.' };

test('sheet sync is skipped quietly when its settings are empty', async () => {
  const { appendToSheet } = await import('../services/alert-service.js');
  const { env } = await import('../config/env.js');
  env.googleSheet = { webhookUrl: undefined, secret: undefined };
  let called = false;
  const original = globalThis.fetch;
  globalThis.fetch = async () => { called = true; return new Response('ok'); };
  try {
    assert.equal(await appendToSheet(enquiry), false);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = original;
  }
});

test('sheet sync sends the secret and the row values', async () => {
  const { appendToSheet } = await import('../services/alert-service.js');
  const { env } = await import('../config/env.js');
  env.googleSheet = { webhookUrl: 'https://script.example/exec', secret: 'S' };
  let body;
  const original = globalThis.fetch;
  globalThis.fetch = async (u, opts) => { body = JSON.parse(opts.body); return new Response('{}', { status: 200 }); };
  try {
    assert.equal(await appendToSheet(enquiry), true);
    assert.equal(body.secret, 'S');
    assert.equal(body.row[1], 'Priya');
    assert.equal(body.row[5], 'abc123');
  } finally {
    globalThis.fetch = original;
  }
});

test('a failing sheet sync throws so the caller can log it', async () => {
  const { appendToSheet } = await import('../services/alert-service.js');
  const { env } = await import('../config/env.js');
  env.googleSheet = { webhookUrl: 'https://script.example/exec', secret: 'S' };
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('bad', { status: 500 });
  try {
    await assert.rejects(() => appendToSheet(enquiry), /status 500/);
  } finally {
    globalThis.fetch = original;
  }
});
