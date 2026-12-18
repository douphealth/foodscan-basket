/* Lazy product swap simulator. Uses existing sources; never changes grades or allergy decisions.
 * 108.7 (UI revision 12): the Swap Lab leads with what the switch means at the shopper's own portion: one large change for the chosen
 * period (average day, 7 days, 30 days, a year), the same change as a share of the EU reference intake printed on packs, sugar cubes and
 * teaspoons of salt, a scorecard of every comparable nutrient, the cumulative chart, and "Track this swap" for the Home tracker. */
import {METRICS,basisOK,reportedOK,nutritionEvidence,impactPeriods,confirmImpactBasis,projectionScale,PERIODS,PERIOD_DAYS,REFERENCE_INTAKE,RI_SOURCE,referenceShare,leadNutrient,sugarCubes,SUGAR_CUBE_G,SALT_TSP_G,gradeSteps} from './swap-impact-core-v1.mjs';
import {SUGAR_SOURCE,sugarScale} from './daily-v98-core.mjs';
import {TRACK_KEY,trackSwap,untrackSwap,validSwaps,swapId} from './swap-tracker-core-v1.mjs';
import {parseProduct,dataQuality,validBarcode,ns23Kinds,photoSet,assessGrade} from './assets/domain-v111.mjs';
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
  updated:'Record updated',
  snapshot:'Catalogue snapshot',
  caution:'Check both packs for ingredients and allergens. Less sugar does not mean a product fits your diet.',
  counterMissing:'Some priority nutrients are missing or uncertain.', full:'Open full comparison',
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
  updated:'Ενημέρωση εγγραφής',
  snapshot:'Στιγμιότυπο καταλόγου',
  caution:'Έλεγξε συστατικά και αλλεργιογόνα και στις δύο συσκευασίες. Λιγότερα σάκχαρα δεν σημαίνει ότι το προϊόν ταιριάζει στη διατροφή σου.',
  counterMissing:'Κάποια θρεπτικά στοιχεία λείπουν ή δεν είναι βέβαια.', full:'Άνοιξε την πλήρη σύγκριση',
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
  from:'CURRENT', to:'ALTERNATIVE', missing:'Not comparable', before:'Current', after:'Alternative',
  mixed:'Label + database', confirmed:'Source · unit confirmed by you',
  verify:'Check the nutrition label',
  verifyIntro:'The database has not confirmed the unit for these values. Compare ALL listed numbers with the package’s per-100 column before selecting its unit. If they do not match, do not confirm.',
  verifyG:'Numbers match per 100 g', verifyML:'Numbers match per 100 ml',
  verified:'Unit confirmed for this scenario only',
  verifyFail:'The record cannot be confirmed here. Open the product and enter the actual label values.',
  unmatched:'Different units: equal-quantity comparisons are not possible.',
  loadingPeers:'Checking similar-food evidence for missing nutrients…',
  goals:'Advantages assume a goal of less total sugars, saturated fat or salt, or more protein or fibre. Energy, total fat and carbohydrates are goal-dependent. No overall health verdict is made.',
  amount:'Amount each time', frequency:'Times per week',
  invalid:'Enter 1–1,000 g/ml and 1–21 whole occasions per week.',
  verifyAction:'Open product / check label', reset:'Reset label confirmation',
 },
 el:{
  from:'ΤΟ ΠΡΟΪΟΝ ΣΟΥ', to:'ΕΝΑΛΛΑΚΤΙΚΟ', missing:'Μη συγκρίσιμο', before:'Τρέχον', after:'Εναλλακτικό',
  mixed:'Ετικέτα + βάση', confirmed:'Πηγή · επιβεβαίωση μονάδας',
  verify:'Έλεγξε τη διατροφική ετικέτα',
  verifyIntro:'Η βάση δεν επιβεβαιώνει τη μονάδα. Σύγκρινε ΟΛΕΣ τις τιμές με τη στήλη ανά 100 της συσκευασίας πριν επιλέξεις μονάδα. Αν δεν ταιριάζουν, μην επιβεβαιώσεις.',
  verifyG:'Οι τιμές συμφωνούν ανά 100 g', verifyML:'Οι τιμές συμφωνούν ανά 100 ml',
  verified:'Μονάδα επιβεβαιωμένη μόνο για αυτό το σενάριο',
  verifyFail:'Δεν μπορεί να επιβεβαιωθεί εδώ. Άνοιξε το προϊόν και καταχώρισε τις πραγματικές τιμές ετικέτας.',
  unmatched:'Διαφορετικές μονάδες: δεν γίνεται σύγκριση ίσης ποσότητας.',
  loadingPeers:'Έλεγχος παρόμοιων προϊόντων για ελλιπή στοιχεία…',
  goals:'Τα πλεονεκτήματα υποθέτουν στόχο για λιγότερα συνολικά σάκχαρα, κορεσμένα λιπαρά ή αλάτι, ή περισσότερη πρωτεΐνη ή φυτικές ίνες. Ενέργεια, λίπος και υδατάνθρακες εξαρτώνται από τον στόχο. Δεν αποτελεί συνολική αξιολόγηση υγείας.',
  amount:'Ποσότητα ανά φορά', frequency:'Φορές ανά εβδομάδα',
  invalid:'Εισήγαγε 1–1.000 g/ml και 1–21 ακέραιες φορές ανά εβδομάδα.',
  verifyAction:'Άνοιξε το προϊόν / έλεγξε ετικέτα', reset:'Αναίρεση επιβεβαίωσης',
 }
};
const U={
 en:{
  mark:'The swap lab', title:'What changes if you switch?', intro:'The difference at the amount you actually eat or drink.',
  period:{day:'Avg. day',week:'7 days',month:'30 days',year:'1 year'},
  under:{day:'on an average day',week:'every 7 days',month:'every 30 days',year:'over a year'},
  periods:'Choose a time period', less:'less', more:'more', none:'No change', same:'No change',
  relative:(n,dir)=>n+'% '+dir+' than now',
  riOf:(name)=>'of the daily '+name.toLowerCase()+' reference intake',
  riNote:(ri,unit)=>'EU reference intake: '+ri+' '+unit+' a day',
  riFibre:'EFSA adequate intake: 25 g a day',
  riOver:x=>'×'+x+' a day’s reference',
  cubes:n=>'≈ '+n+' sugar '+(n===1?'cube':'cubes')+' ('+SUGAR_CUBE_G+' g each)',
  cubesEach:n=>'each block = '+n+' cubes',
  tsp:x=>'≈ '+x+' teaspoon'+(x==='1'?'':'s')+' of salt',
  kcalDays:x=>'≈ '+x+' days of a 2,000 kcal reference diet',
  pattern:'Your pattern', example:'Example pattern', change:'Change', done:'Done',
  each:'each time', times:n=>n===1?'once a week':n+'× a week',
  perSwap:(amount,diff)=>'At '+amount+': '+diff+' per swap.',
  dayNote:'An average day spreads your weekly pattern over 7 days. A month is 30 such days and a year 365: projections of the same habit, not a forecast.',
  chartTitle:'Running total',axisValue:'Total',axisTime:'Days',
  gap:'difference',zeroTotals:'Both totals are zero',sameTotals:'The lines overlap',
  score:'Every nutrient at your portion', scoreSub:'Bar: the change as a share of the daily reference intake',
  verdict:(a,t)=>(a?a+' '+(a===1?'advantage':'advantages'):'No advantage')+' · '+(t?t+' '+(t===1?'trade-off':'trade-offs'):'no trade-off')+' for the usual goals',
  notComparable:'Not comparable', estimated:'est.',
  upgrade:(f,t,s)=>'Nutri-Score '+f+' → '+t+(s>0?' · '+s+(s===1?' grade':' grades')+' better':s<0?' · '+(-s)+(-s===1?' grade':' grades')+' lower':' · same grade'),
  track:'Track this swap', tracking:'Tracked on Home', update:'Update tracked portion', untrack:'Stop tracking',
  trackSub:'Then tap “Swapped today” on Home, or log the alternative in your check-in, to see what you actually avoid each day, week and month.',
  trackedSub:'Open Home to check in: every swap you make adds to your daily, weekly and monthly totals.',
  trackFail:'Could not save on this device (storage full or blocked).', home:'Open Home',
  sugarBand:'UK per-100 sugar level', low:'Low', medium:'Medium', high:'High', notRated:'No sugar band: check the label and food type.',
  sugarHeading:'From the label', scale:'Only the per-100 thresholds are shown, not the full pack rating. A large labelled portion can also count as high.',
  total:'Total sugars include naturally occurring sugars. Added and free sugars cannot be inferred.',
  missingSugar:'Check both labels. No sugar projection is possible from these records.',
  method:'How this was calculated', peers:'Similar foods, not these products', noPeers:'No reliable peer group is available.',
  peerText:'Missing values stay out of the graph. For context only, compare the median and middle 80% of similar records per 100',
  saved:'Saved copy. The latest source could not be checked. Verify the package before relying on these figures.',
  noMetric:'Not enough label data for a projection. Pick another nutrient or check both packs.',
  notAvailable:'Not reported', labelDate:'Your entry', source:'Open Food Facts', updatedAt:'Record updated', snapshot:'Catalogue snapshot', unknown:'date unavailable',
  switch:'Reverse products', choose:'Explore a nutrient',
  offline:'Both product records are needed. Reconnect or open each product first.',
  formula:'Change = (alternative − current) per 100 × your amount ÷ 100, repeated by your times per week. Missing values are never counted as zero.',
 },
 el:{
  mark:'Εργαστήριο σύγκρισης', title:'Τι αλλάζει αν το αντικαταστήσεις;', intro:'Η διαφορά στην ποσότητα που όντως τρως ή πίνεις.',
  period:{day:'Μ.Ο. ημέρας',week:'7 ημέρες',month:'30 ημέρες',year:'1 χρόνος'},
  under:{day:'σε μια μέση ημέρα',week:'κάθε 7 ημέρες',month:'κάθε 30 ημέρες',year:'σε έναν χρόνο'},
  periods:'Διάλεξε περίοδο', less:'λιγότερο', more:'περισσότερο', none:'Καμία αλλαγή', same:'Καμία αλλαγή',
  relative:(n,dir)=>n+'% '+dir+' από τώρα',
  riOf:(name)=>'της ημερήσιας πρόσληψης αναφοράς ('+name.toLowerCase()+')',
  riNote:(ri,unit)=>'Πρόσληψη αναφοράς ΕΕ: '+ri+' '+unit+' την ημέρα',
  riFibre:'Επαρκής πρόσληψη EFSA: 25 g την ημέρα',
  riOver:x=>'×'+x+' της ημερήσιας αναφοράς',
  cubes:n=>'≈ '+n+' '+(n===1?'κύβος':'κύβοι')+' ζάχαρης ('+SUGAR_CUBE_G+' g ο καθένας)',
  cubesEach:n=>'κάθε μπλοκ = '+n+' κύβοι',
  tsp:x=>'≈ '+x+' κουταλάκι'+(x==='1'?'':'α')+' αλάτι',
  kcalDays:x=>'≈ '+x+' ημέρες διατροφής αναφοράς 2.000 kcal',
  pattern:'Η χρήση σου', example:'Ενδεικτική χρήση', change:'Αλλαγή', done:'Τέλος',
  each:'ανά φορά', times:n=>n===1?'μία φορά την εβδομάδα':n+'× την εβδομάδα',
  perSwap:(amount,diff)=>'Στα '+amount+': '+diff+' ανά αλλαγή.',
  dayNote:'Η μέση ημέρα μοιράζει τη χρήση της εβδομάδας σε 7 ημέρες. Ο μήνας είναι 30 τέτοιες ημέρες και ο χρόνος 365: προβολές της ίδιας συνήθειας, όχι πρόβλεψη.',
  chartTitle:'Σωρευτικό σύνολο',axisValue:'Σύνολο',axisTime:'Ημέρες',
  gap:'διαφορά',zeroTotals:'Και τα δύο σύνολα είναι μηδέν',sameTotals:'Οι γραμμές συμπίπτουν',
  score:'Όλα τα θρεπτικά στην ποσότητά σου', scoreSub:'Μπάρα: η αλλαγή ως ποσοστό της ημερήσιας πρόσληψης αναφοράς',
  verdict:(a,t)=>(a?a+' '+(a===1?'πλεονέκτημα':'πλεονεκτήματα'):'Κανένα πλεονέκτημα')+' · '+(t?t+' '+(t===1?'μειονέκτημα':'μειονεκτήματα'):'κανένα μειονέκτημα')+' για τους συνήθεις στόχους',
  notComparable:'Μη συγκρίσιμο', estimated:'εκτ.',
  upgrade:(f,t,s)=>'Nutri-Score '+f+' → '+t+(s>0?' · '+s+(s===1?' βαθμίδα':' βαθμίδες')+' καλύτερο':s<0?' · '+(-s)+(-s===1?' βαθμίδα':' βαθμίδες')+' χαμηλότερο':' · ίδιος βαθμός'),
  track:'Παρακολούθησε αυτή την αλλαγή', tracking:'Σε παρακολούθηση στην Αρχική', update:'Ενημέρωση ποσότητας', untrack:'Διακοπή παρακολούθησης',
  trackSub:'Μετά πάτα «Το άλλαξα σήμερα» στην Αρχική ή κατέγραψε το εναλλακτικό στο check-in, για να βλέπεις τι πραγματικά γλιτώνεις κάθε ημέρα, εβδομάδα και μήνα.',
  trackedSub:'Άνοιξε την Αρχική για check-in: κάθε αλλαγή που κάνεις προστίθεται στα σύνολα ημέρας, εβδομάδας και μήνα.',
  trackFail:'Δεν αποθηκεύτηκε σε αυτή τη συσκευή (γεμάτη ή μπλοκαρισμένη μνήμη).', home:'Άνοιξε την Αρχική',
  sugarBand:'Επίπεδο σακχάρων ΗΒ ανά 100', low:'Χαμηλά', medium:'Μέτρια', high:'Υψηλά', notRated:'Χωρίς ένδειξη: έλεγξε την ετικέτα και την κατηγορία.',
  sugarHeading:'Από την ετικέτα', scale:'Δείχνουμε μόνο τα όρια ανά 100, όχι την πλήρη ένδειξη συσκευασίας. Μια μεγάλη αναγραφόμενη μερίδα επίσης μπορεί να χαρακτηριστεί υψηλή.',
  total:'Τα συνολικά σάκχαρα περιλαμβάνουν και τα φυσικά. Δεν δείχνουν πόσα είναι πρόσθετα ή ελεύθερα.',
  missingSugar:'Έλεγξε τις δύο ετικέτες. Τα στοιχεία δεν αρκούν για προβολή σακχάρων.',
  method:'Πώς υπολογίζεται', peers:'Παρόμοια τρόφιμα, όχι τα ίδια προϊόντα', noPeers:'Δεν υπάρχουν αρκετά συγκρίσιμα στοιχεία.',
  peerText:'Οι άγνωστες τιμές μένουν εκτός γραφήματος. Ενδεικτικά μόνο: διάμεσος και κεντρικό 80% παρόμοιων προϊόντων ανά 100',
  saved:'Αποθηκευμένη εγγραφή. Η πηγή δεν ανανεώθηκε. Έλεγξε τη συσκευασία πριν βασιστείς στα στοιχεία.',
  noMetric:'Δεν επαρκούν τα στοιχεία. Διάλεξε άλλο θρεπτικό στοιχείο ή έλεγξε τις συσκευασίες.',
  notAvailable:'Δεν αναφέρεται', labelDate:'Καταχώριση', source:'Open Food Facts', updatedAt:'Ενημέρωση εγγραφής', snapshot:'Στιγμιότυπο καταλόγου', unknown:'άγνωστη ημερομηνία',
  switch:'Αντιστροφή προϊόντων', choose:'Διάλεξε θρεπτικό στοιχείο',
  offline:'Χρειάζονται και οι δύο εγγραφές. Σύνδεσου ξανά ή άνοιξε πρώτα κάθε προϊόν.',
  formula:'Αλλαγή = (εναλλακτικό − τρέχον) ανά 100 × η ποσότητά σου ÷ 100, επί τις φορές την εβδομάδα. Οι ελλιπείς τιμές δεν μετρούν ποτέ ως μηδέν.',
 }
};
// Nutrients in the order a shopper reads them: the three to limit, energy, the two to get more of, then the goal-dependent ones.
const SCORE_ORDER=['sugars','saturatedFat','salt','kcal','fiber','protein','fat','carbohydrates'];
const NS='http://www.w3.org/2000/svg';
const svg=(tag,attrs={})=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
const reduced=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Greek "less/more" agrees with the nutrient before it ("λιγότερα σάκχαρα", "λιγότερο αλάτι", "λιγότερη ενέργεια", "λιγότερες φυτικές ίνες").
const EL_AGREE={kcal:['λιγότερη','περισσότερη'],sugars:['λιγότερα','περισσότερα'],saturatedFat:['λιγότερα','περισσότερα'],salt:['λιγότερο','περισσότερο'],
 protein:['λιγότερη','περισσότερη'],fiber:['λιγότερες','περισσότερες'],fat:['λιγότερα','περισσότερα'],carbohydrates:['λιγότερους','περισσότερους']};
