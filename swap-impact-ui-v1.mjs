/* Lazy product swap simulator. Uses existing sources; never changes grades or allergy decisions. */
import {METRICS,basisOK,reportedOK,nutritionEvidence,impactPeriods,confirmImpactBasis} from './swap-impact-core-v1.mjs';
import {SUGAR_SOURCE,sugarScale} from './daily-v98-core.mjs';
import {parseProduct,dataQuality,validBarcode,ns23Kinds,photoSet} from './assets/domain-v111.mjs';
import {compatibleFoods,discoveryFamily,sourceEvidenceIssues} from './assets/comparison-guards-v111.mjs';
import {d as legacyFamily} from './assets/chunk-AHTU2MHF-v111.js';
import {h as normalizeProfile,o as checkProfile} from './assets/chunk-TTXUOT36-v111.js';
import {peekProduct} from './assets/chunk-BIWX2LG4-v111.js';
import {detectMarket} from './prices/market-v83.mjs';
import {marketCatalogue,snapshotUsable} from './assets/market-catalogue-v111.mjs';
const E={
  loading:'Checking product records…',
  retry:'Try again',
  blocked:'These products cannot be reliably compared: different food type, unconfirmed units, or a record that needs checking.',
  restricted:'The recorded ingredients do not confirm your selected dietary or allergen rules. Check the package; this comparison is withheld.',
  recorded:'Source-reported',
  label:'Your label',
  missing:'Not available',
  note:'Reported means recorded in the source, not laboratory verified. Estimates use the median of at least three similar products; ranges show their middle 80%, not a guaranteed bound. Missing data is never treated as zero.',
  allergy:'Always check the package and allergens. Estimates never establish allergen or dietary suitability.',
  updated:'Updated',
  unknown:'date unavailable',
};
const G={
  loading:'Έλεγχος εγγραφών προϊόντων…',
  retry:'Δοκίμασε ξανά',
  blocked:'Δεν είναι αξιόπιστη η σύγκριση: διαφορετικό είδος, μη επιβεβαιωμένες μονάδες ή εγγραφή που χρειάζεται έλεγχο.',
  restricted:'Τα καταγεγραμμένα συστατικά δεν επιβεβαιώνουν τους διατροφικούς κανόνες ή τους περιορισμούς αλλεργιογόνων σου. Έλεγξε τη συσκευασία· η σύγκριση δεν εμφανίζεται.',
  recorded:'Καταγεγραμμένη',
  label:'Δική σου ετικέτα',
  missing:'Μη διαθέσιμη',
  note:'Καταγεγραμμένη σημαίνει τιμή της πηγής, όχι εργαστηριακά επαληθευμένη. Οι εκτιμήσεις είναι διάμεσοι τουλάχιστον τριών παρόμοιων προϊόντων· το εύρος δείχνει το μεσαίο 80%, όχι εγγυημένα όρια. Τα ελλιπή στοιχεία δεν υπολογίζονται ως μηδέν.',
  allergy:'Έλεγξε τη συσκευασία και τα αλλεργιογόνα. Οι εκτιμήσεις δεν επιβεβαιώνουν αλλεργιογόνα ή διατροφική καταλληλότητα.',
  updated:'Ενημέρωση',
  unknown:'άγνωστη ημερομηνία',
};
const el=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x;};
const add=(p,...xs)=>{p.append(...xs);return p;};
const gtin=c=>String(c||'').padStart(14,'0');
const recordOK=p=>p&&!p.partial&&!p.nameMissing&&dataQuality(p).state!=='blocked'&&!sourceEvidenceIssues(p).length&&!(p.catalogueSnapshot&&!snapshotUsable(p))&&!ns23Kinds(p).exempt;
const good=p=>recordOK(p)&&basisOK(p);
const same=(a,b)=>compatibleFoods(a,b,legacyFamily)&&compatibleFoods(b,a,legacyFamily);
const fresh=p=>p&&(p.provenance==='local'||snapshotUsable(p)||(Number.isFinite(p.fetchedAt)&&Date.now()-p.fetchedAt<86400000&&p.fetchedAt<=Date.now()+300000));
function currentProfile(){
 try{
  const raw=JSON.parse(localStorage.getItem('fs13:profile')||'{}');
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.avoids!=null&&!Array.isArray(raw.avoids))return null;
  const profile=normalizeProfile(raw);
  if(raw.diet&&raw.diet!==profile.diet||new Set(raw.avoids||[]).size>profile.avoids.length)return null;
  return profile;
 }catch{return null;}
}
function profileOK(p,profile=currentProfile()){
 if(!profile)return false;
 if(!profile.avoids.length&&profile.diet==='none')return true;
 return !p.impactStale&&Boolean(p.ingredients?.trim()&&checkProfile(p,profile).status==='clear');
}
const pending=new Map(), recent=new Map();
async function getProduct(c,local){
 const saved=local(c);
 if(saved?.provenance==='local')return saved;
 if(saved?.labelPhoto)return fresh(saved)||saved.labelOnly?saved:{...saved,impactStale:true};
 const hit=peekProduct(c);if(hit&&!hit.partial&&fresh(hit))return hit;
 if(fresh(saved)&&!saved.partial)return saved;
 if(!validBarcode(c))return null;
 if(globalThis.navigator?.onLine===false)return saved&&!saved.partial?{...saved,impactStale:true}:null;
 const key=gtin(c), cached=recent.get(key);if(cached&&cached.until>Date.now())return cached.product;
 if(!pending.has(key)){
  const work=(async()=>{try{
   const response=await fetch('/api/product/'+encodeURIComponent(c),{headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)});
   if(response.ok){const body=await response.json(),p=parseProduct(body,c);if(p){if(body.catalogueSnapshot)p.catalogueSnapshot=body.catalogueSnapshot;if(recent.size>=32)recent.delete(recent.keys().next().value);recent.set(key,{product:p,until:Date.now()+300000});return p;}}
  }catch{}
  return null;})().finally(()=>pending.delete(key));pending.set(key,work);
 }
 const remote=await pending.get(key);
 return remote||(saved&&!saved.partial?{...saved,impactStale:true}:null);
}
const needs=p=>!reportedOK(p)||METRICS.some(([k])=>typeof p.nutrition?.[k]!=='number');
async function peerPool(a,b,localPeers){
 const rows=(localPeers?.()||[]).slice(0,120);
 if(!(needs(a)||needs(b))||detectMarket().code!=='GR')return rows;
 const families=[...new Set([a,b].map(p=>discoveryFamily(p,legacyFamily)).filter(Boolean))];
 for(const family of families){try{const r=await marketCatalogue.query({family},{country:'greece',signal:AbortSignal.timeout(9000)});rows.push(...r.products);}catch{}}
 return rows;
}
function evidence(p,pool){
 const profile=currentProfile();
 const eligible=(a,b)=>fresh(b)&&!b.labelPhoto&&b.provenance==='off'&&profileOK(b,profile)&&good(b)&&dataQuality(b).state==='usable'&&same(a,b);
 const score=q=>(p.categories||[]).filter(c=>(q.categories||[]).includes(c)).length;
 const ranked=pool.filter(q=>q&&q.basis===p.basis).map(q=>({q,score:score(q)})).filter(r=>r.score);
 ranked.sort((a,b)=>b.score-a.score||String(a.q.barcode).localeCompare(String(b.q.barcode)));
 return nutritionEvidence(p,ranked.map(r=>r.q),eligible);
}

