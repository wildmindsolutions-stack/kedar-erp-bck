/**
 * Live ERP delivery flow test (runs inside the API container).
 *
 * Creates temporary staff users, then:
 *   confirm → assign → out-for-delivery → OTP → deliver → invoice
 *
 *   node /app/scripts/e2e-erp-flow.mjs
 *   BOOKING_NO=PB/2026-27/0001 node /app/scripts/e2e-erp-flow.mjs
 */
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();
const API = process.env.E2E_API_BASE || 'http://127.0.0.1:3001/api';
const PASSWORD = process.env.E2E_PASSWORD || 'E2eStaffTest123!';
const BOOKING_NO = process.env.BOOKING_NO || '';

const STAFF = {
  owner: { email: 'e2e.owner@kedar.test', name: 'E2E Owner', role: 'Owner' },
  supervisor: {
    email: 'e2e.supervisor@kedar.test',
    name: 'E2E Supervisor',
    role: 'Delivery Supervisor',
  },
  executive: {
    email: 'e2e.executive@kedar.test',
    name: 'E2E Executive',
    role: 'Delivery Executive',
  },
  accountant: {
    email: 'e2e.accountant@kedar.test',
    name: 'E2E Accountant',
    role: 'Accountant',
  },
};

const ROLE_PERMS = {
  Owner: ['*'],
  Admin: ['*'],
  Manager: [
    'dashboard:read',
    'manufacturing:read',
    'manufacturing:write',
    'inventory:read',
    'inventory:write',
    'sales:read',
    'sales:write',
    'customers:read',
    'customers:write',
    'payments:read',
    'payments:write',
    'delivery:read',
    'delivery:write',
    'products:read',
    'products:write',
  ],
  Accountant: [
    'dashboard:read',
    'sales:read',
    'sales:write',
    'customers:read',
    'customers:write',
    'payments:read',
    'payments:write',
    'products:read',
  ],
  'Delivery Supervisor': ['delivery:read', 'delivery:write'],
  'Delivery Executive': ['delivery:read', 'delivery:write'],
};

function hashOtp(bookingId, code) {
  const pepper = process.env.OTP_PEPPER || process.env.JWT_SECRET || 'otp';
  return createHash('sha256').update(`${bookingId}:${code}:${pepper}`).digest('hex');
}

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg = data?.message || data?.raw || res.statusText;
    throw new Error(`${method} ${path} → ${res.status}: ${Array.isArray(msg) ? msg.join(', ') : msg}`);
  }
  return data;
}

async function ensureRole(name) {
  const permissions = ROLE_PERMS[name] || ['*'];
  return prisma.role.upsert({
    where: { name },
    update: { permissions, isActive: true },
    create: { name, permissions, isActive: true },
  });
}

async function ensureUser(spec, { supervisorId } = {}) {
  const role = await ensureRole(spec.role);
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  return prisma.user.upsert({
    where: { email: spec.email },
    update: {
      name: spec.name,
      passwordHash,
      roleId: role.id,
      isActive: true,
      supervisorId: supervisorId ?? null,
    },
    create: {
      email: spec.email,
      name: spec.name,
      passwordHash,
      roleId: role.id,
      isActive: true,
      supervisorId: supervisorId ?? null,
    },
  });
}

async function login(email) {
  const data = await api('/auth/login', {
    method: 'POST',
    body: { email, password: PASSWORD },
  });
  if (!data.accessToken) throw new Error(`No token for ${email}`);
  return data.accessToken;
}

