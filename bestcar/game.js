'use strict';
(() => {
const $=id=>document.getElementById(id), c=$('road'), g=c.getContext('2d');
const Wc=c.width, Hc=c.height, TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rnd=(a,b)=>a+Math.random()*(b-a), mod=(v,m)=>((v%m)+m)%m;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const W=2400, H=1920, S=240;
const CARS=[
 {name:'Falcon GT', color:'#c5cbd2', top:180, accel:58, grip:1.0, desc:'Balanced everyday coupe'},
 {name:'Viper Sport', color:'#e6b92d', top:240, accel:78, grip:1.05, desc:'Quick and sharp sports car'},
 {name:'Maverick Muscle', color:'#dc7134', top:260, accel:96, grip:.85, desc:'Huge power, wild steering'},
 {name:'Apex Supercar', color:'#cf3540', top:320, accel:112, grip:1.1, desc:'Race-bred supercar'},
 {name:'Phantom Hypercar', color:'#9174d0', top:420, accel:142, grip:1.2, desc:'Fastest car in the game'},
 {name:'Solar EV Roadster', color:'#3fb6a8', top:290, accel:128, grip:1.15, desc:'Instant electric torque'}
];
const pal=['#c9a386','#8fb0bd','#b49fd0','#d8c49a','#9aa7b1','#93b8a4','#c2a8b8'];
const blocks=[];
for(let i=0;i<10;i++)for(let j=0;j<8;j++) blocks.push({x:i*S+78,y:j*S+78,w:84,h:84,type:(i*7+j*3)%8});
const PLACES=[
 {name:'Cafe Luna', kind:'cafe', x:255, y:255, r:34, color:'#ff8c69'},
 {name:'City Garage — repairs your car here', kind:'garage', x:1680, y:255, r:52, color:'#58b5e5'},
 {name:'Star Shop', kind:'shop', x:705, y:1455, r:34, color:'#ffd23d'},
 {name:'Central Park Ponds', kind:'park', x:360, y:120, r:46, color:'#7dd87d'}
];
PLACES.forEach(p=>p.cool=0);
const isSolid=(x,y,r)=>x<r||y<r||x>W-r||y>H-r||blocks.some(b=>b.type!==7&&x+r>b.x&&x-r<b.x+b.w&&y+r>b.y&&y-r<b.y+b.h);
const blockAt=(x,y)=>blocks.find(b=>x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h);
const inPark=(x,y)=>{const b=blockAt(x,y);return !!(b&&b.type===7)};
const nearRoad=(x,y)=>{const mx=((x%S)+S)%S,my=((y%S)+S)%S;return Math.min(mx,S-mx)<56||Math.min(my,S-my)<56};
const isDirtRoad=(x,y)=>Math.abs(y-720)<56||Math.abs(y-1680)<56;
let selected=0, started=false, muted=false, viewMode=0, onFoot=false, paused=false, keys={};
let engCtx=null, engOsc=null, engGain=null, engFilter=null;
let speed=0, steerVis=0, shake=0, slowmoT=0, clockT=0, dayT=.16, runDist=0, healMeter=0, fovK=1;
let score=0, combo=0, nitro=100, nitroActive=false, damage=0, bumperOff=false, wheelOff=false, crashCool=0, smokeT=0, frameN=0, walkPhase=0;
let bestDist=0; try{ bestDist=+localStorage.getItem('bestcar_best')||0; }catch(e){}
const p={x:240,y:240,a:0};
const foot={x:240,y:270,a:0};
const traffic=[], debris=[], sparks=[], smokeP=[], dust=[], skids=[];
const car=()=>CARS[selected];
function poly(pts,color){g.fillStyle=color;g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.fill()}
function rr(x,y,w,h,r,color){g.fillStyle=color;g.beginPath();g.roundRect(x,y,Math.max(w,.5),Math.max(h,.5),Math.max(0,Math.min(r,Math.abs(w)/2,Math.abs(h)/2)));g.fill()}
function ell(x,y,rx,ry,color){g.fillStyle=color;g.beginPath();g.ellipse(x,y,Math.max(rx,0),Math.max(ry,0),0,0,TAU);g.fill()}
const dayDark=()=>clamp(.5-.5*Math.sin(dayT*TAU),0,1);
const lampI=()=>clamp((dayDark()-.22)/.78,0,1);

// Garage picker
const grid=$('carGrid');
CARS.forEach((a,i)=>{
 const b=document.createElement('button'); b.className='car-card'+(i===selected?' active':'');
 b.innerHTML=`<h3>${a.name}</h3><div class="swatch" style="background:${a.color}"></div><p>${a.top} km/h top speed · ${a.desc}</p>`+
 `<div class="stat"><span>Speed</span><div class="bar"><i style="width:${Math.round(a.top/420*100)}%"></i></div></div>`+
 `<div class="stat"><span>Accel</span><div class="bar"><i style="width:${Math.round(a.accel/142*100)}%"></i></div></div>`+
 `<div class="stat"><span>Grip</span><div class="bar"><i style="width:${Math.round(a.grip/1.2*100)}%"></i></div></div>`;
 b.onclick=()=>selectCar(i); grid.append(b);
});
function selectCar(i){
 selected=i;
 document.querySelectorAll('.car-card').forEach((x,j)=>x.classList.toggle('active',j===i));
 const a=car();
 $('pickInfo').textContent=`You picked: ${a.name} — top speed ${a.top} km/h.${bestDist>0?` Best distance so far: ${(bestDist/1000).toFixed(2)} km.`:''} Press Start engine & drive!`;
}
selectCar(0);
function startEngine(){
 try{
  if(engCtx){ if(engCtx.state==='suspended') engCtx.resume(); return; }
  const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
  engCtx=new AC(); engFilter=engCtx.createBiquadFilter(); engFilter.type='lowpass'; engFilter.frequency.value=520;
  engGain=engCtx.createGain(); engGain.gain.value=0;
  engOsc=engCtx.createOscillator(); engOsc.type='sawtooth'; engOsc.frequency.value=52;
  engOsc.connect(engFilter); engFilter.connect(engGain); engGain.connect(engCtx.destination); engOsc.start();
 }catch(e){}
}
$('startBtn').onclick=()=>{ $('garage').style.display='none'; started=true; startEngine(); $('status').textContent='Engine on! Looking from behind your car — Drive with ↑/W, steer with ←/→. A changes view, E gets you out to walk!'; c.focus(); };
$('changeCar').onclick=()=>{ started=false; $('garage').style.display='grid'; };
$('soundBtn').onclick=e=>{ muted=!muted; e.target.textContent=muted?'Sound: off':'Sound: on'; e.target.setAttribute('aria-pressed',String(!muted)); };
function resetRun(){
 speed=0; p.x=240; p.y=240; p.a=0; foot.x=240; foot.y=272; foot.a=0; onFoot=false; viewMode=0;
 damage=0; bumperOff=false; wheelOff=false; score=0; combo=0; nitro=100; nitroActive=false; paused=false;
 runDist=0; healMeter=0; slowmoT=0; dayT=.16; debris.length=0; sparks.length=0; smokeP.length=0; dust.length=0; skids.length=0;
 traffic.length=0; buildTraffic();
 $('status').textContent='New run! Drive around the city — the more you drive, the more your car heals itself.';
}
$('resetBtn').onclick=()=>{ resetRun(); c.focus(); };
function toggleExit(){
 if(!started) return;
 if(!onFoot){
  if(Math.abs(speed)>8){ $('status').textContent='Slow down nearly to a stop before you get out!'; return; }
  speed=0; onFoot=true; viewMode=2;
  foot.x=p.x-Math.sin(p.a)*30; foot.y=p.y+Math.cos(p.a)*30; foot.a=p.a;
  $('status').textContent='You got out of the car. Walk with WASD/arrows to places (Cafe, Shop, Park, Garage) — press E by your car to get back in.';
 }else if(dist(foot,p)<48){
  onFoot=false; viewMode=0; p.a=foot.a;
  $('status').textContent='Back in your car! Drive with ↑/W and steer with ←/→ or A/D.';
 }else $('status').textContent='Walk closer to your car, then press E to get back in.';
}
$('exitBtn').onclick=()=>{ toggleExit(); c.focus(); };
$('cockpitBtn').onclick=()=>{ toggleCockpit(); c.focus(); };
function toggleCockpit(){
 if(onFoot){ $('status').textContent='Get back in your car to change driving view!'; return; }
 viewMode=(viewMode+1)%3;
 const names=['Chase view — looking at your car from behind. Press A for cockpit.','Cockpit view — sitting in your car. Press A for top view.','Top view — looking down on the city. Press A for chase view from behind your car.'];
 $('status').textContent=names[viewMode];
}
window.addEventListener('keydown',e=>{
 keys[e.code]=true;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
 if(e.repeat) return;
 if(!started) return;
 if(e.code==='KeyP'||e.code==='Escape'){ paused=!paused; $('status').textContent=paused?'Paused — press P to resume.':'Resumed — drive!'; }
 if(e.code==='KeyR') resetRun();
 if(e.code==='KeyE') toggleExit();
});
window.addEventListener('keyup',e=>{ keys[e.code]=false; });
window.addEventListener('blur',()=>{ keys={}; });
// Cockpit toggle on A key press (keydown edge, before it is used as steer)
window.addEventListener('keydown',e=>{ if(!e.repeat&&started&&!onFoot&&e.code==='KeyA') toggleCockpit(); });
document.querySelectorAll('[data-key]').forEach(b=>{
 const down=e=>{ e.preventDefault(); try{b.setPointerCapture(e.pointerId)}catch(_){} keys[b.dataset.key]=true; b.classList.add('pressed'); };
 const up=()=>{ keys[b.dataset.key]=false; b.classList.remove('pressed'); };
 b.addEventListener('pointerdown',down); b.addEventListener('pointerup',up); b.addEventListener('pointercancel',up); b.addEventListener('lostpointercapture',up);
});

// Traffic
function buildTraffic(){
 traffic.length=0;
 for(let i=0;i<14;i++){
  const axis=Math.random()<.5?0:1, dir=Math.random()<.5?-1:1;
  const road=(1+Math.floor(Math.random()*8))*S, a=axis?dir*Math.PI/2:(dir>0?0:Math.PI);
  const rx=-Math.sin(a), ry=Math.cos(a), along=rnd(60,axis?H-60:W-60);
  traffic.push({x:axis?road+rx*26:along, y:axis?along:road+ry*26, a, axis, dir, v:rnd(38,62), base:0,
   color:['#aab8c5','#c74b3f','#446f98','#6b8e6b','#d4a017','#e1ded2','#7a5fa0'][i%7], kind:Math.random()<.18?'truck':'car', spinA:0, spinV:0, hitCool:0});
 }
 traffic.forEach(t=>t.base=t.v);
}
buildTraffic();

// Damage / debris / slow-mo
function setDamage(nd,silent){
 const ob=bumperOff, ow=wheelOff;
 damage=clamp(nd,0,100); bumperOff=damage>=25; wheelOff=damage>=60;
 if(!silent&&bumperOff&&!ob) $('status').textContent='Your bumper just fell off! Keep driving and your car will heal it back on.';
 if(!silent&&wheelOff&&!ow) $('status').textContent='A wheel came loose! Limp mode — drive to heal, slow and steady.';
 if(!silent&&!bumperOff&&ob) $('status').textContent='Healed! Your bumper is back on. Driving repairs your car.';
 if(!silent&&!wheelOff&&ow) $('status').textContent='Healed! Your wheel is fixed. Driving repairs your car.';
}
function spawnDebris(type,x,y,ang,spd){
 const va=rnd(-9,9);
 debris.push({type,x,y,vx:Math.cos(ang)*spd+rnd(-40,40),vy:Math.sin(ang)*spd+rnd(-40,40),a:rnd(0,TAU),va,life:45,color:car().color});
}
function crashInto(t){
 const impact=Math.abs(speed);
 slowmoT=1.15; shake=16; combo=0; crashCool=1; statusTStop();
 const before=damage, wasBumper=bumperOff, wasWheel=wheelOff;
 setDamage(damage+impact*.22);
 if(!wasBumper&&bumperOff) spawnDebris('bumper',p.x+Math.cos(p.a)*22,p.y+Math.sin(p.a)*22,p.a,impact*.9);
 if(before<=38&&damage>38) spawnDebris('door',p.x,p.y,p.a+rnd(-1,1),impact*.7);
 if(!wasWheel&&wheelOff) spawnDebris('wheel',p.x-Math.sin(p.a)*18,p.y+Math.cos(p.a)*18,p.a,impact*.55);
 if(before<=16&&damage>16) spawnDebris('mirror',p.x+Math.cos(p.a)*14,p.y+Math.sin(p.a)*14,p.a+rnd(-1.4,1.4),impact*.8);
 for(let i=0;i<26;i++){ const sa=rnd(0,TAU); sparks.push({x:p.x,y:p.y,vx:Math.cos(sa)*rnd(40,230),vy:Math.sin(sa)*rnd(40,230),life:rnd(.25,.8),max:.8}); }
 speed*=.28; if(impact>55) p.a+=rnd(.25,.6)*(Math.random()<.5?-1:1);
 if(t){ t.v=t.base*.1; t.spinV=rnd(-7,7); t.hitCool=2; const dx=p.x-t.x, dy=p.y-t.y, dd=Math.hypot(dx,dy)||1; p.x+=dx/dd*26; p.y+=dy/dd*26; }
 $('status').textContent='CRASH! Slow motion… parts fly off and your car is damaged. Drive around to heal it!';
}
function statusTStop(){ /* crash message protected by crashCool timer in update */ }

function updateTraffic(dt){
 for(const t of traffic){
  t.hitCool=Math.max(0,t.hitCool-dt);
  let tv=t.base;
  const relx=p.x-t.x, rely=p.y-t.y, along=relx*Math.cos(t.a)+rely*Math.sin(t.a), lat=Math.abs(-relx*Math.sin(t.a)+rely*Math.cos(t.a));
  if(!onFoot&&along>0&&along<80&&lat<32) tv*= .25;
  t.v+=(tv-t.v)*Math.min(1,dt*2);
  t.spinA=(t.spinA||0)+t.spinV*dt; t.spinV*=Math.exp(-2.2*dt); if(Math.abs(t.spinV)<.05) t.spinV=0;
  t.x=mod(t.x+Math.cos(t.a)*t.v*dt,W); t.y=mod(t.y+Math.sin(t.a)*t.v*dt,H);
  if(!onFoot&&crashCool<=0&&t.hitCool<=0&&dist(p,t)<(t.kind==='truck'?40:34)&&Math.abs(speed)>12){ crashInto(t); }
 }
}
function updateDrive(dt){
 const a=car();
 const steer=((keys.ArrowRight||keys.KeyD)?1:0)-((keys.ArrowLeft||keys.KeyA&&false)?1:0);
 steerVis+=(steer-steerVis)*Math.min(1,dt*10);
 const dmgTop=(damage>75?.42:damage>50?.68:1);
 const onDirt=isDirtRoad(p.x,p.y);
 let topNow=a.top*dmgTop*(onDirt?.78:(p.x<165&&!nearRoad(p.x,p.y)?.85:1));
 const wantNitro=keys.ShiftLeft||keys.ShiftRight;
 nitroActive=!!(wantNitro&&nitro>0&&Math.abs(speed)>6);
 if(nitroActive){ topNow*=1.42; nitro=Math.max(0,nitro-dt*34); } else nitro=Math.min(100,nitro+dt*11);
 if(keys.ArrowUp||keys.KeyW) speed+=a.accel*dt*(1-.72*Math.abs(speed)/Math.max(topNow,1));
 if(nitroActive) speed+=(a.accel*.8+70)*dt*(1-.5*Math.abs(speed)/topNow);
 if(keys.ArrowDown||keys.KeyS){ if(speed>2) speed-=185*dt; else speed=Math.max(-45,speed-70*dt); }
 speed-=speed*.3*dt;
 if(Math.abs(speed)<.6&&!(keys.ArrowUp||keys.KeyW)) speed=0;
 if(Math.abs(speed)>topNow) speed-=Math.sign(speed)*85*dt;
 const parkSlow=inPark(p.x,p.y);
 if(parkSlow&&Math.abs(speed)>40) speed-=Math.sign(speed)*45*dt;
 const turnable=clamp(Math.abs(speed)/55,0,1);
 p.a+=steer*dt*1.85*a.grip*(onDirt?.72:1)*turnable*(1-.3*clamp(Math.abs(speed)/300,0,1))*(speed<-.5?-1:1);
 const ms=speed/3.6, ox=p.x, oy=p.y;
 const vx=Math.cos(p.a)*ms*dt, vy=Math.sin(p.a)*ms*dt;
 const hitWall=()=>{
  if(Math.abs(speed)>28){ setDamage(damage+Math.abs(speed)*.12); shake=10; for(let i=0;i<8;i++) sparks.push({x:p.x,y:p.y,vx:rnd(-120,120),vy:rnd(-120,120),life:rnd(.2,.5),max:.5}); }
  speed*=.3;
 };
 if(!isSolid(p.x+vx,p.y,20)) p.x+=vx; else hitWall();
 if(!isSolid(p.x,p.y+vy,20)) p.y+=vy; else hitWall();
 p.x=clamp(p.x,22,W-22); p.y=clamp(p.y,22,H-22);
 const moved=Math.hypot(p.x-ox,p.y-oy);
 if(Math.abs(speed)>15&&onDirt&&Math.random()<.6) dust.push({x:p.x-Math.cos(p.a)*20,y:p.y-Math.sin(p.a)*20,vx:-Math.cos(p.a)*24+rnd(-14,14),vy:-Math.sin(p.a)*24+rnd(-14,14),life:rnd(.4,.9),max:.9,r:rnd(4,9)});
 if(frameN%3===0&&((keys.ArrowDown||keys.KeyS)&&speed>70||steer&&Math.abs(speed)>95)){ const bx=p.x-Math.cos(p.a)*16, by=p.y-Math.sin(p.a)*16, px2=-Math.sin(p.a), py2=Math.cos(p.a); skids.push({x:bx+px2*10,y:by+py2*10,a:p.a,life:25}); skids.push({x:bx-px2*10,y:by-py2*10,a:p.a,life:25}); if(skids.length>420) skids.splice(0,skids.length-420); }
 runDist+=moved;
 distMbest();
 healMeter+=moved;
 if(healMeter>28&&damage>0){ healMeter-=28; setDamage(damage-1); }
 updateTraffic(dt);
 crashCool=Math.max(0,crashCool-dt);
 if(nitroActive&&Math.random()<.8) dust.push({x:p.x-Math.cos(p.a)*24,y:p.y-Math.sin(p.a)*24,vx:-Math.cos(p.a)*30+rnd(-8,8),vy:-Math.sin(p.a)*30+rnd(-8,8),life:.4,max:.4,r:rnd(4,8),hot:true});
 if(damage>32){ smokeT-=dt; if(smokeT<=0){ smokeT=.16-damage/300; smokeP.push({x:p.x+Math.cos(p.a)*20,y:p.y+Math.sin(p.a)*20,vx:rnd(-6,6),vy:rnd(-14,-6),life:rnd(1.2,2.2),max:2.2,r:rnd(5,9)}); } }
 // garage repairs while parked/driving slowly inside its zone
 const gz=PLACES.find(pl=>pl.kind==='garage');
 if(Math.hypot(p.x-gz.x,p.y-gz.y)<gz.r+18&&damage>0){ setDamage(damage-9*dt,true); if(frameN%30===0) $('status').textContent='At the City Garage — your car is being repaired…'; }
}
function distMbest(){ if(runDist>bestDist+25){ bestDist=Math.floor(runDist); try{ localStorage.setItem('bestcar_best',String(bestDist)); }catch(e){} } return false; }
function updateFoot(dt){
 let dx=((keys.ArrowRight||keys.KeyD)?1:0)-((keys.ArrowLeft||keys.KeyA)?1:0);
 let dy=((keys.ArrowDown||keys.KeyS)?1:0)-((keys.ArrowUp||keys.KeyW)?1:0);
 const len=Math.hypot(dx,dy);
 if(len>0){
  dx/=len; dy/=len; foot.a=Math.atan2(dy,dx); walkPhase+=dt*11;
  const sp=5.4*dt;
  if(!isSolid(foot.x+dx*sp,foot.y,9)) foot.x+=dx*sp;
  if(!isSolid(foot.x,foot.y+dy*sp,9)) foot.y+=dy*sp;
  foot.x=clamp(foot.x,14,W-14); foot.y=clamp(foot.y,14,H-14);
 }
 for(const pl of PLACES){
  pl.cool=Math.max(0,pl.cool-dt);
  if(Math.hypot(foot.x-pl.x,foot.y-pl.y)<pl.r&&pl.cool<=0){
   pl.cool=25; score+=150;
   $('status').textContent=pl.kind==='garage'?`Welcome to the ${pl.name}! You are repairing your car here. +150 pts`:`Welcome to ${pl.name}! +150 pts — explore the city on foot!`;
   for(let i=0;i<12;i++) sparks.push({x:foot.x+rnd(-16,16),y:foot.y-14+rnd(-8,8),vx:rnd(-30,30),vy:rnd(-50,-10),life:rnd(.4,.9),max:.9});
  }
  if(pl.kind==='garage'&&Math.hypot(foot.x-pl.x,foot.y-pl.y)<pl.r&&damage>0) setDamage(damage-9*dt,true);
 }
 if(dist(foot,p)<48&&frameN%40===0) $('status').textContent='Press E to get back in your car.';
}
function updateParts(dt){
 for(let i=debris.length-1;i>=0;i--){ const d=debris[i]; d.x+=d.vx*dt; d.y+=d.vy*dt; const fr=Math.exp(-2.4*dt); d.vx*=fr; d.vy*=fr; d.a+=d.va*dt; d.va*=Math.exp(-3*dt); d.life-=dt; if(d.life<=0) debris.splice(i,1); }
 for(let i=sparks.length-1;i>=0;i--){ const s=sparks[i]; s.x+=s.vx*dt; s.y+=s.vy*dt; s.vy+=160*dt; s.life-=dt; if(s.life<=0) sparks.splice(i,1); }
 for(let i=smokeP.length-1;i>=0;i--){ const s=smokeP[i]; s.x+=s.vx*dt; s.y+=s.vy*dt; s.r+=dt*9; s.life-=dt; if(s.life<=0) smokeP.splice(i,1); }
 for(let i=dust.length-1;i>=0;i--){ const s=dust[i]; s.x+=s.vx*dt; s.y+=s.vy*dt; s.r+=dt*16; s.life-=dt; if(s.life<=0) dust.splice(i,1); }
 for(let i=skids.length-1;i>=0;i--){ skids[i].life-=dt; if(skids[i].life<=0) skids.splice(i,1); }
 shake=Math.max(0,shake-dt*46);
}

// ---------- Drawing helpers ----------
function drawCarTopDown(x,y,a,color,isPlayer,kind,tilt){
 const w=kind==='truck'?30:24, h=kind==='truck'?64:46;
 g.save(); g.translate(x,y); g.rotate(a+(tilt||0));
 ell(2,3,w*.62,h*.52,'rgba(0,0,0,.28)');
 g.fillStyle='#14181c';
 g.fillRect(-w/2-2,-h*.36,5,h*.2); g.fillRect(w/2-3,-h*.36,5,h*.2);
 g.fillRect(-w/2-2,h*.16,5,h*.2); g.fillRect(w/2-3,h*.16,5,h*.2);
 if(kind==='truck'){
  rr(-w/2,-h/2,w,h*.72,4,'#e6ebef'); rr(-w/2,-h/2,w,h*.16,4,color);
  rr(-w/2,h*.22,w,h*.28,4,color);
 }else{
  rr(-w/2,-h/2,w,h,7,color);
  rr(-w*.36,h*.08,w*.72,h*.34,5,'rgba(0,0,0,.25)');
  rr(-w*.34,-h*.08,w*.68,h*.3,4,'#bcd8e8');
  rr(-w*.3,-h*.38,w*.6,h*.22,4,'#d8ecf6');
 }
 if(isPlayer){
  if(!bumperOff) rr(-w/2-1,h/2-5,w+2,6,2,'#39424a');
  else { g.strokeStyle='#23282e'; g.lineWidth=2; g.beginPath(); g.moveTo(-w/2,h/2-2); g.lineTo(-w*.1,h/2+2); g.lineTo(w*.15,h/2-3); g.lineTo(w/2,h/2-1); g.stroke(); }
  if(wheelOff){ g.fillStyle='#0c0e11'; g.fillRect(w/2-4,-h*.34,5,4); }
 }
 rr(-w*.34,-h/2-2,w*.16,4,1,'#ff3b30'); rr(w*.18,-h/2-2,w*.16,4,1,'#ff3b30');
 rr(-w*.3,h/2-3,w*.13,3,1,'#ffe9a8'); rr(w*.17,h/2-3,w*.13,3,1,'#ffe9a8');
 g.restore();
}
function drawFoot(x,y,a){
 g.save(); g.translate(x,y);
 ell(2,4,9,5,'rgba(0,0,0,.3)');
 g.rotate(a);
 const sw=Math.sin(walkPhase)*5;
 g.fillStyle='#2c3542'; g.fillRect(-3,2+sw*.3,5,9); g.fillRect(1,2-sw*.3,5,9);
 rr(-6,-6,12,13,5,'#1f8a70');
 g.fillStyle='#e8b08a'; g.beginPath(); g.arc(3,0,5.2,0,TAU); g.fill();
 g.fillStyle='#4a3220'; g.beginPath(); g.arc(3.8,-1,4.4,Math.PI*.9,Math.PI*1.9); g.fill();
 g.restore();
}
function drawSpeedo(sx,sy,r){
 const a=car(), frac=clamp(Math.abs(speed)/(a.top*(nitroActive?1.42:1)),0,1), a0=Math.PI*.75, sweep=Math.PI*1.5;
 g.fillStyle='rgba(10,16,22,.88)'; g.beginPath(); g.arc(sx,sy,r,0,TAU); g.fill();
 g.strokeStyle='#62717d'; g.lineWidth=3; g.beginPath(); g.arc(sx,sy,r,0,TAU); g.stroke();
 g.strokeStyle='#8fa3b0'; g.lineWidth=2;
 for(let i=0;i<=12;i++){ const aa=a0+sweep*i/12; g.beginPath(); g.moveTo(sx+Math.cos(aa)*(r-9),sy+Math.sin(aa)*(r-9)); g.lineTo(sx+Math.cos(aa)*(r-16),sy+Math.sin(aa)*(r-16)); g.stroke(); }
 const na=a0+sweep*frac*(speed<0?-1:1);
 g.strokeStyle=speed<0?'#ffb02e':'#ff5040'; g.lineWidth=3.5; g.beginPath(); g.moveTo(sx,sy); g.lineTo(sx+Math.cos(na)*(r-20),sy+Math.sin(na)*(r-20)); g.stroke();
 g.fillStyle='#dfe5ea'; g.beginPath(); g.arc(sx,sy,5,0,TAU); g.fill();
 g.textAlign='center'; g.fillStyle='#aee1ff'; g.font='bold 10px Arial'; g.fillText(a.name,sx,sy-r*.42);
 g.fillStyle='#fff'; g.font='bold '+(r*.3)+'px Arial'; g.fillText(Math.abs(Math.round(speed)),sx,sy+r*.38);
 g.font='10px Arial'; g.fillStyle='#aab3c5'; g.fillText(speed<0?'km/h REV':'km/h',sx,sy+r*.55);
 g.textAlign='left';
}
function drawTripPanel(x,y,w){
 rr(x,y,w,86,8,'rgba(10,16,22,.82)');
 g.font='bold 12.5px Arial'; g.textAlign='left';
 g.fillStyle='#aee1ff'; g.fillText(`Distance ${(runDist/1000).toFixed(2)} km`,x+12,y+22);
 g.fillStyle='#dfe9f2'; g.fillText(`Best ${(bestDist/1000).toFixed(2)} km · Score ${score}`,x+12,y+42);
 g.fillText(`Damage ${Math.round(damage)}%${damage>50?' — drive to heal!':''}`,x+12,y+62);
 rr(x+12,y+68,w-24,7,3,'#101820'); rr(x+12,y+68,(w-24)*clamp(nitro/100,0,1),7,3,nitroActive?'#ff8c3b':'#58b5e5');
 g.fillStyle='#aee1ff'; g.font='bold 9px Arial'; g.fillText('NITRO',x+12,y+84);
}

// ---------- Top-down city ----------
function drawCity(){
 const focus=onFoot?foot:p;
 const cx=clamp(focus.x-Wc/2,0,Math.max(W-Wc,0)), cy=clamp(focus.y-Hc/2,0,Math.max(H-Hc,0));
 g.save();
 if(shake>0) g.translate(rnd(-shake,shake)*.5,rnd(-shake,shake)*.35);
 g.translate(-cx,-cy);
 g.fillStyle='#6f9a58'; g.fillRect(cx-20,cy-20,Wc+40,Hc+40);
 // west coast: sea + beach
 g.fillStyle='#2b7fa3'; g.fillRect(0,cy-20,72,Hc+40);
 g.fillStyle='#3587ad'; g.fillRect(0,cy-20,36,Hc+40);
 g.strokeStyle='rgba(255,255,255,.65)'; g.lineWidth=2;
 for(let wy=cy-10;wy<cy+Hc+20;wy+=42){ g.beginPath(); g.arc(64,wy+Math.sin(clockT*2+wy*.05)*4,10,Math.PI*.35,Math.PI*1.25); g.stroke(); }
 g.fillStyle='#ecd9a3'; g.fillRect(72,cy-20,96,Hc+40);
 g.fillStyle='rgba(180,150,90,.5)'; for(let wy=cy;wy<cy+Hc;wy+=58) g.fillRect(80,wy+((wy*7)%23),10,4);
 // parks
 for(const b of blocks){ if(b.type!==7||b.x+b.w<cx||b.x>cx+Wc||b.y+b.h<cy||b.y>cy+Hc) continue;
  g.fillStyle='#5d8a4a'; g.fillRect(b.x,b.y,b.w,b.h);
  g.fillStyle='#c5b99b'; g.fillRect(b.x+38,b.y,9,b.h); g.fillRect(b.x,b.y+38,b.w,9);
  ell(b.x+26,b.y+26,13,8,'#5f97ad'); ell(b.x+60,b.y+62,10,7,'#5f97ad');
  ell(b.x+23,b.y+23,6,3.5,'#a8d4e6');
  for(let k=0;k<3;k++){ const tx=b.x+16+k*30, ty=b.y+14+(k%2)*52; ell(tx,ty,10,8,'#3e6b34'); ell(tx-3,ty-3,6,5,'#4d7d40'); }
 }
 // roads
 g.fillStyle='#4a4d52';
 for(let k=0;k<=10;k++){ g.fillRect(k*S-56,cy-10,112,Hc+20); }
 for(let k=0;k<=8;k++){ g.fillRect(cx-10,k*S-56,Wc+20,112); }
 // unpaved dirt roads (horizontal roads at y=720 and y=1680)
 g.fillStyle='#8a6a4b'; g.fillRect(cx-10,720-56,Wc+20,112); g.fillRect(cx-10,1680-56,Wc+20,112);
 g.fillStyle='rgba(0,0,0,.18)';
 for(const dy2 of [720,1680]){ g.fillRect(cx-10,dy2-30,Wc+20,9); g.fillRect(cx-10,dy2+21,Wc+20,9); g.fillRect(cx-10,dy2-48,Wc+20,4); g.fillRect(cx-10,dy2+44,Wc+20,4); }
 g.fillStyle='rgba(255,240,200,.25)'; for(let dx2=Math.max(0,cx-20);dx2<cx+Wc+20;dx2+=46){ g.fillRect(dx2,720-3,18,5); g.fillRect(dx2+23,1680-3,18,5); }
 // lane dashes + crosswalks
 g.fillStyle='#e8e8d8';
 for(let k=0;k<=10;k++){ const x=k*S; for(let y=Math.max(0,cy-40);y<Math.min(H,cy+Hc+40);y+=36){ if(Math.floor(y/36)%2) g.fillRect(x-2,y,4,18);} }
 for(let k=0;k<=8;k++){ const y=k*S; for(let x=Math.max(0,cx-40);x<Math.min(W,cx+Wc+40);x+=36){ if(Math.floor(x/36)%2) g.fillRect(x,y-2,18,4);} }
 // sidewalk + buildings
 const dk=dayDark(), lamp=lampI();
 for(const b of blocks){
  if(b.type===7||b.x+b.w<cx-40||b.x>cx+Wc+40||b.y+b.h<cy-40||b.y>cy+Hc+40) continue;
  const sunA=dayT*TAU;
  g.fillStyle='rgba(0,0,0,.18)'; g.fillRect(b.x+14+Math.cos(sunA)*6,b.y+16,b.w,b.h);
  if(lamp>0){ g.globalAlpha=lamp*.14; rr(b.x-6,b.y-6,b.w+12,b.h+12,6,'#ffd98a'); g.globalAlpha=1; }
  g.fillStyle='#b8b4a8'; g.fillRect(b.x-6,b.y-6,b.w+12,b.h+12);
  g.fillStyle=pal[b.type%7]; g.fillRect(b.x,b.y,b.w,b.h);
  g.strokeStyle='rgba(255,255,255,.35)'; g.lineWidth=1.4; g.strokeRect(b.x+5,b.y+5,b.w-10,b.h-10);
  g.fillStyle='rgba(255,255,255,.25)'; g.fillRect(b.x+8,b.y+8,b.w-16,5);
  const hh=Math.sin(b.x*12.9898+b.y*78.233)*43758.5453, hv=hh-Math.floor(hh);
  if(hv>.55){ g.fillStyle='#22395e'; for(let sx2=b.x+15;sx2<b.x+b.w-12;sx2+=13)for(let sy2=b.y+15;sy2<b.y+b.h-12;sy2+=13) g.fillRect(sx2,sy2,9,7); }
  if(b.type>=5&&Math.floor(clockT*1.4)%2===0){ ell(b.x+b.w/2,b.y+8,3,3,'#ff5040'); }
 }
 // street lamps at intersections
 for(let i=0;i<=10;i++)for(let j=0;j<=8;j++){
  const x=i*S+58, y=j*S+58; if(x<cx-30||x>cx+Wc+30||y<cy-30||y>cy+Hc+30) continue;
  if(lamp>0){ const gr=g.createRadialGradient(x,y,2,x,y,74); gr.addColorStop(0,`rgba(255,217,138,${.5*lamp})`); gr.addColorStop(1,'rgba(255,217,138,0)'); g.fillStyle=gr; g.beginPath(); g.arc(x,y,74,0,TAU); g.fill(); }
  ell(x,y,3.2,3.2,'#39424a'); if(lamp>0) ell(x,y,1.8,1.8,'#ffe9a8');
 }
 // places
 for(const pl of PLACES){
  const pulse=1+.12*Math.sin(clockT*3+pl.x);
  g.globalAlpha=.28; ell(pl.x,pl.y,pl.r*pulse,pl.r*pulse*.72,pl.color); g.globalAlpha=1;
  ell(pl.x,pl.y,13,13,pl.color);
  g.fillStyle='#10151b'; g.font='bold 13px Arial'; g.textAlign='center';
  g.fillText(pl.kind==='cafe'?'☕':pl.kind==='garage'?'🔧':pl.kind==='shop'?'🛍':'🌳',pl.x,pl.y+5);
  const fp=onFoot?foot:p;
  if(Math.hypot(fp.x-pl.x,fp.y-pl.y)<330){ g.fillStyle='rgba(10,16,22,.78)'; const tw2=g.measureText(pl.name).width+16; rr(pl.x-tw2/2,pl.y-42,tw2,20,5,'rgba(10,16,22,.78)'); g.fillStyle='#fff'; g.font='bold 11px Arial'; g.fillText(pl.name,pl.x,pl.y-28); }
  g.textAlign='left';
 }
 // debris
 for(const d of debris){
  g.save(); g.translate(d.x,d.y); g.rotate(d.a); g.globalAlpha=clamp(d.life/5,0,1);
  ell(1,3,d.type==='wheel'?8:12,d.type==='wheel'?8:6,'rgba(0,0,0,.25)');
  if(d.type==='wheel'){ ell(0,0,8,8,'#14181c'); ell(0,0,3.4,3.4,'#9aa3ab'); }
  else if(d.type==='bumper') rr(-13,-4,26,8,3,d.color);
  else if(d.type==='door') rr(-10,-12,20,24,4,d.color);
  else { rr(-4,-3,8,6,2,d.color); }
  g.restore();
 }
 g.globalAlpha=1;
 // skid marks
 for(const s of skids){ if(s.x<cx-20||s.x>cx+Wc+20||s.y<cy-20||s.y>cy+Hc+20) continue; g.save(); g.translate(s.x,s.y); g.rotate(s.a); g.globalAlpha=clamp(s.life/25,0,1)*.55; g.fillStyle='#1d2124'; g.fillRect(-2.5,-6,5,12); g.restore(); }
 g.globalAlpha=1;
 // traffic
 for(const t of traffic){ if(t.x<cx-80||t.x>cx+Wc+80||t.y<cy-80||t.y>cy+Hc+80) continue;
  if(dk>.35){ g.save(); g.globalAlpha=.14; poly([[t.x+Math.cos(t.a)*26-Math.sin(t.a)*9,t.y+Math.sin(t.a)*26+Math.cos(t.a)*9],[t.x+Math.cos(t.a)*26+Math.sin(t.a)*9,t.y+Math.sin(t.a)*26-Math.cos(t.a)*9],[t.x+Math.cos(t.a)*130,t.y+Math.sin(t.a)*130]],'#ffe9a8'); g.restore(); }
  drawCarTopDown(t.x,t.y,t.a+(t.spinA||0),t.color,false,t.kind,0);
 }
 // player car / foot
 if(dk>.35&&!onFoot){
  g.save(); g.globalAlpha=.16;
  const hx=p.x+Math.cos(p.a)*24, hy=p.y+Math.sin(p.a)*24, px=-Math.sin(p.a), py=Math.cos(p.a);
  poly([[hx+px*10,hy+py*10],[hx-px*10,hy-py*10],[hx+Math.cos(p.a)*210-px*44,hy+Math.sin(p.a)*210-py*44],[hx+Math.cos(p.a)*210+px*44,hy+Math.sin(p.a)*210+py*44]],'#ffe9a8');
  g.restore();
 }
 if(!onFoot) drawCarTopDown(p.x,p.y,p.a,car().color,true,'car',steerVis*.02);
 else { drawCarTopDown(p.x,p.y,p.a,car().color,true,'car',0); drawFoot(foot.x,foot.y,foot.a); }
 for(const s of smokeP){ g.globalAlpha=clamp(s.life/s.max,0,1)*.3; ell(s.x,s.y,s.r,s.r*.8,'#5a6068'); }
 g.globalAlpha=1;
 for(const s of sparks){ g.globalAlpha=clamp(s.life/s.max,0,1); ell(s.x,s.y,2,2,'#ffd27a'); }
 g.globalAlpha=1;
 for(const s of dust){ g.globalAlpha=clamp(s.life/s.max,0,1)*.7; ell(s.x,s.y,s.r,s.r*.75,s.hot?'#ff8c3b':'#b09a72'); }
 g.globalAlpha=1;
 g.restore();
 if(dk>0){ g.fillStyle=`rgba(8,14,42,${dk*.42})`; g.fillRect(0,0,Wc,Hc); }
 // lamps glow overlay pass above tint for pop
 if(lamp>0){
  const focus=onFoot?foot:p, cx2=clamp(focus.x-Wc/2,0,Math.max(W-Wc,0)), cy2=clamp(focus.y-Hc/2,0,Math.max(H-Hc,0));
  for(let i=0;i<=10;i++)for(let j=0;j<=8;j++){ const x=i*S+58-cx2, y=j*S+58-cy2; if(x<-80||x>Wc+80||y<-80||y>Hc+80) continue; const gr=g.createRadialGradient(x,y,2,x,y,66); gr.addColorStop(0,`rgba(255,217,138,${.34*lamp})`); gr.addColorStop(1,'rgba(255,217,138,0)'); g.fillStyle=gr; g.beginPath(); g.arc(x,y,66,0,TAU); g.fill(); }
 }
}

// ---------- Cockpit (first-person) ----------
function drawPerspective(interior){
 const Fx=Math.cos(p.a), Fy=Math.sin(p.a), Rx=-Fy, Ry=Fx;
 const camX=interior?p.x+Fx*8:p.x-Fx*17, camY=interior?p.y+Fy*8:p.y-Fy*17, eyeH=interior?44:30, hor=Hc*.42, dk=dayDark();
 fovK+=((nitroActive?1.18:1)-fovK)*.08; const focal=Hc*1.05*fovK, camBob=interior?0:Math.sin(runDist*.4)*clamp(Math.abs(speed)/260,0,1)*1.2;
 const proj=(x,y,z)=>{ const dx=x-camX, dy=y-camY, f=dx*Fx+dy*Fy; if(f<9) return null; const l=dx*Rx+dy*Ry, sc=focal/f; return {sx:Wc/2+l*sc, sy:hor+(eyeH-(z||0))*sc, f, sc}; };
 const skyTop=dk<.3?'#6fb1e6':dk<.7?'#41609e':'#071122', skyBot=dk<.3?'#cfe8f5':dk<.7?'#31436e':'#182a4a';
 const sky=g.createLinearGradient(0,0,0,hor); sky.addColorStop(0,skyTop); sky.addColorStop(1,skyBot);
 g.fillStyle=sky; g.fillRect(0,0,Wc,hor+2);
 const mOff=-((camX*.03+camY*.017)%460);
 g.fillStyle=dk>.6?'#33475e':'#7d92a8'; g.beginPath(); g.moveTo(-20,hor);
 for(let mx3=-460;mx3<=Wc+460;mx3+=115){ g.lineTo(mx3+mOff+57,hor-(44+Math.abs(Math.sin((mx3+mOff)*.021))*58)); g.lineTo(mx3+mOff+115,hor); }
 g.lineTo(Wc+20,hor); g.closePath(); g.fill();
 g.fillStyle=dk>.6?'#24344a':'#5f7a94'; g.beginPath(); g.moveTo(-20,hor);
 for(let mx3=-460;mx3<=Wc+460;mx3+=150){ g.lineTo(mx3+mOff*1.7+75,hor-(26+Math.abs(Math.cos((mx3+mOff*1.7)*.017))*42)); g.lineTo(mx3+mOff*1.7+150,hor); }
 g.lineTo(Wc+20,hor); g.closePath(); g.fill();
 const sunA=dayT*TAU, rel=sunA-p.a;
 if(dk<.85&&Math.cos(rel)>-.3){ const sx2=Wc/2+Math.sin(rel)*320, sy2=hor-36-Math.max(0,.5-dk)*120; g.fillStyle=dk>.55?'#f5eedd':'#fff3b5'; g.beginPath(); g.arc(sx2,sy2,dk>.55?16:22,0,TAU); g.fill(); }
 if(dk>.55){ g.fillStyle=`rgba(255,255,255,${dk*.8})`; for(let i=0;i<36;i++){ const hx=(i*173)%Wc, hy=(i*97)%Math.max(30,hor-30); g.fillRect(hx,hy,2,2);} }
 for(let i=0;i<6;i++){ const cxp=((i*310+clockT*7)%(Wc+320))-160, cyp=26+(i*47)%Math.max(36,hor*.5); g.globalAlpha=dk>.6?.18:.75; ell(cxp,cyp,54,13,'#ffffff'); ell(cxp+36,cyp+5,38,10,'#ffffff'); }
 g.globalAlpha=1;
 const gr=g.createLinearGradient(0,hor,0,Hc); gr.addColorStop(0,dk>.6?'#2c4632':'#7d9b6d'); gr.addColorStop(1,dk>.6?'#1c2f22':'#648c50');
 g.fillStyle=gr; g.fillRect(0,hor,Wc,Hc-hor);
 // ground mosaic tied to world roads
 const groundAt=(x,y)=>{
  if(Math.abs(y-720)<56||Math.abs(y-1680)<56) return ((Math.floor(x/28)+Math.floor(y/28))%2)?'#8a6a4b':'#84684a';
  if(x<70) return ((Math.floor(x/28)+Math.floor(y/28))%2)?'#2b7fa3':'#317fa8';
  if(x<168) return ((Math.floor(x/28)+Math.floor(y/28))%2)?'#ecd9a3':'#e6d097';
  const mx=((x%S)+S)%S, my=((y%S)+S)%S;
  const dxr=Math.min(mx,S-mx), dyr=Math.min(my,S-my);
  if(dxr<68||dyr<68){
   if(!(dxr<56||dyr<56)) return '#b8b4a8';
   if(dxr<56){ const off=Math.abs(x-Math.round(x/S)*S); if(Math.floor(y/36)%2===0){ if(off<4) return '#f2c230'; if(Math.abs(off-28)<4) return '#e8e8d8'; } }
   if(dyr<56){ const off=Math.abs(y-Math.round(y/S)*S); if(Math.floor(x/36)%2===0){ if(off<4) return '#f2c230'; if(Math.abs(off-28)<4) return '#e8e8d8'; } }
   return ((Math.floor(x/28)+Math.floor(y/28))%2)?'#4b4e54':'#474a50';
  }
  const b=blockAt(x,y); return b&&b.type===7?'#5d8a4a':(((Math.floor(x/28)+Math.floor(y/28))%2)?'#6f9a58':'#6a9154');
 };
 let gd0=8;
 while(gd0<640){
  const gd1=gd0+Math.max(10,gd0*.24), gstep=Math.max(12,gd0*.32);
  for(let o0=-680;o0<680;o0+=gstep){
   const o1=o0+gstep;
   const pts=[[camX+Fx*gd0+Rx*o0,camY+Fy*gd0+Ry*o0],[camX+Fx*gd0+Rx*o1,camY+Fy*gd0+Ry*o1],[camX+Fx*gd1+Rx*o1,camY+Fy*gd1+Ry*o1],[camX+Fx*gd1+Rx*o0,camY+Fy*gd1+Ry*o0]].map(q=>proj(q[0],q[1],0));
   if(pts.some(q=>!q)) continue;
   const mx2=camX+Fx*(gd0+gd1)/2+Rx*(o0+gstep/2), my2=camY+Fy*(gd0+gd1)/2+Ry*(o0+gstep/2);
   poly(pts.map(q=>[q.sx,q.sy]),groundAt(mx2,my2));
  }
  gd0=gd1;
 }
 // buildings projected
 const items=[];
 for(const b of blocks){
  if(b.type===7) continue;
  const ccx=b.x+b.w/2, ccy=b.y+b.h/2, dd=Math.hypot(ccx-camX,ccy-camY); if(dd>950) continue;
  const hgt=46+b.type*11;
  const G=[[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]].map(q=>proj(q[0],q[1],0));
  const T=[[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]].map(q=>proj(q[0],q[1],hgt));
  if(G.some(q=>!q)||T.some(q=>!q)) continue;
  const depth=G.reduce((s2,q)=>s2+q.f,0)/4;
  items.push({depth,b,G,T,hgt});
 }
 items.sort((a,b2)=>b2.depth-a.depth);
 for(const it of items){
  const {b,G,T}=it, col=pal[b.type%7];
  const shx=Math.cos(dayT*TAU)*26*(1-dk), shy=16;
  g.fillStyle='rgba(0,0,0,.20)'; g.beginPath(); G.forEach((q,qi)=>qi?g.lineTo(q.sx+shx,q.sy+shy):g.moveTo(q.sx+shx,q.sy+shy)); g.closePath(); g.fill();
  for(let i=0;i<4;i++){
   const j=(i+1)%4;
   const mx2=([b.x,b.x+b.w,b.x+b.w,b.x][i]+[b.x,b.x+b.w,b.x+b.w,b.x][j])/2, my2=([b.y,b.y,b.y+b.h,b.y+b.h][i]+[b.y,b.y,b.y+b.h,b.y+b.h][j])/2;
   const nx2=mx2-(b.x+b.w/2), ny2=my2-(b.y+b.h/2);
   if(nx2*(camX-mx2)+ny2*(camY-my2)<=0) continue;
   poly([[G[i].sx,G[i].sy],[G[j].sx,G[j].sy],[T[j].sx,T[j].sy],[T[i].sx,T[i].sy]], i%2?col:col);
   g.save(); g.globalAlpha=.16; poly([[G[i].sx,G[i].sy],[G[j].sx,G[j].sy],[T[j].sx,T[j].sy],[T[i].sx,T[i].sy]], i%2?'#000':'#fff'); g.restore();
   if(G[i].sc>1.2){
    g.fillStyle=dk>.3?'#ffd98a':'rgba(190,225,245,.8)';
    for(const vv of [.18,.36,.54,.72,.88]) for(const uu of [.15,.38,.62,.85]){
     const wh=Math.sin(b.x*12.9+b.y*7.7+i*31+vv*57+uu*13)*43758.5453; if(((wh-Math.floor(wh))+1)%1<.3) continue;
     const wx2=(G[i].sx+(G[j].sx-G[i].sx)*uu)*(1-vv)+(T[i].sx+(T[j].sx-T[i].sx)*uu)*vv;
     const wy2=(G[i].sy+(G[j].sy-G[i].sy)*uu)*(1-vv)+(T[i].sy+(T[j].sy-T[i].sy)*uu)*vv;
     g.fillRect(wx2,wy2,Math.max(1.5,G[i].sc*1.6),Math.max(1.5,G[i].sc*1.6));
    }
   }
   { const fv=.2, b1=[G[i].sx+(T[i].sx-G[i].sx)*fv,G[i].sy+(T[i].sy-G[i].sy)*fv], b2=[G[j].sx+(T[j].sx-G[j].sx)*fv,G[j].sy+(T[j].sy-G[j].sy)*fv];
    poly([[G[i].sx,G[i].sy],[G[j].sx,G[j].sy],b2,b1],['#a34a3c','#3f6d8e','#b08a3e','#5d7d5a'][b.type%4]);
    if(G[i].sc>2.4){ let ang2=Math.atan2(b2[1]-b1[1],b2[0]-b1[0]); if(ang2>Math.PI/2||ang2<-Math.PI/2) ang2+=Math.PI; g.save(); g.translate((b1[0]+b2[0])/2,(b1[1]+b2[1])/2-2); g.rotate(ang2); g.fillStyle='#ffffff'; g.font='bold '+clamp(G[i].sc*3.4,6,17)+'px Arial'; g.textAlign='center'; g.fillText(['CAFE','SHOP','BAKERY','BOOKS','PIZZA'][Math.floor(((Math.sin(b.x*3+b.y*7)*43758.5453)%1+1)%1*5)%5],0,0); g.textAlign='left'; g.restore(); }
   }
  }
  poly(T.map(q=>[q.sx,q.sy]),'#cfd4d8');
 { const ccx2=T.reduce((s2,q)=>s2+q.sx,0)/4, ccy2=T.reduce((s2,q)=>s2+q.sy,0)/4; poly(T.map(q=>[q.sx+(ccx2-q.sx)*.22,q.sy+(ccy2-q.sy)*.22]),'#9aa3ab'); }
 }
 // lamps
 for(let i=0;i<=10;i++)for(let j=0;j<=8;j++){
  const x=i*S+58, y=j*S+58; if(Math.hypot(x-camX,y-camY)>800) continue;
  const gb=proj(x,y,0), gt=proj(x,y,40); if(!gb||!gt) continue;
  g.strokeStyle='#39424a'; g.lineWidth=Math.max(1,gb.sc*.6); g.beginPath(); g.moveTo(gb.sx,gb.sy); g.lineTo(gt.sx,gt.sy); g.stroke();
  if(dk>.25){ g.globalAlpha=clamp((dk-.25)/.75,0,1); ell(gt.sx,gt.sy,Math.max(2,gt.sc*3),Math.max(2,gt.sc*3),'#ffe9a8'); g.globalAlpha=1; }
 }
 // place signs in the 3D view
 for(const pl of PLACES){
  if(Math.hypot(pl.x-camX,pl.y-camY)>760) continue;
  const gb=proj(pl.x,pl.y,0), gt=proj(pl.x,pl.y,54); if(!gb||!gt) continue;
  g.strokeStyle='#39424a'; g.lineWidth=Math.max(1,gb.sc*.6); g.beginPath(); g.moveTo(gb.sx,gb.sy); g.lineTo(gt.sx,gt.sy); g.stroke();
  ell(gt.sx,gt.sy,Math.max(2,gb.sc*2.2),Math.max(2,gb.sc*2.2),pl.color);
  if(gb.f<430){ g.font='bold '+clamp(gb.sc*3.4,8,20)+'px Arial'; g.textAlign='center'; g.fillStyle='#10151b'; const tw3=g.measureText(pl.name).width+14; rr(gt.sx-tw3/2,gt.sy-Math.max(16,gb.sc*6),tw3,Math.max(16,gb.sc*6),4,'rgba(255,255,255,.92)'); g.fillStyle='#10151b'; g.fillText(pl.name,gt.sx,gt.sy-Math.max(16,gb.sc*6)+Math.max(13,gb.sc*4.6)); g.textAlign='left'; }
 }
 // traffic ahead
 const tItems=traffic.map(t=>{const q=proj(t.x,t.y,0); return q?{t,q}:null}).filter(Boolean).filter(o=>o.q.f<850).sort((a,b)=>b.q.f-a.q.f);
 for(const {t,q} of tItems){
  const w=clamp(46*q.sc,4,320), h=w*.62, facing=Math.cos(t.a)*Fx+Math.sin(t.a)*Fy;
  ell(q.sx,q.sy+2,w*.5,h*.14,'rgba(0,0,0,.3)');
  rr(q.sx-w/2,q.sy-h*.2,w*.15,h*.22,2,'#14181c'); rr(q.sx+w/2-w*.15,q.sy-h*.2,w*.15,h*.22,2,'#14181c');
  if(t.kind==='truck'){ rr(q.sx-w/2,q.sy-h*1.5,w,h*.95,w*.05,'#e6ebef'); rr(q.sx-w/2,q.sy-h*1.5,w,h*.2,w*.05,t.color); }
  else { rr(q.sx-w*.32,q.sy-h*1.12,w*.64,h*.5,w*.08,t.color); rr(q.sx-w*.26,q.sy-h*1.04,w*.52,h*.3,w*.06,'#bcd8e8'); }
  rr(q.sx-w/2,q.sy-h*.62,w,h*.62,w*.07,t.color);
  g.save(); g.globalAlpha=.22; poly([[q.sx-w*.2,q.sy-h*.58],[q.sx-w*.05,q.sy-h*.58],[q.sx-w*.22,q.sy-h*.3],[q.sx-w*.36,q.sy-h*.3]],'#ffffff'); g.restore();
  const lc=facing>0?'#ff3b30':'#ffe9a8', rc=facing>0?'#ff3b30':'#ffe9a8';
  ell(q.sx-w*.34,q.sy-h*.3,Math.max(1.5,w*.07),Math.max(1.5,w*.07),lc); ell(q.sx+w*.34,q.sy-h*.3,Math.max(1.5,w*.07),Math.max(1.5,w*.07),rc);
 }
 if(nitroActive){ g.save(); g.strokeStyle='rgba(255,255,255,.38)'; g.lineWidth=3; for(let i=0;i<8;i++){ const ly=60+((i*97+frameN*24)%(Hc-170)), ln=70+((i*41)%90); g.beginPath(); if(i%2){ g.moveTo(Wc-ln,ly); g.lineTo(Wc,ly); }else{ g.moveTo(0,ly); g.lineTo(ln,ly); } g.stroke(); } g.fillStyle='rgba(255,140,59,.10)'; g.fillRect(0,0,Wc,Hc); g.restore(); }
 { const hz=g.createLinearGradient(0,hor-36,0,hor+84); hz.addColorStop(0,'rgba(255,255,255,0)'); hz.addColorStop(.5,`rgba(255,255,255,${.20*(1-dk)})`); hz.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=hz; g.fillRect(0,hor-36,Wc,120); }
 // headlight glow at night
 if(dk>.35){ g.save(); g.globalAlpha=.10+.12*dk; poly([[Wc*.32,Hc-110],[Wc*.46,Hc-150],[Wc*.54,Hc-150],[Wc*.68,Hc-110]],'#ffe9a8'); g.restore(); }
 if(dk>0){ g.fillStyle=`rgba(8,14,42,${dk*.18})`; g.fillRect(0,0,Wc,hor); }
 if(interior){
 // hood + dashboard
 poly([[Wc*.3,Hc],[Wc*.7,Hc],[Wc*.61,Hc-124],[Wc*.39,Hc-124]],car().color);
 poly([[Wc*.47,Hc],[Wc*.53,Hc],[Wc*.515,Hc-124],[Wc*.485,Hc-124]],'rgba(0,0,0,.18)');
 const dg=g.createLinearGradient(0,Hc-96,0,Hc); dg.addColorStop(0,'#232b33'); dg.addColorStop(1,'#0d1116');
 g.fillStyle=dg; g.fillRect(0,Hc-96,Wc,96);
 g.fillStyle='#3a454f'; g.fillRect(0,Hc-96,Wc,6);
 g.save(); g.translate(150,Hc-52); g.rotate(steerVis*.9);
 g.strokeStyle='#171c21'; g.lineWidth=11; g.beginPath(); g.arc(0,0,44,0,TAU); g.stroke();
 g.strokeStyle='#39424a'; g.lineWidth=6; for(const aa of [Math.PI*.5,Math.PI*1.18,Math.PI*1.82]){ g.beginPath(); g.moveTo(0,0); g.lineTo(Math.cos(aa)*40,Math.sin(aa)*40); g.stroke(); }
 g.fillStyle='#232a31'; g.beginPath(); g.arc(0,0,13,0,TAU); g.fill(); g.restore();
 drawSpeedo(Wc-120,Hc-58,52);
 // damage + nitro bars center dash
 rr(Wc/2-130,Hc-34,260,10,5,'#101820'); rr(Wc/2-130,Hc-34,260*clamp(nitro/100,0,1),10,5,nitroActive?'#ff8c3b':'#58b5e5');
 g.fillStyle='#aee1ff'; g.font='bold 9px Arial'; g.textAlign='center'; g.fillText('NITRO',Wc/2,Hc-40);
 rr(Wc/2-130,Hc-58,260,10,5,'#101820'); rr(Wc/2-130,Hc-58,260*clamp(damage/100,0,1),10,5,damage>60?'#ff5040':damage>30?'#ffb02e':'#3ddc68');
 g.fillStyle='#fff'; g.font='bold 10px Arial'; g.fillText(`DAMAGE ${Math.round(damage)}%${damage>50?' — drive to heal':''}`,Wc/2,Hc-64);
 g.textAlign='left';
 }else{
  // Chase view: looking at your car from behind
  if(dk>.35){ g.save(); g.globalAlpha=.10+.12*dk; poly([[Wc*.36,Hc-118],[Wc*.47,Hc-168],[Wc*.53,Hc-168],[Wc*.64,Hc-118]],'#ffe9a8'); g.restore(); }
  const bob=Math.abs(speed)>3?Math.sin(runDist*.35)*clamp(Math.abs(speed)/220,0,1)*1.4:0;
  const pcx=Wc/2-steerVis*16, pbase=Hc-104+bob, pw=238, ph=pw*.46;
  if(nitroActive){ for(const fx2 of [pcx-pw*.3,pcx+pw*.3]){ const fl=30+Math.sin(frameN*2.2+fx2)*11; poly([[fx2-9,pbase-2],[fx2+9,pbase-2],[fx2,pbase+fl]],'#ff8c3b'); poly([[fx2-4,pbase-2],[fx2+4,pbase-2],[fx2,pbase+fl*.55]],'#ffd23d'); } }
  ell(pcx,pbase+4,pw*.54,ph*.14,'rgba(0,0,0,.38)');
  for(const wx2 of [pcx-pw/2+pw*.055,pcx+pw/2-pw*.055]){ ell(wx2,pbase-ph*.16,pw*.075,ph*.18,'#14181c'); g.save(); g.translate(wx2,pbase-ph*.16); g.rotate(runDist*1.4); g.strokeStyle='#9aa3ab'; g.lineWidth=2; for(let i=0;i<3;i++){ const aa=i*Math.PI/3; g.beginPath(); g.moveTo(0,0); g.lineTo(Math.cos(aa)*pw*.05,Math.sin(aa)*pw*.05); g.stroke(); } g.restore(); }
  rr(pcx-pw*.33,pbase-ph*1.32,pw*.66,ph*.58,pw*.09,car().color);
  rr(pcx-pw*.27,pbase-ph*1.22,pw*.54,ph*.38,pw*.06,'#bcd8e8');
  g.save(); g.globalAlpha=.35; poly([[pcx-pw*.1,pbase-ph*1.22],[pcx+pw*.05,pbase-ph*1.22],[pcx-pw*.12,pbase-ph*.86],[pcx-pw*.24,pbase-ph*.86]],'#ffffff'); g.restore();
  rr(pcx-pw/2,pbase-ph,pw,ph*.78,pw*.08,car().color);
  { const bg2=g.createLinearGradient(0,pbase-ph,0,pbase); bg2.addColorStop(0,'rgba(255,255,255,.30)'); bg2.addColorStop(.6,'rgba(255,255,255,0)'); bg2.addColorStop(1,'rgba(0,0,0,.28)'); g.fillStyle=bg2; g.beginPath(); g.roundRect(pcx-pw/2,pbase-ph,pw,ph*.78,pw*.08); g.fill(); }
  if(car().top>=300){ rr(pcx-pw*.42,pbase-ph*1.22,pw*.84,ph*.13,pw*.04,'#20262c'); rr(pcx-pw*.3,pbase-ph*1.1,pw*.1,ph*.16,2,'#20262c'); rr(pcx+pw*.2,pbase-ph*1.1,pw*.1,ph*.16,2,'#20262c'); }
  if(!bumperOff) rr(pcx-pw/2,pbase-ph*.2,pw,ph*.2,pw*.05,'#39424a');
  else { g.strokeStyle='#23282e'; g.lineWidth=3; g.beginPath(); g.moveTo(pcx-pw/2,pbase-ph*.16); g.lineTo(pcx-pw*.1,pbase-ph*.1); g.lineTo(pcx+pw*.15,pbase-ph*.18); g.lineTo(pcx+pw/2,pbase-ph*.12); g.stroke(); }
  if(wheelOff) rr(pcx+pw/2-pw*.1,pbase-ph*.3,pw*.1,ph*.1,2,'#0c0e11');
  const braking=keys.ArrowDown||keys.KeyS;
  const tl=braking?'#ff5040':'#c22a20';
  rr(pcx-pw*.45,pbase-ph*.62,pw*.2,ph*.15,3,tl); rr(pcx+pw*.25,pbase-ph*.62,pw*.2,ph*.15,3,tl);
  if(braking){ g.save(); g.globalAlpha=.35; ell(pcx-pw*.35,pbase-ph*.54,pw*.13,ph*.12,'#ff5040'); ell(pcx+pw*.35,pbase-ph*.54,pw*.13,ph*.12,'#ff5040'); g.restore(); }
  rr(pcx-pw*.11,pbase-ph*.36,pw*.22,ph*.16,3,'#f2f2ea');
  g.fillStyle='#39424a'; g.fillRect(pcx-pw*.08,pbase-ph*.29,pw*.16,Math.max(1,ph*.04));
  rr(pcx+pw*.28,pbase-ph*.12,pw*.14,ph*.09,3,'#8a939c');
  drawTripPanel(14,Hc-104,236);
  drawSpeedo(Wc-108,Hc-104,90);
 }
}
function draw(){
 if(viewMode!==2&&!onFoot) drawPerspective(viewMode===1); else drawCity();
 if(viewMode===2||onFoot){
  drawTripPanel(14,Hc-104,236);
  drawSpeedo(Wc-108,Hc-104,90);
  if(nitroActive){ g.save(); g.strokeStyle='rgba(255,140,59,.5)'; g.lineWidth=4; g.strokeRect(4,4,Wc-8,Hc-8); g.restore(); }
 }else if(viewMode===1){
  // cockpit already drew its own dash; trip info small at top-left
  g.fillStyle='rgba(10,16,22,.78)'; rr(12,12,250,26,6,'rgba(10,16,22,.78)');
  g.fillStyle='#fff'; g.font='bold 12px Arial'; g.fillText(`Score ${score} · Best ${(bestDist/1000).toFixed(2)} km`,22,30);
 }
 // chase view (viewMode 0) drew its car + panels inside drawPerspective
 if(slowmoT>0){
  g.fillStyle='rgba(40,90,200,.20)'; g.fillRect(0,0,Wc,Hc);
  g.fillStyle='#cfe8ff'; g.font='bold 34px Arial'; g.textAlign='center'; g.fillText('SLOW-MO!',Wc/2,86); g.textAlign='left';
 }
 if(paused){ g.fillStyle='rgba(8,14,20,.45)'; g.fillRect(0,0,Wc,Hc); g.fillStyle='#fff'; g.font='bold 42px Arial'; g.textAlign='center'; g.fillText('PAUSED',Wc/2,Hc/2); g.font='16px Arial'; g.fillText('Press P to resume',Wc/2,Hc/2+34); g.textAlign='left'; }
}
let prevTs=0;
function frame(ts){
 requestAnimationFrame(frame);
 const dtReal=prevTs?clamp((ts-prevTs)/1000,0,.05):.016; prevTs=ts;
 const scale=slowmoT>0?.22:1;
 if(slowmoT>0) slowmoT-=dtReal;
 const dt=dtReal*scale;
 if(started&&!paused){
  clockT+=dt; dayT=(dayT+dt/240)%1;
  if(onFoot){ updateFoot(dt); updateTraffic(dt); } else updateDrive(dt);
  updateParts(dt);
 }
 draw();
 frameN++;
 if(frameN%8===0) $('hud').textContent=`${car().name} · ${onFoot?'ON FOOT — walk to places, E by your car to drive':Math.round(Math.abs(speed))+' km/h'} · Damage ${Math.round(damage)}% · Score ${score} · Best ${(bestDist/1000).toFixed(2)} km`;
 if(engOsc&&engCtx){
  const frac=clamp(Math.abs(speed)/car().top,0,1);
  engOsc.frequency.setTargetAtTime(onFoot?0:52+frac*260+((keys.ArrowUp||keys.KeyW)?18:0), engCtx.currentTime, .08);
  engGain.gain.setTargetAtTime(muted||!started||paused||onFoot?0:.032+frac*.04, engCtx.currentTime, .1);
 }
}
requestAnimationFrame(frame);
})();