const V={
 en:{
  from:'CURRENT',
  to:'ALTERNATIVE',
  missing:'Not comparable',
  coverage:'Comparable nutrients',
  before:'Current',
  after:'Alternative',
  mixed:'Label + database',
  confirmed:'Source · unit confirmed by you',
  verify:'Check the nutrition label',
  verifyIntro:'The database has not confirmed the unit for these values. Compare ALL listed numbers with the package’s per-100 column before selecting its unit. If they do not match, do not confirm.',
  verifyG:'Numbers match per 100 g',
  verifyML:'Numbers match per 100 ml',
  verified:'Unit confirmed for this scenario only',
  verifyFail:'The record cannot be confirmed here. Open the product and enter the actual label values.',
  unmatched:'Different units: equal-quantity comparisons are not possible.',
  loadingPeers:'Checking similar-food evidence for missing nutrients…',
  goals:'Advantages assume a goal of less total sugars, saturated fat or salt, or more protein or fibre. Energy, total fat and carbohydrates are goal-dependent. No overall health verdict is made.',
  amount:'Amount each time',
  frequency:'Times per week',
  invalid:'Enter 1–1,000 g/ml and 1–21 whole occasions per week.',
  noData:'No comparable nutrients yet. Check the original labels.',
  verifyAction:'Open product / check label', },
 el:{
  from:'ΤΟ ΠΡΟΪΟΝ ΣΟΥ',
  to:'ΕΝΑΛΛΑΚΤΙΚΟ',
  missing:'Μη συγκρίσιμο',
  coverage:'Συγκρίσιμα θρεπτικά στοιχεία',
  before:'Τρέχον',
  after:'Εναλλακτικό',
  mixed:'Ετικέτα + βάση',
  confirmed:'Πηγή · επιβεβαίωση μονάδας',
  verify:'Έλεγξε τη διατροφική ετικέτα',
  verifyIntro:'Η βάση δεν επιβεβαιώνει τη μονάδα. Σύγκρινε ΟΛΕΣ τις τιμές με τη στήλη ανά 100 της συσκευασίας πριν επιλέξεις μονάδα. Αν δεν ταιριάζουν, μην επιβεβαιώσεις.',
  verifyG:'Οι τιμές συμφωνούν ανά 100 g',
  verifyML:'Οι τιμές συμφωνούν ανά 100 ml',
  verified:'Μονάδα επιβεβαιωμένη μόνο για αυτό το σενάριο',
  verifyFail:'Δεν μπορεί να επιβεβαιωθεί εδώ. Άνοιξε το προϊόν και καταχώρισε τις πραγματικές τιμές ετικέτας.',
  unmatched:'Διαφορετικές μονάδες: δεν γίνεται σύγκριση ίσης ποσότητας.',
  loadingPeers:'Έλεγχος παρόμοιων προϊόντων για ελλιπή στοιχεία…',
  goals:'Τα πλεονεκτήματα υποθέτουν στόχο για λιγότερα συνολικά σάκχαρα, κορεσμένα λιπαρά ή αλάτι, ή περισσότερη πρωτεΐνη ή φυτικές ίνες. Ενέργεια, λίπος και υδατάνθρακες εξαρτώνται από τον στόχο. Δεν αποτελεί συνολική αξιολόγηση υγείας.',
  amount:'Ποσότητα ανά φορά',
  frequency:'Φορές ανά εβδομάδα',
  invalid:'Εισήγαγε 1–1.000 g/ml και 1–21 ακέραιες φορές ανά εβδομάδα.',
  noData:'Δεν υπάρχουν ακόμη συγκρίσιμα στοιχεία. Έλεγξε τις ετικέτες.',
  verifyAction:'Άνοιξε το προϊόν / έλεγξε ετικέτα', }
};
const words={
 en:{
  title:'What changes if you switch?',
  intro:'Compare the same amount of each product. Adjust the example to your routine.',
  sugar:'Total sugars',
  low:'Low',
  medium:'Medium',
  high:'High',
  ref:'UK sugar guide',
  per:'per',
  scale:'Only the per-100 thresholds are shown, not the full pack rating. A large labelled portion can also count as high.',
  total:'Total sugars include naturally occurring sugars. Added and free sugars cannot be inferred.',
  missingSugar:'Check both labels. No sugar projection is possible from these records.',
  trajectory:'Projected totals by day',
  day:'Daily avg.',
  week:'7 days',
  month:'30 days',
  one:'Each time',
  less:'less',
  more:'more',
  same:'No change',
  choose:'Explore a nutrient',
  periods:'Choose a time period for the graph',
  pattern:'Daily average = one swap × times per week ÷ 7. A month is 30 average days, not a calendar forecast.',
  gains:'Potential benefits',
  costs:'Trade-offs',
  neutral:'Other changes',
  sameList:'Unchanged',
  switch:'Reverse products',
  noPeers:'No reliable peer group is available.',
  peers:'Similar foods, not these products',
  peerText:'Missing values stay out of the graph. For context only, compare the median and middle 80% of similar records per 100',
  saved:'Saved copy. The latest source could not be checked. Verify the package before relying on these figures.',
  sameQuantity:'Equal portions',
  dayNote:'Daily figure averaged over the week.',
  notRated:'No sugar band: check the label and food type.',
  labelDate:'Your entry',
  example:'Example: once daily. Edit both fields above.',
  serving:'Serving from the current product. Frequency is editable.',
  source:'Open Food Facts',
  changed:'Your amounts',
  method:'How to read this graph',
  offline:'Both product records are needed. Reconnect or open each product first.',
 },
 el:{
  title:'Τι αλλάζει αν το αντικαταστήσεις;',
  intro:'Σύγκρινε ίσες ποσότητες. Άλλαξε το παράδειγμα ανάλογα με τις συνήθειές σου.',
  sugar:'Συνολικά σάκχαρα',
  low:'Χαμηλά',
  medium:'Μέτρια',
  high:'Υψηλά',
  ref:'Οδηγός Ην. Βασιλείου',
  per:'ανά',
  scale:'Δείχνουμε μόνο τα όρια ανά 100, όχι την πλήρη ένδειξη συσκευασίας. Μια μεγάλη αναγραφόμενη μερίδα επίσης μπορεί να χαρακτηριστεί υψηλή.',
  total:'Τα συνολικά σάκχαρα περιλαμβάνουν και τα φυσικά. Δεν δείχνουν πόσα είναι πρόσθετα ή ελεύθερα.',
  missingSugar:'Έλεγξε τις δύο ετικέτες. Τα στοιχεία δεν αρκούν για προβολή σακχάρων.',
  trajectory:'Προβαλλόμενα σύνολα ανά ημέρα',
  day:'Μ.Ο. ημέρας',
  week:'7 ημέρες',
  month:'30 ημέρες',
  one:'Ανά φορά',
  less:'λιγότερο',
  more:'περισσότερο',
  same:'Καμία αλλαγή',
  choose:'Θρεπτικό στοιχείο',
  periods:'Διάλεξε περίοδο για το γράφημα',
  pattern:'Μέσος όρος ημέρας = μία αλλαγή × φορές την εβδομάδα ÷ 7. Ο μήνας είναι 30 μέσες ημέρες.',
  gains:'Πιθανά οφέλη',
  costs:'Σημεία προσοχής',
  neutral:'Άλλες αλλαγές',
  sameList:'Αμετάβλητα',
  switch:'Αντιστροφή προϊόντων',
  noPeers:'Δεν υπάρχουν αρκετά συγκρίσιμα στοιχεία.',
  peers:'Παρόμοια τρόφιμα, όχι τα ίδια προϊόντα',
  peerText:'Οι άγνωστες τιμές μένουν εκτός γραφήματος. Ενδεικτικά μόνο: διάμεσος και κεντρικό 80% παρόμοιων προϊόντων ανά 100',
  saved:'Αποθηκευμένη εγγραφή. Η πηγή δεν ανανεώθηκε. Έλεγξε τη συσκευασία πριν βασιστείς στα στοιχεία.',
  sameQuantity:'Ίσες ποσότητες',
  dayNote:'Ο ημερήσιος μέσος όρος αφορά όλη την εβδομάδα.',
  notRated:'Χωρίς ένδειξη: έλεγξε την ετικέτα και την κατηγορία.',
  labelDate:'Καταχώριση',
  example:'Παράδειγμα: κάθε μέρα. Άλλαξε και τα δύο πεδία.',
  serving:'Μερίδα από το τρέχον προϊόν. Άλλαξε τη συχνότητα.',
  source:'Open Food Facts',
  changed:'Οι ποσότητές σου',
  method:'Πώς διαβάζεται το γράφημα',
 }
};
// The projection is a constant weekly pattern, not a series of measured days.
// Keep a fixed 0–30 day axis when the selected point moves; use a single y scale.
function projectionChart(entry,period,unit,fmt,v,w) {
 const svg=(tag,attrs)=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attrs))n.setAttribute(key,String(value));
  return n;
 };
 const row=entry.month, selected=entry[period], at={day:1,week:7,month:30}[period];
 const top=Math.max(row.a.value,row.b.value);
 const X=day=>8+day*10;
 const Y=(value,day)=>112-(top?99*value/top*day/30:0);
 const current='#c2d7d0', alternative='var(--fsi-accent)';
 const plot=svg('svg',{viewBox:'0 0 316 120',preserveAspectRatio:'none','aria-hidden':'true',focusable:'false'});
 for(const y of [13,46,79,112])plot.append(svg('line',{x1:8,x2:308,y1:y,y2:y,stroke:'#739987',opacity:.28,'stroke-dasharray':'2 4'}));
 for(const day of [0,7,14,21,30])plot.append(svg('line',{x1:X(day),x2:X(day),y1:8,y2:112,stroke:'#739987',opacity:.24}));
 const points=[row.a.value,row.b.value];
 const gap='8,112 308,'+Y(points[0],30)+' 308,'+Y(points[1],30);
 plot.append(svg('polygon',{points:gap,fill:alternative,opacity:.13}));
 if(at<30)plot.append(svg('rect',{x:X(at),y:4,width:X(30)-X(at),height:112,fill:'#14382d',opacity:.33}));
 plot.append(svg('line',{x1:X(at),x2:X(at),y1:4,y2:114,stroke:alternative,opacity:.7,'stroke-dasharray':'2 3'}));
 for(const [i,value] of points.entries()){
  const color=i?alternative:current;
  const line=svg('line',{x1:X(0),x2:X(30),y1:Y(value,0),y2:Y(value,30),stroke:color,
   'vector-effect':'non-scaling-stroke','stroke-linecap':'round','stroke-width':i?3:2.5});
  if(!i)line.setAttribute('stroke-dasharray','5 6');
  plot.append(line);
  for(const day of [1,7,30]){
   const x=X(day),y=Y(value,day),active=at===day;
   const r=active?4:2.5;
   plot.append(svg('circle',{cx:x,cy:y,r,fill:active?color:'#15382d',stroke:active?'#15382d':color,'stroke-width':1.7}));
  }
 }
 const caption=el('div','fsi-axis');
 for(const day of [0,7,14,21,30]){
  const tick=el('span','',String(day));tick.style.left=X(day)/316*100+'%';caption.append(tick);
 }
 caption.setAttribute('aria-hidden','true');
 const chart=el('div','fsi-chart');
 chart.setAttribute('role','img');
 const totals=r=>[v.before+' '+fmt(r.a.value*r.factor)+' '+unit,v.after+' '+fmt(r.b.value*r.factor)+' '+unit].join(', ');
 chart.setAttribute('aria-label',w.trajectory+'. '+['day','week','month'].map(key=>w[key]+': '+totals(entry[key])).join('. '));
 const legend=el('div','fsi-legend');
 for(const [side,ev] of [[v.before,selected.a],[v.after,selected.b]]){
  legend.append(add(el('div','fsi-legend-row'),el('span','',side),el('strong','',fmt(ev.value*selected.factor)+' '+unit)));
 }
 return add(chart,legend,plot,caption,el('small','fsi-chart-note',w.trajectory+' · '+unit));
}

