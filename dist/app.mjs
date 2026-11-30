import { profile, cookingPlan, cookingWindow, FRY_MINUTES, restaurantNow, SERVICE_START, SERVICE_END } from './model.mjs';
import { buildModel } from './upload.mjs';
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);
let data, location, filename = '';
let preferredLocation;
try { preferredLocation = localStorage.getItem('coop-location'); } catch {}
const hourLabel = h => `${String(h).padStart(2,'0')}h`;
const slotLabel = h => `${hourLabel(h)} – ${hourLabel(h+1)}`;
const timeLabel = minute => `${String(Math.floor(minute/60)%24).padStart(2,'0')}:${String(Math.floor(minute%60)).padStart(2,'0')}`;
const cookingLabel = slot => `${timeLabel(slot.start)} – ${timeLabel(slot.end)}`;
const dateObject = date => new Date(`${date}T12:00:00Z`);
function drawCurve(slots, minute) {
  const W=Math.max(320,$('curve').clientWidth),H=215,left=9,right=W-12,top=54,bottom=180,step=(right-left)/11,max=Math.max(1,...slots.map(s=>s.mean))*1.15;
  const y=v=>bottom-v/max*(bottom-top);
  const x=m=>left+(m/60-11)*step;
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Expected hourly sales for ${escapeHTML(location)}, in pieces. ${slots.map(s=>`${hourLabel(s.hour)}: ${s.mean.toFixed(1)} pieces`).join(', ')}"><line x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}" stroke="#dce1d5"/>`;
  slots.forEach(s=>{
    const current=minute>=s.hour*60&&minute<(s.hour+1)*60;
    const past=minute>=(s.hour+1)*60;
    const barX=x(s.hour*60)+step*.18,barY=y(s.mean),barW=step*.64;
    svg+=`<rect x="${barX}" y="${barY}" width="${barW}" height="${bottom-barY}" rx="4" fill="${current?'#3c5638':past?'#e2e6dc':'#bac9a4'}"><title>${slotLabel(s.hour)}: ${s.mean.toFixed(1)} pieces expected to sell</title></rect><text x="${x(s.hour*60)+step/2}" y="${barY-9}" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="${W<500?12:15}" font-weight="${current?700:500}" fill="${current?'#20291f':'#687064'}">${Number(s.mean.toFixed(1))}</text><text x="${x(s.hour*60)+step/2}" y="203" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="12" fill="${current?'#20291f':'#687064'}">${hourLabel(s.hour)}</text>`;
  });
  if(minute>=SERVICE_START&&minute<SERVICE_END){
    const nx=x(minute);
    svg+=`<line x1="${nx}" x2="${nx}" y1="16" y2="${bottom+2}" stroke="#3c5638" stroke-width="1.5" stroke-dasharray="3 3"/><rect x="${Math.max(0,Math.min(W-42,nx-21))}" y="0" width="42" height="19" rx="4" fill="#3c5638"/><text x="${Math.max(21,Math.min(W-21,nx))}" y="13" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="10" font-weight="700" fill="white">NOW</text>`;
  }
  $('curve').innerHTML=svg+'</svg>';
}
function render() {
  if(!data)return;
  const now=restaurantNow();
  const slots=profile(data,location,now.date),minute=now.minute,hour=Math.floor(minute/60);
  if (!slots) { renderMissing(now); return; }
  const plan=cookingPlan(slots);
  const { before, complete, display, nextBoundary, upcoming }=cookingWindow(plan,minute);
  $('date-label').textContent=dateObject(now.date).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
  $('clock').textContent=`${timeLabel(minute)}:${String(Math.floor(minute*60)%60).padStart(2,'0')}`;
  $('slot-status').textContent=before?'FIRST COOKING WINDOW':complete?'COOKING COMPLETE':'COOKING WINDOW';
  $('slot-label').textContent=complete?'Cooking complete':cookingLabel(display);
  $('countdown-caption').textContent=before?'FIRST COOK IN':complete?'ALL DONE':'NEXT WINDOW IN';
  const remaining=Math.max(0,Math.ceil(((nextBoundary??minute)-minute)*60));
  const hrs=Math.floor(remaining/3600),mins=Math.floor((remaining%3600)/60),secs=remaining%60;
  $('countdown').textContent=complete?'—':hrs>0?`${hrs}h ${String(mins).padStart(2,'0')}m`:`${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
  $('target').textContent=display?display.pieces:'0';
  $('target-label').textContent=complete?'NO MORE COOKING PLANNED':'COOKING TARGET';
  $('target-note').textContent=complete?'All cooking windows are complete.':`For ${slotLabel(display.hour)} sales · total for this window, including pieces already cooked`;
  $('batch-note').textContent=display?(display.pieces===0?'No batch needed':`${display.batches.length===1?'Batch':'Batches'}: ${display.batches.join(' + ')} pieces · ${FRY_MINUTES} min in fryer each`):'';
  $('data-source').textContent=`${filename} · ${data.start} – ${data.end} · ${slots[0].samples} matching ${slots[0].samples===1?'day':'days'}`;
  $('curve-description').textContent=`${location} · a typical ${dateObject(now.date).toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'})} · pieces sold per hour`;
  const active=slots.find(s=>s.hour===hour);
  const next=slots.find(s=>s.hour===hour+1);
  $('trend').textContent=before?'Lunch service ahead':minute>=SERVICE_END?'Today’s service is complete':next?(next.mean>(active?.mean??0)?'Demand builds next hour':next.mean<(active?.mean??0)?'Demand eases next hour':'Steady demand next hour'):'Last hour of service';
  $('day-total').textContent=`~${Math.round(slots.reduce((n,s)=>n+s.mean,0))} sales today`;
  drawCurve(slots,minute);
  $('slot-count').textContent=`${upcoming.length} ${upcoming.length===1?'window':'windows'}`;
  $('upcoming-list').innerHTML=upcoming.length?upcoming.map((s,i)=>{
    const badge=i===0?'UP NEXT':'';
    return `<article class="slot-card" aria-label="Cook ${cookingLabel(s)}, ${s.pieces} pieces, for ${slotLabel(s.hour)} sales"><div><div class="slot-time">${cookingLabel(s)}</div><span class="slot-sales">For ${slotLabel(s.hour)} sales</span><span class="slot-batches">${s.pieces===0?'No batch needed':`${s.batches.join(' + ')} pcs · ${s.batches.length===1?'1 batch':`${s.batches.length} batches`}`}</span>${badge?`<span class="slot-badge">${badge}</span>`:''}</div><div class="slot-number">${s.pieces}<small>pcs</small></div></article>`;
  }).join(''):'<p class="empty">All cooking windows complete.</p>';
}

function renderMissing(now) {
  const day=dateObject(now.date).toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'});
  $('date-label').textContent=dateObject(now.date).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
  $('clock').textContent=timeLabel(now.minute);
  $('slot-status').textContent='MORE DATA NEEDED';
  $('slot-label').textContent=`No ${day} history`;
  $('countdown-caption').textContent='NEXT WINDOW IN'; $('countdown').textContent='—';
  $('target-label').textContent='TARGET UNAVAILABLE'; $('target').textContent='—';
  $('batch-note').textContent=''; $('target-note').textContent=`Upload ${day} sales for ${location} to show targets.`;
  $('curve-description').textContent='A matching weekday is required to forecast demand.';
  $('curve').replaceChildren(); $('trend').textContent=''; $('day-total').textContent='';
  $('data-source').textContent=`${filename} · ${data.start} – ${data.end}`;
  $('slot-count').textContent='0 windows';
  $('upcoming-list').innerHTML='<p class="empty">No matching sales history. Upload a CSV that includes this weekday.</p>';
}
$('location').addEventListener('change',e=>{location=e.target.value;try{localStorage.setItem('coop-location',location)}catch{}render()});
function chooseFile(){ $('toast-file').value=''; $('toast-file').click(); }
$('choose-file').addEventListener('click',chooseFile);
$('replace-data').addEventListener('click',()=>{
  $('upload-screen').hidden=false; $('dashboard').hidden=true; $('dashboard-controls').hidden=true;
  $('upload-error').hidden=true; $('choose-file').textContent='Upload Toast CSV'; $('choose-file').focus();
});
$('toast-file').addEventListener('change',async e=>{
  const file=e.target.files?.[0]; if(!file)return;
  $('upload-error').hidden=true; $('choose-file').disabled=true; $('choose-file').textContent='Reading sales…';
  try{
    if(file.size>10*1024*1024)throw new Error('Choose a CSV smaller than 10 MB.');
    if(!/\.csv$/i.test(file.name))throw new Error('Choose a .csv file in the format shown below.');
    const model=buildModel(await file.text());
    data=model;filename=file.name;
    const names=Object.keys(data.locations).sort();
    location=names.includes(location)?location:names.includes(preferredLocation)?preferredLocation:names[0];
    $('location').replaceChildren(...names.map(name=>{const option=document.createElement('option');option.value=name;option.textContent=name;return option}));
    $('location').value=location;
    $('upload-screen').hidden=true; $('dashboard').hidden=false; $('dashboard-controls').hidden=false;
    render(); $('location').focus();
  }catch(error){
    data=undefined; $('upload-screen').hidden=false; $('dashboard').hidden=true; $('dashboard-controls').hidden=true;
    $('upload-error').textContent=error.message; $('upload-error').hidden=false;
  }finally{ $('choose-file').disabled=false; $('choose-file').textContent='Upload Toast CSV'; }
});
setInterval(()=>{if(!$('dashboard').hidden)render()},1000);
