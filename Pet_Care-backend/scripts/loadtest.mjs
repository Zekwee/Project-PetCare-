/**
 * PetCare+ API load test — thesis defense numbers.
 *
 * Usage:  node scripts/loadtest.mjs
 * Env:    LOADTEST_BASE=http://127.0.0.1:8000/api  (default: loopback :8000)
 *
 * What it does:
 *   1. Registers a dedicated loadtest user (or falls back to seeded login).
 *   2. Creates fixtures: 1 pet + 10 tasks via the real API.
 *   3. Read grid: GET /dashboard, /tasks, /pets, /notifications at
 *      concurrency 1 → 5 → 10 → 25 → 50 → 100 (8s per cell, closed-loop workers).
 *   4. Stress sweep on /dashboard at 125 → 150 → 200, early stop on breakage.
 *   5. Write path: POST /tasks + DELETE /tasks/{id} pairs at concurrency 5 for 5s.
 *   6. Cleans up all tasks + pet it created. Prints a markdown report + JSON.
 *
 * Metrics per cell: requests, req/s, avg/p50/p95/p99 ms, errors (non-2xx
 * excluding 429), 429 rate-limits counted separately, status histogram.
 */

const BASE = (process.env.LOADTEST_BASE || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');
const REQ_TIMEOUT_MS = 30_000;
const STAGE_MS = Number(process.env.LOADTEST_STAGE_MS || 8_000);
const COOLDOWN_MS = 400;
const READ_ENDPOINTS = ['/dashboard', '/tasks', '/pets', '/notifications'];
const CONCURRENCY_LEVELS = [1, 5, 10, 25, 50, 100];
const STRESS_ENDPOINT = '/dashboard';
const STRESS_LEVELS = [125, 150, 200];
const WRITE_CONCURRENCY = 5;
const WRITE_MS = 5_000;
const FIXTURE_TASKS = 10;
// 'full' (default) = setup → read grid → write → stress. 'write' = setup → write only.
const MODE = process.env.LOADTEST_MODE || 'full';
// Reuse an existing account instead of registering (e.g. after a server restart).
const LOGIN_EMAIL = process.env.LOADTEST_EMAIL || '';
const LOGIN_PASS = process.env.LOADTEST_PASS || 'loadtest-pass-123';

// ---------- tiny stats collector ----------
class Stats {
  constructor() { this.n = 0; this.ok = 0; this.errors = 0; this.rl = 0; this.lats = []; this.statuses = {}; }
  record(status, ms) {
    this.n++;
    this.lats.push(ms);
    this.statuses[status] = (this.statuses[status] || 0) + 1;
    if (status === 429) this.rl++;
    else if (status >= 200 && status < 300) this.ok++;
    else this.errors++;
  }
  summarize(seconds) {
    const s = [...this.lats].sort((a, b) => a - b);
    const pct = p => (s.length ? s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))] : 0);
    const avg = s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0;
    const errTotal = this.errors + this.rl;
    return {
      requests: this.n,
      rps: this.n / seconds,
      avg: Math.round(avg * 10) / 10,
      p50: Math.round(pct(50) * 10) / 10,
      p95: Math.round(pct(95) * 10) / 10,
      p99: Math.round(pct(99) * 10) / 10,
      errors: this.errors,
      rl: this.rl,
      errPct: this.n ? Math.round(((errTotal) / this.n) * 1000) / 10 : 0,
      errPctExcl429: this.n ? Math.round((this.errors / this.n) * 1000) / 10 : 0,
      statuses: this.statuses,
    };
  }
}

// ---------- http helpers ----------
let TOKEN = null;
function headers(extra = {}) {
  const h = { Accept: 'application/json', ...extra };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

async function timedFetch(path, { method = 'GET', body } = {}) {
  const t0 = performance.now();
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: headers(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(REQ_TIMEOUT_MS),
    });
    await res.arrayBuffer(); // fully consume
    return { status: res.status, ms: performance.now() - t0 };
  } catch {
    return { status: 0, ms: performance.now() - t0 };
  }
}

