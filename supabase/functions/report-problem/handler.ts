// ---- Reportar un problema (la llama la app, con la sesión de quien reporta) ----
// Guarda la nota en problem_reports y abre con ella una issue en GitHub. Si GitHub
// falla, la nota queda guardada sin issue_number y la app recibe igualmente un "ok":
// no se pierde nada. Qué se acepta y cómo queda la issue está en
// ../_shared/problem-report.js.
//
// Secretos (supabase secrets set ...):
//   GITHUB_TOKEN_ISSUES  token "fine-grained" con acceso solo a este repositorio y el permiso
//                 Issues: Read and write.
//   GITHUB_REPO   opcional, "dueña/repo" (por defecto rugbyfemp9/CENEPENAS).
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { DAILY_LIMIT, ISSUE_LABEL, issueBody, issueTitle, parseReport, reporterName } from '../_shared/problem-report.js';

type Env = { get(name: string): string | undefined };

const DEFAULT_REPO = 'rugbyfemp9/CENEPENAS';
const DAY_MS = 24 * 3600 * 1000;

// La app está en otro dominio (GitHub Pages / la app nativa): el navegador pregunta
// antes con un OPTIONS.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function openIssue(env: Env, title: string, body: string): Promise<{ number: number; html_url: string }> {
  const token = env.get('GITHUB_TOKEN_ISSUES');
  if (!token) throw new Error('Falta el secreto GITHUB_TOKEN_ISSUES');
  const repo = env.get('GITHUB_REPO') || DEFAULT_REPO;
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'cenepenas-report-problem',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title, body, labels: [ISSUE_LABEL] }),
  });
  if (!res.ok) throw new Error(`GitHub ha respondido ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return await res.json();
}

export async function handle(req: Request, env: Env = Deno.env, nowMs = Date.now()): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return json({ error: 'unauthorized' }, 401);

  let input: unknown;
  try { input = await req.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const { report, error: invalid } = parseReport(input);
  if (!report) return json({ error: invalid }, 400);

  try {
    const db = createClient(env.get('SUPABASE_URL')!, env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

    const { data: userData, error: userError } = await db.auth.getUser(jwt);
    const user = userData?.user;
    if (userError || !user) return json({ error: 'unauthorized' }, 401);

    const since = new Date(nowMs - DAY_MS).toISOString();
    const { count, error: countError } = await db.from('problem_reports')
      .select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
    if (countError) throw new Error(`No se han podido contar las notas: ${countError.message}`);
    if ((count ?? 0) >= DAILY_LIMIT) return json({ error: 'daily_limit' }, 429);

    const { data: saved, error: insertError } = await db.from('problem_reports')
      .insert({ user_id: user.id, section: report.section, text: report.text, device: report.device })
      .select('id').single();
    if (insertError || !saved) throw new Error(`No se ha podido guardar la nota: ${insertError?.message}`);

    const { data: profile } = await db.from('profiles').select('nombre, apellido, mote').eq('id', user.id).maybeSingle();

    // A partir de aquí la nota ya está guardada: si GitHub falla, se responde "ok" igual.
    let issue: { number: number; html_url: string } | null = null;
    try {
      issue = await openIssue(env, issueTitle(report), issueBody(report, { reportId: saved.id, reporter: reporterName(profile) }));
      const { error } = await db.from('problem_reports').update({ issue_number: issue.number, issue_url: issue.html_url }).eq('id', saved.id);
      if (error) console.error(`Issue #${issue.number} abierta, pero no se ha podido apuntar en la nota ${saved.id}`, error);
    } catch (e) {
      console.error(`Nota ${saved.id} guardada sin issue`, e);
    }

    return json({ id: saved.id, issue: issue?.number ?? null });
  } catch (e) {
    console.error(e);
    return json({ error: 'server_error' }, 500);
  }
}
