import availability from '../api/booking/availability.js';
import calendar from '../api/booking/calendar.js';
import reservation from '../api/booking/reservation.js';
import pay from '../api/bookings/pay.js';
import status from '../api/bookings/status.js';
import checkout from '../api/create-checkout-session.js';
import databaseHealth from '../api/health/database.js';
import bookingLink from '../api/internal/booking-link.js';
import pmsBookings from '../api/internal/pms-bookings.js';
import reconcile from '../api/internal/reconcile-payments.js';
import testAllocation from '../api/internal/test-allocation.js';
import webhook from '../api/payments/webhook.js';

const routes = new Map([
  ['/api/booking/availability', availability],
  ['/api/booking/calendar', calendar],
  ['/api/booking/reservation', reservation],
  ['/api/bookings/pay', pay],
  ['/api/bookings/status', status],
  ['/api/create-checkout-session', checkout],
  ['/api/health/database', databaseHealth],
  ['/api/internal/booking-link', bookingLink],
  ['/api/internal/pms-bookings', pmsBookings],
  ['/api/internal/reconcile-payments', reconcile],
  ['/api/internal/test-allocation', testAllocation],
  ['/api/payments/webhook', webhook],
]);

const maxBodyBytes = 1024 * 1024;

class BodyTooLarge extends Error {}

async function readBody(request) {
  if (!request.body) return '';
  const decoder = new TextDecoder();
  const reader = request.body.getReader();
  let size = 0;
  let body = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return body + decoder.decode();
      size += value.byteLength;
      if (size > maxBodyBytes) {
        await reader.cancel();
        throw new BodyTooLarge();
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function jsonError(status, error) {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function invoke(handler, request, scheduledTime) {
  const headers = new Headers();
  let statusCode = 200;
  const response = {
    setHeader(name, value) { headers.set(name, value); },
    status(code) { statusCode = code; return this; },
    json(value) { return Response.json(value, { status: statusCode, headers }); },
    end() { return new Response(null, { status: statusCode, headers }); },
  };

  const input = {
    method: request.method,
    headers: Object.fromEntries(request.headers),
    scheduledTime,
    deferLiveFulfillment: true,
    // Stripe reads the stream itself, before any decoding or JSON parsing.
    [Symbol.asyncIterator]: () => request.body?.[Symbol.asyncIterator]() ?? [][Symbol.iterator](),
  };
  if (handler !== webhook && request.method === 'POST') input.body = await readBody(request);
  return handler(input, response);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api' && !pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const handler = routes.get(pathname.replace(/\/$/, ''));
    if (!handler) return jsonError(404, 'Not found');
    if (handler === reservation && request.method === 'POST' && env.PAYMENT_MODE !== 'live') {
      return jsonError(503, 'Reservation creation disabled');
    }
    if (env.PAYMENT_MODE === 'live' && request.method === 'POST'
        && (handler === checkout || handler === pay)
        && (env.ENABLE_PMS_PAYMENT_WRITES !== 'true' || env.ENABLE_AUTOMATIC_PMS_DISPATCH !== 'true')) {
      return jsonError(503, handler === checkout ? 'Checkout disabled' : 'Installments disabled');
    }
    try {
      return await invoke(handler, request);
    } catch (error) {
      if (error instanceof BodyTooLarge) return jsonError(413, 'Request body too large');
      return jsonError(500, 'Request failed');
    }
  },

  async scheduled(controller, env) {
    const health = controller.cron === '0 8 * * *';
    if (!health && env.PAYMENT_MODE === 'test' && !env.STRIPE_SECRET_KEY) return;
    if (!env.CRON_SECRET) throw new Error('CRON_SECRET is required for scheduled jobs');
    const path = health ? '/api/health/database' : '/api/internal/reconcile-payments';
    const request = new Request('https://scheduled.invalid' + path, {
      headers: { Authorization: 'Bearer ' + env.CRON_SECRET },
    });
    const result = await invoke(routes.get(path), request, controller.scheduledTime);
    if (!result.ok) throw new Error('Scheduled job failed: ' + path + ' (' + result.status + ')');
  },
};
