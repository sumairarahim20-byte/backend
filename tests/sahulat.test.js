import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, test } from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { BookingStatusHistory } from '../src/models/BookingStatusHistory.js';
import { ProviderProfile } from '../src/models/ProviderProfile.js';
import { Service } from '../src/models/Service.js';
import { User } from '../src/models/User.js';
import { seedDatabase } from '../src/seeds/seedData.js';

let server;
let baseUrl;

async function req(path, { method = 'GET', token = '', body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, data: json };
}

describe('Sahulat FemHack 2026 — End-to-End & Security Verification Suite', () => {
  let customerToken;
  let customer2Token;
  let providerToken;
  let provider2Token;
  let pendingProviderToken;
  let adminToken;
  let serviceId;
  let provider1UserId;
  let pendingProviderUserId;
  let createdBookingId;
  let publicTrackingToken;
  let customerNotifId;

  before(async () => {
    process.env.USE_IN_MEMORY_DB = 'true';
    process.env.ADMIN_INVITE_CODE = 'TEST_ADMIN_INVITE_2026';
    await connectDB();
    await seedDatabase();

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}/api`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
  });

  test('1. Customer registration & duplicate email rejection', async () => {
    const res = await req('/auth/register', {
      method: 'POST',
      body: {
        name: 'Hira Kamran',
        email: 'hira.test@sahulat.test',
        password: 'Password123!',
        city: 'Karachi',
        area: 'PECHS',
        role: 'customer',
      },
    });
    assert.equal(res.status, 201);
    assert.ok(res.data.token);
    assert.equal(res.data.user.role, 'customer');
    customer2Token = res.data.token;

    const dup = await req('/auth/register', {
      method: 'POST',
      body: {
        name: 'Hira Kamran',
        email: 'hira.test@sahulat.test',
        password: 'Password123!',
        role: 'customer',
      },
    });
    assert.equal(dup.status, 409);
  });

  test('2. Login & invalid credentials rejection', async () => {
    const bad = await req('/auth/login', {
      method: 'POST',
      body: { email: 'customer@sahulat.test', password: 'WrongPassword!' },
    });
    assert.equal(bad.status, 401);

    const cust = await req('/auth/login', {
      method: 'POST',
      body: { email: 'customer@sahulat.test', password: 'Customer123!' },
    });
    assert.equal(cust.status, 200);
    customerToken = cust.data.token;

    const prov = await req('/auth/login', {
      method: 'POST',
      body: { email: 'provider@sahulat.test', password: 'Provider123!' },
    });
    assert.equal(prov.status, 200);
    providerToken = prov.data.token;
    provider1UserId = prov.data.user.id;

    const prov2 = await req('/auth/login', {
      method: 'POST',
      body: { email: 'dr.sana@sahulat.test', password: 'Provider123!' },
    });
    assert.equal(prov2.status, 200);
    provider2Token = prov2.data.token;

    const pend = await req('/auth/login', {
      method: 'POST',
      body: { email: 'pending.provider@sahulat.test', password: 'Provider123!' },
    });
    assert.equal(pend.status, 200);
    pendingProviderToken = pend.data.token;
    pendingProviderUserId = pend.data.user.id;

    const adm = await req('/auth/login', {
      method: 'POST',
      body: { email: 'admin@sahulat.test', password: 'Admin123!' },
    });
    assert.equal(adm.status, 200);
    adminToken = adm.data.token;
  });

  test('3. Unauthorized access & role restrictions + admin invite code enforcement', async () => {
    const unauth = await req('/bookings');
    assert.equal(unauth.status, 401);

    const custAdmin = await req('/admin/overview', { token: customerToken });
    assert.equal(custAdmin.status, 403);

    const provAdmin = await req('/admin/overview', { token: providerToken });
    assert.equal(provAdmin.status, 403);

    const badAdminReg = await req('/auth/register', {
      method: 'POST',
      body: {
        name: 'Fake Admin',
        email: 'fakeadmin@sahulat.test',
        password: 'Password123!',
        role: 'admin',
        adminInviteCode: 'WRONG_CODE',
      },
    });
    assert.equal(badAdminReg.status, 403);
  });

  test('4. Provider verification gate & protected private document access', async () => {
    const svc = await Service.findOne({ slug: 'inverter-split-ac-master-wash' });
    serviceId = String(svc._id);

    // Booking a pending (unverified) provider must fail
    const failBook = await req('/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        serviceId,
        providerId: pendingProviderUserId,
        description: 'Testing pending provider rejection',
        address: 'House 10, F-10, Islamabad',
        area: 'F-10',
        city: 'Islamabad',
        bookingDate: '2026-12-15',
        bookingTime: '09:00',
      },
    });
    assert.equal(failBook.status, 400);
    assert.equal(failBook.data.code, 'PROVIDER_NOT_VERIFIED');

    // Private document access denied to unrelated customer
    const pendingProfile = await ProviderProfile.findOne({ user: pendingProviderUserId }).select('+documents');
    const docId = String(pendingProfile.documents[0]._id);
    const forbiddenDoc = await req(`/providers/${pendingProviderUserId}/documents/${docId}`, {
      token: customerToken,
    });
    assert.equal(forbiddenDoc.status, 403);

    // Admin approves pending provider
    const approve = await req(`/admin/providers/${pendingProfile._id}/verify`, {
      method: 'PATCH',
      token: adminToken,
      body: { decision: 'Approved' },
    });
    assert.equal(approve.status, 200);
    assert.equal(approve.data.profile.verificationStatus, 'Approved');

    // Pending provider received MongoDB notification
    const provNotifs = await req('/notifications', { token: pendingProviderToken });
    assert.equal(provNotifs.status, 200);
    assert.ok(provNotifs.data.notifications.some((n) => n.type === 'provider_approved'));
  });

  test('5. E2E Booking creation, tracking number, concurrent slot conflict protection', async () => {
    const payload = {
      serviceId,
      providerId: provider1UserId,
      description: 'Split AC cooling maintenance in Gulshan-e-Iqbal',
      address: 'House B-42, Block 13-D, Gulshan-e-Iqbal',
      area: 'Gulshan-e-Iqbal',
      city: 'Karachi',
      bookingDate: '2026-12-16',
      bookingTime: '14:00',
    };

    // Fire two concurrent booking requests for the exact same provider slot
    const [r1, r2] = await Promise.all([
      req('/bookings', { method: 'POST', token: customerToken, body: payload }),
      req('/bookings', { method: 'POST', token: customer2Token, body: payload }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const winner = r1.status === 201 ? r1 : r2;
    createdBookingId = winner.data.booking._id;
    publicTrackingToken = winner.data.booking.publicTrackingToken;
    assert.match(winner.data.booking.trackingNumber, /^SH-2026-\d{4}$/);

    // Ensure owner token is customerToken if customer2 won the race
    if (r2.status === 201) {
      customerToken = customer2Token;
    }
  });

  test('6. Booking ownership, provider ownership, status transitions & immutable history', async () => {
    const otherCust = customerToken === customer2Token
      ? (await req('/auth/login', { method: 'POST', body: { email: 'customer@sahulat.test', password: 'Customer123!' } })).data.token
      : customer2Token;

    // Another customer cannot view the booking
    const forbiddenCust = await req(`/bookings/${createdBookingId}`, { token: otherCust });
    assert.equal(forbiddenCust.status, 403);

    // Unassigned provider cannot update the booking
    const forbiddenProv = await req(`/bookings/${createdBookingId}/status`, {
      method: 'PATCH',
      token: provider2Token,
      body: { status: 'Accepted' },
    });
    assert.equal(forbiddenProv.status, 403);

    // Customer cannot directly mark booking Completed
    const custComplete = await req(`/bookings/${createdBookingId}/status`, {
      method: 'PATCH',
      token: customerToken,
      body: { status: 'Completed' },
    });
    assert.equal(custComplete.status, 403);

    // Invalid jump Requested -> Completed rejected
    const badJump = await req(`/bookings/${createdBookingId}/status`, {
      method: 'PATCH',
      token: providerToken,
      body: { status: 'Completed' },
    });
    assert.equal(badJump.status, 400);

    // Valid full progression by assigned provider
    for (const next of ['Accepted', 'On the way', 'In Progress', 'Completed']) {
      const step = await req(`/bookings/${createdBookingId}/status`, {
        method: 'PATCH',
        token: providerToken,
        body: { status: next, note: `Transitioned to ${next}` },
      });
      assert.equal(step.status, 200);
      assert.equal(step.data.booking.bookingStatus, next);
    }

    // Verify permanent append-only BookingStatusHistory cannot be updated or deleted
    const detail = await req(`/bookings/${createdBookingId}`, { token: customerToken });
    assert.equal(detail.data.history.length, 5);

    await assert.rejects(
      BookingStatusHistory.updateOne({ booking: createdBookingId }, { $set: { note: 'Tampered' } })
    );
    await assert.rejects(
      BookingStatusHistory.deleteOne({ booking: createdBookingId })
    );
  });

  test('7. Insufficient balance, negative balance prevention, idempotent & concurrent payment protection', async () => {
    // Credit demo wallet for customer2 if needed
    const walletBefore = await req('/wallet', { token: customerToken });
    const initialBal = walletBefore.data.wallet.balance;

    // Customer with zero balance (register a fresh zero-balance customer for insufficient balance test)
    const poorRes = await req('/auth/register', {
      method: 'POST',
      body: {
        name: 'Zero Balance Tester',
        email: 'zero.balance@sahulat.test',
        password: 'Password123!',
        role: 'customer',
      },
    });
    const poorToken = poorRes.data.token;
    const poorBook = await req('/bookings', {
      method: 'POST',
      token: poorToken,
      body: {
        serviceId,
        providerId: provider1UserId,
        description: 'Zero balance slot check',
        address: 'House 5, Clifton, Karachi',
        area: 'Clifton',
        city: 'Karachi',
        bookingDate: '2026-12-18',
        bookingTime: '11:00',
      },
    });
    assert.equal(poorBook.status, 201);

    const failPay = await req('/payments/pay', {
      method: 'POST',
      token: poorToken,
      body: { bookingId: poorBook.data.booking._id, idempotencyKey: 'poor-pay-key-0001' },
    });
    assert.equal(failPay.status, 400);
    assert.equal(failPay.data.code, 'INSUFFICIENT_BALANCE');

    const poorWallet = await req('/wallet', { token: poorToken });
    assert.equal(poorWallet.data.wallet.balance, 0);

    // Ensure customerToken has enough balance
    if (initialBal < 2500) {
      await req('/wallet/credit', {
        method: 'POST',
        token: customerToken,
        body: { amount: 5000 },
      });
    }
    const balPrePay = (await req('/wallet', { token: customerToken })).data.wallet.balance;

    // Concurrent duplicate payment retries with same idempotencyKey
    const idemKey = `idem-test-${Date.now()}`;
    const [p1, p2, p3] = await Promise.all([
      req('/payments/pay', { method: 'POST', token: customerToken, body: { bookingId: createdBookingId, idempotencyKey: idemKey } }),
      req('/payments/pay', { method: 'POST', token: customerToken, body: { bookingId: createdBookingId, idempotencyKey: idemKey } }),
      req('/payments/pay', { method: 'POST', token: customerToken, body: { bookingId: createdBookingId, idempotencyKey: idemKey } }),
    ]);

    assert.ok([200, 201].includes(p1.status));
    assert.ok([200, 201].includes(p2.status));
    assert.ok([200, 201].includes(p3.status));
    assert.equal(p1.data.payment.receiptNumber, p2.data.payment.receiptNumber);
    assert.equal(p2.data.payment.receiptNumber, p3.data.payment.receiptNumber);

    const balPostPay = (await req('/wallet', { token: customerToken })).data.wallet.balance;
    assert.equal(balPrePay - balPostPay, 2500);
  });

  test('8. Notification ownership, review submission, public tracking privacy & admin reports', async () => {
    const notifs = await req('/notifications', { token: customerToken });
    assert.equal(notifs.status, 200);
    assert.ok(notifs.data.notifications.length > 0);
    customerNotifId = notifs.data.notifications[0]._id;

    // Provider cannot mark customer notification as read
    const stealNotif = await req(`/notifications/${customerNotifId}/read`, {
      method: 'PATCH',
      token: providerToken,
    });
    assert.equal(stealNotif.status, 404);

    // Customer submits review for completed booking; duplicate rejected
    const rev1 = await req('/reviews', {
      method: 'POST',
      token: customerToken,
      body: { bookingId: createdBookingId, rating: 5, comment: 'Excellent AC work!' },
    });
    assert.equal(rev1.status, 201);

    const rev2 = await req('/reviews', {
      method: 'POST',
      token: customerToken,
      body: { bookingId: createdBookingId, rating: 4, comment: 'Duplicate attempt' },
    });
    assert.equal(rev2.status, 409);

    // Public tracking exposes ONLY non-PII fields
    const pub = await req(`/public/track/${publicTrackingToken}`);
    assert.equal(pub.status, 200);
    assert.equal(pub.data.tracking.generalStatus, 'Completed');
    assert.equal(pub.data.tracking.address, undefined);
    assert.equal(pub.data.tracking.customer, undefined);
    assert.equal(pub.data.tracking.phone, undefined);

    // Admin overview & CSV/PDF reports
    const adminOverview = await req('/admin/overview', { token: adminToken });
    assert.equal(adminOverview.status, 200);
    assert.ok(adminOverview.data.stats.totalBookings >= 4);

    const csvRes = await req('/reports/export/csv?type=bookings', { token: adminToken });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.data.includes('SH-2026-0001'));

    const pdfRes = await req('/reports/export/pdf?type=revenue', { token: adminToken });
    assert.equal(pdfRes.status, 200);
    assert.ok(pdfRes.headers.get('content-type').includes('application/pdf'));
  });
});
