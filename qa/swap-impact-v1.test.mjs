import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {sugarScale,mergeLabel,confirmedBasis} from '../daily-v98-core.mjs';
import {nutritionEvidence,scenario,basisOK,confirmImpactBasis,impactTone,impactPeriods,projectionScale,impactCounterpoint,PERIODS} from '../swap-impact-core-v1.mjs';
const p=(barcode,sugars,extra={})=>({barcode,name:'Food '+barcode,brand:'Brand',basis:'g',basisSource:'label',nutrition:{sugars},...extra});
test('recorded zero wins over estimates; missing values are never zero',()=>{
 const a=nutritionEvidence(p('12345678',0),[p('12345679',10)],()=>true);
 assert.equal(a.sugars.value,0);assert.equal(a.sugars.kind,'reported');assert.equal(a.salt,null);
});
test('peer medians and range use distinct compatible records; no cross-unit or estimated peers',()=>{
 const a=p('12345678',null),peers=[p('12345679',2),p('12345680',4),p('12345681',8),p('12345681',90),p('12345682',99,{basis:'ml'}),p('12345683',99,{nutritionEstimated:true})];
 const e=nutritionEvidence(a,peers,()=>true).sugars;
 assert.equal(e.kind,'estimated');assert.equal(e.value,4);assert.equal(e.peers.length,3);assert.ok(e.lo>=2&&e.hi<=8);
 assert.equal(nutritionEvidence(a,peers,()=>false).sugars,null);
 assert.equal(nutritionEvidence({...a,basisSource:'assumed'},peers,()=>true).sugars,null);
});
test('same amount and 7/30-day projection retain sign, units and uncertainty',()=>{
 const a=nutritionEvidence(p('12345678',10)),b=nutritionEvidence(p('12345679',4));
 const row=(period)=>scenario(a,b,50,7,period).find(x=>x.key==='sugars');
 assert.equal(row('serving').delta,-3);assert.equal(row('week').delta,-21);assert.equal(row('month').delta,-90);
 assert.equal(scenario(a,b,0,7,'week').length,0);assert.equal(scenario(a,b,50,22,'week').length,0);
 const e={...b,sugars:{basis:'g',value:4,lo:2,hi:8,kind:'estimated'}};
 const s=scenario(a,e,100,7,'serving').find(x=>x.key==='sugars');
 assert.equal(s.estimated,true);assert.equal(s.lo,-8);assert.equal(s.hi,-2);
 assert.equal(scenario(a,b,100,7).find(x=>x.key==='salt').delta,null);
});
test('unconfirmed basis and invalid data are not reported',()=>{
 assert.equal(basisOK(p('12345678',1,{basisSource:'assumed'})),false);
 assert.equal(nutritionEvidence(p('12345678',1,{nutritionInvalid:true})).sugars,null);
});
test('integration is lazy, profile guarded, versioned and does not change grade engine',async()=>{
 const read=path=>readFile(new URL(path,import.meta.url),'utf8');
 const [daily,ui,sw]=await Promise.all([read('../daily-v98.js'),read('../swap-impact-ui-v1.mjs'),read('../sw.js')]);
 assert.match(daily,/import\('\.\/swap-impact-ui-v1\.mjs'\)/);
 assert.match(daily,/ensureProductImpact\(view, r\.code\)/);
 assert.match(ui,/profileOK\(b\)/);assert.match(ui,/a\.basis!==b\.basis/);
 assert.match(sw,/foodscan-ui12-108\.7\.0/);
});

test('frontend cache and reload handshake agree without relabelling the API release',async()=>{
 const read=path=>readFile(new URL(path,import.meta.url),'utf8');
 const [sw,native,worker,routes]=await Promise.all([read('../sw.js'),read('../prices/native-v83.js'),read('../src/worker/core.js'),read('../_routes.json')]);
 const cache=sw.match(/const CACHE = '([^']+)'/)[1],build=native.match(/export const BUILD = '([^']+)'/)[1],version=worker.match(/var VERSION = "([^"]+)"/)[1];
 assert.equal(cache,build);assert.ok(cache.endsWith('-'+version));assert.equal(cache.startsWith('foodscan-'+version),false);
 assert.match(native,/b === BUILD/);
 for(const path of ['/swap-impact-core-v1.mjs','/swap-impact-ui-v1.mjs','/swap-tracker-core-v1.mjs']){assert.ok(sw.includes("'"+path+"'"));assert.ok(JSON.parse(routes).exclude.includes(path));}
});

