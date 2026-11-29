// Solo deja pasar enlaces http(s) y rutas relativas de la propia web. Un
// "javascript:..." guardado en Supabase se ejecutaría al hacer clic en el enlace.
// Se decide sobre la URL tal como la lee el navegador: quita tabuladores y saltos de
// línea en cualquier sitio y caracteres de control al principio ("java\tscript:",
// "\x01javascript:"), y lee "/\" o "\\" como "//" (otra web).
export function safeUrl(url) {
  const value = String(url || '').trim();
  if (!value) return '';
  const base = typeof location !== 'undefined' ? location.href : 'https://localhost/';
  let parsed;
  try {
    parsed = new URL(value, base);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  const normalized = value.replace(/[\t\n\r]/g, '').replace(/^[\x00-\x20]+/, '');
  if (/^https?:/i.test(normalized)) return value;
  // Sin esquema: tiene que quedarse en la misma web ("//otra.web", "/\otra.web" no).
  return parsed.origin === new URL(base).origin ? value : '';
}

// Para meter una URL dentro de url('...') en CSS sin poder cerrar la cadena.
export function cssUrl(url) {
  return safeUrl(url).replace(/['"\\\n\r()]/g, (c) => encodeURIComponent(c));
}
