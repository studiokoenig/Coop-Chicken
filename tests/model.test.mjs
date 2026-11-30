import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {profile,forecast,target,restaurantNow,cookingPlan,cookingWindow,batchSchedule,FRY_MINUTES} from '../dist/model.mjs';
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

test('hourly targets assume a top-of-hour start and 12-minute cooking time',()=>{
 const plan=cookingPlan(monday);
 assert.equal(plan[0].hour,10);assert.equal(plan[0].pieces,11);
 assert.equal(cookingWindow(plan,599).display.hour,10);
 assert.equal(cookingWindow(plan,660).display.hour,11);
 assert.equal(cookingWindow(plan,1320).complete,true);
 for(const slot of plan){assert.equal(slot.start%60,0);assert.equal(slot.production.ready-slot.start,FRY_MINUTES);}
});
test('each target covers current plus next hour minus earlier cooking',()=>{
 const plan=cookingPlan(monday),at11=plan.find(s=>s.hour===11),at12=plan.find(s=>s.hour===12);
 assert.equal(at11.openingStock,11);
 assert.equal(at11.horizonDemand,40.125);
 assert.equal(at11.netRequired,29.125);
 assert.equal(at11.pieces,30);
 assert.equal(at11.closingStock,30);
 assert.equal(at12.horizonDemand,52.125);
 assert.equal(at12.openingStock,30);
 assert.equal(at12.pieces,23);
 assert.equal(at12.closingStock,23.875);
});
test('all profiles carry stock and rounding surplus without double-counting',()=>{
 for(const loc of Object.values(data.locations))for(const slots of Object.values(loc)){
  const plan=cookingPlan(slots);let stock=0,totalCooked=0;
  for(const s of plan){
   assert.ok(Math.abs(s.openingStock-stock)<1e-7);
   assert.equal(s.pieces,Math.max(0,Math.ceil(s.currentSales+s.nextSales-stock-1e-9)));
   assert.ok(s.stockAfterCooking+1e-7>=s.currentSales+s.nextSales);
   // Earlier production alone covers the current hour while new cooking finishes.
   assert.ok(s.openingStock+1e-7>=s.currentSales);
   stock+=s.pieces-s.currentSales;totalCooked+=s.pieces;
   assert.ok(Math.abs(s.closingStock-stock)<1e-7);
   assert.ok(stock>=-1e-7);
  }
  const sales=slots.reduce((n,s)=>n+s.mean,0);
  assert.equal(totalCooked,Math.ceil(sales-1e-9));
  assert.ok(Math.abs(totalCooked-sales-stock)<1e-7);
  assert.equal(plan.at(-1).pieces,0);
  assert.equal(plan.at(-1).nextSales,0);
 }
});
test('existing stock reduces targets and can remove all cooking',()=>{
 const plan=cookingPlan(monday,{openingStock:500});
 assert.ok(plan.every(s=>s.pieces===0));
 assert.ok(Math.abs(plan.at(-1).closingStock-(500-monday.reduce((n,s)=>n+s.mean,0)))<1e-7);
 assert.throws(()=>cookingPlan(monday,{openingStock:-1}),/nonnegative/);
});
test('capacity is intentionally ignored, so targets may exceed 24',()=>{
 const slots=monday.map(s=>({...s,mean:100}));
 assert.ok(cookingPlan(slots).some(s=>s.pieces>24));
});
test('zero-sales profiles require no cooking',()=>{
 const slots=monday.map(s=>({...s,mean:0}));
 assert.deepEqual(batchSchedule(slots),[]);
 assert.ok(cookingPlan(slots).every(s=>s.pieces===0));
});