test('week and month show both benefits and costs; neutral energy is not a health verdict',()=>{
 const a=nutritionEvidence(p('12345678',10,{nutrition:{sugars:10,saturatedFat:5,salt:0.1,protein:3,fiber:2,kcal:300}}));
 const b=nutritionEvidence(p('12345679',4,{nutrition:{sugars:4,saturatedFat:7,salt:0.1,protein:6,fiber:1,kcal:250}}));
 const rows=Object.fromEntries(impactPeriods(a,b,50,7).map(r=>[r.key,r]));
 assert.equal(rows.sugars.week.delta,-21);assert.equal(rows.sugars.month.delta,-90);
 assert.equal(rows.sugars.tone,'advantage');assert.equal(rows.saturatedFat.tone,'tradeoff');
 assert.equal(rows.protein.tone,'advantage');assert.equal(rows.fiber.tone,'tradeoff');
 assert.equal(rows.kcal.tone,'neutral');assert.equal(rows.salt.tone,'same');assert.equal(rows.fat.tone,'missing');
 assert.equal(impactTone({key:'sugars',delta:-2,lo:-4,hi:1,estimated:true}),'uncertain');
 assert.equal(impactTone({key:'sugars',delta:-2,lo:-4,hi:-1,estimated:true}),'advantage');
});
test('unit confirmation requires an explicit unit and never mutates the source record',()=>{
 const raw=p('12345678',3.6,{basisSource:'assumed'});
 assert.equal(nutritionEvidence(raw).sugars,null);
 const confirmed=confirmImpactBasis(raw,'g');assert.equal(confirmed.basisSource,'user-confirmed');
 assert.equal(raw.basisSource,'assumed');assert.equal(nutritionEvidence(confirmed).sugars.kind,'confirmed');
 assert.equal(confirmImpactBasis(raw,'oz'),null);assert.equal(confirmImpactBasis({...raw,partial:true},'g'),null);
 assert.equal(confirmImpactBasis({...raw,nutritionInvalid:true},'g'),null);
 assert.equal(confirmImpactBasis({...raw,nutritionEstimated:true},'g'),null);
 assert.equal(confirmImpactBasis({...raw,basisSource:'label'},'ml'),null);
 assert.equal(nutritionEvidence({...p('12345678',3),labelPhoto:true,provenance:'off'}).sugars.kind,'mixed');
});
test('visual integration serves suggested, pinned and linked pairs, with four accessible periods',async()=>{
 const read=path=>readFile(new URL(path,import.meta.url),'utf8');
 const [daily,ui,css]=await Promise.all([read('../daily-v98.js'),read('../swap-impact-ui-v1.mjs'),read('../daily-v98.css')]);
 assert.match(daily,/IntersectionObserver/);assert.match(daily,/hero\.after\(slot\)/);
 assert.match(ui,/for\(const horizon of PERIODS\)/);assert.deepEqual(PERIODS,['day','week','month','year']);assert.match(ui,/confirmImpactBasis\(p,unit\)/);
 assert.match(ui,/if\(!profileOK\(a\)\|\|!profileOK\(b\)\)/);
 assert.match(ui,/peers\.addEventListener\('toggle'/);assert.match(css,/\.fsi-periods\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(daily,/ensureCompareImpact\(view, r\)/);assert.match(daily,/loadImpact\(host, x\.barcode, y\.barcode\)/);
 assert.doesNotMatch(daily,/50 g WHO limit|LIMITS\.sugars/);
 assert.match(ui,/setAttribute\('aria-pressed',String\(h===period\)\)/);
 assert.match(ui,/setAttribute\('role','status'\)/);
 assert.match(ui,/const left=nutritionEvidence\(a\), right=nutritionEvidence\(b\)/);
});

test('each swap, average day, 7 and 30 days are different when weekly frequency is not seven',()=>{
 const drink=(code,sugars,salt)=>nutritionEvidence(p(code,sugars,{basis:'ml',nutrition:{sugars,salt}}));
 const a=drink('12345678',10.6,0),b=drink('12345679',0,.02);
 const row=(x,y,key='sugars')=>impactPeriods(x,y,500,3).find(entry=>entry.key===key);
 const lower=row(a,b);
 assert.equal(lower.serving.delta,-53);assert.equal(lower.week.delta,-159);
 assert.ok(Math.abs(lower.day.delta+159/7)<1e-10);
 assert.ok(Math.abs(lower.month.delta+159*30/7)<1e-10);
 assert.equal(row(a,b,'salt').tone,'tradeoff');
 assert.equal(row(b,a).tone,'tradeoff');assert.equal(row(b,a).day.delta,-lower.day.delta);
 assert.equal(row(b,b).tone,'same');assert.equal(row(b,b).month.delta,0);
 assert.equal(row(b,a,'fiber').tone,'missing');
 assert.equal(impactPeriods(a,b,12.5,7).find(r=>r.key==='sugars').day.delta,-1.325);
 for(const [amount,freq] of [[100,.5],[100,1.1],[100,0],[100,22],[NaN,7],[1001,1],[0,2],[100,Infinity]])assert.deepEqual(impactPeriods(a,b,amount,freq),[]);
});

test('cross-unit, unknown, disputed and impossible figures do not produce projections',()=>{
 const a=nutritionEvidence(p('12345678',3)), ml=nutritionEvidence(p('12345679',9,{basis:'ml'}));
 const get=b=>impactPeriods(a,b,100,7).find(r=>r.key==='sugars');
 assert.equal(get(ml).tone,'missing');assert.equal(get(ml).day.delta,null);
 for(const value of [undefined,null,Infinity,-2,'4',105])assert.equal(get(nutritionEvidence(p('12345679',value))).tone,'missing');
 for(const basisSource of ['category','assumed','mystery',null])assert.equal(confirmedBasis(p('12345678',2,{basisSource})),false);
 // A drink known only from its category ("100g" column, no unit on the record) still needs the shopper's confirmation.
 const conflict=p('12345678',2,{basis:'ml',basisSource:'declared',nutritionPer:'100g'});
 assert.equal(confirmedBasis(conflict),false);
 assert.equal(confirmedBasis(confirmImpactBasis(conflict,'ml')),true);
 assert.equal(confirmedBasis({...conflict,nutritionPer:'100ml'}),true);
 assert.equal(confirmedBasis({...conflict,nutritionPer:'100ml',partial:true}),false);
 // 108.7: Open Food Facts' one per-100 column is "100g" for liquids too; a pack or serving in ml makes it per 100 ml.
 assert.equal(confirmedBasis({...conflict,quantity:'330 ml',servingAmount:330,servingUnit:'ml'}),true);
 assert.equal(confirmedBasis({...conflict,quantity:'1,5 L'}),true);
 assert.equal(confirmedBasis({...conflict,quantity:'6 x 33 cl'}),true);
 assert.equal(confirmedBasis({...conflict,quantity:'500 g'}),false);
 assert.equal(confirmedBasis({...conflict,quantity:'330 ml',servingUnit:'g'}),false);
 assert.equal(confirmedBasis({...conflict,basis:'g',nutritionPer:'100ml',quantity:'330 ml'}),false);
});
test('the live Coca-Cola record (nutrition_data_per 100g, 330 ml can) reaches the Swap Lab chart',async()=>{
 const {parseProduct}=await import('../assets/domain-v111.mjs');
 const raw={code:'5449000000996',product_name:'Coca-Cola Original',brands:'Coca-Cola',quantity:'330 ml',serving_size:'330 ml',serving_quantity:330,serving_quantity_unit:'ml',product_quantity_unit:'ml',
  nutrition_data_per:'100g',categories_tags:['en:beverages','en:carbonated-drinks','en:sodas','en:colas'],
  nutriments:{'energy-kcal_100g':42,energy_100g:180,carbohydrates_100g:10.6,sugars_100g:10.6,fat_100g:0,'saturated-fat_100g':0,proteins_100g:0,salt_100g:0,sodium_100g:0}};
 const prod=parseProduct({status:1,product:raw},raw.code);
 assert.equal(prod.basis,'ml');assert.equal(prod.nutritionPer,'100g');
 assert.equal(confirmedBasis(prod),true);
 assert.equal(nutritionEvidence(prod).sugars.value,10.6);
});

test('UK total-sugar concentration is type-specific, uses strict high thresholds and ignores hypothetical portion size',()=>{
 const band=(sugars,basis='g',kind='general',extra={})=>sugarScale(p('12345678',sugars,{basis,...extra}),{kinds:[kind]})?.level;
 assert.equal(band(5),'low');assert.equal(band(5.01),'medium');assert.equal(band(22.5),'medium');assert.equal(band(22.51),'high');
 assert.equal(band(2.5,'ml','beverage'),'low');assert.equal(band(2.51,'ml','beverage'),'medium');
 assert.equal(band(11.25,'ml','beverage'),'medium');assert.equal(band(11.26,'ml','beverage'),'high');
 assert.equal(band(10.6,'ml','beverage',{servingAmount:500}),'medium');
 assert.equal(band(3,'ml','fat'),undefined);assert.equal(band(3,'g','beverage'),undefined);
 for(const extra of [{nutritionEstimated:true},{basisSource:'assumed'},{nutritionInvalid:true},{categories:['en:syrups']}])assert.equal(band(40,'g','general',extra),undefined);
 assert.equal(band(null),undefined);assert.equal(band(0),'low');
});

test('a drink label cannot acquire the missing per-gram nutrients of an older record',()=>{
 const db=p('12345678',12,{nutrition:{sugars:12,salt:.7},basisSource:'declared',nutritionPer:'100g'});
 const merged=mergeLabel(db,{v:2,basis:'serving',serving:250,kind:'beverage',values:{sugars:5}});
 assert.equal(merged.basis,'ml');assert.equal(merged.nutrition.sugars,2);
 assert.equal(nutritionEvidence(merged).sugars.kind,'label');
 assert.equal(nutritionEvidence(merged).salt,null);assert.equal(db.nutrition.salt,.7);
});

test('projection axis is zero-based, readable and fixed for the full selected nutrient series',()=>{
 assert.deepEqual(projectionScale(771.43),{top:800,ticks:[800,600,400,200,0]});
 assert.deepEqual(projectionScale(1079.1),{top:1500,ticks:[1500,1000,500,0]},'only as many round steps as the data needs');
 assert.deepEqual(projectionScale(.83),{top:1,ticks:[1,.75,.5,.25,0]});
 assert.deepEqual(projectionScale(0),{top:1,ticks:[0]});
 assert.equal(projectionScale(NaN),null);
 assert.equal(projectionScale(Infinity),null);
 for(const max of [1e-20,.00001,.03,1,7,30,12000,900000]){
  const scale=projectionScale(max);assert.ok(scale.top>=max);assert.equal(scale.ticks.at(-1),0);
  assert.ok(scale.ticks.every((value,i)=>!i||scale.ticks[i-1]>value));
 }
});
test('a prominent trade-off uses the same scenario, observes missing data and reverses the selected tone',()=>{
 const make=(key,tone,delta)=>({key,tone,week:{delta}});
 const rows=[make('sugars','advantage',-37.45),make('saturatedFat','tradeoff',7.35),make('salt','tradeoff',.7),make('fiber','missing',null),make('protein','same',0)];
 assert.equal(impactCounterpoint(rows,'sugars').row.key,'saturatedFat');
 assert.equal(impactCounterpoint(rows,'saturatedFat').row.key,'sugars');
 assert.equal(impactCounterpoint(rows,'sugars').complete,false);
 assert.equal(impactCounterpoint([rows[0],make('salt','tradeoff',null)],'sugars').row,null);
 assert.equal(impactCounterpoint([rows[0],make('salt','uncertain',1)],'sugars').row,null);
});
