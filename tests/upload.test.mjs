import test from 'node:test';
import assert from 'node:assert/strict';
import {buildModel,parseCSV} from '../dist/upload.mjs';
const header='date,location,hour,fried_chicken_pieces_sold';
function day(date='2026-11-23',location='Fishtown',pieces=10){return Array.from({length:11},(_,i)=>`${date},${location},${i+11}:00,${pieces}`).join('\n')}
const valid=`${header}\n${day()}`;
test('CSV parser supports BOM, CRLF, quoted commas and escaped quotes',()=>{
 assert.deepEqual(parseCSV('\ufeffa,b\r\n"One, two","a""b"\r\n'),[['a','b'],['One, two','a"b']]);
 assert.throws(()=>parseCSV('a\n"unfinished'),/closing quote/);
 assert.throws(()=>parseCSV('a\n"value"junk'),/unexpected text/);
});
test('uploaded model averages matching weekdays and separates locations',()=>{
 const data=buildModel(`${header}\n${day()}\n${day('2026-11-30','Fishtown',20)}\n${day('2026-11-30','"North, East"',7)}`);
 assert.equal(data.locations.Fishtown[1][0].mean,15);
 assert.equal(data.locations.Fishtown[1][0].samples,2);
 assert.equal(data.locations['North, East'][1][0].mean,7);
 assert.equal(data.locations.Fishtown[2],undefined);
 assert.equal(data.observations,33);
 assert.equal(data.start,'2026-11-23');assert.equal(data.end,'2026-11-30');
});
test('empty files, wrong headers and malformed rows have actionable errors',()=>{
 assert.throws(()=>buildModel(''),/header/);
 assert.throws(()=>buildModel('date,sales\n2026-11-30,12'),/Missing columns/);
 assert.throws(()=>buildModel(valid.replace('date,location','date,date')),/duplicate column/);
 assert.throws(()=>buildModel(valid.replace('11:00,10','11:00')),/column count/);
 assert.throws(()=>buildModel(valid.replace('2026-11-23','2026-02-30')),/real date/);
 assert.throws(()=>buildModel(valid.replace('11:00','10:00')),/hourly slot/);
 assert.throws(()=>buildModel(valid.replace('11:00,10','11:00,-1')),/whole number/);
});
test('missing hours and duplicate rows are rejected instead of fabricating sales',()=>{
 assert.throws(()=>buildModel(valid.split('\n').filter(r=>!r.includes('15:00')).join('\n')),/missing 15:00/);
 assert.throws(()=>buildModel(valid+'\n2026-11-23,Fishtown,11:00,10'),/duplicate Fishtown/);
});
test('zero-sales days and unusual location names remain valid',()=>{
 const data=buildModel(`${header}\n${day('2026-11-30','__proto__',0)}`);
 assert.equal(Object.getPrototypeOf(data.locations),null);
 assert.ok(data.locations.__proto__[1].every(s=>s.mean===0));
});
