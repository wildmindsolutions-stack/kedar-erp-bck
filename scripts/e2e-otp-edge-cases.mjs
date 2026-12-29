/** Extra edge cases: OTP max attempts, stock oversell, double-confirm */
const API = process.env.API_URL || 'http://localhost:3001/api';

function log(ok, name, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) process.exitCode = 1;
}

async function json(method, path, { token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

/** Website customers log in by mobile OTP. A local API returns the code as devCode. */
async function otpLogin(phone, name) {
  const post = async (path, body) => {
    const res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${path}: ${JSON.stringify(data)}`);
    return data;
  };
  const sent = await post('/store/auth/otp/request', { phone });
  if (!sent.devCode) throw new Error('API did not return devCode (run with SMS_PROVIDER=console)');
  const done = await post('/store/auth/otp/verify', {
    phone,
    otp: sent.devCode,
    name,
    city: 'Dehgam',
    state: 'Gujarat',
  });
  return done.accessToken;
}

async function main() {
  const admin = await json('POST', '/auth/login', {
    body: { email: 'admin@kedarenterprise.com', password: 'admin123' },
  });
  const exec = await json('POST', '/auth/login', {
    body: { email: 'executive@kedarenterprise.com', password: 'admin123' },
  });
  const adminToken = admin.data.accessToken;
  const execToken = exec.data.accessToken;
  log(Boolean(adminToken && execToken), 'staff tokens');

  const products = await json('GET', '/prebook/products');
  const product = products.data.find((p) => p.stock > 0) || products.data[0];

  // Oversell
  {
    const phone = `96${String(Date.now()).slice(-8)}`;
    const email = `stock.${Date.now()}@example.com`;
    const token = await otpLogin(phone, 'Stock Test');
    const huge = Math.floor(Number(product.stock) + 50);
    const created = await json('POST', '/prebook', {
      token,
      body: {
        name: 'Stock Test',
        phone,
        email,
        address: 'Stock test address line',
        city: 'Dehgam',
        state: 'Gujarat',
        pincode: '382305',
        website: '',
        items: [{ productId: product.id, qty: huge }],
      },
    });
    log(
      created.status >= 400,
      'oversell qty rejected',
      created.data.message || `HTTP ${created.status}`,
    );
  }

  // OTP max attempts
  {
    const phone = `95${String(Date.now()).slice(-8)}`;
    const email = `attempts.${Date.now()}@example.com`;
    const token = await otpLogin(phone, 'Attempts Test');
    const created = await json('POST', '/prebook', {
      token,
      body: {
        name: 'Attempts Test',
        phone,
        email,
        address: 'Attempts address line ok',
        city: 'Dehgam',
        state: 'Gujarat',
        pincode: '382305',
        website: '',
        items: [{ productId: product.id, qty: 1 }],
      },
    });
    log(created.ok, 'booking for attempt lockout', created.data.bookingNo);
    const list = await json('GET', '/prebookings', { token: adminToken });
    const row = list.data.find((b) => b.bookingNo === created.data.bookingNo);
    await json('POST', `/prebookings/${row.id}/confirm`, { token: adminToken, body: {} });
    const execs = await json('GET', '/prebook-delivery/executives', { token: adminToken });
    const ravi = execs.data.find((e) => e.name.includes('Ravi')) || execs.data[0];
    await json('PATCH', `/prebook-delivery/${row.id}/assign`, {
      token: adminToken,
      body: { executiveId: ravi.id },
    });
    const out = await json('PATCH', `/prebook-delivery/${row.id}/out-for-delivery`, {
      token: execToken,
      body: {},
    });
    log(Boolean(out.data.devCode), 'OTP issued', out.data.devCode);
    const real = out.data.devCode;

    for (let i = 1; i <= 5; i += 1) {
      const bad = await json('PATCH', `/prebook-delivery/${row.id}/delivered`, {
        token: execToken,
        body: { paymentReceived: true, otp: '111111' },
      });
      log(bad.status === 400, `wrong OTP attempt ${i}`, bad.data.message);
    }
    const locked = await json('PATCH', `/prebook-delivery/${row.id}/delivered`, {
      token: execToken,
      body: { paymentReceived: true, otp: real },
    });
    log(
      locked.status === 400 && String(locked.data.message || '').toLowerCase().includes('too many'),
      'correct OTP blocked after max attempts',
      locked.data.message,
    );

    // Wait past cooldown is slow; force new OTP by waiting is 60s — instead patch fail then re-out
    const fail = await json('PATCH', `/prebook-delivery/${row.id}/failed`, {
      token: execToken,
      body: { reason: 'Retry after OTP lockout' },
    });
    log(fail.ok, 'fail delivery clears OTP state');
    const out2 = await json('PATCH', `/prebook-delivery/${row.id}/out-for-delivery`, {
      token: execToken,
      body: {},
    });
    const code2 = out2.data.devCode;
    log(Boolean(code2), 'new OTP after failed attempt', code2);
    const delivered = await json('PATCH', `/prebook-delivery/${row.id}/delivered`, {
      token: execToken,
      body: { paymentReceived: true, otp: code2 },
    });
    log(delivered.ok && delivered.data.status === 'DELIVERED', 'deliver after fresh OTP', delivered.data.status);
  }

  // Unauthenticated prebook create
  {
    const res = await json('POST', '/prebook', {
      body: {
        name: 'No Auth',
        phone: '9876543210',
        address: 'Somewhere long enough',
        city: 'Dehgam',
        state: 'Gujarat',
        pincode: '382305',
        website: '',
        items: [{ productId: product.id, qty: 1 }],
      },
    });
    log(res.status === 401, 'create without login is 401', `HTTP ${res.status}`);
  }

  console.log('\nEdge-case run complete');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
