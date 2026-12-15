/* Lazy product swap simulator. Uses existing sources; never changes grades or allergy decisions. */
import {METRICS,basisOK,reportedOK,nutritionEvidence,impactPeriods,confirmImpactBasis} from './swap-impact-core-v1.mjs';
import {parseProduct,dataQuality,validBarcode,ns23Kinds,photoSet} from './assets/domain-v111.mjs';
import {compatibleFoods,discoveryFamily,sourceEvidenceIssues} from './assets/comparison-guards-v111.mjs';
import {d as legacyFamily} from './assets/chunk-AHTU2MHF-v111.js';
import {h as normalizeProfile,o as checkProfile} from './assets/chunk-TTXUOT36-v111.js';
import {peekProduct} from './assets/chunk-BIWX2LG4-v111.js';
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
const recordOK=p=>p&&!p.partial&&!p.nameMissing&&dataQuality(p).state!=='blocked'&&!sourceEvidenceIssues(p).length&&!(p.catalogueSnapshot&&!snapshotUsable(p))&&!ns23Kinds(p).exempt;
const good=p=>recordOK(p)&&basisOK(p);
const same=(a,b)=>compatibleFoods(a,b,legacyFamily)&&compatibleFoods(b,a,legacyFamily);
const fresh=p=>p&&(p.labelPhoto||p.provenance==='local'||(Number.isFinite(p.fetchedAt)&&Date.now()-p.fetchedAt<86400000&&p.fetchedAt<=Date.now()+300000));
function profileOK(p){
 let profile;try{profile=normalizeProfile(JSON.parse(localStorage.getItem('fs13:profile')||'{}'));}catch{return false;}
 return !(profile.avoids.length||profile.diet!=='none')||Boolean(p.ingredients?.trim()&&['clear','none'].includes(checkProfile(p,profile).status));
}
const pending=new Map(), recent=new Map();
async function getProduct(c,local){
 const saved=local(c);if(saved?.labelPhoto||saved?.provenance==='local')return saved;
 const hit=peekProduct(c);if(hit&&!hit.partial&&fresh(hit))return hit;
 if(fresh(saved)&&!saved.partial)return saved;
 if(!validBarcode(c))return null;
 const key=gtin(c), cached=recent.get(key);if(cached&&cached.until>Date.now())return cached.product;
 if(!pending.has(key)){
  const work=(async()=>{try{
   const response=await fetch('/api/product/'+encodeURIComponent(c),{headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)});
   if(response.ok){const body=await response.json(),p=parseProduct(body,c);if(p){if(body.catalogueSnapshot)p.catalogueSnapshot=body.catalogueSnapshot;if(recent.size>=32)recent.delete(recent.keys().next().value);recent.set(key,{product:p,until:Date.now()+300000});return p;}}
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

const V={
 en:{headline:'Small switch. Real numbers.',intro:'See what changes over a week and a month if you replace this food with the alternative.',from:'YOUR FOOD',to:'SWITCH TO',advantage:'Potential advantages',tradeoff:'Trade-offs to consider',neutral:'Other changes',uncertain:'Uncertain direction',same:'No change',missing:'Not comparable',coverage:'Comparable nutrients',example:'Example amount — adjust to your routine',labelAmount:'Source serving size — adjust to your routine',month:'30 days',week:'7 days',each:'Per occasion',before:'Current',after:'Alternative',less:'less',more:'more',unchanged:'no change',mixed:'Label + database',confirmed:'Source · unit confirmed by you',range:'Estimated change range',verify:'Check the nutrition label',verifyIntro:'The database has not confirmed the unit for these values. Compare ALL listed numbers with the package’s per-100 column before selecting its unit. If they do not match, do not confirm.',verifyG:'Numbers match per 100 g',verifyML:'Numbers match per 100 ml',verified:'Unit confirmed for this scenario only',verifyFail:'The record cannot be confirmed here. Open the product and enter the actual label values.',unmatched:'Different units: equal-quantity comparisons are not possible.',loadingPeers:'Checking similar-food evidence for missing nutrients…',notComplete:'Missing data is never zero. No result is shown for a nutrient without comparable evidence.',assumptions:'How this is calculated',goals:'Advantages assume a goal of less total sugars, saturated fat or salt, or more protein or fibre. Energy, total fat and carbohydrates are goal-dependent. No overall health verdict is made.',pattern:'The 30-day projection repeats your weekly pattern; it is not an actual food log.',amount:'Amount each time',frequency:'Times per week',invalid:'Enter 1–1,000 g/ml and 1–21 whole occasions per week.',estimated:'Estimate',noData:'No comparable nutrients yet. Check the original labels.',match:'Source figures, unit confirmed for this scenario',calculation:'Current → alternative (total)',basis:'Same quantity',source:'Open source',verifyAction:'Open product / check label',notKnown:'No comparable evidence'},
 el:{headline:'Μικρή αλλαγή. Πραγματικοί αριθμοί.',intro:'Δες τι αλλάζει σε μία εβδομάδα και έναν μήνα αν αντικαταστήσεις το τρόφιμο.',from:'ΤΟ ΠΡΟΪΟΝ ΣΟΥ',to:'ΕΝΑΛΛΑΚΤΙΚΟ',advantage:'Πιθανά πλεονεκτήματα',tradeoff:'Σημεία προσοχής',neutral:'Άλλες αλλαγές',uncertain:'Αβέβαιη κατεύθυνση',same:'Καμία αλλαγή',missing:'Μη συγκρίσιμο',coverage:'Συγκρίσιμα θρεπτικά στοιχεία',example:'Ενδεικτική ποσότητα — προσάρμοσέ την',labelAmount:'Μερίδα πηγής — προσάρμοσέ την',month:'30 ημέρες',week:'7 ημέρες',each:'Ανά φορά',before:'Τρέχον',after:'Εναλλακτικό',less:'λιγότερο',more:'περισσότερο',unchanged:'καμία αλλαγή',mixed:'Ετικέτα + βάση',confirmed:'Πηγή · επιβεβαίωση μονάδας',range:'Εύρος εκτιμώμενης αλλαγής',verify:'Έλεγξε τη διατροφική ετικέτα',verifyIntro:'Η βάση δεν επιβεβαιώνει τη μονάδα. Σύγκρινε ΟΛΕΣ τις τιμές με τη στήλη ανά 100 της συσκευασίας πριν επιλέξεις μονάδα. Αν δεν ταιριάζουν, μην επιβεβαιώσεις.',verifyG:'Οι τιμές συμφωνούν ανά 100 g',verifyML:'Οι τιμές συμφωνούν ανά 100 ml',verified:'Μονάδα επιβεβαιωμένη μόνο για αυτό το σενάριο',verifyFail:'Δεν μπορεί να επιβεβαιωθεί εδώ. Άνοιξε το προϊόν και καταχώρισε τις πραγματικές τιμές ετικέτας.',unmatched:'Διαφορετικές μονάδες: δεν γίνεται σύγκριση ίσης ποσότητας.',loadingPeers:'Έλεγχος παρόμοιων προϊόντων για ελλιπή στοιχεία…',notComplete:'Τα ελλιπή στοιχεία δεν είναι μηδέν. Δεν εμφανίζεται αποτέλεσμα χωρίς συγκρίσιμα δεδομένα.',assumptions:'Πώς υπολογίζεται',goals:'Τα πλεονεκτήματα υποθέτουν στόχο για λιγότερα συνολικά σάκχαρα, κορεσμένα λιπαρά ή αλάτι, ή περισσότερη πρωτεΐνη ή φυτικές ίνες. Ενέργεια, λίπος και υδατάνθρακες εξαρτώνται από τον στόχο. Δεν αποτελεί συνολική αξιολόγηση υγείας.',pattern:'Η προβολή 30 ημερών επαναλαμβάνει το εβδομαδιαίο μοτίβο, δεν είναι πραγματική καταγραφή.',amount:'Ποσότητα ανά φορά',frequency:'Φορές ανά εβδομάδα',invalid:'Εισήγαγε 1–1.000 g/ml και 1–21 ακέραιες φορές ανά εβδομάδα.',estimated:'Εκτίμηση',noData:'Δεν υπάρχουν ακόμη συγκρίσιμα στοιχεία. Έλεγξε τις ετικέτες.',match:'Τιμές πηγής, επιβεβαίωση μονάδας για αυτό το σενάριο',calculation:'Τρέχον → εναλλακτικό (σύνολο)',basis:'Ίση ποσότητα',source:'Άνοιγμα πηγής',verifyAction:'Άνοιξε το προϊόν / έλεγξε ετικέτα',notKnown:'Δεν υπάρχουν συγκρίσιμα στοιχεία'}
};
export async function mountImpact(panel,{baseCode,swapCode,local,localPeers,language='en'}){
 const t=language==='el'?G:E, v=V[language==='el'?'el':'en'], locale=language==='el'?'el-GR':'en-GB';
 const fmt=n=>{const x=Math.abs(n);return x>0&&x<.01?'<0.01':new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n);};
 const signed=n=>n===0?'0':(n>0?'+':'−')+fmt(Math.abs(n));
 const date=d=>Number.isFinite(d)&&d>0?new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(new Date(d)):t.unknown;
 const metricName=key=>{const x=METRICS.find(m=>m[0]===key);return x?.[language==='el'?2:1]||key;};
 const kind=x=>x?.kind==='estimated'?v.estimated:x?.kind==='label'?t.label:x?.kind==='mixed'?v.mixed:x?.kind==='confirmed'?v.confirmed:t.recorded;
 const makeButton=(label,cls='fsi-chip')=>{const b=el('button',cls,label);b.type='button';return b;};
 panel.replaceChildren();panel.setAttribute('aria-label',v.headline);
 const status=el('p','fsi-status',t.loading);status.setAttribute('role','status');panel.append(status);
 let rawA,rawB,a,b,left,right,amount,frequency=7,renderId=0;
 try{
  [rawA,rawB]=await Promise.all([getProduct(baseCode,local),getProduct(swapCode,local)]);
  if(!panel.isConnected)return;
  if(!rawA||!rawB)throw Error('missing');
  a=rawA;b=rawB;
  const header=()=>{
   const head=add(el('header','fsi-head'),el('span','fsi-eyebrow','FOODSCAN / SWAP IMPACT'),el('h3','fsi-title',v.headline),el('p','fsi-sub',v.intro));
   const product=(p,label)=>{
    const box=el('div','fsi-product');const image=photoSet(p.image).src;
    if(image){const pic=el('img','fsi-photo');pic.src=image;pic.alt='';pic.loading='lazy';pic.decoding='async';pic.width=48;pic.height=48;pic.addEventListener('error',()=>pic.remove(),{once:true});box.append(pic);}
    const info=add(el('div','fsi-product-text'),el('small','fsi-kicker',label),el('strong','fsi-name',p.name||p.barcode));
    const source=el('a','fsi-source',p.provenance==='local'||p.labelPhoto?t.label:v.source);
    if(p.provenance==='local'||p.labelPhoto){info.append(el('small','fsi-source',v.mixed));}else{source.href='https://world.openfoodfacts.org/product/'+encodeURIComponent(p.barcode);source.target='_blank';source.rel='noopener noreferrer';info.append(source);}
    if(p.impactBasisConfirmed)info.append(el('small','fsi-source',v.verified));
    info.append(el('small','fsi-source',t.updated+': '+date(p.sourceModified||p.catalogueSnapshot?.exportedAt)));
    return add(box,info);
   };
   const pair=add(el('div','fsi-products'),product(a,v.from),el('span','fsi-swap-arrow','→'),product(b,v.to));
   return add(head,pair);
  };
  function render(){
   const token=++renderId;
   panel.replaceChildren(header());
   if(!recordOK(a)||!recordOK(b)||gtin(a.barcode)===gtin(b.barcode)){panel.append(el('p','fsi-status',t.blocked));return;}
   if(!profileOK(b)){panel.append(el('p','fsi-status',t.restricted));return;}
   // Unconfirmed values are not multiplied. Verify the actual per-100 label first;
   // only the scenario copy changes, not the stored source, price or grade.
   if(!basisOK(a)||!basisOK(b)){
    const check=add(el('section','fsi-verify'),el('h4','',v.verify),el('p','fsi-note',v.verifyIntro));
    for(const [side,p] of [['a',a],['b',b]]){
     if(basisOK(p))continue;
     const box=add(el('div','fsi-verify-product'),el('strong','',p.name||p.barcode));
     const values=METRICS.filter(([k])=>typeof p.nutrition?.[k]==='number'&&Number.isFinite(p.nutrition[k])&&p.nutrition[k]>=0);
     if(values.length)box.append(el('p','fsi-label-values',values.map(([k,en,gr,u])=>metricName(k)+': '+fmt(p.nutrition[k])+' '+u).join(' · ')));
     const buttons=el('div','fsi-verify-actions');
     for(const [unit,label] of [['g',v.verifyG],['ml',v.verifyML]]){
      const confirmed=confirmImpactBasis(p,unit);if(!confirmed)continue;
      const btn=makeButton(label,'fsi-confirm');btn.addEventListener('click',()=>{if(side==='a')a=confirmed;else b=confirmed;render();});buttons.append(btn);
     }
     if(buttons.children.length)box.append(buttons);else box.append(el('p','fsi-note',v.verifyFail));
     const link=el('a','fsi-source',v.verifyAction);link.href='#/p/'+encodeURIComponent(p.barcode);box.append(link);check.append(box);
    }
    panel.append(check,el('p','fsi-note',t.allergy));return;
   }
   if(a.basis!==b.basis){panel.append(el('p','fsi-status',v.unmatched));return;}
   if(!good(a)||!good(b)||!same(a,b)){panel.append(el('p','fsi-status',t.blocked));return;}
   const sourceServing=a.servingUnit===a.basis&&Number.isFinite(a.servingAmount)&&a.servingAmount>=1&&a.servingAmount<=1000;
   if(amount===undefined)amount=sourceServing?Math.round(a.servingAmount):100;
   left=evidence(a,[]);right=evidence(b,[]);
   const controls=el('div','fsi-controls'), results=el('div','fsi-results');results.setAttribute('aria-live','polite');
   const field=(label,initial,min,max,unit,presets,onChange)=>{
    const wrap=el('div','fsi-control'), labelNode=el('label','fsi-control-label',label);
    const input=el('input','fsi-input');input.type='number';input.inputMode='numeric';input.min=String(min);input.max=String(max);input.step='1';input.value=String(initial);
    const line=add(el('span','fsi-control-line'),input,el('span','fsi-input-unit',unit));labelNode.append(line);wrap.append(labelNode);
    const chips=el('div','fsi-chips');
    function update(){for(const chip of chips.children)chip.setAttribute('aria-pressed',String(Number(chip.dataset.value)===Number(input.value)&&input.value!==''));onChange(input.value===''?NaN:Number(input.value));draw();}
    for(const n of presets){const b=makeButton(String(n));b.dataset.value=String(n);b.setAttribute('aria-pressed',String(n===initial));b.addEventListener('click',()=>{input.value=String(n);update();});chips.append(b);}
    wrap.append(chips);input.addEventListener('input',update);return wrap;
   };
   controls.append(field(v.amount,amount,1,1000,a.basis,a.basis==='ml'?[100,200,250,330]:[15,30,50,100],n=>amount=n),field(v.frequency,frequency,1,21,'', [1,3,7,14],n=>frequency=n));
   const assumption=el('p','fsi-assumption',sourceServing?v.labelAmount:v.example);
   const peerStatus=el('p','fsi-peer-status');peerStatus.setAttribute('role','status');
   const details=el('details','fsi-details');details.append(el('summary','',v.assumptions),el('p','fsi-note',t.projection),el('p','fsi-note',v.pattern),el('p','fsi-note',v.goals),el('p','fsi-note',t.note),el('p','fsi-note',t.allergy));
   if(a.impactBasisConfirmed||b.impactBasisConfirmed){const reset=makeButton(language==='el'?'Αναίρεση επιβεβαίωσης':'Reset label confirmation');reset.addEventListener('click',()=>{a=rawA;b=rawB;amount=undefined;render();});details.append(reset);}
   const peerDetails=el('details','fsi-details');peerDetails.hidden=true;peerDetails.append(el('summary','',t.peers),el('p','fsi-note',t.peerNote));
   panel.append(controls,assumption,results,peerStatus,el('p','fsi-disclaimer',v.pattern+' '+t.allergy),details,peerDetails);
   function draw(){
    if(!profileOK(b)){results.replaceChildren(el('p','fsi-status',t.restricted));return;}
    if(!Number.isInteger(amount)||amount<1||amount>1000||!Number.isInteger(frequency)||frequency<1||frequency>21){results.replaceChildren(el('p','fsi-status',v.invalid));return;}
    const rows=impactPeriods(left,right,amount,frequency);
    const counts={advantage:0,tradeoff:0,neutral:0,uncertain:0,same:0,missing:0};for(const row of rows)counts[row.tone]++;
    const known=rows.length-counts.missing,summary=el('div','fsi-summary');
    for(const tone of ['advantage','tradeoff','uncertain']){
     const box=add(el('div','fsi-stat fsi-tone-'+tone),el('strong','',String(counts[tone])),el('span','',v[tone]));summary.append(box);
    }
    const coverage=el('p','fsi-coverage',String(known)+' / '+String(rows.length)+' '+v.coverage+' · '+v.basis+' '+fmt(amount)+' '+a.basis+' × '+fmt(frequency)+'/7');
    const frag=document.createDocumentFragment();frag.append(summary,coverage);
    const renderMetric=entry=>{
     const row=entry.week, mon=entry.month, unit=METRICS.find(x=>x[0]===row.key)[3], tone=entry.tone;
     const metric=el('article','fsi-metric fsi-tone-'+tone);
     const dir=row.delta===0?v.unchanged:row.delta<0?v.less:v.more;
     const heading=add(el('div','fsi-metric-head'),el('h4','',metricName(row.key)),el('span','fsi-direction',tone==='uncertain'?v.uncertain:dir));
     const period=(r,label)=>{
      const box=add(el('div','fsi-period'),el('span','fsi-period-label',label),el('strong','fsi-delta',(r.estimated?'≈ ':'')+signed(r.delta)+' '+unit));
      const x=r.a.value*r.factor,y=r.b.value*r.factor;
      box.append(el('small','fsi-beforeafter',(r.a.kind==='estimated'?'≈ ':'')+fmt(x)+' → '+(r.b.kind==='estimated'?'≈ ':'')+fmt(y)+' '+unit));
      if(r.estimated)box.append(el('small','fsi-range-note',v.range+': '+signed(r.lo)+' … '+signed(r.hi)+' '+unit));
      return box;
     };
     const periods=add(el('div','fsi-periods'),period(row,v.week),period(mon,v.month));
     // Two bars use the same maximum within this metric; no cross-nutrient scale.
     const max=Math.max(row.a.value,row.b.value);
     const bars=el('div','fsi-bars');
     for(const [side,ev] of [[v.before,row.a],[v.after,row.b]]){
      const track=el('span','fsi-track'),bar=el('i','');bar.style.width=(max?100*ev.value/max:0)+'%';track.append(bar);
      const name=el('span','fsi-bar-label',side);const val=el('span','fsi-bar-value',(ev.kind==='estimated'?'≈ ':'')+fmt(ev.value*row.factor)+' '+unit);
      bars.append(add(el('div','fsi-bar-row'),name,track,val));
     }
     const foot=el('p','fsi-metric-foot',v.each+': '+(entry.serving.estimated?'≈ ':'')+signed(entry.serving.delta)+' '+unit+' · '+v.before+': '+kind(row.a)+' · '+v.after+': '+kind(row.b));
     return add(metric,heading,periods,bars,foot);
    };
    for(const tone of ['advantage','tradeoff','uncertain','neutral','same']){
     const items=rows.filter(r=>r.tone===tone);if(!items.length)continue;
     const group=add(el('section','fsi-group fsi-tone-'+tone),el('h4','fsi-group-title',v[tone]));
     const grid=el('div','fsi-metric-grid');for(const entry of items)grid.append(renderMetric(entry));group.append(grid);frag.append(group);
    }
    if(counts.missing){const missing=add(el('div','fsi-missing'),el('strong','',v.missing+': '+rows.filter(r=>r.tone==='missing').map(r=>metricName(r.key)).join(', ')),el('p','fsi-note',v.notComplete));frag.append(missing);}
    if(!known)frag.append(el('p','fsi-status',v.noData));
    results.replaceChildren(frag);
   }
   draw();
   // Render known values immediately; add peer estimates without blocking.
   if(needs(a)||needs(b)){
    peerStatus.textContent=v.loadingPeers;
    peerPool(a,b,localPeers).then(pool=>{
     if(!panel.isConnected||renderId!==token)return;
     left=evidence(a,pool);right=evidence(b,pool);peerStatus.textContent='';
     for(const [key,en,gr,unit] of METRICS)for(const [side,values] of [[v.before,left],[v.after,right]]){
      const ev=values[key];if(ev?.kind!=='estimated')continue;
      const list=el('ul','fsi-peers');
      for(const p of ev.peers){const li=el('li',''),link=el('a','',p.name);link.href='https://world.openfoodfacts.org/product/'+encodeURIComponent(p.code);link.target='_blank';link.rel='noopener noreferrer';li.append(link,document.createTextNode(' · '+fmt(p.value)+' '+unit+' / 100 '+a.basis+' · '+date(p.date)));list.append(li);}
      peerDetails.append(el('h4','fsi-peer-title',metricName(key)+' · '+side),list);
     }
     peerDetails.hidden=!peerDetails.querySelector('ul');draw();
    }).catch(()=>{if(panel.isConnected&&renderId===token)peerStatus.textContent='';});
   }
  }
  render();
 }catch{
  if(!panel.isConnected)return;
  panel.replaceChildren(el('p','fsi-status',t.error));const retry=makeButton(t.retry,'fsi-confirm');retry.addEventListener('click',()=>mountImpact(panel,{baseCode,swapCode,local,localPeers,language}),{once:true});panel.append(retry);
 }
}
