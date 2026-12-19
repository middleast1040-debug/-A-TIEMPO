import { readFileSync } from 'node:fs';
// @ts-ignore stub fetch local
globalThis.fetch = async (url: string) => ({
  ok: true,
  json: async () => JSON.parse(readFileSync('public' + url, 'utf8')),
});
const { planTrips } = await import('../src/services/multimodalService.ts');

const cases: [string, any, any, string][] = [
  ['Calle 100 -> Portal Tunal (H27 directo)',
    { label: 'Calle 100', lat: 4.6875, lon: -74.0615 }, { label: 'Portal Tunal', lat: 4.5683, lon: -74.1393 }, '2026-12-21T07:00:00'],
  ['Portal Norte -> Portal Tunal',
    { label: 'Portal Norte', lat: 4.7557, lon: -74.0457 }, { label: 'Portal Tunal', lat: 4.5683, lon: -74.1393 }, '2026-12-21T07:00:00'],
  ['Portal 20 de Julio -> Terminal Norte (B18)',
    { label: 'Portal 20 de Julio', lat: 4.5650, lon: -74.0976 }, { label: 'Terminal Norte', lat: 4.7689, lon: -74.0434 }, '2026-12-21T07:00:00'],
  ['Aeropuerto -> Centro (Universidades)',
    { label: 'Aeropuerto Eldorado', lat: 4.698, lon: -74.141 }, { label: 'Universidades', lat: 4.605, lon: -74.067 }, '2026-12-21T07:00:00'],
  ['Portal Tunal -> Mirador del Paraiso (cable)',
    { label: 'Portal Tunal', lat: 4.5683, lon: -74.1393 }, { label: 'Mirador del Paraíso', lat: 4.550, lon: -74.159 }, '2026-12-21T07:00:00'],
  ['Suba (Portal Suba) -> Portal Usme (largo, transbordo)',
    { label: 'Portal Suba', lat: 4.754, lon: -74.096 }, { label: 'Portal Usme', lat: 4.515, lon: -74.122 }, '2026-12-21T07:00:00'],
  ['Domingo 23:30 Calle 100 -> Portal Tunal (sin servicio H27)',
    { label: 'Calle 100', lat: 4.6875, lon: -74.0615 }, { label: 'Portal Tunal', lat: 4.5683, lon: -74.1393 }, '2026-12-20T23:30:00'],
  ['Festivo Navidad vie 25-dic 07:00 Calle 100 -> Portal Tunal (servicio domingo, sin H27)',
    { label: 'Calle 100', lat: 4.6875, lon: -74.0615 }, { label: 'Portal Tunal', lat: 4.5683, lon: -74.1393 }, '2026-12-25T07:00:00'],
  ['Sabado Marsella -> CAN (C19 por Av. 68)',
    { label: 'Marsella', lat: 4.632, lon: -74.122 }, { label: 'CAN', lat: 4.647, lon: -74.097 }, '2026-12-19T07:00:00'],
];
for (const [name, o, d, when] of cases) {
  const t0 = Date.now();
  const r = await planTrips(o, d, 'bogota', { departAt: new Date(when) });
  console.log(`\n== ${name} · fuente=${r.source} · ${Date.now()-t0}ms`);
  for (const opt of r.ranked.all) {
    console.log(` [${opt.label}] ${opt.totalMinutes} min · ${opt.transfers} transb · camina ${opt.walkMinutes} · espera ${opt.waitMinutes} · llega ${opt.arrivalClock ?? '-'} · ` +
      opt.legs.filter(l=>l.kind==='transit').map(l=>l.routeCode).join(' -> '));
    for (const leg of opt.legs) console.log('    -', leg.label, '|', leg.detail ?? '');
  }
}
