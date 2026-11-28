// "Reportar un problema": el formulario que manda una nota a la función de Supabase
// report-problem, que la guarda y abre una issue en GitHub (ver
// supabase/functions/report-problem/handler.ts). Se abre desde el sidebar de escritorio,
// desde Vestuario (móvil) y con el enlace ./#reportar (para compartirlo por WhatsApp).
import { supabase } from '../../lib/supabase.js';
import { auth } from '../../lib/session.svelte.js';
import { nav } from '../../shell/navigation.svelte.js';
import { sidebarTabOf } from '../../shell/sections.js';
import { REPORT_SECTIONS, TEXT_MIN, TEXT_MAX } from '../../../supabase/functions/_shared/problem-report.js';

export { TEXT_MAX };

// Secciones del desplegable, en el orden del sidebar ('otro' al final).
export const SECTION_IDS = Object.keys(REPORT_SECTIONS);

export const reportForm = $state({
  open: false,
  section: 'otro',
  text: '',
  // 'idle' | 'sending' | 'sent' | 'error' | 'limit' | 'short'
  status: 'idle',
});

// La sección desde la que se abre ya viene elegida (las subpáginas cuentan como su
// sección: un detalle de partido es "Partidos").
function sectionFromNav() {
  const tab = sidebarTabOf[nav.current] || nav.current;
  if (tab === 'wellness-staff') return 'wellness';
  return SECTION_IDS.includes(tab) ? tab : 'otro';
}

export function openReportModal() {
  reportForm.section = sectionFromNav();
  reportForm.text = '';
  reportForm.status = 'idle';
  reportForm.open = true;
}

function deviceInfo() {
  const native = window.Capacitor?.isNativePlatform?.();
  const where = native ? `App ${window.Capacitor.getPlatform?.() || ''}`.trim() : 'Web';
  return `${where} · ${window.innerWidth}x${window.innerHeight} · ${navigator.userAgent}`;
}

export async function sendReport() {
  if (reportForm.status === 'sending') return;
  if (reportForm.text.trim().length < TEXT_MIN) { reportForm.status = 'short'; return; }

  reportForm.status = 'sending';
  const { error } = await supabase.functions.invoke('report-problem', {
    body: { text: reportForm.text, section: reportForm.section, device: deviceInfo() },
  });
  if (!error) { reportForm.status = 'sent'; return; }

  console.error('No se ha podido mandar el reporte', error);
  reportForm.status = error.context?.status === 429 ? 'limit' : 'error';
}

// El enlace ./#reportar (para el grupo de WhatsApp) abre el formulario. Si la app
// estaba cerrada lo mira onAuthenticated() al iniciar sesión; si ya estaba abierta,
// el cambio de # llega por popstate/hashchange. Sin sesión se deja el # para luego.
export function openReportFromHash() {
  if (location.hash !== '#reportar' || !auth.userId) return false;
  history.replaceState({ section: nav.current || 'inicio' }, '', location.pathname + location.search);
  openReportModal();
  return true;
}
