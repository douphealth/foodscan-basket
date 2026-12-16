// A progressively enhanced reading order for the existing FoodScan routes.
// Move the original controls, not their data or handlers. If an app template is
// absent, leave it alone. No network, profile writes, or changes to food advice.
const words = {
 en: {
  home:'What’s in this food?', lead:'Scan a barcode or search for a food. See its nutrition and compare similar products.',
  scan:'Scan barcode', search:'Search', placeholder:'Name or barcode', searchTitle:'Find a food', searchHint:'Enter a product name or the digits below its barcode.',
  try:'Try an example', rules:'Allergies or dietary needs?', settings:'Settings', saved:'My foods', compare:'Compare',
  prices:'Find prices', tour:'Take the tour', learn:'How FoodScan works', log:'Food log & backup', tools:'Other tools',
  privacy:'Your history and rules stay on this device unless you turn on sync.', scanPlaceholder:'Enter barcode digits',
  photo:'Upload photo', allergen:'Ingredients & allergens', proof:'Check the package for allergens and traces.',
  reportMore:'More product details', nutrition:'Nutrition & grade details', evidence:'Data source & checks',
  actions:'More actions', compareFoods:'Compare foods', different:'Scan another barcode', next:'Compare a similar food',
  nextShort:'Compare another food', compareChoice:'Compare this option', moreAlternatives:'More alternatives', otherSource:'Other catalogue options',
  grade:'Grade', comparison:'Compare two foods', fullComparison:'Full labels & grades',
  shortcuts:'FoodScan tools', settingsMore:'Your data, sync & app info', settingsTitle:'Settings',
  choicesTitle:'Compare & save', scanPick:'Scan a food to start', lookup:'Find another food',
 },
 el: {
  home:'Τι περιέχει αυτό το τρόφιμο;', lead:'Σκάναρε τον κωδικό ή αναζήτησε το προϊόν. Δες τη διατροφική ετικέτα και σύγκρινε παρόμοια τρόφιμα.',
  scan:'Σάρωσε κωδικό', search:'Αναζήτηση', placeholder:'Όνομα ή κωδικός', searchTitle:'Βρες ένα τρόφιμο', searchHint:'Γράψε την ονομασία ή τα ψηφία κάτω από τον γραμμωτό κωδικό.',
  try:'Δοκίμασε ένα παράδειγμα', rules:'Αλλεργίες ή διατροφικοί κανόνες;', settings:'Ρυθμίσεις', saved:'Τα τρόφιμά μου', compare:'Σύγκριση',
  prices:'Βρες τιμές', tour:'Περιήγηση', learn:'Πώς λειτουργεί το FoodScan', log:'Ημερολόγιο και αντίγραφα', tools:'Άλλα εργαλεία',
  privacy:'Το ιστορικό και οι κανόνες μένουν εδώ, εκτός αν ενεργοποιήσεις τον συγχρονισμό.', scanPlaceholder:'Ψηφία του κωδικού',
  photo:'Ανέβασε φωτογραφία', allergen:'Συστατικά και αλλεργιογόνα', proof:'Έλεγξε τη συσκευασία για αλλεργιογόνα και ίχνη.',
  reportMore:'Περισσότερα για το προϊόν', nutrition:'Διατροφική ετικέτα και βαθμός', evidence:'Πηγή και έλεγχοι',
  actions:'Περισσότερες ενέργειες', compareFoods:'Σύγκρινε τρόφιμα', different:'Σάρωσε άλλο προϊόν', next:'Σύγκρινε παρόμοιο τρόφιμο',
  nextShort:'Σύγκρινε άλλο τρόφιμο', compareChoice:'Σύγκρινε αυτή την επιλογή', moreAlternatives:'Περισσότερες εναλλακτικές', otherSource:'Άλλες επιλογές από τον κατάλογο',
  grade:'Βαθμός', comparison:'Σύγκρινε δύο τρόφιμα', fullComparison:'Πλήρεις ετικέτες και βαθμοί',
  shortcuts:'Εργαλεία FoodScan', settingsMore:'Δεδομένα, συγχρονισμός και πληροφορίες', settingsTitle:'Ρυθμίσεις',
  choicesTitle:'Σύγκρινε και αποθήκευσε', scanPick:'Σκάναρε για να ξεκινήσεις', lookup:'Βρες άλλο τρόφιμο',
 },
};
const make = (tag, cls, value) => {
 const node=document.createElement(tag);if (cls) node.className=cls;if(value) node.textContent=value;return node;
};
const text = (node,value) => {if(node && node.textContent!==value)node.textContent=value;};
const attr = (node,key,value) => {if(node && node.getAttribute(key)!==value)node.setAttribute(key,value);};
const label = (node,value) => {
 if(!node)return;
 // Keep the icon, focus target, internal label elements and existing handler.
 const last=[...node.childNodes].findLast(n=>n.nodeType===3&&n.textContent.trim());
 if(last){if(last.textContent.trim()!==value)last.textContent=' '+value;}
 else if(!node.children.length)text(node,value);
};
const link=(name,url,cls='fsj-link')=>{const a=make('a',cls,name);a.href=url;return a;};
const children=(root,sel)=>[...root.querySelectorAll(':scope > '+sel)];
const move=(to,nodes)=>{for(const n of nodes)if(n&&n!==to&&n.parentElement!==to&&!n.contains(to))to.append(n);};

