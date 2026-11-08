#!/usr/bin/env node
/**
 * PetCare+ API smoke test — exercises every route in routes/api.php with real HTTP.
 *
 * Usage:  node scripts/smoke.mjs [baseUrl]
 *   baseUrl defaults to http://127.0.0.1:8901/api
 *
 * IMPORTANT — run the server under test with the log mailer so email OTP/invite
 * codes can be extracted from storage/logs/laravel.log (real SMTP to gmail:587
 * is unreachable from this machine and would block the single-worker dev server):
 *
 *   MAIL_MAILER=log APP_URL=http://127.0.0.1:8901 php artisan serve --port=8901
 *
 * Creates throwaway users (smoketest-<ts>-*@example.com), builds fixtures, hits
 * every endpoint, then deletes both accounts again (cascades all fixtures).
 */

import { deflateSync } from 'node:zlib';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const LOG_FILE = join(HERE, '..', 'storage', 'logs', 'laravel.log');

const BASE = (process.argv[2] || process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8901/api').replace(/\/$/, '');
const TS = Date.now();
const EMAIL = `smoketest-${TS}@example.com`;
const EMAIL2 = `smoketest-${TS}-b@example.com`;
const PASSWORD = 'SmokeTest!23456';
const NEW_PASSWORD = 'SmokeTest!78901';
const TIMEOUT = 60_000; // OCR/Groq external calls can be slow

// ---------------------------------------------------------------- helpers --

const results = [];
let token = null;   // user1 working token
let token2 = null;  // user2 token

function logSize() {
  try { return statSync(LOG_FILE).size; } catch { return 0; }
}
function logDelta(from) {
  try { return readFileSync(LOG_FILE, 'utf8').slice(from); } catch { return ''; }
}
const lastMatch = (re, s) => { const m = [...s.matchAll(re)]; return m.length ? m[m.length - 1] : null; };
const extractOtp = (delta) => lastMatch(/\b(\d{6})\b/g, delta)?.[1] ?? null;
const extractInvite = (delta) => {
  const m = lastMatch(/PC[-\s]*([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6})/gi, delta);
  return m ? `PC-${m[1].toUpperCase()}` : null;
};

function png(width = 800, height = 600) {
  // Minimal valid truecolor PNG generated in-memory (no canvas/GD needed).
  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolor
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = 90; row[2 + x * 3] = 140; row[3 + x * 3] = 220; // solid blue
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function call(method, path, { body, form, tok, expected = [200], note = '', partial = null, absolute = false, timeout = TIMEOUT } = {}) {
  const url = absolute ? path : `${BASE}${path}`;
  const headers = {};
  const useTok = tok ?? token;
  if (useTok) headers.Authorization = `Bearer ${useTok}`;
  headers['X-Timezone'] = 'Asia/Manila';
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    headers.Accept = 'application/json';
    payload = JSON.stringify(body);
  } else {
    headers.Accept = 'application/json';
  }
  let res, text;
  try {
    res = await fetch(url, { method, headers, body: payload, signal: AbortSignal.timeout(timeout), redirect: 'manual' });
    text = await res.text();
  } catch (e) {
    res = { status: 0 };
    text = `FETCH ERROR: ${e.message}`;
  }
  let json = null;
  try { json = JSON.parse(text); } catch { /* pdf/binary/etc */ }
  const expectedArr = Array.isArray(expected) ? expected : [expected];
  const ok = expectedArr.includes(res.status);
  results.push({
    method, route: absolute ? path.slice(0, 90) : path, expected: expectedArr.join('|'),
    actual: res.status, ok, partial, note,
    err: ok ? '' : text.slice(0, 160).replace(/\s+/g, ' '),
  });
  return { status: res.status, json, text, headers: res.headers };
}

const P = (m, p, opts) => call(m, p, opts);
const iso = (ms) => new Date(ms).toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fd(fields) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v && v.buf) f.append(k, new Blob([v.buf], { type: v.type || 'application/octet-stream' }), v.name || 'file.bin');
    else f.append(k, v);
  }
  return f;
}

