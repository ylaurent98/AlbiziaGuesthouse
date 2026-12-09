const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

test('Worker verifies the exact signed Stripe bytes and rejects oversized requests', () => {
 const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
  import assert from 'node:assert/strict';
  import { createHmac } from 'node:crypto';
  import worker from './worker/index.mjs';
  const env = process.env;
  const body = '{ "livemode":false, "type":"customer.created", "description":"Albizia 🌿" }\\n';
  const timestamp = Math.floor(Date.now()/1000);
  const mac = createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(timestamp+'.'+body).digest('hex');
  const headers = { 'stripe-signature': 't='+timestamp+',v1='+mac };
  const submit = (body, headers) => worker.fetch(new Request('https://worker.invalid/api/payments/webhook', {
   method: 'POST', body, headers,
  }), env);
  assert.deepEqual(await (await submit(body, headers)).json(), { received: true });
  assert.equal((await submit(body.trim(), headers)).status,400);
  assert.equal((await submit(body)).status,400);
  assert.equal((await submit('x'.repeat(1024*1024+1), headers)).status,413);
 `], {
  encoding: 'utf8',
  env: { ...process.env, PAYMENT_MODE:'test', STRIPE_SECRET_KEY:'sk_test_fixture', STRIPE_WEBHOOK_SECRET:'whsec_fixture' },
 });
 assert.equal(result.status, 0, result.stderr);
});