function fold(parent,key,heading,place){
 let block=parent.querySelector(':scope > .fsj-fold[data-group="'+key+'"]');
 if(!block){
  block=make('details','fsj-fold');block.dataset.group=key;
  const summary=make('summary','fsj-summary');
  summary.append(make('span','fsj-summary-label',heading));block.append(summary,make('div','fsj-fold-body'));
  if(place?.parentElement===parent)parent.insertBefore(block,place);else parent.append(block);
 }
 text(block.firstElementChild.querySelector('.fsj-summary-label'),heading);
 return block.lastElementChild;
}
function maybeFold(parent,key,heading,nodes,where){
 const live=nodes.filter(Boolean), block=parent.querySelector(':scope > .fsj-fold[data-group="'+key+'"]');
 if(!live.length){if(block&&!block.lastElementChild.children.length)block.remove();return;}
 move(fold(parent,key,heading,where),live);
}
function profileRestricted(){
 try{
  const p=JSON.parse(localStorage.getItem('fs13:profile')||'{}');
  return !!(p?.avoids?.length||p?.diet&&p.diet!=='none');
 }catch{return true;}
}
const routes = w=>[[w.compare,'#/choices'],[w.saved,'#/foods'],[w.prices,'/prices/'],[w.tour,'#/demo'],[w.settings,'#/me']];
const setItems=(node,items)=>{
 const sig=JSON.stringify(items);if(node.dataset.items!==sig){node.dataset.items=sig;node.replaceChildren(...items.map(([name,url])=>link(name,url)));}
};

function home(view,w){
 const hero=view.querySelector('.hero21'),copy=hero?.querySelector('.hero21__copy'),page=hero?.closest('.home');
 if(!copy||!page)return;
 page.classList.add('fsj-home');hero.classList.add('fsj-home-hero');
 text(copy.querySelector('h1'),w.home);text(copy.querySelector('.lead'),w.lead);
 label(copy.querySelector('[data-act="go-scan"]'),w.scan);
 const input=copy.querySelector('#q');attr(input,'placeholder',w.placeholder);
 const button=copy.querySelector('#finder button');
 if(button){
  attr(button,'aria-label',w.search);
  let caption=button.querySelector('.fsj-search-caption');
  if(!caption){caption=make('span','fsj-search-caption');button.append(caption);}
  text(caption,w.search);
 }
 const shell=page.querySelector(':scope > .top21');
 const links=shell?.querySelector(':scope > .fsj-home-links')||make('div','fsj-home-links');
 if(shell&&!links.isConnected){hero.after(links);}
 const examples=copy.querySelector('.tryrow');
 const sample=examples?.querySelector('a');
 const nav=[[w.rules,'#/me']];
 if(sample)nav.unshift([w.try,sample.getAttribute('href')]);
 setItems(links,nav);
 const news=page.querySelector('#home-rest');
 const hub=view.querySelector('.fs98-hub');
 if(hub){
  const area=fold(page,'log',w.log,news);
  const old=area.parentElement;
  // Retain the shopper’s existing controls and all locally stored history.
  move(area,[hub]);if(news?.parentElement===page&&old.nextElementSibling!==news)page.insertBefore(old,news);
 }
 const extra=fold(page,'tools',w.tools,news);
 let grid=extra.querySelector('.fsj-shortcuts');if(!grid){grid=make('nav','fsj-shortcuts');extra.append(grid);}
 attr(grid,'aria-label',w.tools);setItems(grid,routes(w));
 const article=fold(page,'learn',w.learn,news);
 move(article,[news,shell?.querySelector('.gutf-ribbon'),shell?.querySelector('.trust21')]);
 let privacy=links.querySelector('.fsj-privacy');
 if(!privacy){privacy=make('p','fsj-privacy');links.append(privacy);}
 text(privacy,w.privacy);
}

