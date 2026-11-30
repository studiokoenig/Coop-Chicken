import { profile, target, forecast, restaurantNow, SERVICE_START, SERVICE_END } from './model.mjs';
const $ = id => document.getElementById(id);
let data, preview = null, location = localStorage.getItem('coop-location') || 'Fishtown';
const hourLabel = h => `${String(h).padStart(2,'0')}h`;
const slotLabel = h => `${hourLabel(h)} – ${hourLabel(h+1)}`;
const timeLabel = minute => `${String(Math.floor(minute/60)%24).padStart(2,'0')}:${String(Math.floor(minute%60)).padStart(2,'0')}`;
const dateObject = date => new Date(`${date}T12:00:00Z`);
function drawCurve(slots, minute, horizon) {
  const W=760,H=170,left=9,right=748,top=26,bottom=136,step=(right-left)/11,max=Math.max(...slots.map(s=>s.mean))*1.15;
  const y=v=>bottom-v/max*(bottom-top);
  const x=m=>left+(m/60-11)*step;
  const bandStart=x(Math.max(660,Math.min(1320,minute))),bandEnd=x(Math.max(660,Math.min(1320,minute+90)));
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Hourly demand curve for ${location}. ${slots.map(s=>`${hourLabel(s.hour)}: ${target(s.mean)} pieces`).join(', ')}"><line x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}" stroke="#dce1d5"/>`;
  if(bandEnd>bandStart) svg+=`<rect x="${bandStart}" y="${top-5}" width="${bandEnd-bandStart}" height="${bottom-top+5}" fill="#e6f28b" opacity=".45" rx="4"/>`;
  slots.forEach(s=>{
    const current=minute>=s.hour*60&&minute<(s.hour+1)*60;
    const past=minute>=(s.hour+1)*60;
    const barX=x(s.hour*60)+step*.18,barY=y(s.mean),barW=step*.64;
    svg+=`<rect x="${barX}" y="${barY}" width="${barW}" height="${bottom-barY}" rx="4" fill="${current?'#3c5638':past?'#e2e6dc':'#bac9a4'}"><title>${slotLabel(s.hour)}: ${target(s.mean)} pieces</title></rect><text x="${x(s.hour*60)+step/2}" y="158" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="12" fill="${current?'#20291f':'#687064'}">${hourLabel(s.hour)}</text>`;
  });
  if(minute>=SERVICE_START&&minute<SERVICE_END){
    const nx=x(minute);
    svg+=`<line x1="${nx}" x2="${nx}" y1="16" y2="${bottom+2}" stroke="#3c5638" stroke-width="1.5" stroke-dasharray="3 3"/><rect x="${Math.max(0,Math.min(W-42,nx-21))}" y="0" width="42" height="19" rx="4" fill="#3c5638"/><text x="${Math.max(21,Math.min(W-21,nx))}" y="13" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="10" font-weight="700" fill="white">NOW</text>`;
  }
  $('curve').innerHTML=svg+'</svg>';
}
function render() {
  if(!data)return;
  const now=preview||restaurantNow();
  const slots=profile(data,location,now.date),minute=now.minute,hour=Math.floor(minute/60),before=minute<SERVICE_START,closed=minute>=SERVICE_END;
  const active=slots.find(s=>s.hour===hour),display=before?slots[0]:active;
  const horizon=forecast(slots,minute);
  $('mode').textContent=preview?'PREVIEW':'LIVE CLOCK';$('mode').classList.toggle('preview',!!preview);
  $('date-label').textContent=dateObject(now.date).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
  $('clock').textContent=timeLabel(minute);
  $('slot-status').textContent=before?'FIRST HOUR':closed?'SERVICE COMPLETE':'THIS HOUR';
  $('slot-label').textContent=closed?'Kitchen closed':slotLabel(display.hour);
  $('countdown-caption').textContent=before?'FIRST SLOT IN':closed?'NEXT SLOT IN':'NEXT SLOT IN';
  const remaining=Math.max(0,Math.ceil((before?SERVICE_START:closed?SERVICE_END:(hour+1)*60)*60-minute*60));
  const hrs=Math.floor(remaining/3600),mins=Math.floor((remaining%3600)/60),secs=remaining%60;
  $('countdown').textContent=closed?'—':hrs>0?`${hrs}h ${String(mins).padStart(2,'0')}m`:`${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
  $('target').textContent=display?target(display.mean):'0';
  $('target-label').textContent=closed?'NO COOKING TARGET':'COOKING TARGET';
  $('target-note').textContent=closed?'All recorded hourly slots are complete.':before?'Total target for the first hour of service':'Total target for this hour · includes pieces already cooked';
  $('horizon-range').textContent=`${timeLabel(minute)} – ${timeLabel(minute+90)}${minute+90>=1440?' (+1 day)':''}`;
  $('horizon-total').textContent=horizon.total;
  $('curve-description').textContent=`${location} · a typical ${dateObject(now.date).toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'})}`;
  const peak=slots.reduce((a,b)=>a.mean>b.mean?a:b);
  const next=slots.find(s=>s.hour===hour+1);
  $('trend').textContent=before?'Lunch service ahead':closed?'Today’s service is complete':next?(next.mean>active.mean?'Demand builds next hour':next.mean<active.mean?'Demand eases next hour':'Steady demand next hour'):'Last hour of service';
  $('day-total').textContent=`~${Math.round(slots.reduce((n,s)=>n+s.mean,0))} pieces today`;
  drawCurve(slots,minute,horizon);
  const future=slots.filter(s=>s.hour*60>minute);
  $('slot-count').textContent=`${future.length} ${future.length===1?'slot':'slots'}`;
  $('upcoming-list').innerHTML=future.length?future.map((s,i)=>{
    const overlap=horizon.parts.find(p=>p.hour===s.hour);
    const badge=overlap?'IN NEXT 90 MIN':i===0?'UP NEXT':'';
    return `<article class="slot-card ${overlap?'near':''}" aria-label="${slotLabel(s.hour)}, ${target(s.mean)} pieces${overlap?', overlaps next 90 minutes':''}"><div><div class="slot-time">${slotLabel(s.hour)}</div>${badge?`<span class="slot-badge">${badge}</span>`:''}</div><div class="slot-number">${target(s.mean)}<small>pcs</small></div></article>`;
  }).join(''):'<p class="empty">All slots complete.<br>See you next service.</p>';
  renderWeekly(now.date);
}
function renderWeekly(date){
  const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],order=[1,2,3,4,5,6,0],dow=dateObject(date).getUTCDay();
  const totals=order.map(d=>data.locations[location][d].reduce((sum,s)=>sum+s.mean,0)),max=Math.max(...totals);
  $('weekly-chart').innerHTML=totals.map((t,i)=>`<div class="week-col ${order[i]===dow?'active':''}"><span>${Math.round(t)}</span><div class="week-bar" style="height:${t/max*90}px" role="img" aria-label="${days[i]}, ${Math.round(t)} pieces per day"></div><span>${days[i]}</span></div>`).join('');
}
$('location').addEventListener('change',e=>{location=e.target.value;localStorage.setItem('coop-location',location);render()});
$('preview-toggle').addEventListener('click',()=>{const open=$('preview-controls').hidden;$('preview-controls').hidden=!open;$('preview-toggle').setAttribute('aria-expanded',String(open));if(open&&!$('preview-date').value)$('preview-date').value=(preview||restaurantNow()).date;});
$('apply-preview').addEventListener('click',()=>{const date=$('preview-date').value,time=$('preview-time').value;if(!date||!time){$('preview-date').reportValidity();$('preview-time').reportValidity();return}const [h,m]=time.split(':').map(Number);preview={date,minute:h*60+m};render()});
$('go-live').addEventListener('click',()=>{preview=null;$('preview-controls').hidden=true;$('preview-toggle').setAttribute('aria-expanded','false');render()});
$('about-button').addEventListener('click',()=>$('about').showModal());$('close-about').addEventListener('click',()=>$('about').close());
$('about').addEventListener('click',e=>{if(e.target===$('about')){const r=$('about').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('about').close()}});
$('fullscreen').addEventListener('click',async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch{ $('fullscreen').title='Fullscreen is unavailable in this browser'; }});
document.addEventListener('fullscreenchange',()=>{$('fullscreen').setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen')});
try{const response=await fetch('model-data.json');if(!response.ok)throw new Error('Data unavailable');data=await response.json();if(!data.locations[location])location='Fishtown';$('location').value=location;render();setInterval(()=>{if(!preview)render()},1000)}catch(e){$('error').hidden=false;$('error').textContent='The forecast could not load. Please refresh to try again.';console.error(e)}
