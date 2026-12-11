# NUZUN — Publicar la versión limpia + minimalista (plan, SIN ejecutar)

- **Fecha del plan:** 2026-11-20, ~07:12 America/Bogota
- **Estado:** borrador. Nada se ha pusheado ni commiteado. Esperando decisión de Jose.
- **Copia local:** `~/workspace/nuzun-fix/` · remoto `origin` =
  `https://github.com/middleast1040-debug/-A-TIEMPO.git` (público, rama `main`)

## Estado verificado hoy (2026-11-20)

- `npx tsc --noEmit` → **0 errores** (verificado de nuevo hoy).
- `git status`: **73 rutas con cambios sin commitear** (limpieza + interfaz
  minimalista). Diff vs `HEAD` (`af22845`): 66 archivos, +656 / −3356 líneas.
- Interfaz minimalista lista según `INTERFAZ-MINIMALISTA.md`: una columna,
  "Sal en X min" grande, favoritas H27/Z8/B18 en lista plana, NaN intacto.
- Logo oficial Option 6 **NO integrado** (decisión de Jose: guardado solo en
  `~/workspace/nuzun-brand/`). La versión a publicar seguiría mostrando el
  `Logo.tsx` dibujado en código, no la imagen original.

## ⚠️ Bloqueador verificado: un push normal NO limpia los datos personales

- Copia de trabajo **sí saneada**: `src/utils/tullaveStorage.ts` lleva el
  encabezado "DATOS DE EJEMPLO", titulares "USUARIO DE EJEMPLO" y seriales
  de ejemplo (`1000000000000001`, …). Lo mismo en `src/data/colombiaTransit.ts`.
- Pero el `HEAD` commiteado (`af22845`, lo que hoy está en GitHub) **no
  contiene ni una sola vez** "USUARIO DE EJEMPLO" ni "DATOS DE EJEMPLO"
  (verificado con `git show HEAD:src/utils/tullaveStorage.ts`).
- Conclusión: un `commit` + `push` normal dejaría los datos viejos en el
  historial público del repo. Hay que reescribir el historial o empezar
  de cero. Ser honesto con Jose: quien ya haya clonado el repo público
  conserva una copia vieja; esto evita exposición futura, no borra copias
  ya descargadas.

## Opciones (Jose elige una)

### A. Recomendada — rama huérfana + force-push a `main`
- Un solo commit limpio con todo el trabajo (o dos: limpieza y minimalista).
- Mantiene el repo, su URL, issues y el enlace de despliegue de Vercel
  (la página viva `https://a-tiempo-colombia.vercel.app/` probablemente
  despliega desde este repo; no se verificó, por eso no conviene borrarlo).
- Se pierde el historial viejo (roto y sin compilar, no se pierde nada útil).

Pasos exactos (ejecutar solo con aprobación de Jose):
```bash
cd ~/workspace/nuzun-fix
git checkout --orphan limpio
git add -A
git commit -m "NUZUN: limpieza + interfaz minimalista (datos de ejemplo, sin NaN)"
git push --force origin limpio:main
```
Verificación después del push (en la web de GitHub):
1. `main` tiene 1 solo commit.
2. `src/utils/tullaveStorage.ts` en `main` muestra "DATOS DE EJEMPLO".
3. La página de Vercel sigue desplegando / se redeploya bien.

### B. Borrar el repo y crear uno nuevo limpio
- Lo más limpio, pero rompe el enlace con Vercel (habría que reconectar el
  deploy) y se pierden issues/stars. Solo si Jose prefiere empezar de cero.

### C. `git filter-repo` reescribiendo todo el historial
- Conserva los mensajes de commit, pero es más laborioso y el resultado
  práctico es el mismo que A. No recomendado salvo que Jose quiera conservar
  el historial.

## Después de publicar — siguiente paso con más valor

**Datos reales GTFS-Realtime para H27 / Z8 / B18** (gratis, sin clave):
TransMilenio publica posiciones de buses cada ~20 s
(fuentes: https://bogota.opentransit.tech/ y
https://docs.usecroma.com/es/guides/colombia/transmilenio, según
`~/workspace/nuzun-roadmap-2026-11-19.md` y
`~/workspace/research_notes/nuzun-integraciones-gratuitas-20261120-0338/report.md`).
Eso convierte "Sal en X min (horario estimado)" en tiempo real. Cuando no
haya dato en vivo, seguir mostrando "Horario" y decirlo claro.

**Camino crítico Play Store** (para no dejarlo para el final): cuenta de
desarrollador US$25 una sola vez; cuenta personal nueva exige prueba
cerrada con mínimo 12 testers durante 14 días antes de producción.
Decisión pendiente: cuenta personal vs. organización.

## Archivos de referencia
- `ARREGLOS.md` — lista completa de la limpieza.
- `INTERFAZ-MINIMALISTA.md` — qué cambió en la interfaz minimalista.
- `~/workspace/nuzun-roadmap-2026-11-19.md` — GPS / pagos / Play Store.
- `~/workspace/research_notes/nuzun-integraciones-gratuitas-20261120-0338/report.md`
