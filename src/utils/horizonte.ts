/** Horizonte de tu ciudad (Jose, 2026-12-20): 20 lugares de Bogotá
 * en el estilo del cerro, personalizables en Ajustes. Automático rota
 * cada día; fijo deja el elegido; ninguno = pantalla limpia. Cada
 * ciudad tendrá su colección. Solo en el teléfono. */
export type HorizonteMode='automatico'|'fijo'|'ninguno';
export interface HorizonteChoice{mode:HorizonteMode;id:string}
export const HORIZONTE_KEY='duna_horizonte_v1';
export const HORIZONTES_BOGOTA=[
 {id:'plaza-bolivar',name:'Plaza de Bolívar',group:'Centro histórico'},
 {id:'capitolio',name:'Capitolio',group:'Centro histórico'},
 {id:'casa-narino',name:'Casa de Nariño',group:'Centro histórico'},
 {id:'candelaria',name:'La Candelaria',group:'Centro histórico'},
 {id:'chorro',name:'Chorro de Quevedo',group:'Centro histórico'},
 {id:'museo-oro',name:'Museo del Oro',group:'Centro histórico'},
 {id:'museo-nacional',name:'Museo Nacional',group:'Centro histórico'},
 {id:'teatro-colon',name:'Teatro Colón',group:'Centro histórico'},
 {id:'santamaria',name:'Plaza Santamaría',group:'Centro histórico'},
 {id:'observatorio',name:'Observatorio',group:'Centro histórico'},
 {id:'monserrate',name:'Monserrate',group:'Iconos de Bogotá'},
 {id:'guadalupe',name:'Guadalupe',group:'Iconos de Bogotá'},
 {id:'colpatria',name:'Torre Colpatria',group:'Iconos de Bogotá'},
 {id:'bacata',name:'BD Bacatá',group:'Iconos de Bogotá'},
 {id:'planetario',name:'Planetario',group:'Iconos de Bogotá'},
 {id:'maloka',name:'Maloka',group:'Iconos de Bogotá'},
 {id:'virgilio',name:'Virgilio Barco',group:'Iconos de Bogotá'},
 {id:'jardin',name:'Jardín Botánico',group:'Iconos de Bogotá'},
 {id:'campin',name:'El Campín',group:'Iconos de Bogotá'},
 {id:'cable',name:'TransMiCable',group:'Iconos de Bogotá'},
] as const;
export function loadHorizonte():HorizonteChoice{
 try{const r=localStorage.getItem(HORIZONTE_KEY);if(r){const p=JSON.parse(r);
  if(['automatico','fijo','ninguno'].includes(p.mode)&&HORIZONTES_BOGOTA.some(h=>h.id===p.id))return p;}}catch{}
 return{mode:'automatico',id:'monserrate'};
}
export function saveHorizonte(c:HorizonteChoice){try{localStorage.setItem(HORIZONTE_KEY,JSON.stringify(c));}catch{}}
export function horizonteDeHoy(c:HorizonteChoice):string|null{
 if(c.mode==='ninguno')return null;
 if(c.mode==='fijo')return c.id;
 const now=new Date();const start=new Date(now.getFullYear(),0,0);
 const day=Math.floor((now.getTime()-start.getTime())/86400000);
 return HORIZONTES_BOGOTA[day%HORIZONTES_BOGOTA.length].id;
}