const todayKey=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
const readTracked=()=>{try{return validSwaps(JSON.parse(localStorage.getItem(TRACK_KEY)||'[]'));}catch{return [];}};
const writeTracked=list=>{try{localStorage.setItem(TRACK_KEY,JSON.stringify(list));return true;}catch{return false;}};
let chartSeq=0;
/* The grade shown on the product cards: the same rule as the check-in (published or calculated letter; else the shopper's label letter). */
function gradeOf(p){
 try{const g=assessGrade(p);if(g?.status!=='withheld'&&['reported','estimated'].includes(g?.status)&&/^[A-E]$/.test(String(g.grade||'')))return {letter:g.grade,estimated:g.status==='estimated'};}catch{}
 return /^[A-E]$/.test(String(p?.labelGrade||''))?{letter:p.labelGrade,estimated:true}:null;
}

// The text values are the accessible rendering. The SVG adds a visual comparison on a fixed zero-based axis, so changing period cannot
// rescale the apparent gap within the 30-day view; the year view has its own 365-day axis.
function projectionChart(entry,period,unit,fmt,axisNumber,v,u){
 const horizon=period==='year'?365:30, row=period==='year'?entry.year:entry.month, at=PERIOD_DAYS[period];
 const total=ev=>ev.value*row.factor;
 const values=[total(row.a),total(row.b)], maximum=Math.max(...values), {top,ticks}=projectionScale(maximum);
 const W=320,H=150,L=4,R=W-4,T=12,B=H-14;
 const X=day=>L+(R-L)*day/horizon, Y=(value,day)=>B-(B-T)*value/top*day/horizon;
 const id='fsi-g'+(++chartSeq), matching=values[0]===values[1];
 const plot=svg('svg',{viewBox:`0 0 ${W} ${H}`,preserveAspectRatio:'none','aria-hidden':'true',focusable:'false',class:'fsi-plot'});
 const defs=svg('defs'), grad=svg('linearGradient',{id,x1:0,y1:0,x2:0,y2:1});
 grad.append(svg('stop',{offset:'0%','stop-color':'var(--fsi-plot-alternate)','stop-opacity':.34}),svg('stop',{offset:'100%','stop-color':'var(--fsi-plot-alternate)','stop-opacity':.06}));
 defs.append(grad);plot.append(defs);
 for(const value of ticks){const y=Y(value,horizon);plot.append(svg('line',{x1:L,x2:R,y1:y,y2:y,stroke:'var(--fsi-plot-grid)','stroke-width':value===0?1.3:.8,'vector-effect':'non-scaling-stroke'}));}
 const xs=horizon===30?[0,7,14,21,30]:[0,91,182,273,365];
 for(const day of xs)plot.append(svg('line',{x1:X(day),x2:X(day),y1:T,y2:B,stroke:'var(--fsi-plot-grid)','stroke-dasharray':'2 5','vector-effect':'non-scaling-stroke'}));
 if(!matching)plot.append(svg('polygon',{points:`${X(0)},${B} ${X(horizon)},${Y(values[0],horizon)} ${X(horizon)},${Y(values[1],horizon)}`,fill:`url(#${id})`,class:'fsi-gap-area'}));
 const marker=X(Math.min(at,horizon));
 plot.append(svg('line',{x1:marker,x2:marker,y1:T-6,y2:B+2,stroke:'var(--fsi-plot-marker)','stroke-dasharray':'3 3','stroke-width':1.2,'vector-effect':'non-scaling-stroke'}));
 for(const [i,value] of values.entries()){
  const color=i?'var(--fsi-plot-alternate)':'var(--fsi-plot-current)';
  const line=svg('line',{x1:X(0),x2:X(horizon),y1:Y(value,0),y2:Y(value,horizon),stroke:color,'vector-effect':'non-scaling-stroke','stroke-linecap':'round','stroke-width':i?3.2:2.2,class:i?'fsi-line-alt':'fsi-line-cur'});
  if(i===0&&!matching)line.setAttribute('stroke-dasharray','6 5');
  if(matching&&i===1)line.setAttribute('stroke-dasharray','2 7');
  plot.append(line);
 }
 const canvas=el('div','fsi-canvas');
 const xTicks=el('div','fsi-axis fsi-x-axis'), yTicks=el('div','fsi-axis fsi-y-axis');
 xTicks.setAttribute('aria-hidden','true');yTicks.setAttribute('aria-hidden','true');
 for(const day of xs){const tick=el('span',day===at?'fsi-axis-active':'',String(day));tick.style.left=X(day)/W*100+'%';xTicks.append(tick);}
 for(const value of ticks){const tick=el('span','',axisNumber(value));tick.style.top=Y(value,horizon)/H*100+'%';yTicks.append(tick);}
 // Values at the selected period, drawn as dots in HTML so they stay round at any width.
 for(const [i,value] of values.entries()){
  if(matching&&i===1)continue;
  const dot=el('i','fsi-dot '+(i?'fsi-dot-alt':'fsi-dot-cur'));dot.style.setProperty('--x',String(marker/W));dot.style.setProperty('--y',String(Y(value,Math.min(at,horizon))/H));dot.setAttribute('aria-hidden','true');canvas.append(dot);
 }
 // End labels at the right edge, kept apart when the totals are close.
 const ends=values.map((value,i)=>({i,y:Y(value,horizon)/H*100,value}));
 if(Math.abs(ends[0].y-ends[1].y)<24){const mid=Math.max(16,Math.min(84,(ends[0].y+ends[1].y)/2)),up=ends[0].value>=ends[1].value?0:1;ends[up].y=mid-12;ends[1-up].y=mid+12;}
 for(const e of ends){
  if(matching&&e.i===1)continue;
  const tag=el('span','fsi-end '+(e.i?'fsi-end-alt':'fsi-end-cur'));tag.style.setProperty('--y',String(Math.max(4,Math.min(96,e.y))/100));
  tag.append(el('small','',e.i?v.after:v.before),el('b','',fmt(e.value)+' '+unit));tag.setAttribute('aria-hidden','true');canvas.append(tag);
 }
 if(!matching){
  const gap=el('span','fsi-gap',(values[1]<values[0]?'−':'+')+fmt(Math.abs(values[1]-values[0]))+' '+unit);
  gap.style.setProperty('--x',String(X(horizon*.6)/W));gap.style.setProperty('--y',String(((Y(values[0],horizon*.6)+Y(values[1],horizon*.6))/2)/H));gap.setAttribute('aria-hidden','true');canvas.append(gap);
 }
 canvas.prepend(yTicks,plot);canvas.append(xTicks);
 if(matching)canvas.append(el('span','fsi-overlap',maximum===0?u.zeroTotals:u.sameTotals));
 const chart=el('div','fsi-chart');chart.setAttribute('role','img');
 const totals=r=>[v.before+' '+fmt(r.a.value*r.factor)+' '+unit,v.after+' '+fmt(r.b.value*r.factor)+' '+unit].join(', ');
 chart.setAttribute('aria-label',u.chartTitle+' ('+unit+'). '+PERIODS.map(key=>u.period[key]+': '+totals(entry[key])).join('. '));
 const head=add(el('div','fsi-chart-caption'),el('span','fsi-section-label',u.chartTitle+' · '+unit),
   add(el('span','fsi-legend'),add(el('span','fsi-key fsi-key-cur'),el('i',''),document.createTextNode(v.before)),add(el('span','fsi-key fsi-key-alt'),el('i',''),document.createTextNode(v.after))));
 const foot=add(el('div','fsi-chart-caption fsi-chart-axis'),el('span','',u.axisValue+' ('+unit+')'),el('span','',u.axisTime));
 return add(chart,head,canvas,foot);
}

