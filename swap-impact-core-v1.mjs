/* Equal-quantity scenario, not a recommendation, intake log, or medical assessment. */
export const METRICS = Object.freeze([
  ['kcal','Energy','Ενέργεια','kcal'],['sugars','Sugars','Σάκχαρα','g'],
  ['saturatedFat','Saturated fat','Κορεσμένα λιπαρά','g'],['salt','Salt','Αλάτι','g'],
  ['protein','Protein','Πρωτεΐνη','g'],['fiber','Fibre','Φυτικές ίνες','g'],
  ['fat','Fat','Λιπαρά','g'],['carbohydrates','Carbohydrates','Υδατάνθρακες','g']
]);
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const bounds=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const code=p=>String(p?.barcode||'').padStart(14,'0');
export const basisOK=p=>['g','ml'].includes(p?.basis)&&Boolean(p.basisSource)&&p.basisSource!=='assumed'&&!p.partial;
export const reportedOK=p=>basisOK(p)&&!p.nutritionEstimated&&!p.nutritionInvalid&&Boolean(p.nutrition);
const quantile=(a,q)=>{const i=(a.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);return a[lo]+(a[hi]-a[lo])*(i-lo);};
export function nutritionEvidence(p,peers=[],eligible=()=>false){
 const out={};
 const candidates=[];
 const seen=new Set([code(p)]), variants=new Set();
 if(basisOK(p))for(const q of peers){
  if(!reportedOK(q)||q.basis!==p.basis||seen.has(code(q))||!q.barcode||!eligible(p,q))continue;
  const variant=(String(q.brand||'')+'|'+String(q.name||'')).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  if(variants.has(variant))continue;
  variants.add(variant);seen.add(code(q));candidates.push(q);
 }
 for(const [key] of METRICS){
  const v=p?.nutrition?.[key];
  if(reportedOK(p)&&finite(v)){out[key]={value:v,lo:v,hi:v,kind:p.provenance==='local'?'label':p.labelPhoto?'mixed':p.impactBasisConfirmed?'confirmed':'reported',peers:[]};continue;}
  const sources=candidates.filter(q=>finite(q.nutrition[key])).slice(0,12);
  if(sources.length<3){out[key]=null;continue;}
  const values=sources.map(q=>q.nutrition[key]).sort((a,b)=>a-b);
  out[key]={value:quantile(values,.5),lo:quantile(values,.1),hi:quantile(values,.9),kind:'estimated',peers:sources.map(q=>({code:String(q.barcode),name:String(q.name||q.barcode),value:q.nutrition[key],date:q.sourceModified||q.catalogueSnapshot?.exportedAt||null}))};
 }
 return out;
}
export function scenario(a,b,amount,frequency,horizon='serving'){
 if(!bounds(amount,1,1000)||!bounds(frequency,1,21)||!['serving','week','month'].includes(horizon))return [];
 const factor=amount/100*(horizon==='serving'?1:horizon==='week'?frequency:frequency*30/7);
 return METRICS.map(([key])=>{
  const x=a?.[key],y=b?.[key];
  if(!x||!y||![x.value,y.value,x.lo,x.hi,y.lo,y.hi].every(finite))return {key,a:x||null,b:y||null,delta:null,factor};
  return {key,a:x,b:y,delta:(y.value-x.value)*factor,lo:(y.lo-x.hi)*factor,hi:(y.hi-x.lo)*factor,estimated:x.kind==='estimated'||y.kind==='estimated',factor};
 });
}

/** A user must explicitly match the source figures to the package's per-100 column.
 * This only changes the scenario copy, never the saved source record or the grade. */
export function confirmImpactBasis(p,unit){
 if(!p||basisOK(p)||!['g','ml'].includes(unit)||p.partial||p.nutritionInvalid||p.nutritionEstimated||!METRICS.some(([key])=>finite(p.nutrition?.[key])))return null;
 return {...p,basis:unit,basisSource:'user-confirmed',impactBasisConfirmed:true};
}
/** Direction is conditional on common nutrition goals, not an overall health verdict.
 * Energy, total fat and carbs do not have a universal preferred direction. */
export function impactTone(row){
 if(row?.delta==null)return 'missing';
 if(!Number.isFinite(row.delta)||!Number.isFinite(row.lo)||!Number.isFinite(row.hi))return 'missing';
 if(row.delta===0&&row.lo===0&&row.hi===0)return 'same';
 if(row.estimated&&row.lo<=0&&row.hi>=0)return 'uncertain';
 const less=['sugars','saturatedFat','salt'].includes(row.key);
 const more=['protein','fiber'].includes(row.key);
 if(!less&&!more)return 'neutral';
 return (less&&row.delta<0||more&&row.delta>0)?'advantage':'tradeoff';
}
export function impactPeriods(a,b,amount,frequency){
 const serving=scenario(a,b,amount,frequency,'serving');
 const week=scenario(a,b,amount,frequency,'week');
 const month=scenario(a,b,amount,frequency,'month');
 return week.map((row,i)=>({key:row.key,tone:impactTone(row),serving:serving[i],week:row,month:month[i]}));
}
