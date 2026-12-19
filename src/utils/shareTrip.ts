import { formatTimeAmPm } from './transitCalculator';
/** Compartir viaje con enlace temporal (2 h, sin servidor ni cuenta).
 * El enlace lleva ruta/destino/llegada estimada y vencimiento; al abrirlo
 * D' UNA lo muestra y si venció lo dice. No es ubicación en vivo. */
export interface SharedTrip { routeCode:string; destinationStop:string; arrivalMs:number; expMs:number; cityName?:string }
export function buildTemporaryTripLink(trip: Omit<SharedTrip,'expMs'>, origin?: string): string {
  const payload: SharedTrip = { ...trip, expMs: Date.now() + 2*60*60*1000 };
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const base = origin ?? (typeof window!=='undefined' ? window.location.origin+window.location.pathname : '');
  return `${base}?viaje=${encoded}`;
}
export function parseSharedTrip(search: string): SharedTrip | null {
  try {
    const raw = new URLSearchParams(search).get('viaje'); if(!raw) return null;
    const json = decodeURIComponent(escape(atob(raw.replace(/-/g,'+').replace(/_/g,'/'))));
    const p = JSON.parse(json) as SharedTrip;
    if(!p.routeCode||!p.destinationStop||!Number.isFinite(p.arrivalMs)||!Number.isFinite(p.expMs)) return null;
    return p;
  } catch { return null; }
}
export function shareTripViaWhatsApp({routeCode,destinationStop,estimatedArrivalDate,cityName}:{
  routeCode:string; destinationStop:string; estimatedArrivalDate:Date|number; cityName?:string;
}): void {
  const arrivalDate = typeof estimatedArrivalDate==='number'?new Date(estimatedArrivalDate):estimatedArrivalDate;
  const link = buildTemporaryTripLink({routeCode,destinationStop,arrivalMs:arrivalDate.getTime(),cityName});
  const message = `Hola! Voy en la ruta ${routeCode} hacia ${destinationStop}${cityName?` en ${cityName}`:''}. Calculo llegar aprox. a las ${formatTimeAmPm(arrivalDate)}. Enlace temporal (vence en 2 horas): ${link} · D' UNA`;
  const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  if(typeof window!=='undefined'){
    if(navigator.share && /mobile|android|iphone/i.test(navigator.userAgent)){
      navigator.share({title:"Mi viaje · D' UNA",text:message,url:link}).catch(()=>window.open(waUrl,'_blank','noopener,noreferrer'));
    } else window.open(waUrl,'_blank','noopener,noreferrer');
  }
}
/** SOS: comparte ubicación GPS real con enlace de mapa (solo al tocar). */
export async function shareSosLocation(): Promise<boolean> {
  if(typeof navigator==='undefined'||!navigator.geolocation) return false;
  const pos = await new Promise<GeolocationPosition|null>((res)=>navigator.geolocation.getCurrentPosition(res,()=>res(null),{timeout:10000}));
  if(!pos) return false;
  const {latitude,longitude}=pos.coords;
  const maps=`https://www.google.com/maps?q=${latitude},${longitude}`;
  const message=`SOS · Necesito ayuda. Mi ubicación: ${maps} · D' UNA`;
  const waUrl=`https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
  if(navigator.share){ try{ await navigator.share({title:'SOS · D\' UNA',text:message,url:maps}); return true; }catch{ /* sigue */ } }
  window.open(waUrl,'_blank','noopener,noreferrer'); return true;
}