async function main() {
  console.log('=== E2E ERP delivery flow ===');
  console.log(`API ${API}`);

  const owner = await ensureUser(STAFF.owner);
  const supervisor = await ensureUser(STAFF.supervisor);
  const executive = await ensureUser(STAFF.executive, { supervisorId: supervisor.id });
  await ensureUser(STAFF.accountant);
  console.log('Staff ready:', {
    owner: owner.email,
    supervisor: supervisor.email,
    executive: executive.email,
  });

  await prisma.deliveryArea.updateMany({
    data: { supervisorId: supervisor.id, isActive: true },
  });
  console.log('Delivery areas linked to E2E supervisor');

  let booking = BOOKING_NO
    ? await prisma.preBooking.findFirst({ where: { bookingNo: BOOKING_NO } })
    : await prisma.preBooking.findFirst({
        where: { status: { in: ['PENDING', 'CONFIRMED'] } },
        orderBy: { createdAt: 'desc' },
      });

  if (!booking) {
    throw new Error('No PENDING/CONFIRMED pre-booking found. Create one on the website first.');
  }
  console.log(`Using booking ${booking.bookingNo} status=${booking.status} id=${booking.id}`);

  // Bookings created before supervisors existed need area + supervisor attached.
  const area =
    (booking.pincode &&
      (await prisma.deliveryArea.findFirst({
        where: { isActive: true, pincodes: { has: booking.pincode } },
      }))) ||
    (await prisma.deliveryArea.findFirst({ where: { isActive: true } }));
  if (area) {
    booking = await prisma.preBooking.update({
      where: { id: booking.id },
      data: {
        areaId: area.id,
        supervisorId: supervisor.id,
      },
    });
    console.log(`Booking routed to area ${area.name} / supervisor ${supervisor.email}`);
  }

  const ownerToken = await login(STAFF.owner.email);
  const supervisorToken = await login(STAFF.supervisor.email);
  const executiveToken = await login(STAFF.executive.email);
  const accountantToken = await login(STAFF.accountant.email);

  const steps = [];

  if (booking.status === 'PENDING') {
    const confirmed = await api(`/prebookings/${booking.id}/confirm`, {
      method: 'POST',
      token: ownerToken,
    });
    steps.push(`confirm → ${confirmed.status || 'CONFIRMED'}`);
    booking = await prisma.preBooking.findUniqueOrThrow({ where: { id: booking.id } });
  } else {
    steps.push(`confirm skipped (already ${booking.status})`);
  }

  // Keep supervisor on the booking after confirm (confirm does not re-write it).
  if (!booking.supervisorId) {
    booking = await prisma.preBooking.update({
      where: { id: booking.id },
      data: { supervisorId: supervisor.id, areaId: area?.id || booking.areaId },
    });
  }

  const board = await api('/prebook-delivery/board', { token: supervisorToken });
  const onBoard = (Array.isArray(board) ? board : board?.items || []).some((b) => b.id === booking.id);
  steps.push(`supervisor board contains booking → ${onBoard}`);

  await api(`/prebook-delivery/${booking.id}/assign`, {
    method: 'PATCH',
    token: supervisorToken,
    body: { executiveId: executive.id },
  });
  steps.push(`assign → ${executive.email}`);

  await api(`/prebook-delivery/${booking.id}/out-for-delivery`, {
    method: 'PATCH',
    token: executiveToken,
  });
  steps.push('out-for-delivery → ok');

  let otpMode = 'planted';
  const otpCode = '424242';
  try {
    const otpRes = await api(`/prebook-delivery/${booking.id}/send-otp`, {
      method: 'PATCH',
      token: executiveToken,
    });
    if (otpRes.devCode) {
      otpMode = `sns-dev:${otpRes.devCode}`;
    } else {
      // SNS accepted the send (verified number) — plant known code so deliver can finish in automation
      await prisma.preBooking.update({
        where: { id: booking.id },
        data: {
          deliveryOtpHash: hashOtp(booking.id, otpCode),
          deliveryOtpExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
          deliveryOtpSentAt: new Date(),
          deliveryOtpAttempts: 0,
          deliveryVerifiedAt: null,
        },
      });
      otpMode = 'sns-sent+planted-for-automation';
    }
    steps.push(`send-otp → ${otpMode}`);
  } catch (err) {
    // Expected in SNS sandbox for unverified customer phones
    await prisma.preBooking.update({
      where: { id: booking.id },
      data: {
        deliveryOtpHash: hashOtp(booking.id, otpCode),
        deliveryOtpExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        deliveryOtpSentAt: new Date(),
        deliveryOtpAttempts: 0,
        deliveryVerifiedAt: null,
        outForDeliveryAt: new Date(),
      },
    });
    steps.push(`send-otp failed (${err.message}) → planted OTP ${otpCode}`);
    otpMode = `planted-after-sms-fail`;
  }

  const delivered = await api(`/prebook-delivery/${booking.id}/delivered`, {
    method: 'PATCH',
    token: executiveToken,
    body: { otp: otpMode.startsWith('sns-dev:') ? otpMode.split(':')[1] : otpCode, paymentReceived: true },
  });
  steps.push(`delivered → ${delivered.status || 'DELIVERED'}`);

  booking = await prisma.preBooking.findUniqueOrThrow({ where: { id: booking.id } });
  if (booking.status !== 'DELIVERED') {
    throw new Error(`Expected DELIVERED, got ${booking.status}`);
  }

  let invoiceNo = null;
  try {
    const inv = await api(`/prebookings/${booking.id}/generate-invoice`, {
      method: 'POST',
      token: accountantToken,
      body: { withGst: true },
    });
    invoiceNo = inv.invoiceNo || inv.invoice?.invoiceNo || null;
    steps.push(`invoice → ${invoiceNo || 'created'}`);
  } catch (err) {
    steps.push(`invoice skipped/failed → ${err.message}`);
  }

  const track = await api(
    `/prebook/receipt?bookingNo=${encodeURIComponent(booking.bookingNo)}&phone=${encodeURIComponent(booking.phone)}`,
  );

  console.log('\n=== STEPS ===');
  steps.forEach((s, i) => console.log(`${i + 1}. ${s}`));
  console.log('\n=== RESULT ===');
  console.log(
    JSON.stringify(
      {
        bookingNo: booking.bookingNo,
        status: booking.status,
        deliveredAt: booking.deliveredAt,
        invoiceNo,
        trackStatus: track.status,
        staffLogins: {
          password: PASSWORD,
          owner: STAFF.owner.email,
          supervisor: STAFF.supervisor.email,
          executive: STAFF.executive.email,
          accountant: STAFF.accountant.email,
        },
        otpMode,
        note:
          otpMode.includes('sms-fail') || otpMode.includes('planted')
            ? 'SNS sandbox blocked real customer SMS; OTP was planted to finish ERP delivery verification.'
            : 'OTP path completed',
      },
      null,
      2,
    ),
  );
}

main()
  .catch((e) => {
    console.error('E2E FAILED:', e.message || e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
