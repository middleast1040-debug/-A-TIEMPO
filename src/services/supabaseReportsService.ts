/**
 * D' UNA — Supabase (reportes y alertas compartidas, 2026-12-22).
 *
 * Proyecto Free "d-una" (São Paulo). Sin la clave pública configurada
 * la app sigue funcionando local/P2P como hoy: este servicio no se
 * llama y nunca inventa reportes de otros pasajeros.
 *
 * Configuración (en .env local / variables del build, nunca en git):
 *   VITE_SUPABASE_URL=https://tdafcideblawvpkesqmr.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<clave pública anon/publishable del proyecto>
 * La clave anon es pública por diseño; la protección real son las
 * políticas RLS: lectura solo de vigentes e inserción validada.
 * Nunca usar aquí la clave service_role.
 */
import type { ReportType } from './routeReportsService';
import { validateChatAlias, validateChatText } from '../utils/chatFilter';

const SUPABASE_URL =
  (import.meta.env?.VITE_SUPABASE_URL as string | undefined) ||
  'https://tdafcideblawvpkesqmr.supabase.co';
const SUPABASE_ANON_KEY =
  (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

export function supabaseConfigurado(): boolean {
  return SUPABASE_ANON_KEY.length > 20;
}

function headers(): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
  };
}

// Tipos de la app -> tipos permitidos por la tabla reportes.
const TIPO_DB: Record<ReportType, string> = {
  lleno: 'lleno',
  tarde: 'demora',
  no_paso: 'no_ha_pasado',
  ya_viene: 'bus_paso',
  viene_vacio: 'bus_paso',
  trancon: 'demora',
  estacion_cerrada: 'otro',
  desvio: 'desvio',
  accidente: 'otro',
};

export interface ReporteCompartido {
  id: string;
  ciudad: string;
  ruta: string;
  tipo: string;
  texto_corto: string | null;
  paradero: string | null;
  creado_en: string;
  expira_en: string;
}

export interface AlertaCompartida {
  id: string;
  ciudad: string;
  ruta: string | null;
  titulo: string;
  detalle: string | null;
  creada_en: string;
  expira_en: string;
}