/* A ring for "share of the daily reference intake" (capped at one full turn; more is written as ×n). */
function gauge(share,tone){
 const box=el('div','fsi-gauge fsi-tone-'+tone);box.setAttribute('aria-hidden','true');
 const r=26,c=2*Math.PI*r,f=Math.min(1,Math.abs(share));
 const s=svg('svg',{viewBox:'0 0 64 64'});
 s.append(svg('circle',{cx:32,cy:32,r,class:'fsi-gauge-track'}));
 const arc=svg('circle',{cx:32,cy:32,r,class:'fsi-gauge-arc','stroke-dasharray':`${(c*f).toFixed(2)} ${c.toFixed(2)}`,transform:'rotate(-90 32 32)'});
 s.append(arc);box.append(s);
 const pct=Math.abs(share)*100;
 box.append(el('b','',(pct>=10?Math.round(pct):pct>=1?Math.round(pct*10)/10:pct>0?'<1':0)+'%'));
 return box;
}

/* Sugar cubes for a sugar change: one block per cube up to 40, else blocks of 10 or 100 cubes. */
function cubesView(grams,u,numbers){
 const n=sugarCubes(grams);if(!n)return null;
 const each=n<=40?1:n<=400?10:100, blocks=Math.min(40,Math.ceil(n/each));
 const wrap=el('div','fsi-equiv fsi-equiv-cubes'), row=el('div','fsi-cubes'+(each>1?' fsi-cubes-big':''));row.setAttribute('aria-hidden','true');
 for(let i=0;i<blocks;i++){const cube=el('i','');cube.style.setProperty('--i',String(i));row.append(cube);}
 wrap.append(row,add(el('p',''),el('strong','',u.cubes(numbers.format(n))),each>1?el('small','',' · '+u.cubesEach(each)):''));
 return wrap;
}

