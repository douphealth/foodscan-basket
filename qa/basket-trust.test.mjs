import test from 'node:test';
import assert from 'node:assert/strict';
import { newestDailyRecord, compareMetricBest, equalAmountDifference } from '../daily-v98-core.mjs';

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
