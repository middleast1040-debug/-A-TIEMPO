export type DunaLang = 'es' | 'en';
export const LANG_KEY = 'duna_idioma_v1';
export function getLang(): DunaLang {
  try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'es'; } catch { return 'es'; }
}
export function setLang(lang: DunaLang) {
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* solo sesión */ }
  window.dispatchEvent(new CustomEvent('duna-lang', { detail: lang }));
}
/* Etiqueta del dock (Jose, 2026-12-20): solo «Servicios», no
   «Más servicios». La etiqueta larga cargaba el centro y hacía ver
   desigual el hueco entre Mi Tarjeta y Alertas. */
export const TAB_LABELS: Record<DunaLang, Record<string, string>> = {
  es: { planear: 'Rutas', ciudades: 'Ciudades', servicios: 'Servicios', tarjetas: 'Mi Tarjeta', noticias: 'Alertas' },
  en: { planear: 'Routes', ciudades: 'Cities', servicios: 'Services', tarjetas: 'My Card', noticias: 'Alerts' },
};