function scan(view,w){
 const box=view.querySelector('.scan__panel');if(!box)return;
 attr(box.querySelector('#digits'),'placeholder',w.scanPlaceholder);
 const photo=box.querySelector('label:has(#photo)');
 if(photo){
  label(photo,w.photo);
  if(!photo.dataset.fsj){
   photo.dataset.fsj='1';photo.tabIndex=0;photo.setAttribute('role','button');
   photo.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();photo.querySelector('#photo')?.click();}});
  }
 }
}
function search(view,w){
 const form=view.querySelector('form#finder.finder--page'),page=form?.closest('.page');
 if(!page)return;
 page.classList.add('fsj-search');
 text(page.querySelector(':scope > h1'),w.searchTitle);
 let hint=page.querySelector(':scope > .fsj-search-hint');
 if(!hint){hint=make('p','fsj-search-hint');form.before(hint);}
 text(hint,w.searchHint);
}
const nextPairKey='foodscan:compare-next:ui5';
const digits=code=>/^[0-9]{8,14}$/.test(code||'');
const gtincode=code=>String(code||'').padStart(14,'0');
function compareNext(from,fallback){
 if(!digits(from)){fallback?.click();return;}
 try{sessionStorage.setItem(nextPairKey,JSON.stringify({from,until:Date.now()+3*60000}));}
 catch{fallback?.click();return;}
 location.hash='#/scan';
}
// A second scan (including manual entry or search fallback) should open the full
// comparison—not another report followed by a second, smaller comparison sheet.
export function completeJourneyComparison(page,code){
 if(!['home','product','compare','settings','choices'].includes(page))return false;
 try{
  const raw=sessionStorage.getItem(nextPairKey);if(!raw)return false;
  sessionStorage.removeItem(nextPairKey);
  const event=JSON.parse(raw);
  if(page!=='product'||!digits(code)||!digits(event?.from)||event.until<Date.now()||gtincode(event.from)===gtincode(code))return false;
  location.hash='#/compare/'+event.from+'/'+code;return true;
 }catch{return false;}
}
const productCode=path=>String(path||'').split('?')[0].split('/').filter(Boolean).at(-1);

