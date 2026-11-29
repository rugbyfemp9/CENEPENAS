/* ================= SUPABASE =================
   Cliente único de Supabase para toda la app. supabase-js va empaquetado con la app
   (antes se cargaba del CDN con un <script> en index.html): así no depende de otro
   servidor al arrancar y la app abre también sin conexión, desde la caché del service
   worker. */
import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://tpbuxspqibwitqzstdcz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_IsSxJZuY-PBx5VlUWaANGg_84s8krAq';

// El enlace del email "Recuperar contraseña" abre la app con
// #access_token=...&type=recovery. supabase-js lee (y borra) ese # al crearse el cliente,
// guarda la sesión y, ya después, lanza el evento PASSWORD_RECOVERY: hay que mirarlo
// antes para que el arranque (src/main.js) no entre directo en la app con esa sesión
// y deje pedir la contraseña nueva.
export const openedFromRecoveryLink = /(^#|&)type=recovery(&|$)/.test(location.hash);

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
