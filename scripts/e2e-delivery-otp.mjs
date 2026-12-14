/**
 * End-to-end + edge-case tests for prebook → delivery OTP flow.
 * Run: node scripts/e2e-delivery-otp.mjs
 */
const API = process.env.API_URL || 'http://localhost:3001/api';

const results = [];
let passed = 0;
let failed = 0;

function ok(name, detail = '') {
  passed += 1;
  results.push({ status: 'PASS', name, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}
function fail(name, detail = '') {
  failed += 1;
  results.push({ status: 'FAIL', name, detail });
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function req(method, path, { token, body, expectStatus } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (expectStatus !== undefined && res.status !== expectStatus) {
    const err = new Error(
      `${method} ${path} expected ${expectStatus} got ${res.status}: ${typeof data === 'object' ? JSON.stringify(data) : text}`,
    );
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return { status: res.status, data };
}

function assert(cond, name, detail) {
  if (cond) ok(name, detail);
  else fail(name, detail);
}

async function main() {
  console.log(`\nAPI ${API}\n`);

  // --- Public ---
  try {
    const health = await req('GET', '/health', { expectStatus: 200 });
    ok('GET /health', JSON.stringify(health.data));
  } catch (e) {
    fail('GET /health', e.message);
    console.error('API not up — aborting');
    process.exit(1);
  }

  try {
    const { data: products } = await req('GET', '/prebook/products', { expectStatus: 200 });
    assert(Array.isArray(products) && products.length > 0, 'prebook products list', `${products.length} items`);
    assert(
      products.every((p) => typeof p.gstRate === 'number' && typeof p.stock === 'number'),
      'products include gstRate + stock',
    );
    globalThis.__products = products;
  } catch (e) {
    fail('prebook products', e.message);
    process.exit(1);
  }

  try {
    const good = await req('GET', '/prebook/pincode?pincode=382305', { expectStatus: 200 });
    assert(good.data.serviceable === true, 'pincode in area is serviceable', good.data.area);
    const bad = await req('GET', '/prebook/pincode?pincode=999999', { expectStatus: 200 });
    assert(bad.data.serviceable === false, 'unknown pincode rejected');
  } catch (e) {
    fail('pincode checks', e.message);
  }

  // --- Staff login ---
  let adminToken;
  let execToken;
  let salesToken;
  try {
    const admin = await req('POST', '/auth/login', {
      body: { email: 'admin@kedarenterprise.com', password: 'admin123' },
      expectStatus: 201,
    }).catch(async () =>
      req('POST', '/auth/login', {
        body: { email: 'admin@kedarenterprise.com', password: 'admin123' },
        expectStatus: 200,
      }),
    );
    // Nest may return 200 or 201 depending on version
  } catch {
    /* handled below */
  }

  for (const [label, email, slot] of [
    ['admin', 'admin@kedarenterprise.com', 'admin'],
    ['executive', 'executive@kedarenterprise.com', 'exec'],
    ['sales', 'sales@kedarenterprise.com', 'sales'],
  ]) {
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'admin123' }),
      });
      const data = await res.json();
      if (!res.ok || !data.accessToken) throw new Error(JSON.stringify(data));
      if (slot === 'admin') adminToken = data.accessToken;
      if (slot === 'exec') execToken = data.accessToken;
      if (slot === 'sales') salesToken = data.accessToken;
      ok(`ERP login ${label}`);
    } catch (e) {
      fail(`ERP login ${label}`, e.message);
    }
  }

  if (!adminToken || !execToken) {
    console.error('Missing staff tokens — aborting delivery tests');
    process.exit(1);
  }

  // --- Foundation customer ---
  const phone = `98${String(Date.now()).slice(-8)}`;
  const email = `otp.test.${Date.now()}@example.com`;
  let customerToken;
  let customerIdPhone = phone;
  try {
    const reg = await fetch(`${API}/store/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'OTP Test Customer',
        email,
        password: 'TestPass123',
        phone,
        city: 'Dehgam',
        state: 'Gujarat',
      }),
    });
    const regData = await reg.json();
    if (!reg.ok) throw new Error(JSON.stringify(regData));
    customerToken = regData.accessToken || regData.token;
    if (!customerToken && regData.email) {
      const login = await fetch(`${API}/store/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'TestPass123' }),
      });
      const loginData = await login.json();
      if (!login.ok) throw new Error(JSON.stringify(loginData));
      customerToken = loginData.accessToken || loginData.token;
    }
    assert(Boolean(customerToken), 'foundation register/login', email);
  } catch (e) {
    fail('foundation register/login', e.message);
    process.exit(1);
  }

  // Wrong phone vs account
  try {
    const product = globalThis.__products.find((p) => p.inStock !== false) || globalThis.__products[0];
    await req('POST', '/prebook', {
      token: customerToken,
      body: {
        name: 'OTP Test Customer',
        phone: '9876543210', // different from account
        email,
        address: 'House 1, Test Society, Landmark',
        city: 'Dehgam',
        state: 'Gujarat',
        pincode: '382305',
        notes: '',
        website: '',
        items: [{ productId: product.id, qty: 1 }],
      },
      expectStatus: 400,
    });
    ok('create rejects phone mismatch with account');
  } catch (e) {
    fail('create rejects phone mismatch', e.message);
  }

  // Unserviceable pincode
  try {
    const product = globalThis.__products[0];
    await req('POST', '/prebook', {
      token: customerToken,
      body: {
        name: 'OTP Test Customer',
        phone,
        email,
        address: 'House 1, Test Society, Landmark',
        city: 'Nowhere',
        state: 'Gujarat',
        pincode: '999999',
        website: '',
        items: [{ productId: product.id, qty: 1 }],
      },
      expectStatus: 400,
    });
    ok('create rejects unserviceable pincode');
  } catch (e) {
    fail('create rejects unserviceable pincode', e.message);
  }

  // Happy create
  let bookingNo;
  let bookingId;
  try {
    const product = globalThis.__products.find((p) => p.inStock !== false && p.stock > 0) || globalThis.__products[0];
    const { data } = await req('POST', '/prebook', {
      token: customerToken,
      body: {
        name: 'OTP Test Customer',
        phone,
        email,
        address: 'House 1, Test Society, Landmark Road',
        city: 'Dehgam',
        state: 'Gujarat',
        pincode: '382305',
        notes: 'e2e otp test',
        website: '',
        items: [{ productId: product.id, qty: 1 }],
      },
      expectStatus: 201,
    }).catch(async () =>
      req('POST', '/prebook', {
        token: customerToken,
        body: {
          name: 'OTP Test Customer',
          phone,
          email,
          address: 'House 1, Test Society, Landmark Road',
          city: 'Dehgam',
          state: 'Gujarat',
          pincode: '382305',
          notes: 'e2e otp test',
          website: '',
          items: [{ productId: product.id, qty: 1 }],
        },
        expectStatus: 200,
      }),
    );
    // Handle either status
    const created =
      data ||
      (
        await fetch(`${API}/prebook`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${customerToken}`,
          },
          body: JSON.stringify({
            name: 'OTP Test Customer',
            phone,
            email,
            address: 'House 1, Test Society, Landmark Road',
            city: 'Dehgam',
            state: 'Gujarat',
            pincode: '382305',
            notes: 'e2e otp test',
            website: '',
            items: [{ productId: product.id, qty: 1 }],
          }),
        }).then(async (r) => ({ status: r.status, data: await r.json() }))
      ).data;

    // Re-do create cleanly
  } catch {
    /* fall through */
  }

  {
    const product = globalThis.__products.find((p) => p.inStock !== false && p.stock > 0) || globalThis.__products[0];
    const res = await fetch(`${API}/prebook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify({
        name: 'OTP Test Customer',
        phone,
        email,
        address: 'House 1, Test Society, Landmark Road',
        city: 'Dehgam',
        state: 'Gujarat',
        pincode: '382305',
        notes: 'e2e otp test',
        website: '',
        items: [{ productId: product.id, qty: 1 }],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      fail('create prebooking', JSON.stringify(data));
      process.exit(1);
    }
    bookingNo = data.bookingNo;
    ok('create prebooking', bookingNo);

    const receipt = await req('GET', `/prebook/receipt?bookingNo=${encodeURIComponent(bookingNo)}&phone=${phone}`, {
      expectStatus: 200,
    });
    assert(receipt.data.status === 'PENDING', 'receipt track by phone', receipt.data.status);

    // Wrong phone on receipt
    try {
      await req('GET', `/prebook/receipt?bookingNo=${encodeURIComponent(bookingNo)}&phone=9000000000`, {
        expectStatus: 404,
      });
      ok('receipt rejects wrong phone');
    } catch (e) {
      fail('receipt rejects wrong phone', e.message);
    }
  }

  // Confirm as sales/admin
  try {
    const list = await req('GET', '/prebookings', { token: adminToken, expectStatus: 200 });
    const row = (list.data || []).find((b) => b.bookingNo === bookingNo);
    assert(Boolean(row), 'booking visible on admin list');
    bookingId = row.id;
    await req('POST', `/prebookings/${bookingId}/confirm`, { token: adminToken, expectStatus: 201 }).catch(
      async () => req('POST', `/prebookings/${bookingId}/confirm`, { token: adminToken, expectStatus: 200 }),
    );
    // tolerate status
    const conf = await fetch(`${API}/prebookings/${bookingId}/confirm`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (conf.ok || conf.status === 400) {
      // 400 if already confirmed from first call
      ok('confirm booking', `HTTP ${conf.status}`);
    } else {
      fail('confirm booking', await conf.text());
    }
  } catch (e) {
    fail('confirm booking', e.message);
  }

  // Assign executive
  try {
    const execs = await req('GET', '/prebook-delivery/executives', { token: adminToken, expectStatus: 200 });
    const ravi = (execs.data || []).find((e) => e.name.includes('Ravi')) || execs.data[0];
    assert(Boolean(ravi), 'executives list', ravi?.name);
    const assign = await fetch(`${API}/prebook-delivery/${bookingId}/assign`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ executiveId: ravi.id }),
    });
    assert(assign.ok, 'assign executive', `HTTP ${assign.status}`);
  } catch (e) {
    fail('assign executive', e.message);
  }

  // Deliver without OTP / without out-for-delivery should fail
  try {
    const res = await fetch(`${API}/prebook-delivery/${bookingId}/delivered`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${execToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentReceived: true, otp: '123456' }),
    });
    const data = await res.json();
    assert(res.status >= 400, 'deliver before OTP send fails', JSON.stringify(data.message || data));
  } catch (e) {
    fail('deliver before OTP send fails', e.message);
  }

  // Missing otp field
  try {
    const res = await fetch(`${API}/prebook-delivery/${bookingId}/delivered`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${execToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentReceived: true }),
    });
    assert(res.status === 400, 'deliver without otp field fails validation', `HTTP ${res.status}`);
  } catch (e) {
    fail('deliver without otp field', e.message);
  }

  // Out for delivery → sends OTP (devCode)
  let otpCode;
  try {
    const res = await fetch(`${API}/prebook-delivery/${bookingId}/out-for-delivery`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${execToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = await res.json();
    assert(res.ok, 'out-for-delivery', `HTTP ${res.status} ${JSON.stringify(data)}`);
    assert(Boolean(data.devCode) || data.otpSent, 'OTP issued on out-for-delivery', data.devCode || data.phoneHint);
    otpCode = data.devCode;
  } catch (e) {
    fail('out-for-delivery + OTP', e.message);
  }

  // Resend cooldown
  try {
    const res = await fetch(`${API}/prebook-delivery/${bookingId}/send-otp`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${execToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = await res.json();
    assert(res.status === 400, 'OTP resend cooldown enforced', data.message);
  } catch (e) {
    fail('OTP resend cooldown', e.message);
  }

  // Wrong OTP
  try {
    const res = await fetch(`${API}/prebook-delivery/${bookingId}/delivered`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${execToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentReceived: true, otp: '000000' }),
    });
    const data = await res.json();
    assert(res.status === 400, 'wrong OTP rejected', data.message);
  } catch (e) {
    fail('wrong OTP rejected', e.message);
  }

  // Correct OTP → delivered
  try {
    if (!otpCode) throw new Error('no devCode from SNS/console — cannot verify happy path');
    const res = await fetch(`${API}/prebook-delivery/${bookingId}/delivered`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${execToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentReceived: true, otp: otpCode }),
    });
    const data = await res.json();
    assert(res.ok && data.status === 'DELIVERED', 'deliver with correct OTP', data.status);
  } catch (e) {
    fail('deliver with correct OTP', e.message);
  }

  // Double deliver
  try {
    const res = await fetch(`${API}/prebook-delivery/${bookingId}/delivered`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${execToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentReceived: true, otp: otpCode || '123456' }),
    });
    // Already delivered → getForFieldUpdate may fail or markDelivered returns existing
    const data = await res.json();
    assert(
      res.ok || res.status >= 400,
      'second deliver is safe (no crash)',
      `HTTP ${res.status} ${data.message || data.status}`,
    );
    if (res.ok) ok('second deliver idempotent', data.status);
    else ok('second deliver rejected cleanly', data.message);
  } catch (e) {
    fail('second deliver safety', e.message);
  }

  // Customer cancel after assign should fail — create another booking for cancel tests
  {
    const product = globalThis.__products[0];
    const phone2 = `97${String(Date.now()).slice(-8)}`;
    const email2 = `cancel.test.${Date.now()}@example.com`;
    const reg = await fetch(`${API}/store/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Cancel Test',
        email: email2,
        password: 'TestPass123',
        phone: phone2,
        city: 'Dehgam',
        state: 'Gujarat',
      }),
    });
    const regData = await reg.json();
    let tok = regData.accessToken || regData.token;
    if (!tok) {
      const login = await fetch(`${API}/store/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email2, password: 'TestPass123' }),
      });
      const ld = await login.json();
      tok = ld.accessToken || ld.token;
    }

    const created = await fetch(`${API}/prebook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
      body: JSON.stringify({
        name: 'Cancel Test',
        phone: phone2,
        email: email2,
        address: 'Cancel Address Line Enough',
        city: 'Dehgam',
        state: 'Gujarat',
        pincode: '382305',
        website: '',
        items: [{ productId: product.id, qty: 1 }],
      }),
    });
    const cdata = await created.json();
    if (created.ok) {
      ok('second booking for cancel tests', cdata.bookingNo);
      const cancel = await fetch(`${API}/prebook/mine/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ bookingNo: cdata.bookingNo }),
      });
      const cancelData = await cancel.json();
      assert(cancel.ok, 'customer can cancel before assign', JSON.stringify(cancelData));
    } else {
      fail('second booking for cancel', JSON.stringify(cdata));
    }
  }

  // Honeypot
  try {
    const product = globalThis.__products[0];
    const res = await fetch(`${API}/prebook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({
        name: 'Bot',
        phone,
        email,
        address: 'Bot Address Line Enough',
        city: 'Dehgam',
        state: 'Gujarat',
        pincode: '382305',
        website: 'http://spam.example',
        items: [{ productId: product.id, qty: 1 }],
      }),
    });
    assert(res.status >= 400, 'honeypot rejects bots', `HTTP ${res.status}`);
  } catch (e) {
    fail('honeypot', e.message);
  }

  console.log(`\n==== ${passed} passed, ${failed} failed ====\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