function comparison(view,w){
 const root=view.querySelector('.page.vs2'), impact=root?.querySelector('.fsi-direct');
 if(!impact||!root.querySelector('.vs2__title'))return;
 const heading=root.querySelector('.vs2__title');
 root.classList.add('fsj-compare');text(heading,w.comparison);
 if(impact.parentElement!==root)heading.after(impact);
 const cta=root.querySelector('.vs2__cta');
 const direct=[...root.children];
 const goods=direct.filter(n=>n.matches('.vs2__heads,.vs2__line,.vs2__sides,.card:has(table),p.small.muted')&&n!==cta);
 maybeFold(root,'compare-label',w.fullComparison,goods,cta);
 const alg=direct.find(n=>n.matches('.card:has(.vs2__algs)'));
 if(alg){
  // Record-specific flags are read first if a personal restriction is active.
  if(profileRestricted()&&impact.previousElementSibling!==alg)root.insertBefore(alg,impact);
  else if(!profileRestricted()&&alg.previousElementSibling!==impact)root.insertBefore(alg,impact.nextElementSibling);
 }
 if(cta){
  const main=cta.querySelector('[data-act="vs:scan"]');const row=main?.parentElement||cta.querySelector('.row-actions');
  if(row){
   if(main&&!row.querySelector(':scope > .fsj-compare-next')){
    const next=make('button','btn btn--primary fsj-compare-next',w.different);next.type='button';
    next.addEventListener('click',()=>compareNext(productCode(root.querySelector('.vs2__head')?.getAttribute('href')),main));
    main.before(next);main.hidden=true;
   }
   maybeFold(row,'compare-actions',w.actions,children(row,'button[data-act^="vs:"]:not([data-act="vs:scan"])'));
  }
 }
}
function report(view,w){
 const main=view.querySelector('.report__main'),hero=main?.querySelector('.hero:not(.hero--skel)'), side=view.querySelector('#report-side');
 if(!hero||!side)return;
 const root=hero.closest('.report'), alt=main.querySelector('#alt'), trust=view.querySelector('.fs98-trust');
 root.classList.add('fsj-report');
 const grouped=fold(main,'report-details',w.reportMore);
 const story=main.querySelector('.viral-cta'), workspace=main.querySelector('#ws-cta');
 const promos=view.querySelector('.fsc-growth-cta');
 move(grouped,[trust,story,workspace,promos]);
 const card=hero.querySelector('.gradecard'), foot=card?.querySelector('.snip__foot');
 if(card){
  const grade=card.querySelector('.snip__seal b')?.textContent.trim();
  if(/^[A-E]$/.test(grade||''))text(card.querySelector('.snip__verdict strong'),w.grade+' '+grade);
  const labelDetails=fold(card,'grade-detail',w.nutrition,foot);
  move(labelDetails,[...card.children].filter(n=>n.matches('.snip__score,.snip__scale,.snip__why,.snip__scale-note')));
  move(labelDetails,[...hero.children].filter(n=>n.matches('.hero__stats,.hero__why,.hero__foot,.hero__cubes-bar')));
  // The reader can inject an estimated or label-entered grade after the report
  // has rendered. Keep its explicit provenance & grade visible, fold the
  // explanatory chart and full evidence just as for source-reported grades.
  const estimated=card.querySelector('.fr85--grade .fg85');
  if(estimated){
   const evidenceFold=fold(estimated,'estimated-grade',w.evidence);
   move(evidenceFold,[...estimated.children].filter(n=>!n.matches('.fg85__top,.fg85__hero,.fsj-fold')));
  }
  const priceDetails=fold(grouped,'price',w.prices);
  move(priceDetails,children(card,'.fp75'));
 }
 let fact=hero.querySelector(':scope > .fsj-key-sugar');
 if(trust?.dataset.fsjSugar){
  if(!fact){fact=make('p','fsj-key-sugar');(hero.querySelector('.hero__prod')||hero.firstElementChild)?.after(fact);}
  text(fact,trust.dataset.fsjSugar);
 }else fact?.remove();
 const profile=profileRestricted();
 // Keep the existing record warnings and profile verdicts outside disclosures.
 const raw=[...side.children].filter(n=>!n.matches('.fsj-fold,.banner,.note,.is-bad,.is-warn'));
 const alg=raw.find(n=>n.matches('section[aria-labelledby=alg-title]'));
 if(alg&&!main.contains(alg)){
  const important=profile||alg.querySelector('.alg--gap,.lead--warn,.banner--bad,.banner--warn');
  if(important){main.insertBefore(alg,alt||grouped.parentElement);}
  else{
   const block=fold(main,'allergens',w.allergen,alt);move(block,[alg]);
   const safe=block.parentElement;
   let hint=safe.querySelector('.fsj-allergen-note');if(!hint){hint=make('span','fsj-allergen-note');safe.firstElementChild.append(hint);}
   const flags=[...alg.querySelectorAll('.alg')].slice(0,2).map(group=>[group.querySelector('h3')?.textContent.trim(),[...group.querySelectorAll('.chip')].map(n=>n.textContent.trim()).filter(Boolean).join(', ')].filter(Boolean).join(': ')).filter(Boolean);
   text(hint,flags.length?flags.join(' · '):w.proof);
  }
 }
 const remaining=raw.filter(n=>n!==alg);
 if(remaining.length)move(grouped,remaining);
 const bar=root.querySelector('.report__bar');
 if(bar){
  const more=[...bar.querySelectorAll(':scope > button')].filter(n=>n.matches('[data-act="r:share"],[data-act="r:share-verdict"],[data-act="r:aisle-compare"]'));
  if(more.length)maybeFold(bar,'report-actions',w.actions,more);
 }
 const fallbackList=main.querySelector('.fs88');
 if(fallbackList){
  // Keep the catalogue fallback but do not compete with the main alternatives.
  maybeFold(main,'catalogue',w.otherSource,[fallbackList],alt?.nextElementSibling);
 }
 if(alt){
  const primary=alt.querySelector('.card--swap');
  const title=primary?.querySelector(':scope > .card__head h2');
  label(title,w.next);
  const suggested=primary?.querySelector(':scope > .swap > a.swap__link[href^="#/p/"]');
  const current=productCode(location.hash||location.pathname);
  const candidate=productCode(suggested?.getAttribute('href'));
  if(suggested&&/^[0-9]{8,14}$/.test(current||'')&&/^[0-9]{8,14}$/.test(candidate||'')&&current!==candidate){
   let direct=suggested.parentElement.querySelector(':scope > .fsj-suggestion');
   if(!direct){direct=link(w.compareChoice,'#/compare/'+current+'/'+candidate,'btn btn--primary fsj-suggestion');suggested.after(direct);}
   text(direct,w.compareChoice);
  }
  const rows=primary?.querySelector(':scope > .plist');
  if(rows&&[...rows.children].length)maybeFold(primary,'alternatives',w.moreAlternatives,[rows,primary.querySelector(':scope > .market-evidence'),primary.querySelector(':scope > .market-controls')]);
  let action=main.querySelector(':scope > .fsj-product-next');
  const compare=root.querySelector('[data-act="r:aisle-compare"]');
  if(compare&&!action){
   action=make('button','btn btn--primary fsj-product-next',w.nextShort);action.type='button';
   action.addEventListener('click',()=>compareNext(current,compare));
   main.insertBefore(action,alt);
  }
  text(action,w.nextShort);

 }
}