async function jsonFetch(path, opts = {}) {
  const t0 = performance.now();
  try {
    const res = await fetch(BASE + path, {
      method: opts.method || 'GET',
      headers: headers(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(REQ_TIMEOUT_MS),
    });
    let json = null;
    try { json = await res.json(); } catch { /* non-json */ }
    return { status: res.status, json, ms: performance.now() - t0 };
  } catch (e) {
    return { status: 0, json: null, ms: performance.now() - t0, error: String(e) };
  }
}

const digId = j => j?.data?.id ?? j?.id ?? null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- stage runner (closed loop: `concurrency` workers, each sequential) ----------
async function runStage(stats, concurrency, durationMs, workerFn) {
  const end = Date.now() + durationMs;
  const workers = Array.from({ length: concurrency }, async () => {
    while (Date.now() < end) await workerFn(stats);
  });
  await Promise.all(workers);
}

// If a cell produced zero successful responses, probe /health — a dead probe
// means the dev server wedged; continuing would only generate noise.
async function serverAlive() {
  const h = await jsonFetch('/health', {});
  return h.status === 200;
}

// ---------- setup ----------
async function setup() {
  console.log(`Base URL: ${BASE}`);
  const health = await jsonFetch('/health');
  if (health.status !== 200) {
    console.error(`Health check failed (status ${health.status}). Is the server up?`);
    process.exit(1);
  }
  console.log('Health check OK.');

  // Register a dedicated user — or log in as an existing one when LOADTEST_EMAIL is set.
  const email = LOGIN_EMAIL || `loadtest-${Date.now()}@example.com`;
  const reg = LOGIN_EMAIL
    ? await jsonFetch('/auth/login', { method: 'POST', body: { email: LOGIN_EMAIL, password: LOGIN_PASS } })
    : await jsonFetch('/auth/register', {
    method: 'POST',
    body: {
      name: 'Load Test',
      email,
      password: 'loadtest-pass-123',
      password_confirmation: 'loadtest-pass-123',
      household_name: 'LoadTest Home',
    },
  });
  if ((reg.status === 201 || reg.status === 200) && reg.json?.token) {
    TOKEN = reg.json.token;
    console.log(`${LOGIN_EMAIL ? 'Logged in' : 'Registered'} ${email} (user id ${digId(reg.json.user)}, household id ${digId(reg.json.household)}).`);
  } else {
    console.warn(`Register returned ${reg.status}; falling back to seeded login mom@example.com.`);
    const login = await jsonFetch('/auth/login', {
      method: 'POST',
      body: { email: 'mom@example.com', password: 'password' },
    });
    if (!login.json?.token) {
      console.error('Fallback login failed. Cannot continue.');
      process.exit(1);
    }
    TOKEN = login.json.token;
    console.log('Logged in as mom@example.com (seeded user).');
  }

  // Fixture: reuse first existing pet if present, else create one.
  let petId = null;
  const pets = await jsonFetch('/pets?per_page=1');
  if (pets.status === 200) petId = digId(pets.json?.data?.[0] ? { data: pets.json.data[0] } : pets.json?.data);
  if (!petId) {
    const pet = await jsonFetch('/pets', {
      method: 'POST',
      body: { name: 'LoadTest Rex', species: 'dog', breed: 'Mixed', weight: 12 },
    });
    petId = digId(pet.json);
    if (pet.status !== 201 || !petId) {
      console.error(`Pet fixture failed (status ${pet.status}): ${JSON.stringify(pet.json)}`);
      process.exit(1);
    }
    console.log(`Created pet id ${petId}.`);
  } else {
    console.log(`Reusing existing pet id ${petId}.`);
  }

  // Fixture: 10 tasks, spread over future days, mixed types (skipped in write-only mode).
  const types = ['feeding', 'water', 'cleaning', 'grooming', 'records', 'medication'];
  const fixtureTaskIds = [];
  for (let i = 0; MODE !== 'write' && i < FIXTURE_TASKS; i++) {
    const due = new Date(Date.now() + (i + 2) * 5 * 3600_000); // +10h, +15h, ... future
    const r = await jsonFetch('/tasks', {
      method: 'POST',
      body: {
        pet_id: petId,
        type: types[i % types.length],
        title: `LoadTest fixture ${i + 1}`,
        due_at: due.toISOString(),
        acknowledge_warnings: true,
      },
    });
    const id = digId(r.json);
    if ((r.status === 201 || r.status === 200) && id) fixtureTaskIds.push(id);
    else console.warn(`Fixture task ${i + 1} returned ${r.status}: ${JSON.stringify(r.json)}`);
  }
  console.log(`Created ${fixtureTaskIds.length}/${FIXTURE_TASKS} fixture tasks.`);
  return { petId, fixtureTaskIds };
}

// ---------- report ----------
const rows = [];
function reportRow(stage, endpoint, concurrency, stats, seconds) {
  const s = stats.summarize(seconds);
  const row = { stage, endpoint, concurrency, ...s };
  rows.push(row);
  console.log(
    `  ${stage} ${endpoint.padEnd(16)} c=${String(concurrency).padStart(3)} ` +
    `reqs=${String(s.requests).padStart(5)} rps=${s.rps.toFixed(1).padStart(6)} ` +
    `avg=${String(s.avg).padStart(7)}ms p50=${String(s.p50).padStart(7)} p95=${String(s.p95).padStart(7)} ` +
    `p99=${String(s.p99).padStart(8)} err=${s.errors} (429:${s.rl}) statuses=${JSON.stringify(s.statuses)}`
  );
  return s;
}

function markdownTable() {
  let t = '\n| Stage | Endpoint | Concurrency | Requests | req/s | Avg ms | p50 | p95 | p99 | Errors | 429s |\n';
  t +=    '|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const r of rows) {
    t += `| ${r.stage} | ${r.endpoint} | ${r.concurrency} | ${r.requests} | ${r.rps.toFixed(1)} | ${r.avg} | ${r.p50} | ${r.p95} | ${r.p99} | ${r.errors} | ${r.rl} |\n`;
  }
  return t;
}

