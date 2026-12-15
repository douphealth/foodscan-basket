/* Lazy product swap simulator. Uses existing sources; never changes grades or allergy decisions. */
import {METRICS,basisOK,reportedOK,nutritionEvidence,scenario} from './swap-impact-core-v1.mjs';
import {parseProduct,dataQuality,validBarcode,ns23Kinds} from './assets/domain-v111.mjs';
import {compatibleFoods,discoveryFamily,sourceEvidenceIssues} from './assets/comparison-guards-v111.mjs';
import {d as legacyFamily} from './assets/chunk-AHTU2MHF-v111.js';
import {h as normalizeProfile,o as checkProfile} from './assets/chunk-TTXUOT36-v111.js';
import {detectMarket} from './prices/market-v83.mjs';
import {marketCatalogue,snapshotUsable} from './assets/market-catalogue-v111.mjs';
const E={
 eyebrow:'FOODSCAN / SWAP LAB',title:'What if I switch?',subtitle:'Explore the same amount of two foods. Your scenario stays on this device.',
 loading:'Checking product records…',error:'Could not load both products. Try again.',retry:'Try again',close:'Close',blocked:'These products cannot be reliably compared: different food type, unconfirmed units, or a record that needs checking.',restricted:'The recorded ingredients do not confirm your selected dietary or allergen rules. Check the package; this comparison is withheld.',
 amount:'Amount per occasion',freq:'Occasions per week',serving:'One occasion',week:'7 days',month:'30 days',
 current:'Current product',alternative:'Alternative',recorded:'Source-reported',label:'Your label',estimated:'Estimated',missing:'Not available',difference:'Change (alternative − current)',
 note:'Reported means recorded in the source, not laboratory verified. Estimates use the median of at least three similar products; ranges show their middle 80%, not a guaranteed bound. Missing data is never treated as zero.',
 projection:'A hypothetical change at equal quantities; not your actual intake or a health outcome. Total sugars include naturally occurring sugars. A month here means 30 days.',
 allergy:'Always check the package and allergens. Estimates never establish allergen or dietary suitability.',
 source:'Source record',updated:'Updated',unknown:'date unavailable',peers:'Evidence behind estimates',peerNote:'Comparable source products; no values invented.',range:'Peer range',unavailable:'No comparable evidence',open:'What if I switch?'
};
const G={
 eyebrow:'FOODSCAN / SWAP LAB',title:'Αν αλλάξω προϊόν;',subtitle:'Δες δύο τρόφιμα στην ίδια ποσότητα. Το σενάριο μένει στη συσκευή σου.',
 loading:'Έλεγχος εγγραφών προϊόντων…',error:'Δεν φορτώθηκαν και τα δύο προϊόντα. Δοκίμασε ξανά.',retry:'Δοκίμασε ξανά',close:'Κλείσιμο',blocked:'Δεν είναι αξιόπιστη η σύγκριση: διαφορετικό είδος, μη επιβεβαιωμένες μονάδες ή εγγραφή που χρειάζεται έλεγχο.',restricted:'Τα καταγεγραμμένα συστατικά δεν επιβεβαιώνουν τους διατροφικούς κανόνες ή τους περιορισμούς αλλεργιογόνων σου. Έλεγξε τη συσκευασία· η σύγκριση δεν εμφανίζεται.',
 amount:'Ποσότητα ανά φορά',freq:'Φορές ανά εβδομάδα',serving:'Μία φορά',week:'7 ημέρες',month:'30 ημέρες',
 current:'Τρέχον προϊόν',alternative:'Εναλλακτικό',recorded:'Καταγεγραμμένη',label:'Δική σου ετικέτα',estimated:'Εκτιμώμενη',missing:'Μη διαθέσιμη',difference:'Μεταβολή (εναλλακτικό − τρέχον)',
 note:'Καταγεγραμμένη σημαίνει τιμή της πηγής, όχι εργαστηριακά επαληθευμένη. Οι εκτιμήσεις είναι διάμεσοι τουλάχιστον τριών παρόμοιων προϊόντων· το εύρος δείχνει το μεσαίο 80%, όχι εγγυημένα όρια. Τα ελλιπή στοιχεία δεν υπολογίζονται ως μηδέν.',
 projection:'Υποθετική μεταβολή σε ίσες ποσότητες, όχι πραγματική πρόσληψη ή αποτέλεσμα υγείας. Τα συνολικά σάκχαρα περιλαμβάνουν τα φυσικά. Ο μήνας υπολογίζεται ως 30 ημέρες.',
 allergy:'Έλεγξε τη συσκευασία και τα αλλεργιογόνα. Οι εκτιμήσεις δεν επιβεβαιώνουν αλλεργιογόνα ή διατροφική καταλληλότητα.',
 source:'Εγγραφή πηγής',updated:'Ενημέρωση',unknown:'άγνωστη ημερομηνία',peers:'Στοιχεία πίσω από τις εκτιμήσεις',peerNote:'Συγκρίσιμα προϊόντα από την πηγή, χωρίς επινοημένες τιμές.',range:'Εύρος παρόμοιων',unavailable:'Δεν υπάρχουν συγκρίσιμα στοιχεία',open:'Αν αλλάξω προϊόν;'
};
const el=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x;};
const add=(p,...xs)=>{p.append(...xs);return p;};
const gtin=c=>String(c||'').padStart(14,'0');
const good=p=>p&&basisOK(p)&&!p.nameMissing&&dataQuality(p).state!=='blocked'&&!sourceEvidenceIssues(p).length&&!(p.catalogueSnapshot&&!snapshotUsable(p))&&!ns23Kinds(p).exempt;
const same=(a,b)=>compatibleFoods(a,b,legacyFamily)&&compatibleFoods(b,a,legacyFamily);
const fresh=p=>p&&(p.labelPhoto||p.provenance==='local'||(Number.isFinite(p.fetchedAt)&&Date.now()-p.fetchedAt<86400000&&p.fetchedAt<=Date.now()+300000));
function profileOK(p){
 let profile;try{profile=normalizeProfile(JSON.parse(localStorage.getItem('fs13:profile')||'{}'));}catch{return false;}
 return !(profile.avoids.length||profile.diet!=='none')||Boolean(p.ingredients?.trim()&&['clear','none'].includes(checkProfile(p,profile).status));
}
const pending=new Map();
async function getProduct(c,local){
 const saved=local(c);if(fresh(saved))return saved;
 if(!validBarcode(c))return null;
 const key=gtin(c);
 if(!pending.has(key)){
  const work=(async()=>{try{
   const response=await fetch('/api/product/'+encodeURIComponent(c),{headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)});
   if(response.ok){const body=await response.json(),p=parseProduct(body,c);if(p){if(body.catalogueSnapshot)p.catalogueSnapshot=body.catalogueSnapshot;return p;}}
  }catch{}
  return null;})().finally(()=>pending.delete(key));pending.set(key,work);
 }
 return await pending.get(key)||saved||null;
}
const needs=p=>!reportedOK(p)||METRICS.some(([k])=>typeof p.nutrition?.[k]!=='number');
async function peerPool(a,b,localPeers){
 const rows=localPeers().slice(0,120);
 if(!(needs(a)||needs(b))||detectMarket().code!=='GR')return rows;
 const families=[...new Set([a,b].map(p=>discoveryFamily(p,legacyFamily)).filter(Boolean))];
 for(const family of families){try{const r=await marketCatalogue.query({family},{country:'greece',signal:AbortSignal.timeout(9000)});rows.push(...r.products);}catch{}}
 return rows;
}
function evidence(p,pool){
 const eligible=(a,b)=>good(b)&&dataQuality(b).state==='usable'&&!b.labelPhoto&&b.provenance==='off'&&same(a,b)&&Boolean((a.categories||[]).some(c=>(b.categories||[]).includes(c)));
 const score=q=>(p.categories||[]).filter(c=>(q.categories||[]).includes(c)).length;
 return nutritionEvidence(p,[...pool].sort((a,b)=>score(b)-score(a)||String(a.barcode).localeCompare(String(b.barcode))),eligible);
}
export async function mountImpact(panel,{baseCode,swapCode,local,localPeers,language='en'}){
 const t=language==='el'?G:E,locale=language==='el'?'el-GR':'en-GB';
 const fmt=n=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n);
 const signed=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
 const date=v=>Number.isFinite(v)&&v>0?new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(new Date(v)):t.unknown;
 panel.replaceChildren();panel.setAttribute('aria-label',t.title);
 const head=add(el('header','fsi-head'),el('span','fsi-eyebrow',t.eyebrow),el('h3','fsi-title',t.title),el('p','fsi-sub',t.subtitle));
 panel.append(head);const status=el('p','fsi-status',t.loading);status.setAttribute('role','status');panel.append(status);
 try{
  const [a,b]=await Promise.all([getProduct(baseCode,local),getProduct(swapCode,local)]);
  if(!panel.isConnected)return;
  if(!a||!b)throw new Error('missing');
  if(!good(a)||!good(b)||a.basis!==b.basis||gtin(a.barcode)===gtin(b.barcode)||!same(a,b)){status.textContent=t.blocked;return;}
  if(!profileOK(b)){status.textContent=t.restricted;return;}
  const pool=await peerPool(a,b,localPeers);if(!panel.isConnected)return;
  // A profile edit during loading cannot bypass the existing hard restrictions.
  if(!profileOK(b)){status.textContent=t.restricted;return;}
  const left=evidence(a,pool),right=evidence(b,pool);status.remove();
  const product=(p,label)=>{
   const box=add(el('div','fsi-product'),el('small','fsi-kicker',label),el('strong','fsi-name',p.name||p.barcode));
   const source=el('a','fsi-source',t.source);source.href='https://world.openfoodfacts.org/product/'+encodeURIComponent(p.barcode);source.target='_blank';source.rel='noopener noreferrer';
   if(p.provenance==='local'||p.labelPhoto)box.append(el('small','fsi-source',t.label));else box.append(source);
   box.append(el('small','fsi-source',t.updated+': '+date(p.sourceModified||p.catalogueSnapshot?.exportedAt)));
   return box;
  };
  panel.append(add(el('div','fsi-products'),product(a,t.current),product(b,t.alternative)));
  let amount=a.servingUnit===a.basis&&Number.isFinite(a.servingAmount)&&a.servingAmount>=1&&a.servingAmount<=1000?Math.round(a.servingAmount):100,frequency=7,horizon='serving';
  const controls=el('div','fsi-controls');
  function slider(label,min,max,initial,unit,change){
   const wrap=el('label','fsi-control'),top=el('span','fsi-control-top'),value=el('output','fsi-value',fmt(initial)+(unit?' '+unit:''));
   add(top,el('span','',label),value);
   const input=el('input','fsi-range');input.type='range';input.min=min;input.max=max;input.step='1';input.value=initial;input.setAttribute('aria-label',label);
   input.addEventListener('input',()=>{const n=Number(input.value);value.textContent=fmt(n)+(unit?' '+unit:'');change(n);draw();});
   return add(wrap,top,input);
  }
  controls.append(slider(t.amount,1,1000,amount,a.basis,n=>amount=n),slider(t.freq,1,21,frequency,'',n=>frequency=n));
  const tabs=el('div','fsi-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label',t.difference);
  for(const [key,label] of [['serving',t.serving],['week',t.week],['month',t.month]]){
   const btn=el('button','fsi-tab',label);btn.type='button';btn.dataset.period=key;btn.setAttribute('aria-pressed',String(key===horizon));
   btn.addEventListener('click',()=>{horizon=key;for(const x of tabs.children)x.setAttribute('aria-pressed',String(x.dataset.period===key));draw();});tabs.append(btn);
  }
  const results=el('div','fsi-results');results.setAttribute('aria-live','polite');
  const details=el('details','fsi-details');details.append(el('summary','',t.peers),el('p','fsi-note',t.peerNote));
  for(const [key,en,gr,unit] of METRICS)for(const [side,values] of [[t.current,left],[t.alternative,right]]){
   const v=values[key];if(v?.kind!=='estimated')continue;
   const list=el('ul','fsi-peers');for(const p of v.peers){const li=el('li','');const link=el('a','',p.name);link.href='https://world.openfoodfacts.org/product/'+encodeURIComponent(p.code);link.target='_blank';link.rel='noopener noreferrer';li.append(link,document.createTextNode(' · '+fmt(p.value)+' '+unit+' / 100 '+a.basis+' · '+date(p.date)));list.append(li);}
   details.append(el('h4','fsi-peer-title',(language==='el'?gr:en)+' · '+side),list);
  }
  panel.append(controls,tabs,results,el('p','fsi-note',t.projection),el('p','fsi-note',t.note),el('p','fsi-note',t.allergy));
  if(details.querySelector('ul'))panel.append(details);
  function draw(){
   if(!profileOK(b)){results.replaceChildren(el('p','fsi-status',t.restricted));return;}
   const rows=scenario(left,right,amount,frequency,horizon),frag=document.createDocumentFragment();
   const value=(v,f,unit,max)=>{
    const box=el('div','fsi-side');if(!v){box.append(el('span','fsi-badge fsi-unknown',t.missing));return box;}
    const badge=el('span','fsi-badge '+(v.kind==='estimated'?'fsi-est':'fsi-record'),v.kind==='estimated'?t.estimated:v.kind==='label'?t.label:t.recorded);
    box.append(el('strong','fsi-number',(v.kind==='estimated'?'≈ ':'')+fmt(v.value*f)+' '+unit),badge);
    const track=el('span','fsi-track'),bar=el('i','');bar.style.width=Math.min(100,max?100*v.value/max:0)+'%';track.append(bar);box.append(track);
    if(v.kind==='estimated')box.append(el('small','fsi-range-note',t.range+': '+fmt(v.lo*f)+'–'+fmt(v.hi*f)+' '+unit));
    return box;
   };
   for(const [key,en,gr,unit] of METRICS){
    const row=rows.find(x=>x.key===key),max=Math.max(row.a?.value||0,row.b?.value||0);
    const metric=el('article','fsi-metric'),line=add(el('div','fsi-metric-head'),el('h4','',language==='el'?gr:en));
    const delta=row.delta==null?t.unavailable:(row.estimated?'≈ ':'')+signed(row.delta)+' '+unit;
    line.append(el('span','fsi-delta',delta));metric.append(line,add(el('div','fsi-sides'),value(row.a,row.factor,unit,max),value(row.b,row.factor,unit,max)));
    if(row.estimated&&row.delta!=null)metric.append(el('small','fsi-range-note',t.difference+': '+signed(row.lo)+'…'+signed(row.hi)+' '+unit));
    frag.append(metric);
   }
   results.replaceChildren(frag);
  }
  draw();
 }catch{
  if(!panel.isConnected)return;
  status.textContent=t.error;const retry=el('button','fsi-tab',t.retry);retry.type='button';retry.addEventListener('click',()=>mountImpact(panel,{baseCode,swapCode,local,localPeers,language}),{once:true});panel.append(retry);
 }
}