const taskTotal = (j) => j?.meta?.total ?? j?.data?.length ?? null;
const flag = (cond, route, expected, actual, note) => {
  if (!cond) results.push({ method: 'ASSERT', route, expected, actual: String(actual), ok: false, partial: null, note, err: '' });
};

// ------------------------------------------------------------------ suite --

async function main() {
  const img = png();
  const pdfPath = join(HERE, '..', 'vet-summary-sample.pdf');
  let pdfBuf = null;
  try { pdfBuf = readFileSync(pdfPath); } catch { /* optional */ }

  // ============ PUBLIC ============
  await P('GET', '/health', { tok: null, note: 'liveness' });

  // register user1 — verification email lands in laravel.log (log mailer)
  let mark = logSize();
  const reg = await P('POST', '/auth/register', {
    tok: null, expected: [201],
    body: { name: 'Smoke Tester', email: EMAIL, password: PASSWORD, household_name: `Smoke Home ${TS}` },
    note: 'fresh user + auto household',
  });
  if (reg.status !== 201 || !reg.json?.token) {
    console.error('FATAL: register failed, cannot continue.', reg.text);
    return report();
  }
  const tokenReg = reg.json.token;
  const hh1 = reg.json.household?.id ?? reg.json.household?.data?.id;
  const selfId = reg.json.user?.id;
  const otp = extractOtp(logDelta(mark));

  const login = await P('POST', '/auth/login', {
    tok: null, body: { email: EMAIL, password: PASSWORD, device_name: 'smoke-script' },
    note: 'working token for the rest of the suite',
  });
  token = login.json?.token ?? tokenReg;
  flag(!!login.json?.token, '/auth/login', 'token', 'missing', 'login did not return token');

  await P('POST', '/auth/google', {
    tok: null, expected: [422], body: { id_token: 'not-a-real-token' },
    note: 'rejects forged token', partial: 'cannot mint a real Google id_token in a script',
  });

  // ============ EMAIL VERIFICATION (OTP from log) ============
  if (otp) {
    await P('POST', '/auth/email/verify', { tok: tokenReg, body: { code: otp }, note: `OTP ${otp} extracted from laravel.log` });
  } else {
    await P('POST', '/auth/email/verify', { tok: tokenReg, expected: [422], body: { code: '000000' },
      note: 'no OTP found in log', partial: 'server not running MAIL_MAILER=log — verified-gated routes will 403' });
  }
  const me1 = await P('GET', '/auth/me', { note: 'check email_verified' });
  const verified = me1.json?.user?.email_verified === true;
  if (!verified) console.log('!!! user not verified — verified-gated routes will be partial');
  await P('POST', '/auth/email/resend', {
    expected: [200], note: verified ? '"Email already verified." (deterministic 200)' : 'resend code',
    partial: verified ? 'cooldown path untested (already verified)' : null,
  });
  await P('PUT', '/auth/me', { body: { name: 'Smoke Tester Jr', avatar: '🦊' }, note: 'profile update (no step-up fields)' });

  // ============ USER 2 (for member/invite flows) ============
  mark = logSize();
  const reg2 = await P('POST', '/auth/register', {
    tok: null, expected: [201],
    body: { name: 'Smoke Second', email: EMAIL2, password: PASSWORD },
    note: 'second user for member invite flow',
  });
  token2 = reg2.json?.token;
  const user2Id = reg2.json?.user?.id;

  // ============ HOUSEHOLDS / MEMBERS ============
  await P('GET', '/households');
  const hh2res = await P('POST', '/households', { expected: [201], body: { name: 'Smoke Home B', emoji: '🐾' } });
  const hh2 = hh2res.json?.data?.id ?? hh2res.json?.id;
  if (hh2) {
    await P('POST', `/households/${hh2}/switch`, { note: 'switch to second household' });
    await P('POST', `/households/${hh1}/switch`, { note: 'switch back to primary household' });
  }
  await P('GET', '/members', { note: 'list members of active household' });

  // QR invite → preview → user2 accepts → owner removes user2
  const inv = await P('POST', '/households/invite', {
    expected: verified ? [201] : [403], body: { role: 'caregiver' },
    note: 'QR invite create', partial: verified ? null : 'verified middleware — user email unverified',
  });
  const inviteCode = inv.json?.code;
  if (inviteCode) {
    const prev = await P('POST', '/households/invite/preview', {
      body: { code: inviteCode }, note: 'owner previews own invite (already_member=true)',
    });
    if (prev.status === 200) flag(prev.json?.already_member === true, '/households/invite/preview', 'already_member=true', prev.json?.already_member, 'preview flag wrong');
    const acc = await P('POST', '/households/invite/accept', {
      tok: token2, body: { code: inviteCode }, note: 'user2 accepts QR invite (not verification-gated)',
    });
    flag(acc.status === 200, '/households/invite/accept', 200, acc.status, 'user2 QR accept failed');
    if (acc.status === 200) {
      const mem = await P('GET', '/members', { note: 'should now list 2 members' });
      const n = mem.json?.data?.length ?? mem.json?.length;
      flag(n === 2, '/members', '2 members', n, 'member count after join');
      await P('DELETE', `/members/${user2Id}`, { note: 'owner removes user2' });
    }
  } else {
    await P('POST', '/households/invite/preview', {
      expected: verified ? [422] : [403], body: { code: 'PC-AAAAAA' },
      note: 'preview with bogus code', partial: 'no invite code available (create failed)',
    });
    await P('POST', '/households/invite/accept', {
      expected: [422], body: { code: 'PC-AAAAAA' }, note: 'rejects bogus code',
      partial: 'real accept needs a valid invite code',
    });
  }

  // email invite → code extracted from logged mail → user2 accepts → owner removes
  mark = logSize();
  const emailInv = await P('POST', '/members', {
    expected: verified ? [201] : [403], body: { email: EMAIL2, role: 'helper' },
    note: 'send email invite to user2', partial: verified ? null : 'verified middleware',
  });
  if (emailInv.status === 201) {
    await sleep(500); // let the log flush
    const code2 = extractInvite(logDelta(mark));
    if (code2) {
      const acc2 = await P('POST', '/households/invite/accept', {
        tok: token2, body: { code: code2 }, note: `user2 accepts emailed invite ${code2}`,
      });
      flag(acc2.status === 200, '/members→accept', 200, acc2.status, 'email-invite accept failed');
      if (acc2.status === 200) await P('DELETE', `/members/${user2Id}`, { note: 'owner removes user2 (2nd time)' });
    } else {
      results.push({ method: 'ASSERT', route: '/members email code', expected: 'PC-XXXXXX in log', actual: 'not found', ok: false, partial: 'invite mail not in log — MAIL_MAILER=log missing?', note: '', err: '' });
    }
  }
  await P('DELETE', `/members/${selfId}`, { expected: [422], note: 'cannot remove yourself — self guard works' });

  // ============ PETS ============
  const petRes = await P('POST', '/pets', {
    expected: [201],
    body: { name: 'Smoke Pup', species: 'dog', breed: 'Aspin', birthdate: '2023-06-15', weight: 12.5 },
  });
  const pet = petRes.json?.data?.id ?? petRes.json?.id;
  if (!pet) { console.error('FATAL: pet create failed', petRes.text); return report(); }
  await P('GET', '/pets', { note: 'list (paginated)' });
  await P('GET', `/pets/${pet}`, { note: 'show + health recommendations' });
  await P('PUT', `/pets/${pet}`, { body: { weight: 13.2, allergies: 'chicken' }, note: 'update pet' });

  // pet photo gallery
  const photoRes = await P('POST', `/pets/${pet}/photos`, {
    expected: [201], form: fd({ photo: { buf: img, type: 'image/png', name: 'smoke.png' } }),
    note: 'upload generated 800x600 PNG (multipart)',
  });
  const photoId = photoRes.json?.id;
  flag(photoRes.status === 201 && !!photoRes.json?.thumb_url, `/pets/${pet}/photos`, 'thumb_url present', photoRes.json?.thumb_url, 'GD thumbnail missing (image >480px should get one)');
  const photos = await P('GET', `/pets/${pet}/photos`, { note: 'gallery index' });
  flag(Array.isArray(photos.json) && photos.json.some((p) => p.id === photoId), `/pets/${pet}/photos`, 'contains new photo', JSON.stringify(photos.json).slice(0, 60), 'uploaded photo absent from index');
  if (photoId) await P('DELETE', `/photos/${photoId}`, { expected: [204], note: 'delete gallery photo' });

  // feedings
  await P('POST', `/pets/${pet}/feedings`, { expected: [201], body: {}, note: 'log feeding' });
  await P('POST', `/pets/${pet}/feedings`, { expected: [409], body: {}, note: '409 already_fed cooldown — duplicate guard works' });
  await P('POST', `/pets/${pet}/feedings`, { expected: [201], body: { force: true }, note: 'force bypasses cooldown' });
  await P('GET', `/pets/${pet}/feedings`, { note: 'feeding history' });

  // medical records
  const recRes = await P('POST', `/pets/${pet}/records`, {
    expected: [201],
    body: { title: 'Rabies vaccination', type: 'vaccination', date: today(), next_due_date: '2027-02-20', vet_name: 'Dr. Smoke', clinic_name: 'Smoke Vet Clinic' },
  });
  const rec1 = recRes.json?.data?.id ?? recRes.json?.id;
  const rec2res = await P('POST', `/pets/${pet}/records`, {
    expected: [201], form: fd({ title: 'Vet certificate scan', type: 'document', date: today(), file: { buf: img, type: 'image/png', name: 'cert.png' } }),
    note: 'record with file attachment (multipart)',
  });
  const rec2 = rec2res.json?.data?.id ?? rec2res.json?.id;
  const fileUrl = rec2res.json?.data?.file_url ?? rec2res.json?.file_url;
  await P('GET', `/pets/${pet}/records`, { note: 'record list' });
  if (rec1) {
    await P('GET', `/records/${rec1}`, { note: 'record show' });
    await P('PATCH', `/records/${rec1}`, { body: { title: 'Rabies vaccination (booster booked)' }, note: 'update record' });
  }
  if (fileUrl) {
    await P('GET', fileUrl, { absolute: true, tok: null, note: 'signed route GET /records/{record}/file serves attachment' });
    await P('GET', `/records/${rec2}/file`, { tok: null, expected: [403], note: 'unsigned request correctly rejected (403)' });
  } else {
    results.push({ method: 'ASSERT', route: 'record file_url', expected: 'signed url', actual: 'missing', ok: false, partial: null, note: 'file_url absent on uploaded record', err: '' });
  }
  if (pdfBuf) {
    await P('POST', `/pets/${pet}/records/ocr`, {
      expected: verified ? [200, 422] : [403],
      form: fd({ file: { buf: pdfBuf, type: 'application/pdf', name: 'vet-summary.pdf' } }),
      note: 'real OCR.space scan (Engine 2); 422 = graceful "couldn\'t read" fallback when free-tier flakes',
      partial: verified ? null : 'verified middleware — unverified user blocked',
      timeout: 90_000,
    });
  } else {
    await P('POST', `/pets/${pet}/records/ocr`, {
      expected: verified ? [200, 422] : [403],
      form: fd({ file: { buf: img, type: 'image/png', name: 'doc.png' } }),
      note: 'sample PDF missing — fallback blank image (422 acceptable)',
      partial: 'vet-summary-sample.pdf not found; blank image likely unreadable',
    });
  }
  const exp = await P('GET', `/pets/${pet}/records/export-url`, { note: 'mint signed PDF export URL' });
  if (exp.json?.url) {
    const pdfRes = await P('GET', exp.json.url, { absolute: true, tok: null, note: 'signed route GET /pets/{pet}/records/export → vet-summary PDF' });
    flag(pdfRes.status === 200 && pdfRes.text.startsWith('%PDF'), 'records/export', '%PDF bytes', pdfRes.text.slice(0, 20), 'export did not return a PDF');
  }
  if (rec2) await P('DELETE', `/records/${rec2}`, { expected: [204], note: 'delete record w/ attachment' });

  // ============ TASKS ============
  const dueSoon = iso(Date.now() + 30_000);
  const dueLater = iso(Date.now() + 2 * 3_600_000);
  await P('POST', '/tasks/check', {
    body: { pet_id: pet, type: 'water', title: 'Smoke water check', due_at: dueLater },
    note: 'dry-run scheduling (warnings/duplicates)',
  });
  const t1res = await P('POST', '/tasks', {
    expected: [201], body: { pet_id: pet, type: 'water', title: 'Smoke refill water', due_at: dueLater },
  });
  const task1 = t1res.json?.data?.id ?? t1res.json?.id;

  // recurring series showcase
  const seriesRes = await P('POST', '/tasks', {
    expected: [201],
    body: { pet_id: pet, type: 'cleaning', title: 'Smoke daily sweep', due_at: dueLater, repeat: 'daily' },
    note: 'recurring: expect created_count>1',
  });
  const createdCount = seriesRes.json?.created_count;
  const seriesId = seriesRes.json?.data?.id ?? seriesRes.json?.id;
  flag(createdCount > 1, '/tasks repeat=daily', 'created_count>1', createdCount, 'recurring create did not fan out');
  const before = taskTotal((await P('GET', `/tasks?pet_id=${pet}&per_page=250`, { note: 'count before series delete' })).json);
  if (seriesId) {
    const del = await P('DELETE', `/tasks/${seriesId}?scope=series`, { note: 'series delete (this & future)' });
    const after = taskTotal((await P('GET', `/tasks?pet_id=${pet}&per_page=250`, { note: 'count after series delete' })).json);
    const deleted = del.json?.deleted;
    flag(before != null && after != null && deleted != null && after === before - deleted,
      '/tasks/{id}?scope=series', `list ${before}-${deleted}=${before - deleted}`, `${before}→${after}`, 'series delete count mismatch');
  }
  if (task1) {
    await P('GET', `/tasks/${task1}`, { note: 'task show' });
    await P('PUT', `/tasks/${task1}`, { body: { title: 'Smoke refill water bowl' }, note: 'rename task' });
  }

  // feeding task completion → XP + feeding log (showcase)
  const t2res = await P('POST', '/tasks', {
    expected: [201],
    body: { pet_id: pet, type: 'feeding', title: 'Smoke evening kibble', due_at: dueSoon, acknowledge_warnings: true, auto_remind: false },
    note: 'feeding task due now+30s (warnings acknowledged)',
  });
  const task2 = t2res.json?.data?.id ?? t2res.json?.id;
  if (task2) {
    const logsBefore = taskTotal((await P('GET', `/pets/${pet}/feedings`, { note: 'pre-complete feeding count' })).json);
    const comp = await P('POST', `/tasks/${task2}/complete`, { note: 'complete → XP + feeding log' });
    const xp = comp.json?.xp_awarded;
    flag(comp.status === 200 && xp > 0, `/tasks/${task2}/complete`, 'xp>0', xp, 'no XP awarded');
    const logsAfter = taskTotal((await P('GET', `/pets/${pet}/feedings`, { note: 'post-complete feeding count (+1 expected)' })).json);
    flag(comp.status === 200 && logsBefore != null && logsAfter === logsBefore + 1,
      `/tasks/${task2}/complete`, 'feeding log +1', `${logsBefore}→${logsAfter}`, 'feeding log not created');
    // idempotency: completing again should not double-award
    const comp2 = await P('POST', `/tasks/${task2}/complete`, { note: 're-complete → xp_awarded should be 0' });
    flag(comp2.status === 200 && comp2.json?.xp_awarded === 0, `/tasks/${task2}/complete (2nd)`, 'xp=0', comp2.json?.xp_awarded, 'double-complete double-awarded XP');
  }
  if (task1) await P('DELETE', `/tasks/${task1}`, { expected: [204], note: 'single delete (default scope)' });

  // ============ CARE FEED / DASHBOARD / REWARDS ============
  await P('GET', '/care/upcoming', { note: 'upcoming care feed' });
  await P('GET', '/care/recent', { note: 'recent care feed' });
  const dash = await P('GET', '/dashboard', { note: 'dashboard aggregate' });
  for (const k of ['household', 'counts', 'streak', 'xp', 'care', 'pets']) {
    flag(dash.status !== 200 || k in (dash.json || {}), '/dashboard', `key:${k}`, 'missing', 'dashboard shape incomplete');
  }
  const rew = await P('GET', '/rewards', { note: 'xp/streak/badges/weekly_goals/household_progress' });
  for (const k of ['xp', 'streak', 'badges', 'weekly_goals', 'household_progress']) {
    flag(rew.status !== 200 || k in (rew.json || {}), '/rewards', `key:${k}`, 'missing', 'rewards shape incomplete');
  }

  // ============ ASSISTANT (Groq — showcase) ============
  const asst = await P('POST', '/assistant/messages', {
    expected: verified ? [200, 503] : [403], body: { text: 'How often should I feed my dog each day?' },
    note: 'Paw/Groq Q&A', timeout: 90_000,
    partial: verified ? null : 'verified middleware — unverified user cannot use assistant',
  });
  const convId = asst.json?.conversation_id;
  if (verified && asst.status === 200) flag(!!(asst.json?.reply || asst.json?.pending), '/assistant/messages', 'reply|pending', JSON.stringify(asst.json).slice(0, 60), 'empty assistant response');
  await P('GET', '/assistant/conversations', { note: 'conversation list' });
  if (convId) {
    await P('GET', `/assistant/conversations/${convId}`, { note: 'show created conversation' });
  } else {
    await P('GET', '/assistant/conversations/99999999', { expected: [404], note: 'nonexistent → 404', partial: 'no conversation existed to show (messages endpoint failed)' });
  }

  // ============ NOTIFICATIONS & PREFS ============
  await P('GET', '/notification-preferences');
  await P('PUT', '/notification-preferences', { body: { feeding: false, medication: true } });
  await P('POST', '/device-tokens', { expected: [201], body: { token: `ExponentPushToken[smoke-${TS}]`, platform: 'android' } });
  await P('DELETE', '/device-tokens', { body: { token: `ExponentPushToken[smoke-${TS}]` } });
  await P('GET', '/notifications', { note: 'user1 inbox (may be empty — pushes are queued)' });
  const notifs2 = await P('GET', '/notifications', { tok: token2, note: 'user2 inbox — has "Joined" notification from invite accept' });
  const nid = notifs2.json?.data?.[0]?.id;
  if (nid) {
    await P('POST', `/notifications/${nid}/read`, { tok: token2, note: 'mark one read (user2)' });
  } else {
    await P('POST', '/notifications/99999999/read', { tok: token2, expected: [404], note: 'user2 inbox empty → 404', partial: 'no notification existed to mark read' });
  }
  await P('POST', '/notifications/read-all', { note: 'mark all read' });

  // pet destroy — own throwaway fixture only
  const pet2res = await P('POST', '/pets', { expected: [201], body: { name: 'Smoke Cat', species: 'cat' } });
  const pet2 = pet2res.json?.data?.id ?? pet2res.json?.id;
  if (pet2) await P('DELETE', `/pets/${pet2}`, { expected: [204], note: 'delete pet' });

  // ============ PASSWORD RESET (code from log — kills tokens, so run last) ====
  mark = logSize();
  const forgot = await P('POST', '/auth/password/forgot', {
    tok: null, expected: [200], body: { email: EMAIL },
    note: 'always 200 (enumeration-safe)',
  });
  if (forgot.status === 200) {
    await sleep(500);
    const code = extractOtp(logDelta(mark));
    if (code) {
      await P('POST', '/auth/password/reset', {
        tok: null, body: { email: EMAIL, code, password: NEW_PASSWORD, password_confirmation: NEW_PASSWORD },
        note: `reset code ${code} from laravel.log — sets new password + revokes tokens`,
      });
    } else {
      await P('POST', '/auth/password/reset', {
        tok: null, expected: [422], body: { email: EMAIL, code: '000000', password: NEW_PASSWORD, password_confirmation: NEW_PASSWORD },
        note: 'reset code not found in log', partial: 'no logged mail — MAIL_MAILER=log missing?',
      });
    }
  }
  const relog = await P('POST', '/auth/login', {
    tok: null, body: { email: EMAIL, password: NEW_PASSWORD, device_name: 'smoke-2' },
    note: 'login with NEW password proves reset worked',
  });
  const token3 = relog.json?.token ?? tokenReg;
  flag(relog.status === 200, '/auth/login (new pw)', 200, relog.status, 'login with reset password failed');

  // ============ SESSION TEARDOWN ============
  await P('POST', '/auth/logout', { tok: token3, note: 'logout kills that token' });
  await P('GET', '/auth/me', { tok: token3, expected: [401], note: 'logged-out token correctly rejected' });
  const relog2 = await P('POST', '/auth/login', { tok: null, body: { email: EMAIL, password: NEW_PASSWORD }, note: 'fresh token for teardown' });
  await P('DELETE', '/auth/me', {
    tok: relog2.json?.token ?? token3, body: { password: NEW_PASSWORD },
    note: 'account self-destruct → cascades all user1 fixtures',
  });
  await P('GET', '/auth/me', { tok: relog2.json?.token ?? token3, expected: [401], note: 'deleted user token dead' });
  await P('DELETE', '/auth/me', { tok: token2, body: { password: PASSWORD }, note: 'user2 self-destruct → clean slate' });

  report();
}

