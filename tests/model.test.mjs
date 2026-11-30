import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {profile,forecast,target,restaurantNow} from '../dist/model.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../dist/model-data.json',import.meta.url)));
const monday=profile(data,'Fishtown','2026-11-30');
test('location and weekday select independent historical profiles',()=>{
 assert.equal(monday.find(s=>s.hour===12).mean,29.125);
 assert.equal(profile(data,'Northern Liberties','2026-11-30').find(s=>s.hour===12).mean,22);
 assert.equal(profile(data,'Northern Liberties','2026-12-05').find(s=>s.hour===18).mean,35.375);
 assert.equal(target(29.125),30);
});
test('90-minute outlook prorates hours then rounds once',()=>{
 const f=forecast(monday,12*60+30);assert.equal(f.total,38);assert.deepEqual(f.parts.map(s=>s.minutes),[30,60]);
 const mid=forecast(monday,12*60+45);assert.equal(mid.total,34);assert.deepEqual(mid.parts.map(s=>s.minutes),[15,60,15]);
});
test('service boundaries do not forecast outside recorded hours',()=>{
 assert.equal(forecast(monday,22*60).total,0);assert.equal(forecast(monday,9*60).total,0);
 assert.equal(forecast(monday,21*60+30).total,2);assert.deepEqual(forecast(monday,10*60+30).parts.map(s=>s.minutes),[60]);
});
test('restaurant clock respects Eastern date rollover and daylight saving',()=>{
 assert.deepEqual(restaurantNow(new Date('2026-12-01T02:30:00Z')),{date:'2026-11-30',minute:1290});
 assert.equal(restaurantNow(new Date('2026-09-01T16:00:00Z')).minute,720);
});
test('all 154 cells contain eight valid observations',()=>{
 let n=0;for(const loc of Object.values(data.locations))for(const slots of Object.values(loc))for(const s of slots){assert.equal(s.samples,8);assert.ok(s.mean>=0);n++}assert.equal(n,154);
});
