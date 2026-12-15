import test from 'node:test';
import assert from 'node:assert/strict';
import { newestDailyRecord, compareMetricBest, equalAmountDifference, createRevisionTracker, createSnapshotIndex, priorityUpgrade, canWarmReport } from '../daily-v98-core.mjs';

test('a new scan replaces old nutrition without losing the saved flag', () => {
 const old={at:30,saved:true,product:{fetchedAt:10,nutrition:{sugars:20}}};
 const next={at:20,saved:false,product:{fetchedAt:15,nutrition:{sugars:8}}};
 const got=newestDailyRecord(old,next);
 assert.equal(got.product,next.product); assert.equal(got.saved,true); assert.equal(got.at,30);
 assert.equal(newestDailyRecord(next,old).product,next.product);
 assert.equal(newestDailyRecord(old,null),old);
 assert.equal(newestDailyRecord(null,next),next);
});
test('unknown basis, mixed units, missing values, unverified pins and ties cannot win', () => {
 const a={basis:'g',comparable:true,sugars:10}, b={basis:'g',comparable:true,sugars:4};
 assert.equal(compareMetricBest([a,b],'sugars',Math.min),4);
 for(const bad of [{...b,basis:null},{...b,basis:'ml'},{...b,comparable:false},{...b,sugars:null},{...b,sugars:-1},{...b,sugars:10}]) assert.equal(compareMetricBest([a,bad],'sugars',Math.min),null);
 assert.equal(compareMetricBest([a,b,{...b,sugars:null}],'sugars',Math.min),null);
});
test('equal amount comparison is not intake and is only available for a comparable pair', () => {
 const a={basis:'ml',comparable:true,sugars:10}, b={basis:'ml',comparable:true,sugars:4};
 assert.equal(equalAmountDifference([a,b],'sugars'),6);
 assert.equal(equalAmountDifference([a,b],'sugars',50),3);
 assert.equal(equalAmountDifference([a,{...b,basis:'g'}],'sugars'),null);
 assert.equal(equalAmountDifference([a,b,b],'sugars'),null);
});

test('exact revisions detect same-length middle edits and ignore unchanged values', () => {
 const rev=createRevisionTracker(); const first='x'.repeat(48)+'123'+'y'.repeat(48);
 const a=rev('history',first); assert.equal(rev('history',first),a);
 assert.notEqual(rev('history',first.replace('123','456')),a);
});
test('snapshot index reuses parsed records and replaces them when storage changes', () => {
 const index=createSnapshotIndex(s=>s.padStart(14,'0'));
 const first=JSON.stringify([{barcode:'12345678',fetchedAt:1,nutrition:{sugars:5}}]);
 const map=index(first); assert.equal(index(first),map);
 const next=index(first.replace('"sugars":5','"sugars":8'));
 assert.notEqual(next,map); assert.equal(next.get('00000012345678').product.nutrition.sugars,8);
 assert.equal(index('bad JSON').size,0);
});
test('personal upgrade resolves selected unmet rules without losing met rules or increasing adverse nutrients', () => {
 const base={barcode:'12345678',basis:'g',nutrition:{sugars:10,saturatedFat:1,salt:.2,kcal:100,protein:6,fiber:2}};
 const good={...base,barcode:'12345679',nutrition:{...base.nutrition,sugars:3,fiber:7}};
 assert.deepEqual(priorityUpgrade(base,[good],['lowSugar','highFiber','highProt'],()=>true).gained,['lowSugar','highFiber']);
 for(const p of [{...good,nutrition:{...good.nutrition,salt:.3}},{...good,nutrition:{...good.nutrition,protein:2}},{...good,nutrition:{...good.nutrition,salt:null}},{...good,basis:'ml'}]) assert.equal(priorityUpgrade(base,[p],['lowSugar','highProt'],()=>true),null);
 assert.equal(priorityUpgrade(base,[good],['lowSugar'],()=>false),null);
 assert.equal(priorityUpgrade(base,[good],[],()=>true),null);
 assert.equal(priorityUpgrade({...base,nutrition:{...base.nutrition,sugars:null}},[good],['lowSugar'],()=>true),null);
});

test('report warmup runs only after scanner readiness and respects data-saving settings', () => {
 assert.equal(canWarmReport({ready:true,effectiveType:'4g'}),true);
 assert.equal(canWarmReport({ready:true}),true);
 for (const conditions of [{ready:false},{ready:true,hidden:true},{ready:true,saveData:true},{ready:true,effectiveType:'3g'},{ready:true,effectiveType:'2g'},{ready:true,effectiveType:'slow-2g'}]) assert.equal(canWarmReport(conditions),false);
});
test('camera route bypasses daily history and price work, and warms the real report entry', async () => {
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../daily-v98.js',import.meta.url),'utf8');
 const shell=await readFile(new URL('../assets/app-V52SOTA1-v111.js',import.meta.url),'utf8');
 const sync=ui.slice(ui.indexOf('function sync()'),ui.indexOf('let timer = 0;'));
 const scanner=sync.slice(sync.indexOf("if (r.page === 'scan')"),sync.indexOf("if (r.page === 'product')"));
 assert.match(scanner,/maybeWarmReport\(\);\s*return;/);
 assert.doesNotMatch(scanner,/readSig\(|readAllRecords\(|labelKeys\(|wantPrices\(/);
 assert.match(ui,/const REPORT_ENTRY = '\/assets\/chunk-4U25V521-v111\.js'/);
 assert.ok(shell.includes('import("./chunk-4U25V521-v111.js")'));
 assert.match(ui,/link\.setAttribute\('fetchpriority','low'\)/);
});