// ---------- main ----------
const createdTaskIds = new Set(); // every task id we successfully create (for cleanup)
let breakingPoint = null;
let wedgedAt = null;

async function main() {
  const started = new Date();
  console.log(`PetCare+ load test started ${started.toISOString()}`);
  const { petId, fixtureTaskIds } = await setup();
  fixtureTaskIds.forEach(id => createdTaskIds.add(id));

  // warmup — primes DB connection, autoloader, filesystem cache
  const warm = new Stats();
  await runStage(warm, 2, 2000, async s => {
    const r = await timedFetch('/dashboard');
    s.record(r.status, r.ms);
  });
  console.log('Warmup done.');

  // ---- read grid (skipped in write-only mode) ----
  let serverDead = false;
  outer:
  for (const c of (MODE === 'write' ? [] : CONCURRENCY_LEVELS)) {
    for (const ep of READ_ENDPOINTS) {
      const stats = new Stats();
      const t0 = performance.now();
      await runStage(stats, c, STAGE_MS, async s => {
        const r = await timedFetch(ep);
        s.record(r.status, r.ms);
      });
      const secs = (performance.now() - t0) / 1000;
      const s = reportRow('read', `GET ${ep}`, c, stats, secs);
      if (!breakingPoint && (s.errPctExcl429 > 5 || s.p99 > 5000)) {
        breakingPoint = { concurrency: c, endpoint: ep, errPctExcl429: s.errPctExcl429, p99: s.p99, statuses: s.statuses };
      }
      if (stats.ok === 0 && stats.n > 0 && !(await serverAlive())) {
        console.log('  → SERVER UNRESPONSIVE (health probe failed) — aborting remaining read stages.');
        wedgedAt = { concurrency: c, endpoint: ep, note: 'server process alive but wedged: accepts TCP, never responds', statuses: stats.statuses };
        serverDead = true;
        break outer;
      }
      await sleep(COOLDOWN_MS);
    }
  }

  // ---- write path: POST /tasks then DELETE it ----
  console.log('\nWrite path (POST+DELETE task, c=5, 5s)…');
  const postStats = new Stats();
  const delStats = new Stats();
  const writePending = new Set();
  {
    const t0 = performance.now();
    const end = Date.now() + WRITE_MS;
    const workers = Array.from({ length: WRITE_CONCURRENCY }, async () => {
      while (Date.now() < end) {
        const due = new Date(Date.now() + (24 + Math.floor(Math.random() * 48)) * 3600_000 + Math.floor(Math.random() * 3600_000));
        const r = await jsonFetch('/tasks', {
          method: 'POST',
          body: {
            pet_id: petId,
            type: 'cleaning',
            title: `LoadTest churn ${Math.random().toString(36).slice(2, 9)}`,
            due_at: due.toISOString(),
            acknowledge_warnings: true,
          },
        });
        postStats.record(r.status, r.ms);
        const id = digId(r.json);
        if (r.status === 201 && id) {
          createdTaskIds.add(id);
          writePending.add(id);
          const d = await timedFetch(`/tasks/${id}`, { method: 'DELETE' });
          delStats.record(d.status, d.ms);
          if (d.status >= 200 && d.status < 300) { writePending.delete(id); createdTaskIds.delete(id); }
        }
      }
    });
    await Promise.all(workers);
    const secs = (performance.now() - t0) / 1000;
    reportRow('write', 'POST /tasks', WRITE_CONCURRENCY, postStats, secs);
    reportRow('write', 'DELETE /tasks/{id}', WRITE_CONCURRENCY, delStats, secs);
    if (writePending.size) console.log(`  ${writePending.size} created task(s) lacked a paired DELETE; sweeping…`);
  }

  // ---- stress sweep (find breaking point) — last: it may kill the dev server ----
  if (!serverDead) {
    if (postStats.ok === 0 && postStats.n > 0 && !(await serverAlive())) {
      serverDead = true;
      console.log('  → server wedged during write phase; skipping stress sweep.');
    }
  }
  if (!serverDead && MODE !== 'write') {
    console.log('\nStress sweep on ' + STRESS_ENDPOINT + '…');
    for (const c of STRESS_LEVELS) {
      const stats = new Stats();
      const t0 = performance.now();
      await runStage(stats, c, STAGE_MS, async s => {
        const r = await timedFetch(STRESS_ENDPOINT);
        s.record(r.status, r.ms);
      });
      const secs = (performance.now() - t0) / 1000;
      const s = reportRow('stress', `GET ${STRESS_ENDPOINT}`, c, stats, secs);
      if (s.errPctExcl429 > 5 || s.p99 > 5000 || (s.requests > 0 && s.errors + s.rl === s.requests)) {
        breakingPoint = { concurrency: c, errPctExcl429: s.errPctExcl429, p99: s.p99, statuses: s.statuses };
        console.log(`  → breaking criteria hit at c=${c} (err% excl 429 = ${s.errPctExcl429}, p99 = ${s.p99}ms) — stopping sweep.`);
        break;
      }
      await sleep(COOLDOWN_MS);
    }
  }

  // ---- cleanup: all tasks created by this script + the pet ----
  console.log('\nCleanup…');
  let cleaned = 0, failed = 0;
  for (const id of [...createdTaskIds]) {
    const r = await timedFetch(`/tasks/${id}`, { method: 'DELETE' });
    if (r.status >= 200 && r.status < 300) cleaned++; else failed++;
  }
  const pd = await timedFetch(`/pets/${petId}`, { method: 'DELETE' });
  console.log(`  deleted ${cleaned} task(s)${failed ? `, ${failed} delete(s) failed (status left in DB)` : ''}; pet delete → ${pd.status}.`);

  // ---- final report ----
  const md = markdownTable();
  console.log(md);
  if (breakingPoint) {
    console.log(`BREAKING POINT: concurrency ${breakingPoint.concurrency} on ${breakingPoint.endpoint ?? `GET ${STRESS_ENDPOINT}`} — ` +
      `errors excl. 429 = ${breakingPoint.errPctExcl429}%, p99 = ${breakingPoint.p99}ms, statuses=${JSON.stringify(breakingPoint.statuses)}`);
  } else {
    console.log('Breaking criteria not triggered within the tested envelope (≤ c=200).');
  }
  if (wedgedAt) {
    console.log(`SERVER WEDGE: at concurrency ${wedgedAt.wedgeConcurrency ?? wedgedAt.concurrency} on ${wedgedAt.endpoint ?? ''} — ` +
      `process stayed up and kept accepting TCP connections but stopped responding (health probe timed out).`);
  }

  const out = {
    meta: {
      base: BASE,
      startedAt: started.toISOString(),
      stageMs: STAGE_MS,
      server: 'php -S 0.0.0.0:8000 (artisan serve / PHP built-in server, PHP 8.3.30, single-threaded on Windows)',
      db: 'MySQL 127.0.0.1:3306 (Laragon)', cache: 'database', queue: 'database',
    },
    breakingPoint,
    wedgedAt,
    rows,
  };
  const { writeFileSync } = await import('node:fs');
  const outPath = new URL('./loadtest-results.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`Results written to ${outPath}`);
}

main().catch(e => { console.error('FATAL', e); process.exit(1); });