function report() {
  const w = { method: 6, route: 58, exp: 9, act: 5 };
  console.log('\n' + '='.repeat(128));
  console.log(`${'METHOD'.padEnd(w.method)} ${'ROUTE'.padEnd(w.route)} ${'EXPECT'.padEnd(w.exp)} ${'GOT'.padEnd(w.act)} RES  NOTES`);
  console.log('-'.repeat(128));
  let fail = 0, part = 0, pass = 0;
  for (const r of results) {
    const res = r.ok ? (r.partial ? 'PART ' : 'pass ') : 'FAIL ';
    if (!r.ok) fail++; else if (r.partial) part++; else pass++;
    const note = r.partial ? `[partial: ${r.partial}] ${r.note}` : r.note;
    const errBit = r.err ? ` | ERR: ${r.err}` : '';
    console.log(`${r.method.padEnd(w.method)} ${r.route.slice(0, w.route).padEnd(w.route)} ${r.expected.padEnd(w.exp)} ${String(r.actual).padEnd(w.act)} ${res} ${(note + errBit).slice(0, 64)}`);
  }
  console.log('-'.repeat(128));
  console.log(`TOTAL ${results.length} | pass ${pass} | partial ${part} | FAIL ${fail}`);
  if (fail) console.log('!!! FAILURES PRESENT — see ERR lines above');
  process.exitCode = fail ? 1 : 0;
}

main().catch((e) => { console.error('SUITE CRASHED:', e); report(); });
