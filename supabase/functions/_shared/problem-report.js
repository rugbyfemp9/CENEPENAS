// "Reportar un problema": qué se acepta de la app y cómo queda la issue de GitHub.
// Lo usan la función (../report-problem/handler.ts) y la app (src/features/reportar/),
// así las dos tienen la misma lista de secciones y los mismos límites.

// Secciones que se pueden elegir en el formulario, con el nombre que sale en la issue.
// 'otro' es el valor por defecto y el que se usa si llega algo que no está en la lista.
export const REPORT_SECTIONS = {
  inicio: 'Inicio',
  asistencia: 'Asistencia',
  multas: 'Multas',
  tercer: 'Tercer tiempo',
  comisiones: 'Comisiones',
  tricount: 'Tricount',
  liga: 'Liga',
  fantasy: 'Fantasy',
  jugadas: 'Jugadas',
  galeria: 'Galería',
  plantilla: 'Jugadoras',
  gym: 'Gym',
  partidos: 'Partidos',
  wellness: 'Wellness / RPE',
  perfil: 'Mi perfil',
  otro: 'Otro',
};

export const TEXT_MIN = 5;
export const TEXT_MAX = 4000;
const DEVICE_MAX = 300;
const TITLE_TEXT_MAX = 60;

// Cuántas notas puede mandar cada persona en 24 h.
export const DAILY_LIMIT = 5;

export const ISSUE_LABEL = 'app-report';

// Valida lo que manda la app. Devuelve { ok: true, report } o { ok: false, error }.
export function parseReport(body) {
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (text.length < TEXT_MIN) return { ok: false, error: 'text_too_short' };
  if (text.length > TEXT_MAX) return { ok: false, error: 'text_too_long' };
  const section = Object.hasOwn(REPORT_SECTIONS, body?.section) ? body.section : 'otro';
  const device = typeof body?.device === 'string' ? body.device.trim().slice(0, DEVICE_MAX) : '';
  return { ok: true, report: { text, section, device } };
}

// Un "@nombre" en el texto avisaría a esa cuenta de GitHub: se corta con un espacio de
// ancho cero, que no se ve.
const noMentions = (s) => s.replace(/@(?=[A-Za-z0-9])/g, '@​');

export function reporterName(profile) {
  if (!profile) return 'Desconocida';
  const full = [profile.nombre, profile.apellido].filter(Boolean).join(' ').trim();
  const name = full || profile.mote || 'Sin nombre';
  return profile.mote && full ? `${name} (${profile.mote})` : name;
}

export function issueTitle({ section, text }) {
  const firstLine = text.split('\n')[0].trim();
  const short = firstLine.length > TITLE_TEXT_MAX ? `${firstLine.slice(0, TITLE_TEXT_MAX - 1).trimEnd()}…` : firstLine;
  return `[App] ${REPORT_SECTIONS[section]}: ${noMentions(short)}`;
}

export function issueBody({ section, text, device }, { reportId, reporter }) {
  return [
    noMentions(text),
    '',
    '---',
    `**Sección:** ${REPORT_SECTIONS[section]}`,
    `**Reportado por:** ${noMentions(reporter)}`,
    `**Dispositivo:** ${device ? noMentions(device) : 'desconocido'}`,
    `**Nota:** #${reportId} en la tabla \`problem_reports\` de Supabase`,
    '',
    '_Enviado desde el botón "Reportar un problema" de la app._',
  ].join('\n');
}
