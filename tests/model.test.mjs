import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {profile,forecast,target,restaurantNow,cookingPlan,cookingWindow,batchSizes,batchSchedule,HOLD_MINUTES,FRY_MINUTES} from '../dist/model.mjs';
import {buildModel} from '../dist/upload.mjs';
const data=buildModel(fs.readFileSync(new URL('../data/toast_hourly_sales.csv',import.meta.url),'utf8'));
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

test('hourly cooking totals use drop time, including pre-opening production',()=>{
 const plan=cookingPlan(monday);
 assert.equal(plan[0].hour,10);assert.equal(plan[0].start,600);
 assert.equal(plan.at(-1).hour,21);assert.equal(plan.at(-1).pieces,0);
 assert.equal(cookingWindow(plan,599).display.hour,10);
 assert.equal(cookingWindow(plan,660).display.hour,11);
 assert.equal(cookingWindow(plan,1320).complete,true);
 assert.equal(plan.reduce((n,s)=>n+s.pieces,0),batchSchedule(monday).reduce((n,s)=>n+s.pieces,0));
});
test('batch capacity preserves demand without rounding to full batches',()=>{
 assert.deepEqual(batchSizes(0),[]);
 assert.deepEqual(batchSizes(24),[24]);
 assert.deepEqual(batchSizes(30),[24,6]);
 assert.deepEqual(batchSizes(49),[24,24,1]);
 for(const loc of Object.values(data.locations))for(const slots of Object.values(loc))for(const s of cookingPlan(slots)){
   assert.equal(s.batches.reduce((a,b)=>a+b,0),s.pieces);
   assert.ok(s.batches.every(b=>b>0&&b<=24));
 }
});

test('all location/day profiles cover continuous demand with fresh, non-overlapping batches',()=>{
 for(const loc of Object.values(data.locations))for(const slots of Object.values(loc)){
  const batches=batchSchedule(slots);
  let cursor=660;
  for(let i=0;i<batches.length;i++){
   const b=batches[i];
   assert.ok(b.pieces>0&&b.pieces<=24);
   assert.ok(Math.abs(b.ready-b.start-FRY_MINUTES)<1e-7);
   assert.ok(b.coversUntil<=b.ready+HOLD_MINUTES+1e-7);
   if(i)assert.ok(b.start>=batches[i-1].ready-1e-7);
   assert.ok(b.ready<=cursor+1e-7);
   const expected=forecast(slots,cursor,b.coversUntil-cursor).parts.reduce((n,p)=>n+p.pieces,0);
   assert.ok(b.pieces>=expected-1e-7);
   cursor=b.coversUntil;
  }
  assert.ok(Math.abs(cursor-1320)<1e-7);
  assert.equal(cookingPlan(slots).at(-1).pieces,0);
  assert.equal(batches.at(-1).start,1218);
 }
});
test('late cooking remains when final demand exceeds a fresh earlier batch',()=>{
 const slots=monday.map(s=>({...s,mean:s.hour>=20?50:10}));
 const plan=cookingPlan(slots);
 assert.ok(plan.at(-1).pieces>0);
 assert.ok(plan.at(-1).batches.every(b=>b<=24));
});
test('all-zero profiles require no cooking',()=>{
 const slots=monday.map(s=>({...s,mean:0}));
 assert.deepEqual(batchSchedule(slots),[]);
 assert.ok(cookingPlan(slots).every(s=>s.pieces===0));
});