function settings(view,w){
 const page=view.querySelector('.page'), title=page?.querySelector(':scope > h1');
 if(!title||!page.querySelector(':scope > .card'))return;
 page.classList.add('fsj-settings');text(title,w.settingsTitle);
 let shortcuts=page.querySelector(':scope > .fsj-shortcuts');if(!shortcuts){shortcuts=make('nav','fsj-shortcuts fsj-settings-tools');title.after(shortcuts);}
 attr(shortcuts,'aria-label',w.shortcuts);setItems(shortcuts,routes(w).filter(([,href])=>href!=='#/me'));
 const plain=[...page.querySelectorAll(':scope > .card')];
 const info=plain.slice(2).filter(n=>!n.querySelector('[data-act*="delete"]'));
 maybeFold(page,'settings-info',w.settingsMore,info);
}
function navigation(w){
 const nav=document.querySelectorAll('.top__nav a[data-nav],.dock a[data-nav]');
 for(const a of nav){
  const k=a.dataset.nav;const name=k==='me'?w.settings:k==='foods'?w.compare:null;
  if(!name)continue;const caption=a.querySelector(':scope > span:last-child:not(.navcount)');
  if(caption)text(caption,name);else label(a,name);
 }
}
export function simplifyJourney(view,page,locale){
 locale=locale.toLowerCase().split('-')[0];
 // Other translations keep their existing copy and full route support.
 if(!['en','el'].includes(locale)){ delete document.documentElement.dataset.fsj; return; }
 const w=words[locale];
 document.documentElement.dataset.fsj='1';
 navigation(w);
 if(page==='home')home(view,w);
 else if(page==='scan')scan(view,w);
 else if(page==='product')report(view,w);
 else if(page==='compare')comparison(view,w);
 else if(page==='search')search(view,w);
 else if(page==='settings')settings(view,w);
 else if(page==='choices'){
  const title=view.querySelector('.ws-page__head h1');text(title,w.choicesTitle);
 }
}
