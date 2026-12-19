export type DunaLang = 'es' | 'en';
export const LANG_KEY = 'duna_idioma_v1';
export function getLang(): DunaLang {
  try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'es'; } catch { return 'es'; }
}
export function setLang(lang: DunaLang) {
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* solo sesión */ }
  window.dispatchEvent(new CustomEvent('duna-lang', { detail: lang }));
}
export const TAB_LABELS: Record<DunaLang, Record<string, string>> = {
  es: { planear: 'Rutas', ciudades: 'Ciudades', servicios: 'Más servicios', tarjetas: 'Mi Tarjeta', noticias: 'Alertas' },
  en: { planear: 'Routes', ciudades: 'Cities', servicios: 'More services', tarjetas: 'My Card', noticias: 'Alerts' },
};
