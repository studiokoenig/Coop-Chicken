import { profile, cookingPlan, cookingWindow, FRY_MINUTES, HOLD_MINUTES, restaurantNow, SERVICE_START, SERVICE_END } from './model.mjs';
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
function drawCurve(slots, plan, minute) {
  const W=Math.max(320,$('curve').clientWidth),H=235,left=30,right=W-12,top=42,bottom=199,step=(right-left)/12;
  const max=Math.max(1,...plan.map(s=>s.pieces),...slots.map(s=>s.mean))*1.2;
  const y=v=>bottom-v/max*(bottom-top), x=h=>left+(h-10+.5)*step;
  const description=plan.map(s=>`${hourLabel(s.hour)}: cook ${s.pieces}, expected sales ${(slots.find(v=>v.hour===s.hour)?.mean??0).toFixed(1)}`).join('; ');
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Hourly cooking bars and expected-sales line for ${escapeHTML(location)}. ${description}">`;
  for(let i=0;i<=2;i++){
    const v=Math.round(max*i/2);
    svg+=`<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" stroke="#e4e8de"/><text x="${left-7}" y="${y(v)+4}" text-anchor="end" font-family="DM Sans,sans-serif" font-size="11" fill="#687064">${v}</text>`;
  }
  plan.forEach(s=>{
    const current=minute>=s.start&&minute<s.end;
    svg+=`<rect x="${x(s.hour)-step*.3}" y="${y(s.pieces)}" width="${step*.6}" height="${bottom-y(s.pieces)}" rx="3" fill="${current?'#3c5638':'#bac9a4'}"><title>${slotLabel(s.hour)}: cook ${s.pieces} pieces</title></rect><text x="${x(s.hour)}" y="${y(s.pieces)-7}" text-anchor="middle" font-family="DM Sans,sans-serif" font-size="${W<500?11:13}" fill="#3c5638">${s.pieces}</text><text x="${x(s.hour)}" y="223" text-anchor="middle" font-family="DM Sans,sans-serif" font-size="11" fill="#687064">${hourLabel(s.hour)}</text>`;
  });
  svg+=`<polyline points="${slots.map(s=>`${x(s.hour)},${y(s.mean)}`).join(' ')}" fill="none" stroke="#ba5527" stroke-width="2.5" stroke-linejoin="round"/>`;
  slots.forEach(s=>{svg+=`<circle cx="${x(s.hour)}" cy="${y(s.mean)}" r="3.5" fill="#ba5527" stroke="white" stroke-width="1"><title>${slotLabel(s.hour)}: ${s.mean.toFixed(1)} expected sales, in pieces</title></circle>`});
  if(minute>=600&&minute<SERVICE_END){
    const nx=left+(minute/60-10)*step;
    svg+=`<line x1="${nx}" x2="${nx}" y1="22" y2="${bottom}" stroke="#3c5638" stroke-dasharray="3 3"/><text x="${Math.max(left+15,Math.min(right-15,nx))}" y="13" text-anchor="middle" font-family="DM Sans,sans-serif" font-size="10" fill="#3c5638">NOW</text>`;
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
  $('slot-status').textContent=before?'FIRST COOKING HOUR':complete?'SERVICE COMPLETE':'COOK THIS HOUR';
  $('slot-label').textContent=complete?'Cooking complete':cookingLabel(display);
  const nextDrop=plan.flatMap(s=>s.drops).find(drop=>drop.start>minute);
  $('countdown-caption').textContent=nextDrop?'NEXT DROP IN':'NO MORE DROPS';
  const remaining=Math.max(0,Math.ceil(((nextDrop?.start??minute)-minute)*60));
  const hrs=Math.floor(remaining/3600),mins=Math.floor((remaining%3600)/60),secs=remaining%60;
  $('countdown').textContent=!nextDrop?'—':hrs>0?`${hrs}h ${String(mins).padStart(2,'0')}m`:`${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
  $('target').textContent=display?display.pieces:'0';
  $('target-label').textContent=complete?'NO MORE COOKING PLANNED':'COOKING TARGET';
  $('target-note').textContent=complete?'Service is complete.':display.pieces===0?'No drop needed; earlier fresh batches cover forecast demand.':'Hourly plan · assumes earlier scheduled drops were cooked';
  $('batch-note').textContent=display?(display.pieces===0?'No batch needed':display.drops.map(drop=>`${timeLabel(drop.start)} · ${drop.pieces} pcs`).join(' / ')):'';
  $('data-source').textContent=`${filename} · ${data.start} – ${data.end} · ${slots[0].samples} matching ${slots[0].samples===1?'day':'days'}`;
  $('curve-description').textContent=`${location} · ${FRY_MINUTES} min fryer · ${HOLD_MINUTES} min hold after ready · pieces per hour`;
  const active=slots.find(s=>s.hour===hour);
  const next=slots.find(s=>s.hour===hour+1);
  $('trend').textContent=before?'Lunch service ahead':minute>=SERVICE_END?'Today’s service is complete':next?(next.mean>(active?.mean??0)?'Demand builds next hour':next.mean<(active?.mean??0)?'Demand eases next hour':'Steady demand next hour'):'Last hour of service';
  $('day-total').textContent=`~${Math.round(slots.reduce((n,s)=>n+s.mean,0))} sales today`;
  drawCurve(slots,plan,minute);
  $('slot-count').textContent=`${upcoming.length} ${upcoming.length===1?'hour':'hours'}`;
  $('upcoming-list').innerHTML=upcoming.length?upcoming.map((s,i)=>{
    const badge=i===0?'UP NEXT':'';
    return `<article class="slot-card" aria-label="Cook ${cookingLabel(s)}, ${s.pieces} pieces"><div><div class="slot-time">${cookingLabel(s)}</div><span class="slot-sales">${s.pieces?`Drops: ${s.drops.map(drop=>timeLabel(drop.start)).join(', ')}`:'Covered by earlier batches'}</span><span class="slot-batches">${s.pieces===0?'No batch needed':`${s.batches.join(' + ')} pcs · ${s.batches.length===1?'1 batch':`${s.batches.length} batches`}`}</span>${badge?`<span class="slot-badge">${badge}</span>`:''}</div><div class="slot-number">${s.pieces}<small>pcs</small></div></article>`;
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
  $('slot-count').textContent='0 hours';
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
    render(); window.scrollTo(0,0); $('location').focus({preventScroll:true});
  }catch(error){
    data=undefined; $('upload-screen').hidden=false; $('dashboard').hidden=true; $('dashboard-controls').hidden=true;
    $('upload-error').textContent=error.message; $('upload-error').hidden=false;
  }finally{ $('choose-file').disabled=false; $('choose-file').textContent='Upload Toast CSV'; }
});
setInterval(()=>{if(!$('dashboard').hidden)render()},1000);
