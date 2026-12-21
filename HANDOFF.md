# Handoff — Panel de Eventos (2026-12-21)

## Qué es
Sistema interno de Cacodelphia (productora audiovisual) con dos workspaces: **Estudios** (eventos de producción) y **LED** (venta/alquiler de pantallas LED). Maneja eventos, facturación y cobros, clientes, pendientes, personal, asistencia y vacaciones.

## Stack y dónde vive
React 19 + Vite 8 + Tailwind 4 · Supabase (Postgres + Storage; sin Supabase Auth, login propio) · Vercel (URL: ver dashboard de Vercel) · rama de trabajo `dev` → producción `master`.
Repo: github.com/thiagobaran/panel-eventos

## Cómo correrlo
```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path   # node no está en el PATH de esta compu
npm install
npm run dev      # http://localhost:5173
npm run build
```
Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (ver `.env.example`); `ANTHROPIC_API_KEY` solo en Vercel (para `api/asistente.js`). Sin las `VITE_*` la app corre en modo local (localStorage).
El esquema completo está en `supabase/schema.sql` (se pega en el SQL editor de Supabase).

## Estado actual
- Estudios: eventos, facturación M1/M2/mixto, cobros con cronograma de cuotas, selector de clientes, categoría Streaming, modalidad Rental con fases propias.
- LED: Resumen (con calendario), Eventos, Clientes, Pendientes y Catálogo, todo separado de Estudios. Edición por bloque y personal por etapa (Armado/Servicio/Desarme).
- Personal, Asistencia (import/export CSV) y Vacaciones (mínimo por área, incompatibles, import CSV).
- Última sesión: Vacaciones — el calendario muestra cada persona **una sola vez** (con chips de sus categorías) y lista a **todo el personal del sector**, no solo a quienes se van, con fila "Quedan en <área> (de N)". Todo en `master` (`07b20b3`).
- Se agregó escaneo de secretos con gitleaks en CI.

## Decisiones y reglas
- Trabajar en `dev`, pushear cada commit. **No mergear a `master` hasta que Thiago diga "pasalo a master".**
- Roles (`perms(rol)` en `src/lib/usuariosApi.js`): admin, contabilidad, producción, espectador, `led` (solo workspace LED), `asistencia` (solo Personal + Asistencia).
- Producción (Pablo) edita solo el bloque Facturación del evento: no Estado administrativo ni archivos. Cada permiso nuevo va con su flag propio, sin reusar uno más amplio.
- LED reutiliza los componentes de Estudios con los mismos nombres de campo; clientes y pendientes de LED son aparte.
- Al agregar un campo a una entidad: UI + `schema.sql` + `toDb`/`fromDb` del `*Api.js`, o se pierde al guardar.
- ESLint (`react-hooks/set-state-in-effect`): el `setState` dentro de un `useEffect` va envuelto en una IIFE async.

## Ojo con
- Casi toda la UI está en `src/PanelEventos.jsx` (+9000 líneas).
- Las listas de categorías/estudios en `api/asistente.js` están duplicadas a mano: sincronizarlas si cambian.
- Usuarios semilla con contraseñas débiles (admin/admin, etc.): cambiarlas antes de uso real.
- RLS de Supabase abierto a la clave `anon`.
- Lint: quedan errores previos sin resolver (14 problemas, ninguno nuevo).
- La última versión del calendario de Vacaciones no se probó en el navegador.
