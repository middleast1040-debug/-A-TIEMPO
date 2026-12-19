/** Búsqueda tolerante D' UNA: abreviaturas bogotanas y errores de dedo. */
const ABBR: Record<string,string[]> = {
  cl:['calle'], calle:['cl'], cra:['carrera'], kr:['carrera'], carrera:['cra'],
  av:['avenida'], ave:['avenida'], avenida:['av'], dg:['diagonal'], diagonal:['dg'],
  tv:['transversal'], transversal:['tv'], sta:['santa'], sto:['santo'],
  nte:['norte'], ptal:['portal'], est:['estacion'], univ:['universidad'],
  u:['universidad'], craa:['carrera'], cll:['calle'], diag:['diagonal'],
};
export function normalizeSearchText(t:string):string{
  return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9]+/g,' ').trim();
}
function tokens(t:string):string[]{return normalizeSearchText(t).split(' ').filter(Boolean);}
function expand(tok:string):string[]{return [tok,...(ABBR[tok]??[])];}
function lev(a:string,b:string):number{
  if(Math.abs(a.length-b.length)>2)return 99;
  const dp=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){let prev=dp[0];dp[0]=i;
    for(let j=1;j<=b.length;j++){const tmp=dp[j];
      dp[j]=Math.min(dp[j]+1,dp[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=tmp;}}
  return dp[b.length];
}
/** 0 = no coincide; mayor = mejor. Todos los términos deben coincidir. */
export function tolerantScore(query:string,target:string):number{
  const q=tokens(query); if(!q.length)return 0;
  const norm=normalizeSearchText(target); const tt=tokens(target);
  let score=0;
  for(const qt of q){
    let best=0;
    for(const variant of expand(qt)){
      if(norm.startsWith(variant))best=Math.max(best,50);
      else if(tt.some(t=>t.startsWith(variant)))best=Math.max(best,40);
      else if(norm.includes(variant))best=Math.max(best,30);
      else if(variant.length>=4&&tt.some(t=>lev(variant,t)<=(variant.length>=7?2:1)))best=Math.max(best,15);
    }
    if(!best)return 0;
    score+=best;
  }
  return score;
}
