// Basket Twin: deterministic, local-first shopping decisions. Money is integer EUR cents.
import {validBarcode, packFromQuantity} from '../prices/price-core-v83.mjs';
export const VERSION=1, KEY='foodscan:basket-twin:v1', MAX_ITEMS=80, MAX_TRIPS=52;
export const DAY=86400000, MARKET='GR';
const str=(v,n=160)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,n):'';
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max?v:null;
const money=v=>int(v,0,10000000);
export const keyOf=c=>validBarcode(String(c||''))?String(c).padStart(14,'0'):'';
export const gradeRank=g=>typeof g==='string'&&/^[A-E]$/.test(g)?'ABCDE'.indexOf(g):null;
export const id=()=>globalThis.crypto.randomUUID();
const isoDay=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?t:null;};
export const today=(now=Date.now())=>new Date(now).toISOString().slice(0,10);
export function cents(text){const s=String(text??'').trim().replace(',','.');if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(s))return null;return money(Math.round(Number(s)*100));}
export const euros=c=>c==null?'—':new Intl.NumberFormat(undefined,{style:'currency',currency:'EUR'}).format(c/100);
export function exactPack(quantity){
 // Accept a single unambiguous declared quantity, not two different sizes or servings.
 if(typeof quantity!=='string'||!/^\s*(?:\d{1,3}\s*[x×*]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|gr|g|ml|cl|lt|l)\s*$/i.test(quantity))return null;
 const p=packFromQuantity(quantity);return p?{unit:p.unit,amount:Math.round(p.amount*1000)}:null;
}
const cleanPack=p=>p&&['kg','l'].includes(p.unit)&&int(p.amount,5,50000)!==null?{unit:p.unit,amount:p.amount}:null;
export const samePack=(a,b)=>!!a&&!!b&&a.unit===b.unit&&a.amount===b.amount;
export function equivalentQty(base,candidate,qty){
 if(!base||!candidate||base.unit!==candidate.unit||!int(qty,1,100))return null;
 const q=base.amount*qty/candidate.amount;return int(q,1,100);
}
export function normalizePrice(row,offer,market=MARKET,now=Date.now()){
 if(market!==MARKET||!keyOf(row?.code)||!offer||offer.tier!=='current'||offer.currency!=='EUR'||offer.sale)return null;
 const date=isoDay(offer.date),age=now-date;
 if(date===null||age<0||age>=8*DAY||!str(offer.retailer,100)||typeof offer.price!=='number'||offer.price<=0)return null;
 const amount=money(Math.round(offer.price*100));
 if(!amount)return null;
 // Require an explicit compatible unit price, so pack mismatch cannot enter a total.
 const pack=cleanPack(row.pack);
 if(!pack||offer.unitBasis!==pack.unit||typeof offer.unitPrice!=='number'||!Number.isFinite(offer.unitPrice)||offer.unitPrice<=0)return null;
 if(Math.abs(offer.unitPrice-amount/100/(pack.amount/1000))>0.011+0.001*offer.unitPrice)return null;
 return {cents:amount,currency:'EUR',market:MARKET,retailer:str(offer.retailer,100),date:offer.date,tier:'current',code:keyOf(row.code),pack};
}
export function priceUsable(row,now=Date.now()){
 const p=row?.price,d=isoDay(p?.date);
 return !!p&&p.market===MARKET&&p.currency==='EUR'&&p.tier==='current'&&p.code===keyOf(row.code)&&!!p.code&&samePack(p.pack,row.pack)&&money(p.cents)>0&&d!==null&&now>=d&&now-d<8*DAY&&!!str(p.retailer);
}
export function gradeUsable(row,now=Date.now()){
 return gradeRank(row?.grade)!==null&&row.gradeMethod==='2023'&&Number.isFinite(row.sourceAt)&&row.sourceAt>0&&row.sourceAt<=now+300000&&now-row.sourceAt<=90*DAY;
}
export function makeRow({code='',name,brand='',quantity='',grade=null,gradeMethod=null,sourceAt=null,qty=1,rowId=id()}){
 const c=keyOf(code)?String(code):'',n=str(name);
 if(!n||int(qty,1,100)===null)throw new Error('Invalid item');
 return {id:rowId,code:c,name:n,brand:str(brand,100),quantity:str(quantity,60),pack:exactPack(quantity),grade:gradeRank(grade)!==null?grade:null,gradeMethod:gradeMethod==='2023'?'2023':null,sourceAt:Number.isFinite(sourceAt)?sourceAt:null,qty,checked:false,paidCents:null,price:null,trial:null};
}
export const initial=()=>({version:VERSION,market:MARKET,goal:'balanced',budgetCents:null,items:[],trips:[],feedback:{},metrics:{},createdAt:Date.now()});
const goalOf=g=>['balanced','budget','nutrition'].includes(g)?g:'balanced';
export const pairKey=(a,b)=>keyOf(a)+'>'+keyOf(b);
const cleanPrice=p=>p&&p.currency==='EUR'&&p.market===MARKET&&p.tier==='current'&&keyOf(p.code)&&money(p.cents)>0&&isoDay(p.date)!==null&&cleanPack(p.pack)&&str(p.retailer)?{cents:p.cents,currency:'EUR',market:MARKET,tier:'current',code:keyOf(p.code),pack:cleanPack(p.pack),date:p.date,retailer:str(p.retailer,100)}:null;
function cleanTrial(t){
 if(!t||!keyOf(t.fromCode)||!keyOf(t.toCode)||t.fromCode===t.toCode||!int(t.fromQty,1,100)||!int(t.toQty,1,100)||!cleanPack(t.fromPack)||!cleanPack(t.toPack)||equivalentQty(t.fromPack,t.toPack,t.fromQty)!==t.toQty)return null;
 return {fromCode:keyOf(t.fromCode),toCode:keyOf(t.toCode),fromName:str(t.fromName),fromQty:t.fromQty,toQty:t.toQty,fromPack:cleanPack(t.fromPack),toPack:cleanPack(t.toPack),reference:cleanPrice(t.reference),fromGrade:gradeRank(t.fromGrade)!==null?t.fromGrade:null,toGrade:gradeRank(t.toGrade)!==null?t.toGrade:null,plannedAt:Number.isFinite(t.plannedAt)?t.plannedAt:0};
}
function cleanRow(r){
 if(!r||!str(r.name)||!int(r.qty,1,100)||!str(r.id,80))return null;
 const v=makeRow({...r,rowId:str(r.id,80)});
 v.checked=r.checked===true;v.paidCents=money(r.paidCents);v.price=cleanPrice(r.price);v.trial=cleanTrial(r.trial);
 if(!v.checked)v.paidCents=null;
 if(v.trial&&(v.trial.toCode!==keyOf(v.code)||v.trial.toQty!==v.qty||!samePack(v.pack,v.trial.toPack)))v.trial=null;
 return v;
}
function cleanRows(rows){if(!Array.isArray(rows))return [];const seen=new Set();return rows.slice(0,MAX_ITEMS).map(cleanRow).filter(r=>r&&!seen.has(r.id)&&seen.add(r.id));}
export function restore(raw){
 if(!raw||raw.version!==VERSION||raw.market!==MARKET)return initial();
 const s=initial();s.goal=goalOf(raw.goal);s.budgetCents=money(raw.budgetCents);s.createdAt=Number.isFinite(raw.createdAt)?raw.createdAt:s.createdAt;
 s.items=cleanRows(raw.items);
 s.trips=(Array.isArray(raw.trips)?raw.trips:[]).slice(0,MAX_TRIPS).filter(t=>t&&str(t.id,80)&&isoDay(t.date)!==null).map(t=>({id:str(t.id,80),date:t.date,retailer:str(t.retailer,100),receiptConfirmed:t.receiptConfirmed===true,items:cleanRows(t.items).filter(r=>r.checked&&r.paidCents!==null)})).filter(t=>t.items.length);
 for(const [k,v] of Object.entries(raw.feedback||{}).slice(0,1000))if(/^\d{14}>\d{14}$/.test(k)&&['accepted','rejected','liked','disliked'].includes(v))s.feedback[k]=v;
 for(const [k,v] of Object.entries(raw.metrics||{}).slice(0,30))if(/^[a-z_]{1,30}$/.test(k)&&int(v,0,1000000)!==null)s.metrics[k]=v;
 return s;
}
export function totals(items,now=Date.now()){
 let observed=0,priced=0,paid=0,paidCount=0,grades=0,improved=0;
 for(const r of items){if(priceUsable(r,now)){observed+=r.price.cents*r.qty;priced++;}if(r.checked&&money(r.paidCents)!==null){paid+=r.paidCents;paidCount++;}if(gradeUsable(r,now))grades++;if(r.trial&&gradeRank(r.trial.fromGrade)!==null&&gradeRank(r.trial.toGrade)!==null&&gradeRank(r.trial.toGrade)<gradeRank(r.trial.fromGrade))improved++;}
 return {items:items.length,observed:priced?observed:null,priced,paid:paidCount?paid:null,paidCount,grades,improved,complete:items.length>0&&priced===items.length};
}
export function propose(base,candidate,{compatible=false,goal='balanced',feedback={},now=Date.now()}={}){
 if(!compatible||!keyOf(base.code)||!keyOf(candidate.code)||keyOf(base.code)===keyOf(candidate.code)||base.checked||base.trial||!gradeUsable(base,now)||!gradeUsable(candidate,now))return null;
 const q=equivalentQty(base.pack,candidate.pack,base.qty),gain=gradeRank(base.grade)-gradeRank(candidate.grade);
 if(q===null||gain<0)return null;
 const prior=feedback[pairKey(base.code,candidate.code)];if(prior==='rejected'||prior==='disliked')return null;
 const before=priceUsable(base,now)?base.price.cents*base.qty:null,after=priceUsable(candidate,now)?candidate.price.cents*q:null;
 const saving=before===null||after===null?null:before-after;
 if(goal==='budget'&&!(saving>0))return null;
 if(goal==='nutrition'&&gain<=0)return null;
 // Balanced: better grade without a known cost increase, or cheaper at the same grade.
 if(goal==='balanced'&&!(gain>0&&(saving===null||saving>=0)||saving>0))return null;
 return {baseId:base.id,candidate:{...candidate,qty:q},gain,saving,before,after,score:gain*10+(saving===null?0:Math.min(50,saving/100))+(prior==='liked'?3:0)};
}
export function rankProposals(proposals,limit=3){
 const ordered=proposals.filter(Boolean).sort((a,b)=>b.score-a.score||(b.saving??-Infinity)-(a.saving??-Infinity)||a.candidate.code.localeCompare(b.candidate.code)),seen=new Set(),codes=new Set(),out=[];
 for(const p of ordered){const k=keyOf(p.candidate.code);if(seen.has(p.baseId)||codes.has(k))continue;seen.add(p.baseId);codes.add(k);out.push(p);if(out.length>=limit)break;}
 return out;
}
export function acceptTrial(base,proposal,now=Date.now()){
 const c=proposal.candidate,q=equivalentQty(base.pack,c.pack,base.qty);
 if(proposal.baseId!==base.id||base.checked||base.trial||q===null||q!==c.qty||!gradeUsable(base,now)||!gradeUsable(c,now)||gradeRank(c.grade)>gradeRank(base.grade)||keyOf(base.code)===keyOf(c.code))throw new Error('Recommendation expired. Re-optimize.');
 const reference=priceUsable(base,now)?{...base.price}:null;
 return {...c,id:base.id,checked:false,paidCents:null,trial:{fromCode:keyOf(base.code),toCode:keyOf(c.code),fromName:base.name,fromQty:base.qty,toQty:q,fromPack:base.pack,toPack:c.pack,reference,fromGrade:base.grade,toGrade:c.grade,plannedAt:now}};
}
export function setQty(row,qty){if(!int(qty,1,100))throw new Error('Quantity must be 1–100');return {...row,qty,checked:false,paidCents:null,trial:qty===row.qty?row.trial:null};}
export function finishTrip(items,{date=today(),retailer='',receiptConfirmed=false,now=Date.now(),tripId=id()}={}){
 if(isoDay(date)===null||date>today(now))throw new Error('Choose a valid purchase date');
 const bought=items.filter(r=>r.checked);
 if(!bought.length||bought.some(r=>money(r.paidCents)===null))throw new Error('Confirm the paid total for every checked item');
 return {id:tripId,date,retailer:str(retailer,100),receiptConfirmed:receiptConfirmed===true,items:bought.map(r=>({...r,trial:r.trial?{...r.trial}:null}))};
}
export function tripOutcome(trip){
 let total=0,reference=0,compared=0,upgrades=0,trialCount=0;
 for(const r of trip.items){if(!r.checked||money(r.paidCents)===null)continue;total+=r.paidCents;const t=r.trial;if(!t||t.toCode!==keyOf(r.code)||t.toQty!==r.qty||!samePack(t.toPack,r.pack))continue;trialCount++;
  const ref=t.reference,day=isoDay(trip.date),rd=isoDay(ref?.date);
  if(trip.receiptConfirmed&&ref&&ref.code===t.fromCode&&samePack(ref.pack,t.fromPack)&&money(ref.cents)>0&&rd!==null&&day!==null&&day>=rd&&day-rd<=7*DAY&&t.plannedAt>0&&t.plannedAt<day+DAY&&day+DAY-t.plannedAt<=8*DAY){reference+=ref.cents*t.fromQty-r.paidCents;compared++;}
  if(gradeRank(t.fromGrade)!==null&&gradeRank(t.toGrade)!==null&&gradeRank(t.toGrade)<gradeRank(t.fromGrade))upgrades++;
 }
 return {total,referenceDifference:compared?reference:null,compared,upgrades,trialCount,receiptConfirmed:trip.receiptConfirmed};
}
export function inflation(trips){
 const groups=new Map();
 for(const trip of trips){if(!trip.receiptConfirmed)continue;const by=new Map();for(const r of trip.items){const k=keyOf(r.code);if(!k||!r.pack||money(r.paidCents)===null)continue;const key=k+'|'+r.pack.unit+'|'+r.pack.amount;let x=by.get(key)||{name:r.name,code:r.code,date:trip.date,qty:0,paid:0};x.qty+=r.qty;x.paid+=r.paidCents;by.set(key,x);}for(const [k,x] of by){const a=groups.get(k)||[];a.push({...x,unit:x.paid/x.qty});groups.set(k,a);}}
 const out=[];for(const rows of groups.values()){rows.sort((a,b)=>b.date.localeCompare(a.date));const a=rows[0],b=rows.find(x=>x.date<a.date);if(!b)continue;const change=Math.round(a.unit-b.unit);if(change)out.push({name:a.name,code:a.code,latestDate:a.date,previousDate:b.date,latest:Math.round(a.unit),previous:Math.round(b.unit),change});}
 return out.sort((a,b)=>Math.abs(b.change)-Math.abs(a.change));
}
export function nextBasket(trips){
 // Copy the most recent shop, not a fictional prediction. Repeated items are highlighted separately.
 const last=trips[0];if(!last)return [];return last.items.map(r=>({...r,id:id(),checked:false,paidCents:null,price:null,trial:null}));
}
export function recurring(trips){
 const map=new Map();for(const trip of trips.slice(0,8)){const seen=new Set();for(const r of trip.items){const k=keyOf(r.code)||r.name.toLowerCase();if(seen.has(k))continue;seen.add(k);map.set(k,{name:r.name,count:(map.get(k)?.count||0)+1});}}return [...map.values()].filter(r=>r.count>=2).sort((a,b)=>b.count-a.count).slice(0,5);
}
export function receiptLines(text){
 // OCR is a suggestion, never a purchase. Reject totals, payment, taxes, and lines without a trailing amount.
 return String(text||'').slice(0,20000).split(/\r?\n/).flatMap((raw,i)=>{
 const line=raw.trim();if(!line||/(?:\btotal\b|\bsubtotal\b|\bvat\b|\bcard\b|\bcash\b|\bchange\b|\bdiscount\b|σ[υύ]νολο|μετρητ|ρ[εέ]στα|φ\.?π\.?α|κ[αά]ρτα|[εέ]κπτωση|απ[οό]δειξη)/i.test(line))return [];
 const m=line.match(/^(.{2,100}?)\s+(\d{1,5}[.,]\d{2})\s*(?:€|EUR)?\s*$/i);if(!m)return [];
 const paid=cents(m[2]);return paid===null?[]:[{id:String(i),label:str(m[1],100),cents:paid}];
 }).slice(0,MAX_ITEMS);
}
export function assignReceipt(row,line){
 if(!line||money(line.cents)===null)throw new Error('Select a receipt line');
 return {...row,checked:true,paidCents:line.cents};
}
export function exportList(state){return JSON.stringify({format:'foodscan-shopping-list',version:1,items:state.items.map(({code,name,quantity,qty})=>({code,name,quantity,qty}))},null,2);}
export function importList(text){
 if(typeof text!=='string'||text.length>100000)throw new Error('List too large');
 const d=JSON.parse(text);if(d?.format!=='foodscan-shopping-list'||d.version!==1||!Array.isArray(d.items)||d.items.length>MAX_ITEMS)throw new Error('Invalid shopping list');
 return d.items.map(r=>makeRow({code:r.code,name:r.name,quantity:r.quantity,qty:r.qty})); // imported grades/prices/receipts are never trusted
}
export function count(state,event){if(!/^[a-z_]{1,30}$/.test(event))return;state.metrics[event]=Math.min(1000000,(state.metrics[event]||0)+1);}