export async function mountImpact(panel,{baseCode,swapCode,local,localPeers,placement='compare',language='en'}){
 const inline=placement==='product', greek=language==='el', t=greek?G:E, v=V[greek?'el':'en'], u=U[greek?'el':'en'], locale=greek?'el-GR':'en-GB';
 const numbers=new Intl.NumberFormat(locale,{maximumFractionDigits:2});
 const labelNumbers=new Intl.NumberFormat(locale,{maximumFractionDigits:5});
 const axisFormat=new Intl.NumberFormat(locale,{maximumSignificantDigits:3,notation:'compact'});
 const axisNumber=n=>axisFormat.format(n);
 const dates=new Intl.DateTimeFormat(locale,{dateStyle:'medium'});
 const fmt=n=>n>0&&n<.01?'<'+numbers.format(.01):numbers.format(n);
 // Rounded for reading (2.0 kg, 252 g, 3.6 g, 0.23 g); the exact value is in the accessible text and the scorecard title.
 const nice=(n,unit)=>{
  const a=Math.abs(n);
  if(a===0)return '0 '+unit;
  if(unit==='kcal')return new Intl.NumberFormat(locale,{maximumFractionDigits:0}).format(Math.max(1,Math.round(a)))+' kcal';
  if(a>=1000)return new Intl.NumberFormat(locale,{maximumFractionDigits:a>=10000?1:2}).format(a/1000)+' kg';
  const d=a>=10?0:a>=1?1:2;
  return a<.01?'<'+numbers.format(.01)+' '+unit:new Intl.NumberFormat(locale,{maximumFractionDigits:d}).format(a)+' '+unit;
 };
 const date=d=>Number.isFinite(d)&&d>0&&d<=Date.now()+86400000?dates.format(d):u.unknown;
 const metricName=key=>METRICS.find(m=>m[0]===key)?.[greek?2:1]||key;
 const unitOf=key=>METRICS.find(m=>m[0]===key)[3];
 const kind=x=>x.kind==='label'?t.label:x.kind==='mixed'?v.mixed:x.kind==='confirmed'?v.confirmed:t.recorded;
 const makeButton=(label,cls='fsi-chip')=>{const b=el('button',cls,label);b.type='button';return b;};
 const external=(text,url,cls='fsi-source')=>{const link=el('a',cls,text);link.href=url;link.target='_blank';link.rel='noopener noreferrer';return link;};
 const diff=row=>row.delta===0?u.same:nice(row.delta,unitOf(row.key))+' '+(row.delta<0?u.less:u.more);
 const exact=row=>row.delta===0?u.same:fmt(Math.abs(row.delta))+' '+unitOf(row.key)+' '+(row.delta<0?u.less:u.more);
 panel.replaceChildren();panel.setAttribute('aria-label',u.title);
 panel.classList.toggle('fsi-inline',inline);
 const status=el('p','fsi-status',t.loading);status.setAttribute('role','status');
 if(inline)panel.append(el('h3','fsi-title',u.title));
 panel.append(status);
 let rawA,rawB,a,b,amount,frequency=7,selected=null,period='week',edited=false;
 try{
  [rawA,rawB]=await Promise.all([getProduct(baseCode,local),getProduct(swapCode,local)]);
  if(!status.isConnected)return;
  if(!rawA||!rawB||gtin(rawA.barcode)!==gtin(baseCode)||gtin(rawB.barcode)!==gtin(swapCode))throw Error('missing');
  a=rawA;b=rawB;
  const per100Nodes=[];
  const header=()=>{
   per100Nodes.length=0;
   const title=add(el('div',''),el('span','fsi-eyebrow',u.mark),el('h3','fsi-title',u.title),el('p','fsi-sub',u.intro));
   const head=add(el('header','fsi-head'),add(el('div','fsi-headline'),title));
   const grades=[gradeOf(a),gradeOf(b)];
   const product=(p,label,g,i)=>{
    const box=el('div','fsi-product'+(i?' fsi-product-alt':''));const image=photoSet(p.image).src;
    const visual=el('div','fsi-product-visual');
    if(image){
     const pic=el('img','fsi-photo');pic.src=image;pic.alt='';pic.loading='lazy';pic.decoding='async';pic.width=52;pic.height=52;
     pic.referrerPolicy='no-referrer';pic.addEventListener('error',()=>pic.remove(),{once:true});visual.append(pic);
    }
    if(g){const badge=el('span','fsi-grade fsi-grade-'+g.letter,g.letter);badge.title='Nutri-Score '+g.letter+(g.estimated?' ('+u.estimated+')':'');
     badge.setAttribute('aria-label','Nutri-Score '+g.letter+(g.estimated?' ('+u.estimated+')':''));if(g.estimated)badge.classList.add('fsi-grade-est');visual.append(badge);}
    const info=add(el('div','fsi-product-text'),el('small','fsi-kicker',label),el('strong','fsi-name',p.name||p.barcode));
    const per=el('span','fsi-per100');per100Nodes[i]=per;info.append(per);
    const src=el('small','fsi-source fsi-source-time');
    if(p.provenance!=='local'&&!p.labelOnly){
     src.append(external(u.source,'https://world.openfoodfacts.org/product/'+encodeURIComponent(p.barcode)),document.createTextNode(' · '+(p.sourceModified||!p.catalogueSnapshot?.exportedAt?date(p.sourceModified):u.snapshot+': '+date(p.catalogueSnapshot.exportedAt))));
     info.append(src);
    }
    if(p.provenance==='local'||p.labelPhoto)info.append(el('small','fsi-source fsi-source-time',u.labelDate+': '+date(p.labelAt)));
    if(p.impactBasisConfirmed)info.append(el('small','fsi-source',v.verified));
    return add(box,visual,info);
   };
   const swap=makeButton('','fsi-reverse');swap.setAttribute('aria-label',u.switch);swap.title=u.switch;
   swap.append(add(svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'}),svg('path',{d:'M5 9h13l-4-4M19 15H6l4 4',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'})));
   swap.addEventListener('click',()=>{[a,b]=[b,a];[rawA,rawB]=[rawB,rawA];render();panel.querySelector('.fsi-reverse')?.focus({preventScroll:true});});
   const pair=add(el('div','fsi-products'),product(a,v.from,grades[0],0),swap,product(b,v.to,grades[1],1));
   head.append(pair);
   if(grades[0]&&grades[1]){
    const steps=gradeSteps(grades[0].letter,grades[1].letter);
    const ribbon=el('p','fsi-upgrade fsi-upgrade-'+(steps>0?'up':steps<0?'down':'same'));
    ribbon.append(el('span','fsi-grade fsi-grade-'+grades[0].letter,grades[0].letter),el('span','fsi-upgrade-arrow','→'),el('span','fsi-grade fsi-grade-'+grades[1].letter,grades[1].letter),
      el('span','fsi-upgrade-text',u.upgrade(grades[0].letter,grades[1].letter,steps)+(grades[0].estimated||grades[1].estimated?' ('+u.estimated+')':'')));
    ribbon.firstChild.setAttribute('aria-hidden','true');ribbon.children[1].setAttribute('aria-hidden','true');ribbon.children[2].setAttribute('aria-hidden','true');
    head.append(ribbon);
   }
   return head;
  };
  function render(){
   const blocked=message=>panel.replaceChildren(...(inline?[el('h3','fsi-title',u.title)]:[]),el('p','fsi-status',message));
   if(!profileOK(a)||!profileOK(b)){blocked(t.restricted);return;}
   if(!recordOK(a)||!recordOK(b)||gtin(a.barcode)===gtin(b.barcode)){blocked(t.blocked);return;}
   panel.replaceChildren(header());
   if(inline)panel.append(el('p','fsi-early-caution',t.caution));
   if(a.impactStale||b.impactStale)panel.append(el('p','fsi-status fsi-warning',u.saved));
   // Unconfirmed values are not multiplied. Verify the actual per-100 label first;
   // only the scenario copy changes, not the stored source, price or grade.
   if(!basisOK(a)||!basisOK(b)){
    const check=add(el('section','fsi-verify'),el('h4','',v.verify),el('p','fsi-note',v.verifyIntro));
    for(const [side,p] of [['a',a],['b',b]]){
     if(basisOK(p))continue;
     const box=add(el('div','fsi-verify-product'),el('strong','',p.name||p.barcode));
     const values=METRICS.filter(([k])=>typeof p.nutrition?.[k]==='number'&&Number.isFinite(p.nutrition[k])&&p.nutrition[k]>=0);
     if(values.length)box.append(el('p','fsi-label-values',values.map(([k,en,gr,un])=>metricName(k)+': '+labelNumbers.format(p.nutrition[k])+' '+un).join(' · ')));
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
    const reset=makeButton(v.reset);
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
   const bands=[a,b].map(p=>sugarScale(p,ns23Kinds(p))), band=bands[0]||bands[1];

   /* ---- controls: portion and weekly pattern ---- */
   const controls=el('div','fsi-controls');
   const field=(label,initial,min,max,unit,presets,onChange)=>{
    const wrap=el('div','fsi-control'), labelNode=el('label','fsi-control-label',label);
    const input=el('input','fsi-input');input.type='number';input.inputMode=unit?'decimal':'numeric';
    input.min=String(min);input.max=String(max);input.step=unit?'any':'1';input.value=Number.isFinite(initial)?String(initial):'';
    const line=add(el('span','fsi-control-line'),input,el('span','fsi-input-unit',unit||'×'));labelNode.append(line);wrap.append(labelNode);
    const chips=el('div','fsi-chips');chips.setAttribute('role','group');chips.setAttribute('aria-label',label);
    function update(){
     for(const chip of chips.children)chip.setAttribute('aria-pressed',String(Number(chip.dataset.value)===input.valueAsNumber));
     input.setAttribute('aria-invalid',String(!input.value||!input.validity.valid));
     edited=true;onChange(input.valueAsNumber);draw();
    }
    for(const n of presets){
     const button=makeButton(String(n)+(unit?' '+unit:'×'));button.dataset.value=String(n);button.setAttribute('aria-pressed',String(n===initial));
     button.setAttribute('aria-label',label+': '+n+(unit?' '+unit:''));
     button.addEventListener('click',()=>{input.value=String(n);update();});chips.append(button);
    }
    wrap.append(chips);input.addEventListener('input',update);return wrap;
   };
   const portionPresets=a.basis==='ml'?[...new Set([sourceServing?a.servingAmount:null,250,330,500].filter(Boolean))].slice(0,4):[...new Set([sourceServing?a.servingAmount:null,30,50,100].filter(Boolean))].slice(0,4);
   controls.append(field(v.amount,amount,1,1000,a.basis,portionPresets,n=>amount=n),field(v.frequency,frequency,1,21,'',[1,3,7,14],n=>frequency=n));
   const portionCard=add(el('details','fsi-portion'),el('summary','',u.change),controls);
   const assumption=el('div','fsi-assumption');

   /* ---- the hero: one change, one period ---- */
   const graph=el('section','fsi-graph');
   const periods=el('div','fsi-periods');periods.setAttribute('role','group');periods.setAttribute('aria-label',u.periods);
   for(const horizon of PERIODS){
    const button=makeButton('','fsi-period');button.dataset.horizon=horizon;
    button.append(el('span','fsi-period-label',u.period[horizon]),el('strong','fsi-delta'),el('span','fsi-dir'));
    button.addEventListener('click',()=>{period=horizon;draw();});periods.append(button);
   }
   const live=el('div','fsi-live');live.setAttribute('role','status');live.setAttribute('aria-atomic','true');
   const bars=el('div','fsi-bars'), foot=el('p','fsi-metric-foot');
   graph.append(periods,live,add(el('div','fsi-pattern'),assumption,portionCard),bars,foot);

   /* ---- scorecard ---- */
   const scorecard=el('section','fsi-scorecard');

   /* ---- track ---- */
   const track=el('section','fsi-track');

   /* ---- details: method, sugar label, notes ---- */
   const details=el('details','fsi-details');
   const evidenceRow=el('p','fsi-evidence fsi-note');evidenceRow.hidden=true;
   const sugarCard=el('div','fsi-sugars');
   sugarCard.append(add(el('div','fsi-sugar-top'),el('span','fsi-section-label',u.sugarHeading),external(u.sugarBand,SUGAR_SOURCE)));
   const pairRow=el('div','fsi-sugar-pair');
   for(const [i,ev] of [left.sugars,right.sugars].entries()){
    const level=bands[i]?.level, label=el('div','fsi-band');
    label.append(el('span','fsi-band-side',i?v.after:v.before),el('strong','',ev?labelNumbers.format(ev.value)+' g / 100 '+a.basis:u.notAvailable||'—'));
    if(level)label.append(el('span','fsi-level fsi-level-'+level,u[level]));
    pairRow.append(label);
   }
   sugarCard.append(pairRow);
   if(band)sugarCard.append(el('p','fsi-note',u.low+' ≤ '+fmt(band.low)+' g · '+u.high+' > '+fmt(band.high)+' g / 100 '+a.basis));
   if(!left.sugars||!right.sugars)sugarCard.append(el('p','fsi-note',u.missingSugar));
   else if(!bands.every(Boolean))sugarCard.append(el('p','fsi-note',u.notRated));
   sugarCard.append(el('p','fsi-note',u.total),el('p','fsi-note',u.scale));
   const riLink=external(u.riNote(REFERENCE_INTAKE.sugars,'g').replace(/:.*/,''),RI_SOURCE);
   details.append(el('summary','',u.method),evidenceRow,el('p','fsi-note',u.formula),el('p','fsi-note',u.dayNote),
     add(el('p','fsi-note'),riLink,document.createTextNode(': '+Object.entries(REFERENCE_INTAKE).filter(([k])=>k!=='fiber').map(([k,x])=>metricName(k)+' '+x+' '+unitOf(k)).join(' · ')+'. '+u.riFibre+'.')),
     sugarCard,el('p','fsi-note',v.goals),el('p','fsi-note',t.note));
   if(a.impactBasisConfirmed||b.impactBasisConfirmed)details.append(resetBasis());
   panel.append(graph,scorecard,track,details);
   if(inline){
    const link=el('a','fsi-full-compare',t.full);
    link.href='#/compare/'+encodeURIComponent(a.barcode)+'/'+encodeURIComponent(b.barcode);
    panel.append(link);
   }else panel.append(el('p','fsi-disclaimer',t.allergy));

   let shown=null;   // the hero's last number, for a short count between periods
   function countTo(node,from,to,unit,sign){
    const final=sign+nice(to,unit);
    if(reduced()||from==null||!Number.isFinite(from)||from===to){node.textContent=final;return;}
    const t0=performance.now(),dur=420;
    const step=now=>{
     if(!node.isConnected)return;
     const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3),x=from+(to-from)*e;
     node.textContent=k<1?sign+nice(x,unit):final;
     if(k<1)requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
   }
   function renderScorecard(entries){
    const adv=entries.filter(x=>x.tone==='advantage').length, trd=entries.filter(x=>x.tone==='tradeoff').length;
    const list=el('div','fsi-score-list');list.setAttribute('role','group');list.setAttribute('aria-label',u.choose);
    for(const key of SCORE_ORDER){
     const item=entries.find(x=>x.key===key);if(!item)continue;
     const row=item[period], missing=item.tone==='missing'||row?.delta==null;
     const button=makeButton('','fsi-score-row fsi-tone-'+(missing?'missing':item.tone));
     button.dataset.key=key;button.setAttribute('aria-pressed',String(key===selected));
     const share=missing?null:referenceShare(item);
     const barBox=el('span','fsi-score-bar');barBox.setAttribute('aria-hidden','true');
     if(share!=null&&share!==0){const fill=el('i',share<0?'fsi-neg':'fsi-pos');fill.style.setProperty('--w',(Math.min(1,Math.abs(share))*50).toFixed(2)+'%');barBox.append(fill);}
     const value=missing?u.notComparable:row.delta===0?u.same:(row.delta<0?'−':'+')+nice(row.delta,unitOf(key));
     const ri=share==null||share===0?'':(Math.abs(share)*100>=1?Math.round(Math.abs(share)*100):'<1')+'%';
     button.append(el('span','fsi-score-name',metricName(key)),barBox,el('span','fsi-score-val',value),el('span','fsi-score-ri',ri));
     button.title=missing?u.notComparable:exact(row);
     button.setAttribute('aria-label',metricName(key)+': '+(missing?u.notComparable:exact(row)+' · '+u.under[period]+(ri?' · '+ri+' '+u.riOf(metricName(key)):'')));
     if(missing)button.disabled=true;
     else button.addEventListener('click',()=>{selected=key;draw();panel.querySelector(`.fsi-score-row[data-key="${key}"]`)?.focus({preventScroll:true});});
     list.append(button);
    }
    scorecard.replaceChildren(add(el('div','fsi-overview'),add(el('div',''),el('h4','',u.score),el('p','fsi-score-sub',u.scoreSub)),el('span','fsi-period-tag',u.period[period])),
      el('p','fsi-verdict',u.verdict(adv,trd)),list);
   }
   function renderTrack(entries){
    const tracked=readTracked(), id=swapId(a.barcode,b.barcode), mine=tracked.find(x=>x.id===id);
    const ok=entries.some(x=>x.tone!=='missing'&&x.tone!=='uncertain')&&Number.isFinite(amount)&&amount>=1&&amount<=1000&&Number.isInteger(frequency)&&frequency>=1&&frequency<=21;
    const values=ev=>Object.fromEntries(Object.entries(ev).filter(([,x])=>x&&x.kind!=='estimated').map(([k,x])=>[k,x.value]));
    const save=()=>{
     const ga=gradeOf(a),gb=gradeOf(b);
     const next=trackSwap(readTracked(),{orig:{code:a.barcode,name:a.name,grade:ga?.letter},alt:{code:b.barcode,name:b.name,grade:gb?.letter},basis:a.basis,amount,frequency,numbers:{orig:values(left),alt:values(right)}},todayKey());
     if(!writeTracked(next)){msg.textContent=u.trackFail;return;}
     renderTrack(entries);track.querySelector('button')?.focus({preventScroll:true});
    };
    const msg=el('p','fsi-track-msg');msg.setAttribute('role','status');
    const icon=add(svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true',class:'fsi-track-icon'}),svg('path',{d:mine?'M5 12.5l4.2 4.2L19 7':'M12 5v14M5 12h14',fill:'none',stroke:'currentColor','stroke-width':2.4,'stroke-linecap':'round','stroke-linejoin':'round'}));
    const body=add(el('div','fsi-track-text'),el('strong','',mine?u.tracking:u.track),el('p','',mine?u.trackedSub:u.trackSub));
    const actions=el('div','fsi-track-actions');
    if(!mine){const go=makeButton(u.track,'fsi-track-go');go.disabled=!ok;go.addEventListener('click',save);actions.append(go);}
    else{
     if(mine.amount!==amount||mine.frequency!==frequency){const upd=makeButton(u.update,'fsi-track-go');upd.disabled=!ok;upd.addEventListener('click',save);actions.append(upd);}
     const home=el('a','fsi-track-home',u.home);home.href='#/';actions.append(home);
     const stop=makeButton(u.untrack,'fsi-track-stop');stop.addEventListener('click',()=>{writeTracked(untrackSwap(readTracked(),id));renderTrack(entries);track.querySelector('button')?.focus({preventScroll:true});});actions.append(stop);
    }
    track.className='fsi-track'+(mine?' fsi-track-on':'');
    track.replaceChildren(add(el('div','fsi-track-row'),icon,body),actions,msg);
   }
   function draw(){
    if(!profileOK(a)||!profileOK(b)){blocked(t.restricted);return;}
    const entries=impactPeriods(left,right,amount,frequency);
    if(!selected||!entries.some(x=>x.key===selected&&x.tone!=='missing'))selected=leadNutrient(entries);
    const focus=entries.find(x=>x.key===selected&&x.tone!=='missing');
    graph.className='fsi-graph fsi-tone-'+(focus?.tone||'missing');
    assumption.replaceChildren();
    if(entries.length)assumption.append(el('span','fsi-pattern-tag',edited?u.pattern:u.example),el('strong','',fmt(amount)+' '+a.basis+' '+u.each+' · '+u.times(frequency)));
    for(const [i,p] of [left,right].entries()){
     const node=per100Nodes[i];if(!node)continue;
     const ev=p[selected];node.textContent=ev?labelNumbers.format(ev.value)+' '+unitOf(selected)+' '+metricName(selected).toLowerCase()+' / 100 '+a.basis:'';
    }
    renderScorecard(entries);renderTrack(entries);
    scorecard.hidden=!entries.length;
    const visible=!!focus;
    periods.hidden=!visible;bars.hidden=!visible;foot.hidden=!visible;evidenceRow.hidden=!visible;
    if(!focus){
     live.replaceChildren(el('div','fsi-empty',entries.length?u.noMetric:v.invalid));
     bars.replaceChildren();shown=null;return;
    }
    const row=focus[period], unit=unitOf(selected), name=metricName(selected);
    for(const button of periods.children){
     const h=button.dataset.horizon, r=focus[h];
     button.setAttribute('aria-pressed',String(h===period));
     button.querySelector('.fsi-delta').textContent=r.delta===0?'0 '+unit:nice(r.delta,unit);
     button.querySelector('.fsi-dir').textContent=r.delta===0?u.none:r.delta<0?u.less:u.more;
     button.setAttribute('aria-label',u.period[h]+': '+exact(r)+' · '+name);
    }
    const direction=row.delta<0?u.less:u.more, sign=row.delta===0?'':row.delta<0?'−':'+';
    const big=el('strong','fsi-big');big.setAttribute('aria-hidden','true');
    countTo(big,shown,Math.abs(row.delta),unit,sign);shown=Math.abs(row.delta);
    const sr=el('span','fsi-sr',exact(row)+' · '+name+' · '+u.under[period]);
    const what=el('span','fsi-what',row.delta===0?u.none:(greek?(EL_AGREE[row.key]||[u.less,u.more])[row.delta<0?0:1]:direction)+' '+name.toLowerCase()+' · '+u.under[period]);
    const hero=add(el('div','fsi-hero'),add(el('div','fsi-hero-main'),el('span','fsi-digest-label',name),big,what,sr));
    // Relative change needs a real denominator; near-100% round trips do not replace the absolute change.
    const percent=row.a.value>0?Math.abs((row.b.value-row.a.value)/row.a.value)*100:NaN;
    if(row.delta!==0&&percent>=1&&percent<=100)hero.firstChild.append(el('small','fsi-relative',u.relative(percent<100?Math.min(99,Math.round(percent)):100,direction)));
    const share=referenceShare(focus);
    if(share!=null&&share!==0){
     const side=add(el('div','fsi-ri'),gauge(share,focus.tone),add(el('p',''),el('span','',Math.abs(share)>1?u.riOver(numbers.format(Math.round(Math.abs(share)*10)/10)):u.riOf(name)),el('small','',selected==='fiber'?u.riFibre:u.riNote(numbers.format(REFERENCE_INTAKE[selected]),unit))));
     hero.append(side);
    }
    const parts=[hero];
    if(selected==='sugars'&&row.delta!==0){const c=cubesView(Math.abs(row.delta),u,numbers);if(c)parts.push(c);}
    if(selected==='salt'&&row.delta!==0){const tsp=Math.abs(row.delta)/SALT_TSP_G;if(tsp>=.05)parts.push(add(el('div','fsi-equiv fsi-equiv-salt'),add(el('p',''),el('strong','',u.tsp(numbers.format(tsp>=10?Math.round(tsp):Math.round(tsp*10)/10))))));}
    if(selected==='kcal'&&row.delta!==0&&period!=='day'){const d=Math.abs(row.delta)/REFERENCE_INTAKE.kcal;if(d>=.1)parts.push(add(el('div','fsi-equiv fsi-equiv-kcal'),add(el('p',''),el('strong','',u.kcalDays(numbers.format(d>=10?Math.round(d):Math.round(d*10)/10))))));}
    if(selected==='sugars'&&bands.every(Boolean)&&bands[0].level!==bands[1].level){
     parts.push(add(el('div','fsi-band-ribbon'),el('span','',u.sugarBand),el('span','fsi-level fsi-level-'+bands[0].level,u[bands[0].level]),el('span','fsi-band-arrow','→'),el('span','fsi-level fsi-level-'+bands[1].level,u[bands[1].level])));
    }
    live.replaceChildren(...parts);
    bars.replaceChildren(projectionChart(focus,period,unit,fmt,axisNumber,v,u));
    foot.replaceChildren(el('strong','',u.perSwap(fmt(amount)+' '+a.basis,exact(focus.serving))));
    evidenceRow.textContent=name+' / 100 '+a.basis+' · '+v.before+': '+labelNumbers.format(row.a.value)+' '+unit+' ('+kind(row.a)+') · '+v.after+': '+labelNumbers.format(row.b.value)+' '+unit+' ('+kind(row.b)+')';
   }
   draw();
   // Similar foods are optional context only. No background catalogue download or
   // replacing a missing product label with an estimate during a comparison.
   if(needs(a)||needs(b)){
    const peers=add(el('details','fsi-details'),el('summary','',u.peers));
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
      peerStatus.textContent=count?u.peerText+' '+a.basis+'.':u.noPeers;
     }catch{peerStatus.textContent=u.noPeers;}
    });
   }
  }
  render();
 }catch{
  if(!panel.isConnected)return;
  const retry=makeButton(t.retry,'fsi-confirm');
  retry.addEventListener('click',()=>mountImpact(panel,{baseCode,swapCode,local,localPeers,placement,language}),{once:true});
  panel.replaceChildren(...(inline?[el('h3','fsi-title',u.title)]:[]),el('p','fsi-status',u.offline),retry);
 }
}
