// The whole function against fake Supabase (Auth + PostgREST) and GitHub servers:
// globalThis.fetch is replaced for the duration of each run.
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { handle } from './handler.ts';

const SUPABASE_URL = 'https://project.supabase.test';
const NOW = Date.parse('2026-11-28T12:00:00Z');
const JULIA = 'user-julia';

type Row = Record<string, unknown>;
type Db = { problem_reports: Row[]; profiles: Row[] };

function seed(): Db {
  return {
    problem_reports: [],
    profiles: [{ id: JULIA, nombre: 'Júlia', apellido: 'Serra', mote: 'Juls' }],
  };
}

// PostgREST filters used by the function: col=eq.x, col=gte.x
function matches(row: Row, params: URLSearchParams) {
  return [...params].every(([col, value]) => {
    if (col === 'select') return true;
    const [op, ...rest] = value.split('.');
    const v = rest.join('.');
    if (op === 'eq') return String(row[col]) === v;
    if (op === 'gte') return String(row[col]) >= v;
    throw new Error(`unexpected filter ${col}=${value}`);
  });
}

function fakeBackends(db: Db, { github = 'ok' as 'ok' | 'down' } = {}) {
  const issues: Row[] = [];
  let nextId = 1;

  const fetchStub = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);

    if (url.origin === SUPABASE_URL && url.pathname === '/auth/v1/user') {
      if (req.headers.get('authorization') !== 'Bearer julia-jwt') return Response.json({ message: 'invalid JWT' }, { status: 401 });
      return Response.json({ id: JULIA, aud: 'authenticated', role: 'authenticated', email: 'julia@test' });
    }

    if (url.origin === SUPABASE_URL && url.pathname.startsWith('/rest/v1/')) {
      assertEquals(req.headers.get('apikey'), 'service-role-key');
      const table = url.pathname.replace('/rest/v1/', '') as keyof Db;
      const rows = db[table];
      const wantsObject = (req.headers.get('accept') || '').includes('vnd.pgrst.object');
      if (req.method === 'HEAD') {
        const n = rows.filter((r) => matches(r, url.searchParams)).length;
        return new Response(null, { status: 200, headers: { 'Content-Range': `*/${n}` } });
      }
      if (req.method === 'GET') {
        const found = rows.filter((r) => matches(r, url.searchParams));
        return Response.json(wantsObject ? (found[0] ?? null) : found);
      }
      if (req.method === 'POST') {
        const body = await req.json();
        const row = { id: nextId++, issue_number: null, issue_url: null, created_at: new Date(NOW).toISOString(), ...body };
        rows.push(row);
        return Response.json(wantsObject ? { id: row.id } : [{ id: row.id }], { status: 201 });
      }
      if (req.method === 'PATCH') {
        const body = await req.json();
        for (const r of rows.filter((r) => matches(r, url.searchParams))) Object.assign(r, body);
        return new Response(null, { status: 204 });
      }
    }

    if (req.url === 'https://api.github.com/repos/rugbyfemp9/CENEPENAS/issues') {
      assertEquals(req.method, 'POST');
      assertEquals(req.headers.get('authorization'), 'Bearer gh-token');
      if (github === 'down') return new Response('Bad credentials', { status: 401 });
      const body = await req.json();
      const number = 100 + issues.length;
      issues.push({ number, ...body });
      return Response.json({ number, html_url: `https://github.com/rugbyfemp9/CENEPENAS/issues/${number}` }, { status: 201 });
    }

    throw new Error(`unexpected request ${req.method} ${req.url}`);
  };

  return { fetchStub, issues };
}

const ENV = new Map(Object.entries({ SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: 'service-role-key', GITHUB_TOKEN_ISSUES: 'gh-token' }));

async function run(db: Db, body: unknown, { jwt = 'julia-jwt', github = 'ok' as 'ok' | 'down', method = 'POST' } = {}) {
  const backends = fakeBackends(db, { github });
  const realFetch = globalThis.fetch;
  globalThis.fetch = backends.fetchStub as typeof fetch;
  // The function logs GitHub failures on purpose; keep the test output clean.
  const realError = console.error;
  console.error = () => {};
  try {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (jwt) headers.authorization = `Bearer ${jwt}`;
    const req = new Request('https://fn.test/report-problem', { method, headers, body: method === 'POST' ? JSON.stringify(body) : undefined });
    const res = await handle(req, ENV, NOW);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers, ...backends };
  } finally {
    globalThis.fetch = realFetch;
    console.error = realError;
  }
}