/** Envía un reporte anónimo (sin datos personales). Falla en silencio. */
export async function enviarReporteSupabase(
  ruta: string,
  tipo: ReportType,
  ciudad = 'Bogotá',
): Promise<boolean> {
  if (!supabaseConfigurado() || !ruta) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/reportes`, {
      method: 'POST',
      headers: { ...headers(), Prefer: 'return=minimal' },
      body: JSON.stringify({ ciudad, ruta: ruta.slice(0, 20), tipo: TIPO_DB[tipo] }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Reportes vigentes de una ruta (RLS ya filtra los vencidos). */
export async function leerReportesSupabase(
  ruta: string,
  ciudad = 'Bogotá',
): Promise<ReporteCompartido[]> {
  if (!supabaseConfigurado() || !ruta) return [];
  try {
    const q = new URLSearchParams({
      ciudad: `eq.${ciudad}`,
      ruta: `eq.${ruta}`,
      order: 'creado_en.desc',
      limit: '50',
    });
    const res = await fetch(`${SUPABASE_URL}/rest/v1/reportes?${q}`, { headers: headers() });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as ReporteCompartido[]) : [];
  } catch {
    return [];
  }
}

/** Alertas vigentes de una ciudad (solo lectura pública). */
export async function leerAlertasSupabase(ciudad = 'Bogotá'): Promise<AlertaCompartida[]> {
  if (!supabaseConfigurado()) return [];
  try {
    const q = new URLSearchParams({
      ciudad: `eq.${ciudad}`,
      order: 'creada_en.desc',
      limit: '50',
    });
    const res = await fetch(`${SUPABASE_URL}/rest/v1/alertas?${q}`, { headers: headers() });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as AlertaCompartida[]) : [];
  } catch {
    return [];
  }
}

/** Conteos de confirmaciones por reporte (solo ids, sin datos personales). */
export async function leerConfirmacionesSupabase(
  reporteIds: string[],
): Promise<Record<string, number>> {
  const conteos: Record<string, number> = {};
  if (!supabaseConfigurado() || reporteIds.length === 0) return conteos;
  try {
    const q = new URLSearchParams({
      select: 'reporte_id',
      reporte_id: `in.(${reporteIds.join(',')})`,
      limit: '1000',
    });
    const res = await fetch(`${SUPABASE_URL}/rest/v1/confirmaciones?${q}`, { headers: headers() });
    if (!res.ok) return conteos;
    const data: unknown = await res.json();
    if (Array.isArray(data)) {
      for (const fila of data as Array<{ reporte_id?: string }>) {
        if (fila.reporte_id) conteos[fila.reporte_id] = (conteos[fila.reporte_id] ?? 0) + 1;
      }
    }
    return conteos;
  } catch {
    return conteos;
  }
}

/** "Yo también lo vi": una confirmación anónima por reporte. */
export async function confirmarReporteSupabase(reporteId: string): Promise<boolean> {
  if (!supabaseConfigurado() || !reporteId) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/confirmaciones`, {
      method: 'POST',
      headers: { ...headers(), Prefer: 'return=minimal' },
      body: JSON.stringify({ reporte_id: reporteId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface MensajeRuta {
  id: string;
  ciudad: string;
  ruta: string;
  alias: string | null;
  texto: string;
  creado_en: string;
  expira_en: string;
}

/** Mensajes vigentes del chat de una ruta (RLS filtra vencidos). */
export async function leerMensajesRutaSupabase(
  ruta: string,
  ciudad = 'Bogotá',
): Promise<MensajeRuta[]> {
  if (!supabaseConfigurado() || !ruta) return [];
  try {
    const q = new URLSearchParams({
      ciudad: `eq.${ciudad}`,
      ruta: `eq.${ruta}`,
      order: 'creado_en.asc',
      limit: '100',
    });
    const res = await fetch(`${SUPABASE_URL}/rest/v1/mensajes_ruta?${q}`, { headers: headers() });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as MensajeRuta[]) : [];
  } catch {
    return [];
  }
}

/**
 * Envía un mensaje corto al chat de la ruta. Alias opcional, sin cuenta.
 * Pasa el MISMO filtro que la red de pasajeros antes de enviar:
 * sin groserías, sin teléfonos/correos/datos personales y sin enlaces,
 * ni en el texto ni en el alias. Si no pasa, no sale del teléfono.
 */
export async function enviarMensajeRutaSupabase(
  ruta: string,
  texto: string,
  alias?: string,
  ciudad = 'Bogotá',
): Promise<boolean> {
  const valid = validateChatText(texto);
  const validAlias = validateChatAlias(alias ?? '');
  if (!supabaseConfigurado() || !ruta || !valid.ok || !validAlias.ok) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/mensajes_ruta`, {
      method: 'POST',
      headers: { ...headers(), Prefer: 'return=minimal' },
      body: JSON.stringify({
        ciudad,
        ruta: ruta.slice(0, 20),
        alias: validAlias.text ? validAlias.text : null,
        texto: valid.text,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type TipoSugerencia = 'sugerencia' | 'fallo';

/** Buzón anónimo: solo inserción pública, sin lectura pública (RLS). */
export async function enviarSugerenciaSupabase(
  tipo: TipoSugerencia,
  texto: string,
  ciudad?: string,
): Promise<boolean> {
  const limpio = texto.trim().slice(0, 1000);
  if (!supabaseConfigurado() || limpio.length < 3) return false;
  if (/(https?:\/\/|www\.)/i.test(limpio) || /[0-9]{7,}/.test(limpio)) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/sugerencias`, {
      method: 'POST',
      headers: { ...headers(), Prefer: 'return=minimal' },
      body: JSON.stringify({
        tipo,
        texto: limpio,
        ciudad: ciudad?.trim() ? ciudad.trim().slice(0, 40) : null,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
