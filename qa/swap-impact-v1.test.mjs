import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {nutritionEvidence,scenario,basisOK,confirmImpactBasis,impactTone,impactPeriods} from '../swap-impact-core-v1.mjs';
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
 const e={...b,sugars:{value:4,lo:2,hi:8,kind:'estimated'}};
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
 assert.match(daily,/ensureImpactButtons\(view, r\.code\)/);
 assert.match(ui,/profileOK\(b\)/);assert.match(ui,/a\.basis!==b\.basis/);
 assert.match(sw,/foodscan-ui2-108\.6\.0/);
});

test('frontend cache and reload handshake agree without relabelling the API release',async()=>{
 const read=path=>readFile(new URL(path,import.meta.url),'utf8');
 const [sw,native,worker,routes]=await Promise.all([read('../sw.js'),read('../prices/native-v83.js'),read('../src/worker/core.js'),read('../_routes.json')]);
 const cache=sw.match(/const CACHE = '([^']+)'/)[1],build=native.match(/export const BUILD = '([^']+)'/)[1],version=worker.match(/var VERSION = "([^"]+)"/)[1];
 assert.equal(cache,build);assert.ok(cache.endsWith('-'+version));assert.equal(cache.startsWith('foodscan-'+version),false);
 assert.match(native,/b === BUILD/);
 for(const path of ['/swap-impact-core-v1.mjs','/swap-impact-ui-v1.mjs']){assert.ok(sw.includes("'"+path+"'"));assert.ok(JSON.parse(routes).exclude.includes(path));}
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
test('visual integration groups links by card, shows both periods, and checks the unit',async()=>{
 const read=path=>readFile(new URL(path,import.meta.url),'utf8');
 const [daily,ui,css]=await Promise.all([read('../daily-v98.js'),read('../swap-impact-ui-v1.mjs'),read('../daily-v98.css')]);
 assert.match(daily,/const cards = new Map/);assert.match(daily,/!cards\.has\(card\)/);
 assert.match(daily,/IntersectionObserver/);assert.match(daily,/card\.querySelector\(':scope > \.fsi-slot'\)/);
 assert.match(ui,/period\(row,v\.week\),period\(mon,v\.month\)/);assert.match(ui,/confirmImpactBasis\(p,unit\)/);
 assert.match(ui,/peerPool\(a,b,localPeers\)\.then/);assert.match(css,/\.fsi-periods\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
