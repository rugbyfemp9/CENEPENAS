# CENEPENAS

Panel del club CN Peñas. Web estática publicada en GitHub Pages (la app de Capacitor
carga esa misma URL). Está hecha con [Svelte 5](https://svelte.dev) y se compila con
[Vite](https://vite.dev). Los datos viven en Supabase y las notificaciones push van por
Firebase.

## Desarrollo

Hace falta Node 22 o superior.

```
npm install
npm run dev        # servidor de desarrollo con recarga al guardar
npm run build      # compila en dist/
npm run preview    # sirve dist/ tal cual se publicará
npm run test:e2e   # tests en un navegador de verdad, con un Supabase simulado
npm run test:functions  # tests de las funciones de Supabase (con Deno, vía npx)
```

Ojo: con `npm run dev` y `npm run preview` la web usa el **Supabase real**, así que lo
que guardes ahí es de verdad. Los tests, en cambio, nunca tocan la base de datos real.

Al fusionar en `main`, GitHub Actions (`.github/workflows/deploy.yml`) primero aplica
a Supabase las migraciones nuevas de `supabase/migrations/` (`supabase db push`) y
después compila y publica la web. Si la migración falla, la web no se publica. No hace
falta pegar las migraciones a mano en el SQL Editor; basta con que estén en el PR.
Las funciones de Supabase, en cambio, se siguen desplegando a mano.

Requisitos, una sola vez, en el repositorio:
- Settings → Pages → Source: **GitHub Actions**.
- Settings → Secrets and variables → Actions → **New repository secret**
  `SUPABASE_ACCESS_TOKEN`: un token de supabase.com → Account → Access Tokens, de la
  cuenta dueña del proyecto.

En cada pull request se compila y se pasan los tests (`.github/workflows/ci.yml`).
Las migraciones tienen que poder aplicarse dos veces sin romper nada (`if not exists`,
`drop policy if exists`...).

## Estructura

```
index.html                  <head> (manifest, fuentes...) y el punto de montaje
src/
  main.js                   Arranque: estilos, armazón, secciones y el orden de inicio
  shell/                    Armazón: login/registro, navegación, barra lateral y
                            superior, nav inferior, Inicio, Vestuario, Comisiones
  features/<sección>/       Una carpeta por sección: estado y lógica en *.svelte.js,
                            y sus componentes .svelte
  lib/                      Piezas compartidas: idioma (i18n/ + i18n.svelte.js),
                            sesión y roster, permisos, Supabase, almacenamiento,
                            fechas, modal, avatar, push, service worker...
css/                        Estilos, uno por zona (se importan en src/main.js; el orden
                            es la cascada)
assets/img/                 Logos, escudos y portadas de la galería
sw.js                       Service worker (instalación como PWA, caché y notificaciones push)
tests/e2e/                  Tests de Playwright
scripts/                    Utilidades (comparar capturas de pantalla)
supabase/functions/         Funciones de Supabase (Deno); _shared/ la usan también la
                            app (season.js: el calendario de entrenos; roles.js: roles
                            y comisiones)
supabase/migrations/        Cambios de la base de datos
config.toml                 Configuración local de Supabase
```

`assets/`, el manifest y el service worker no pasan por Vite: en desarrollo se sirven
desde la raíz y al compilar se copian tal cual a `dist/` (ver `vite.config.js`), así que
sus rutas (`assets/img/...`) son las mismas en los dos casos.

## Cómo está organizado el código

- Cada sección guarda su estado en un `*.svelte.js` (con `$state`) y lo exporta junto
  con las funciones que lo cambian; los componentes solo lo pintan. Si una sección
  necesita algo de otra, lo importa directamente.
- Los textos pasan siempre por `t('clave')` (`src/lib/i18n.svelte.js`); el diccionario
  está en `src/lib/i18n/es.js` y `ca.js`. Al cambiar de idioma todo se vuelve a pintar
  solo.
- Todo lo que viene de Supabase se escapa automáticamente (Svelte). Las URLs que vienen
  de los datos pasan además por `safeUrl()` (`src/lib/url.js`), que no deja pasar
  `javascript:`.
- `window.setSection`, `window.setLang` y `window.toggleLang` siguen siendo globales:
  los usan los tests.

## Roles y permisos

Cada perfil tiene un **rol** (`profiles.rol`) y, si es jugadora, puede tener una
**comisión** (`profiles.comision`). No hay ninguna otra marca: ser admin es un rol más.

| Rol | Quién es |
|---|---|
| `jugadora` | Jugadora del equipo |
| `Capitana` | Jugadora con permisos extra (gestionar eventos y actas) |
| `admin` | Jugadora que además puede gestionarlo todo. Solo la puede nombrar otra admin |
| `entrenador/a` | Cos Tècnic |
| `delegado/a` | Cos Tècnic |
| `directiva` | Cos Tècnic (junta directiva) |
| `fisio` | Cos Tècnic |

`jugadora`, `Capitana` y `admin` cuentan como jugadoras en toda la app (Wellness,
Tricount, recordatorios push...). Comisiones: `Comi Activitats`, `Comi Xarxes`,
`Comi Tercer Temps`, `Comi Tesoreria` y `Comi Gira`.

Quién puede hacer qué:

| Qué | Quién |
|---|---|
| Editar el perfil de otras personas, Jugadas, dar el rol admin | admin |
| Panel de Wellness/RPE del equipo | Cos Tècnic y admin |
| Valorar el propio RPE, Tercer tiempo, Comisiones, Tricount | jugadoras (ocultas al Cos Tècnic) |
| Crear y editar eventos, subir actas | entrenador/a, delegado/a, directiva, Capitana y admin |
| Ejercicios generales de Gym | entrenador/a y admin |
| Subir la rutina de Gym | todos menos fisio |
| Multas | Comi Tesoreria, Comi Tercer Temps y admin |
| Comi Tesoreria | Comi Tesoreria y admin |
| Comi Tercer Temps y la comida del Tercer tiempo | Comi Tercer Temps y admin |
| Galería | Comi Xarxes y admin |
| Reportar un problema | todos (con sesión iniciada); leer los reportes guardados, solo admin |

Los nombres de roles y comisiones están definidos una sola vez en
`supabase/functions/_shared/roles.js` (la app los importa vía `src/lib/roles.js`), y
todas las reglas de la app viven en `src/lib/permissions.js`. Eso solo decide qué se ve:
lo que se puede escribir de verdad lo bloquean las políticas de Supabase, que usan la
función `public.is_admin()`.

## Tests

`npm run test:e2e` compila la web y la abre en Chromium (Playwright) contra un Supabase
en memoria (`tests/e2e/support/fake-supabase.js`, con los datos de
`tests/e2e/fixtures/seed.js`), con el reloj fijado y sin red externa. Hay una spec por
sección, que describe lo que se ve y lo que se guarda en Supabase; los `// NOTE:` marcan
comportamientos raros que se han dejado tal cual a propósito.

Cada copia del repositorio (cada `git worktree`) sirve los tests en su propio puerto, que
sale de la ruta de la carpeta (entre 4318 y 5117). Así, varias copias pueden pasar los
tests a la vez en la misma máquina sin pisarse. Si el puerto ya está ocupado, Playwright
falla con «is already used» en lugar de probar la web de otra copia; en ese caso se puede
elegir otro puerto con `E2E_PORT`:

```
E2E_PORT=4999 npx playwright test
```

Para comprobar que un cambio no altera nada visualmente, se pueden comparar capturas de
todas las pantallas antes y después:

```
SNAPSHOT_DIR=.snapshots/antes npx playwright test snapshot
# ...cambios...
SNAPSHOT_DIR=.snapshots/despues npx playwright test snapshot
node scripts/compare-snapshots.mjs .snapshots/antes .snapshots/despues
```

## Recordatorios de asistencia

Una vez al día, a las 18:30 UTC (las 20:30 de Madrid en verano y las 19:30 en
invierno), `pg_cron` (en Supabase) llama a la función
`supabase/functions/training-reminders`. La función busca los entrenos y partidos que
empiezan en las próximas 25 h y manda una notificación push, en catalán, a cada
jugadora (roles `jugadora`, `Capitana` y `admin`) que tiene las notificaciones activadas y aún
no ha dicho ni que sí ni que no. Cada una recibe un solo aviso por evento: queda
apuntado en la tabla `att_reminders_sent`. Al tocar el aviso se abre la app en
Asistencia.

Los entrenos automáticos (lunes, miércoles y viernes) no están en la base de datos:
la función los genera con el mismo calendario que la app
(`supabase/functions/_shared/season.js`). Si se cambia el calendario de la temporada,
hay que volver a desplegar la función.

Puesta en marcha, una sola vez (hace falta el CLI de Supabase con sesión iniciada:
`supabase login` y `supabase link --project-ref tpbuxspqibwitqzstdcz`):

1. En Firebase → Configuración del proyecto → **Cuentas de servicio** → *Generar nueva
   clave privada*. Se descarga un JSON: no se sube nunca al repositorio.
2. Guardar los secretos de la función (el segundo es una contraseña cualquiera,
   p.ej. `openssl rand -hex 32`):
   ```
   supabase secrets set FIREBASE_SERVICE_ACCOUNT="$(cat clave-firebase.json)" REMINDERS_CRON_SECRET=<contraseña>
   ```
3. En Supabase → SQL Editor, guardar en Vault la URL de la función y la misma contraseña:
   ```sql
   select vault.create_secret('https://tpbuxspqibwitqzstdcz.supabase.co/functions/v1/training-reminders', 'reminders_url');
   select vault.create_secret('<contraseña>', 'reminders_secret');
   ```
4. Crear la tabla y el temporizador, y desplegar la función:
   ```
   supabase db push
   supabase functions deploy training-reminders --no-verify-jwt
   ```
   (`--no-verify-jwt` porque quien la llama es `pg_cron`, sin sesión: la protege la
   contraseña de la cabecera `x-cron-secret`.)
   Si `supabase db push` se niega porque la base de datos tiene migraciones que no están
   en el repositorio, se puede pegar el archivo de `supabase/migrations/` tal cual en el
   SQL Editor.

Para comprobar que funciona: en el SQL Editor,
`select * from cron.job_run_details order by start_time desc limit 5;` y la respuesta
de la función en `select status_code, content from net._http_response order by id desc limit 5;`
(p.ej. `{"events":1,"reminded":3,...}`). Los errores salen en Supabase → Edge Functions
→ training-reminders → Logs.

## Reportar un problema

Cualquiera con sesión iniciada puede mandar una nota desde **Reportar un problema**
(en el sidebar de escritorio y, en móvil, en Vestuario). No hace falta cuenta de GitHub: la app
llama a la función `supabase/functions/report-problem`, que:

1. comprueba la sesión (quién lo manda) y que no haya mandado ya 5 notas en 24 h;
2. guarda la nota en la tabla `problem_reports` (sección, texto, dispositivo);
3. abre una issue en este repositorio con la etiqueta `app-report`, el nombre de quien
   la ha mandado y la sección, y apunta el número de la issue en la nota.

Si GitHub falla, la nota queda guardada igual (sin `issue_number`) y la app dice que se
ha recibido. Qué se acepta y cómo queda la issue está en
`supabase/functions/_shared/problem-report.js`.

El enlace `https://rugbyfemp9.github.io/CENEPENAS/#reportar` abre la app directamente en
el formulario (tras iniciar sesión, si hace falta): es el que se puede fijar en el
grupo de WhatsApp.

Puesta en marcha, una sola vez (con el CLI de Supabase con sesión iniciada, como en los
recordatorios de asistencia):

1. En GitHub → Settings → Developer settings → **Fine-grained tokens** → *Generate new
   token*: acceso solo al repositorio `rugbyfemp9/CENEPENAS` y, en permisos, solo
   **Issues: Read and write**. Lo tiene que crear una cuenta con acceso al repositorio;
   las issues salen a su nombre. El token caduca: hay que renovarlo cuando toque.
2. Crear la etiqueta: `gh label create app-report --description "Reportado desde la app"`
3. Guardar el token y desplegar:
   ```
   supabase secrets set GITHUB_TOKEN_ISSUES=<token>
   supabase db push
   supabase functions deploy report-problem
   ```
   (Sin `--no-verify-jwt`: aquí sí hace falta la sesión de quien reporta.)

Para ver las notas que no han llegado a GitHub, en el SQL Editor:
`select id, created_at, section, text from problem_reports where issue_number is null order by id desc;`
Los errores salen en Supabase → Edge Functions → report-problem → Logs.