export async function mountImpact(panel,{baseCode,swapCode,local,localPeers,language='en'}){
 const greek=language==='el', t=greek?G:E, v=V[greek?'el':'en'], w=words[greek?'el':'en'], locale=greek?'el-GR':'en-GB';
 const numbers=new Intl.NumberFormat(locale,{maximumFractionDigits:2});
 const labelNumbers=new Intl.NumberFormat(locale,{maximumFractionDigits:5});
 const dates=new Intl.DateTimeFormat(locale,{dateStyle:'medium'});
 const fmt=n=>n>0&&n<.01?'<'+numbers.format(.01):numbers.format(n);
 const date=d=>Number.isFinite(d)&&d>0&&d<=Date.now()+86400000?dates.format(d):t.unknown;
 const metricName=key=>METRICS.find(m=>m[0]===key)?.[greek?2:1]||key;
 const unitOf=key=>METRICS.find(m=>m[0]===key)[3];
 const kind=x=>x.kind==='label'?t.label:x.kind==='mixed'?v.mixed:x.kind==='confirmed'?v.confirmed:t.recorded;
 const makeButton=(label,cls='fsi-chip')=>{const b=el('button',cls,label);b.type='button';return b;};
 const external=(text,url,cls='fsi-source')=>{
  const link=el('a',cls,text);link.href=url;link.target='_blank';link.rel='noopener noreferrer';return link;
 };
 const diff=row=>row.delta===0?w.same:fmt(Math.abs(row.delta))+' '+unitOf(row.key)+' '+(row.delta<0?w.less:w.more);
 panel.replaceChildren();panel.setAttribute('aria-label',w.title);
 const status=el('p','fsi-status',t.loading);status.setAttribute('role','status');panel.append(status);
 let rawA,rawB,a,b,amount,frequency=7,selected='sugars',period='month';
 try{
  [rawA,rawB]=await Promise.all([getProduct(baseCode,local),getProduct(swapCode,local)]);
  if(!status.isConnected)return;
  if(!rawA||!rawB||gtin(rawA.barcode)!==gtin(baseCode)||gtin(rawB.barcode)!==gtin(swapCode))throw Error('missing');
  a=rawA;b=rawB;
  const header=()=>{
   const head=add(el('header','fsi-head'),el('span','fsi-eyebrow','FOODSCAN / SWAP IMPACT'),el('h3','fsi-title',w.title),el('p','fsi-sub',w.intro));
   const product=(p,label)=>{
    const box=el('div','fsi-product');const image=photoSet(p.image).src;
    if(image){
     const pic=el('img','fsi-photo');pic.src=image;pic.alt='';pic.loading='lazy';pic.decoding='async';pic.width=48;pic.height=48;
     pic.referrerPolicy='no-referrer';pic.addEventListener('error',()=>pic.remove(),{once:true});box.append(pic);
    }
    const info=add(el('div','fsi-product-text'),el('small','fsi-kicker',label),el('strong','fsi-name',p.name||p.barcode));
    if(p.provenance!=='local'&&!p.labelOnly){
     info.append(external(w.source,'https://world.openfoodfacts.org/product/'+encodeURIComponent(p.barcode)));
     info.append(el('small','fsi-source',t.updated+': '+date(p.sourceModified||p.catalogueSnapshot?.exportedAt)));
    }
    if(p.provenance==='local'||p.labelPhoto)info.append(el('small','fsi-source',w.labelDate+': '+date(p.labelAt||p.fetchedAt)));
    if(p.impactBasisConfirmed)info.append(el('small','fsi-source',v.verified));
    return add(box,info);
   };
   const swap=makeButton('⇄','fsi-reverse');swap.setAttribute('aria-label',w.switch);swap.title=w.switch;
   swap.addEventListener('click',()=>{
    [a,b]=[b,a];[rawA,rawB]=[rawB,rawA];render();panel.querySelector('.fsi-reverse')?.focus({preventScroll:true});
   });
   const pair=add(el('div','fsi-products'),product(a,v.from),swap,product(b,v.to));
   return add(head,pair);
  };
  function render(){
   const blocked=message=>panel.replaceChildren(el('p','fsi-status',message));
   if(!profileOK(a)||!profileOK(b)){blocked(t.restricted);return;}
   if(!recordOK(a)||!recordOK(b)||gtin(a.barcode)===gtin(b.barcode)){blocked(t.blocked);return;}
   panel.replaceChildren(header());
   if(a.impactStale||b.impactStale)panel.append(el('p','fsi-status fsi-warning',w.saved));
   // Unconfirmed values are not multiplied. Verify the actual per-100 label first;
   // only the scenario copy changes, not the stored source, price or grade.
   if(!basisOK(a)||!basisOK(b)){
    const check=add(el('section','fsi-verify'),el('h4','',v.verify),el('p','fsi-note',v.verifyIntro));
    for(const [side,p] of [['a',a],['b',b]]){
     if(basisOK(p))continue;
     const box=add(el('div','fsi-verify-product'),el('strong','',p.name||p.barcode));
     const values=METRICS.filter(([k])=>typeof p.nutrition?.[k]==='number'&&Number.isFinite(p.nutrition[k])&&p.nutrition[k]>=0);
     if(values.length)box.append(el('p','fsi-label-values',values.map(([k,en,gr,u])=>metricName(k)+': '+labelNumbers.format(p.nutrition[k])+' '+u).join(' · ')));
     const buttons=el('div','fsi-verify-actions');
     for(const [unit,label] of [['g',v.verifyG],['ml',v.verifyML]]){
      const confirmed=confirmImpactBasis(p,unit);if(!confirmed)continue;
      const btn=makeButton(label,'fsi-confirm');btn.addEventListener('click',()=>{
       if(side==='a')a=confirmed;else b=confirmed;render();panel.querySelector('.fsi-confirm,.fsi-input,.fsi-reverse')?.focus();
      });buttons.append(btn);
     }
     if(buttons.children.length)box.append(buttons);else box.append(el('p','fsi-note',v.verifyFail));
     const link=el('a','fsi-source',v.verifyAction);link.href='#/p/'+encodeURIComponent(p.barcode);box.append(link);check.append(box);
    }
    panel.append(check,el('p','fsi-note',t.allergy));return;
   }
   const resetBasis=()=>{
    const reset=makeButton(greek?'Αναίρεση επιβεβαίωσης':'Reset label confirmation');
    reset.addEventListener('click',()=>{a=rawA;b=rawB;amount=undefined;render();panel.querySelector('.fsi-confirm')?.focus();});
    return reset;
   };
   if(a.basis!==b.basis){
    panel.append(el('p','fsi-status',v.unmatched));
    if(a.impactBasisConfirmed||b.impactBasisConfirmed)panel.append(resetBasis());
    return;
   }
   if(!good(a)||!good(b)||!same(a,b)){panel.append(el('p','fsi-status',t.blocked));return;}
   const sourceServing=a.servingUnit===a.basis&&Number.isFinite(a.servingAmount)&&a.servingAmount>=1&&a.servingAmount<=1000;
   if(amount===undefined)amount=sourceServing?a.servingAmount:100;
   const left=nutritionEvidence(a), right=nutritionEvidence(b);
   const sugarCard=el('section','fsi-sugars');
   const bands=[a,b].map(p=>sugarScale(p,ns23Kinds(p)));
   const band=bands[0]||bands[1];
   const sugarHeader=add(el('div','fsi-sugar-top'),el('strong','',w.sugar+' / 100 '+a.basis),external(w.ref,SUGAR_SOURCE));
   sugarCard.append(sugarHeader);
   const pair=el('div','fsi-sugar-pair');
   for(const [i,ev] of [left.sugars,right.sugars].entries()){
    const level=bands[i]?.level;
    const label=el('div','fsi-band');
    label.append(el('span','',i?v.after:v.before),el('strong','',ev?labelNumbers.format(ev.value)+' g':t.missing));
    if(level)label.append(el('span','fsi-level fsi-level-'+level,w[level]));
    pair.append(label);
   }
   sugarCard.append(pair);
   if(band)sugarCard.append(el('p','fsi-note',w.low+' ≤ '+fmt(band.low)+' g · '+w.high+' > '+fmt(band.high)+' g '+w.per+' 100 '+a.basis));
   if(!left.sugars||!right.sugars)sugarCard.append(el('p','fsi-note',w.missingSugar));
   else if(!bands.every(Boolean))sugarCard.append(el('p','fsi-note',w.notRated));
   sugarCard.append(el('p','fsi-note',w.total));
   const controls=el('div','fsi-controls'), results=el('div','fsi-results');
   const assumption=el('p','fsi-assumption',sourceServing&&amount===a.servingAmount?w.serving:w.example);
   const field=(label,initial,min,max,unit,presets,onChange)=>{
    const wrap=el('div','fsi-control'), labelNode=el('label','fsi-control-label',label);
    const input=el('input','fsi-input');input.type='number';input.inputMode=unit?'decimal':'numeric';
    input.min=String(min);input.max=String(max);input.step=unit?'any':'1';input.value=Number.isFinite(initial)?String(initial):'';
    const line=add(el('span','fsi-control-line'),input,el('span','fsi-input-unit',unit));labelNode.append(line);wrap.append(labelNode);
    const chips=el('div','fsi-chips');chips.setAttribute('role','group');chips.setAttribute('aria-label',label);
    function update(){
     for(const chip of chips.children)chip.setAttribute('aria-pressed',String(Number(chip.dataset.value)===input.valueAsNumber));
     input.setAttribute('aria-invalid',String(!input.value||!input.validity.valid));
     onChange(input.valueAsNumber);assumption.textContent=w.changed;draw();
    }
    for(const n of presets){
     const button=makeButton(String(n));button.dataset.value=String(n);button.setAttribute('aria-pressed',String(n===initial));
     button.setAttribute('aria-label',label+': '+n+' '+unit);
     button.addEventListener('click',()=>{input.value=String(n);update();});chips.append(button);
    }
    wrap.append(chips);input.addEventListener('input',update);return wrap;
   };
   controls.append(field(v.amount,amount,1,1000,a.basis,a.basis==='ml'?[250,330,500]:[30,50,100],n=>amount=n),
                   field(v.frequency,frequency,1,21,'',[1,3,7],n=>frequency=n));
   const choose=el('select','fsi-choose');
   for(const [key] of METRICS){
    if(!left[key]||!right[key])continue;
    const option=el('option','',metricName(key));option.value=key;choose.append(option);
   }
   choose.value=selected;if(!choose.value&&choose.options.length)choose.selectedIndex=0;
   selected=choose.value;choose.addEventListener('change',()=>{selected=choose.value;draw();});
   const graph=el('section','fsi-graph');
   const graphTitle=add(el('label','fsi-graph-title'),el('span','',w.choose),choose);
   const live=el('div','fsi-live');live.setAttribute('role','status');live.setAttribute('aria-atomic','true');
   const periods=el('div','fsi-periods');periods.setAttribute('role','group');periods.setAttribute('aria-label',w.periods);
   for(const horizon of ['day','week','month']){
    const button=makeButton('','fsi-period');button.dataset.horizon=horizon;
    button.append(el('span','fsi-period-label',w[horizon]),el('strong','fsi-delta'),el('span','fsi-dir'));
    button.addEventListener('click',()=>{period=horizon;draw();});periods.append(button);
   }
   const bars=el('div','fsi-bars'), foot=el('p','fsi-metric-foot');
   graph.append(graphTitle,periods,live,bars,foot);
   const tradeoffs=el('div','fsi-tradeoffs');
   const notice=el('p','fsi-status');notice.setAttribute('role','status');
   results.append(notice,graph,tradeoffs);
   const details=el('details','fsi-details');
   details.append(el('summary','',w.method),el('p','fsi-note',w.pattern),el('p','fsi-note',w.scale),el('p','fsi-note',v.goals),el('p','fsi-note',t.note));
   if(a.impactBasisConfirmed||b.impactBasisConfirmed)details.append(resetBasis());
   panel.append(add(el('div','fsi-workspace'),sugarCard,controls,assumption,results),details,el('p','fsi-disclaimer',t.allergy));
   function draw(){
    if(!profileOK(a)||!profileOK(b)){blocked(t.restricted);return;}
    const entries=impactPeriods(left,right,amount,frequency);
    const focus=entries.find(x=>x.key===selected&&x.tone!=='missing');
    notice.hidden=!!focus;graph.hidden=!focus;tradeoffs.hidden=!focus;
    if(!focus){notice.textContent=entries.length?v.noData:v.invalid;assumption.textContent='';return;}
    const row=focus[period], unit=unitOf(selected);
    graph.className='fsi-graph fsi-tone-'+focus.tone;
    for(const button of periods.children){
     const horizon=button.dataset.horizon, r=focus[horizon];
     button.setAttribute('aria-pressed',String(horizon===period));
     button.querySelector('.fsi-delta').textContent=fmt(Math.abs(r.delta))+' '+unit;
     button.querySelector('.fsi-dir').textContent=r.delta===0?w.same:r.delta<0?w.less:w.more;
    }
    const change=add(el('div','fsi-change'),el('span','',w[period]+' · '+metricName(selected)),el('strong','',diff(row)));
    live.replaceChildren(change);
    bars.replaceChildren(projectionChart(focus,period,unit,fmt,v,w));
    foot.textContent=w.one+': '+diff(focus.serving)+'. '+w.dayNote;
    const breakdown=el('div','fsi-groups');
    for(const [tone,heading] of [['advantage',w.gains],['tradeoff',w.costs],['neutral',w.neutral],['same',w.sameList],['missing',v.missing]]){
     const items=entries.filter(item=>item.tone===tone);if(!items.length)continue;
     const group=add(el('section','fsi-group fsi-tone-'+tone),el('h4','fsi-group-title',heading));
     if(tone==='missing'||tone==='same'){
      group.append(el('p','fsi-note',items.map(r=>metricName(r.key)).join(', ')));
     }else for(const item of items){
      const metric=add(el('div','fsi-metric'),el('span','',metricName(item.key)),el('strong','',diff(item[period])));
      group.append(metric);
     }
     breakdown.append(group);
    }
    const heading=add(el('div','fsi-overview'),el('strong','',w[period]),el('span','',v.coverage+': '+choose.options.length+' / '+entries.length));
    tradeoffs.replaceChildren(heading,breakdown);
    assumption.textContent=(sourceServing&&amount===a.servingAmount?w.serving:(amount===100&&frequency===7?w.example:w.sameQuantity))+
     ' '+fmt(amount)+' '+a.basis+' × '+frequency+' / '+w.week;
    details.querySelector('.fsi-evidence')?.remove();
    const evidenceRow=el('p','fsi-evidence fsi-note',metricName(selected)+' / 100 '+a.basis+' · '+v.before+': '+fmt(row.a.value)+' '+unit+' ('+kind(row.a)+') · '+v.after+': '+fmt(row.b.value)+' '+unit+' ('+kind(row.b)+')');
    details.insertBefore(evidenceRow,details.children[1]);
   }
   draw();
   // Similar foods are optional context only. No background catalogue download or
   // replacing a missing product label with an estimate during a comparison.
   if(needs(a)||needs(b)){
    const peers=add(el('details','fsi-details'),el('summary','',w.peers));
    const peerStatus=el('p','fsi-note');peerStatus.setAttribute('role','status');peers.append(peerStatus);
    panel.insertBefore(peers,details);
    peers.addEventListener('toggle',async()=>{
     if(!peers.open||peers.dataset.started)return;
     peers.dataset.started='1';peerStatus.textContent=v.loadingPeers;
     try{
      const pool=await peerPool(a,b,localPeers);
      if(!peers.isConnected||!profileOK(a)||!profileOK(b))return;
      let count=0;
      for(const [side,p] of [[v.before,a],[v.after,b]]){
       if(!needs(p))continue;
       const values=evidence(p,pool);
       for(const [key,,,unit] of METRICS){
        const ev=values[key];if(ev?.kind!=='estimated')continue;
        count++;
        const list=el('ul','fsi-peers');
        for(const q of ev.peers){
         const link=external(q.name,'https://world.openfoodfacts.org/product/'+encodeURIComponent(q.code));
         list.append(add(el('li',''),link,document.createTextNode(' · '+fmt(q.value)+' '+unit+' · '+date(q.date))));
        }
        const label=side+' · '+metricName(key)+': '+fmt(ev.value)+' '+unit+' ('+fmt(ev.lo)+' – '+fmt(ev.hi)+' '+unit+')';
        peers.append(el('h4','fsi-peer-title',label),list);
       }
      }
      peerStatus.textContent=count?w.peerText+' '+a.basis+'.':w.noPeers;
     }catch{peerStatus.textContent=w.noPeers;}
    });
   }
  }
  render();
 }catch{
  if(!panel.isConnected)return;
  const retry=makeButton(t.retry,'fsi-confirm');
  retry.addEventListener('click',()=>mountImpact(panel,{baseCode,swapCode,local,localPeers,language}),{once:true});
  panel.replaceChildren(el('p','fsi-status',w.offline),retry);
 }
}
