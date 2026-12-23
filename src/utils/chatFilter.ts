/**
 * D' UNA — Filtro del chat de ruta (red de pasajeros e internet).
 *
 * Un solo filtro para los dos caminos del chat: el mensaje se valida
 * ANTES de enviarse, viaje teléfono a teléfono o por internet
 * (Supabase). También se aplica al alias y, al mostrar, a los
 * mensajes recibidos por internet.
 *
 * Reglas: sin enlaces, sin teléfonos ni correos ni datos personales,
 * sin groserías conocidas (incluidas evasiones comunes: p.u.t.a,
 * p u t a, put4, puuuta) y sin spam de repetición. Los mensajes
 * normales de ruta («viene lleno el C145», «hay trancón en la 100»,
 * «vagón 3, 13 min») pasan sin problema.
 */

export const CHAT_MAX_CHARS = 140;

export type ChatValidation =
  | { ok: true; text: string }
  | {
      ok: false;
      reason: 'vacio' | 'largo' | 'enlace' | 'telefono' | 'dato_personal' | 'groseria' | 'spam';
    };

// Palabras bloqueadas en forma normalizada (minúsculas, sin tildes).
// Se comparan como palabra completa y con sufijos comunes (plural,
// femenino/masculino), nunca como subcadena: «computador» no se bloquea.
const CHAT_BLOCKED_WORDS = [
  'mierda', 'puta', 'puto', 'hijueputa', 'hijodeputa', 'jueputa',
  'malparido', 'malparida', 'gonorrea', 'marica', 'maricon', 'mk',
  'pendejo', 'pendeja', 'idiota', 'imbecil', 'estupido', 'estupida',
  'cabron', 'verga', 'culo', 'culero', 'joder', 'huevon',
  'guevon', 'hp', 'fuck', 'shit', 'bitch',
];

function normalizeForFilter(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** Variantes de una palabra para cazar evasiones sin bloquear de más. */
function wordVariants(word: string): string[] {
  const variants = new Set<string>();
  variants.add(word);
  // Leetspeak común: put4, m13rda, g0n0rrea, m@rica.
  variants.add(
    word
      .replace(/0/g, 'o')
      .replace(/1/g, 'i')
      .replace(/3/g, 'e')
      .replace(/4/g, 'a')
      .replace(/5/g, 's')
      .replace(/7/g, 't')
      .replace(/@/g, 'a')
      .replace(/\$/g, 's'),
  );
  // Letras repetidas: puuuta -> puta, mierdaaa -> mierda.
  for (const v of [...variants]) {
    variants.add(v.replace(/(.)\1+/g, '$1'));
    // Plural / género: putas -> puta, malparidos -> malparido.
    variants.add(v.replace(/os$/, 'o').replace(/as$/, 'a').replace(/es$/, 'e').replace(/s$/, ''));
    variants.add(v.replace(/a$/, 'o'));
    variants.add(v.replace(/o$/, 'a'));
  }
  return [...variants];
}

function hasBlockedWord(text: string): boolean {
  const normalized = normalizeForFilter(text).replace(/[^a-z0-9@$ ]/g, ' ');
  const tokens = normalized.split(' ').filter(Boolean);
  const candidates = new Set<string>();
  for (const token of tokens) {
    for (const v of wordVariants(token)) candidates.add(v);
  }
  // Evasión con letras separadas: «p u t a», «m i e r d a».
  const singleLetters = tokens.filter((t) => t.length === 1).join('');
  if (singleLetters.length >= 2) {
    for (const v of wordVariants(singleLetters)) candidates.add(v);
  }
  return CHAT_BLOCKED_WORDS.some((w) => candidates.has(w));
}

/**
 * Valida un mensaje del chat de ruta. `maxChars` permite reutilizar
 * las mismas reglas con otro límite (p. ej. al mostrar mensajes que
 * llegaron por internet con el límite anterior de 280).
 */
export function validateChatText(raw: string, maxChars: number = CHAT_MAX_CHARS): ChatValidation {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (!text) return { ok: false, reason: 'vacio' };
  if (text.length > maxChars) return { ok: false, reason: 'largo' };
  // Correos y datos personales escritos como correo.
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text)) {
    return { ok: false, reason: 'dato_personal' };
  }
  // Enlaces y dominios sueltos (ejemplo.com, www.algo.co, https://…).
  if (
    /(https?:\/\/|www\.)/i.test(text) ||
    /\b[a-z0-9-]+\.(com|co|net|org|io|me|app|link|xyz|info|biz|gov|edu)(\.[a-z]{2})?\b/i.test(text)
  ) {
    return { ok: false, reason: 'enlace' };
  }
  // Teléfonos y documentos: 7+ dígitos seguidos, también separados
  // por espacios, puntos, guiones o paréntesis (301 234 5678).
  const digits = text.replace(/[\s().+-]/g, '');
  if (/\d{7,}/.test(digits)) return { ok: false, reason: 'telefono' };
  if (hasBlockedWord(text)) return { ok: false, reason: 'groseria' };
  const words = new Set(normalizeForFilter(text).split(' ').filter(Boolean));
  if (/(.)\1{7,}/.test(text) || (words.size === 1 && text.length > 30)) {
    return { ok: false, reason: 'spam' };
  }
  return { ok: true, text };
}

/**
 * Valida el alias opcional del chat con las mismas reglas (máx. 24).
 * Alias vacío es válido: se muestra como «Pasajero».
 */
export function validateChatAlias(raw: string): ChatValidation {
  if (!raw.trim()) return { ok: true, text: '' };
  return validateChatText(raw, 24);
}