const REPORT = {
  text: 'Al pagar una multa la app se queda cargando\ny no pasa nada más',
  section: 'multas',
  device: 'Web · Mozilla/5.0 (iPhone)',
};

Deno.test('saves the note and opens a GitHub issue with it', async () => {
  const db = seed();
  const { status, body, issues } = await run(db, REPORT);

  assertEquals(status, 200);
  assertEquals(body, { id: 1, issue: 100 });
  assertEquals(issues.length, 1);
  assertEquals(issues[0].title, '[App] Multas: Al pagar una multa la app se queda cargando');
  assertEquals(issues[0].labels, ['app-report']);
  const issueText = issues[0].body as string;
  assertStringIncludes(issueText, 'Al pagar una multa la app se queda cargando\ny no pasa nada más');
  assertStringIncludes(issueText, '**Reportado por:** Júlia Serra (Juls)');
  assertStringIncludes(issueText, '**Dispositivo:** Web · Mozilla/5.0 (iPhone)');
  assertStringIncludes(issueText, '#1 en la tabla');

  assertEquals(db.problem_reports.length, 1);
  const saved = db.problem_reports[0];
  assertEquals([saved.user_id, saved.section, saved.text], [JULIA, 'multas', REPORT.text]);
  assertEquals(saved.issue_number, 100);
  assertEquals(saved.issue_url, 'https://github.com/rugbyfemp9/CENEPENAS/issues/100');
});

Deno.test('if GitHub fails, the note is still saved and the app gets an ok', async () => {
  const db = seed();
  const { status, body } = await run(db, REPORT, { github: 'down' });

  assertEquals(status, 200);
  assertEquals(body, { id: 1, issue: null });
  assertEquals(db.problem_reports.length, 1);
  assertEquals(db.problem_reports[0].issue_number, null);
});

Deno.test('without a valid session nothing is saved', async () => {
  for (const jwt of ['', 'someone-else']) {
    const db = seed();
    const { status, issues } = await run(db, REPORT, { jwt });
    assertEquals(status, 401);
    assertEquals(db.problem_reports.length, 0);
    assertEquals(issues.length, 0);
  }
});

Deno.test('rejects notes that are too short or too long', async () => {
  const db = seed();
  assertEquals((await run(db, { ...REPORT, text: '  hi  ' })).body, { error: 'text_too_short' });
  assertEquals((await run(db, { ...REPORT, text: 'x'.repeat(4001) })).body, { error: 'text_too_long' });
  assertEquals(db.problem_reports.length, 0);
});

Deno.test('an unknown section becomes "Otro"', async () => {
  const db = seed();
  const { issues } = await run(db, { ...REPORT, section: '__proto__' });
  assertEquals(db.problem_reports[0].section, 'otro');
  assert((issues[0].title as string).startsWith('[App] Otro: '));
});

Deno.test('at most 5 notes per person in 24 h', async () => {
  const db = seed();
  const yesterday = new Date(NOW - 25 * 3600 * 1000).toISOString();
  const today = new Date(NOW - 3600 * 1000).toISOString();
  db.problem_reports.push({ id: 90, user_id: JULIA, created_at: yesterday });
  for (let i = 0; i < 4; i++) db.problem_reports.push({ id: 91 + i, user_id: JULIA, created_at: today });

  // 4 today (yesterday's doesn't count): one more is fine...
  assertEquals((await run(db, REPORT)).status, 200);
  // ...and the sixth is refused.
  const refused = await run(db, REPORT);
  assertEquals(refused.status, 429);
  assertEquals(refused.body, { error: 'daily_limit' });
  assertEquals(refused.issues.length, 0);
});

Deno.test('"@name" in the text does not ping anyone on GitHub', async () => {
  const db = seed();
  const { issues } = await run(db, { ...REPORT, text: 'Avisad a @laiamp que falla la galería' });
  assert(!(issues[0].body as string).includes('@laiamp'));
  assert(!(issues[0].title as string).includes('@laiamp'));
});

Deno.test('answers the browser CORS preflight', async () => {
  const { status, headers } = await run(seed(), null, { method: 'OPTIONS' });
  assertEquals(status, 204);
  assertEquals(headers.get('access-control-allow-origin'), '*');
  assertStringIncludes(headers.get('access-control-allow-headers')!, 'authorization');
});
