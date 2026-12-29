'use strict';
(() => {
const $=id=>document.getElementById(id), c=$('road'), g=c.getContext('2d');
const Wc=c.width, Hc=c.height, HOR=205, VIEW=240, TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rnd=(a,b)=>a+Math.random()*(b-a);
const CARS=[
 {name:'Falcon GT', color:'#c5cbd2', top:180, accel:58, grip:1.0, desc:'Balanced everyday coupe'},
 {name:'Viper Sport', color:'#e6b92d', top:240, accel:78, grip:1.05, desc:'Quick and sharp sports car'},
 {name:'Maverick Muscle', color:'#dc7134', top:260, accel:96, grip:.85, desc:'Huge power, wild steering'},
 {name:'Apex Supercar', color:'#cf3540', top:320, accel:112, grip:1.1, desc:'Race-bred supercar'},
 {name:'Phantom Hypercar', color:'#9174d0', top:420, accel:142, grip:1.2, desc:'Fastest car in the game'},
 {name:'Solar EV Roadster', color:'#3fb6a8', top:290, accel:128, grip:1.15, desc:'Instant electric torque'}
];
const trafficColors=['#aab8c5','#c74b3f','#446f98','#6b8e6b','#d4a017','#e1ded2','#7a5fa0','#39424a'];
let selected=0, started=false, muted=false, keys={}, engCtx=null, engOsc=null, engGain=null, engFilter=null;
let speed=0, playerX=0, distM=0, steerVis=0, shake=0, passed=0, crashes=0, trafficT=1.2, frameN=0, statusT=0, score=0, combo=0, nitro=100, nitroActive=false, paused=false, bestDist=0;
try{ bestDist=+localStorage.getItem('bestcar_best')||0; }catch(e){}
const objects=[], traffic=[], dust=[];
const car=()=>CARS[selected];
function poly(pts,color){g.fillStyle=color;g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.fill()}
function rr(x,y,w,h,r,color){g.fillStyle=color;g.beginPath();g.roundRect(x,y,Math.max(w,0),Math.max(h,0),Math.min(r,Math.abs(w)/2,Math.abs(h)/2));g.fill()}
function ell(x,y,rx,ry,color){g.fillStyle=color;g.beginPath();g.ellipse(x,y,Math.max(rx,0),Math.max(ry,0),0,0,TAU);g.fill()}

// Garage car picker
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
$('startBtn').onclick=()=>{ $('garage').style.display='none'; started=true; startEngine(); $('status').textContent='Engine on! Press ↑ Gas (or W) and drive — dodge the traffic!'; c.focus(); };
$('changeCar').onclick=()=>{ started=false; speed=0; $('garage').style.display='grid'; };
$('soundBtn').onclick=e=>{ muted=!muted; e.target.textContent=muted?'Sound: off':'Sound: on'; e.target.setAttribute('aria-pressed',String(!muted)); };
function resetRun(){ speed=0; playerX=0; distM=0; passed=0; crashes=0; score=0; combo=0; nitro=100; nitroActive=false; paused=false; traffic.length=0; dust.length=0; trafficT=1.2; $('status').textContent='New run! Press ↑ Gas (or W) to drive — Shift is nitro, skim past cars for near-miss points!'; }
$('resetBtn').onclick=()=>{ resetRun(); c.focus(); };
window.addEventListener('keydown',e=>{ if(!started) return; if(e.code==='KeyP'||e.code==='Escape'){ paused=!paused; $('status').textContent=paused?'Paused — press P to resume driving.':'Resumed — drive!'; } if(e.code==='KeyR') resetRun(); });

window.addEventListener('keydown',e=>{ keys[e.code]=true; if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault(); });
window.addEventListener('keyup',e=>{ keys[e.code]=false; });
window.addEventListener('blur',()=>{ keys={}; });
document.querySelectorAll('[data-key]').forEach(b=>{
 const down=e=>{ e.preventDefault(); try{b.setPointerCapture(e.pointerId)}catch(_){} keys[b.dataset.key]=true; b.classList.add('pressed'); };
 const up=()=>{ keys[b.dataset.key]=false; b.classList.remove('pressed'); };
 b.addEventListener('pointerdown',down); b.addEventListener('pointerup',up); b.addEventListener('pointercancel',up); b.addEventListener('lostpointercapture',up);
});

// Road geometry
const yOf=t=>HOR+(Hc-HOR)*Math.pow(t,1.7);
const hwOf=t=>34+330*Math.pow(t,1.35);
const curveNow=()=>Math.sin(distM*0.0042);
const cxOf=t=>Wc/2+curveNow()*(16+150*t*t);

function spawnObject(z){
 const r=Math.random(), side=(Math.random()<.5?-1:1)*(1.15+Math.random()*1.6);
 objects.push({z:z===undefined?VIEW+Math.random()*8:z, side, s:.8+Math.random()*.5, type:r<.55?'tree':r<.74?'lamp':r<.89?'sign':'building'});
}
for(let i=0;i<14;i++) spawnObject(20+i*16);
function spawnTraffic(){
 traffic.push({z:VIEW, x:[-.55,0,.55][Math.floor(Math.random()*3)]+rnd(-.08,.08), speed:rnd(75,170), color:trafficColors[Math.floor(Math.random()*trafficColors.length)], kind:Math.random()<.22?'truck':'car', hit:false, counted:false});
}

function update(dt){
 const a=car();
 const steer=((keys.ArrowRight||keys.KeyD)?1:0)-((keys.ArrowLeft||keys.KeyA)?1:0);
 steerVis+=(steer-steerVis)*Math.min(1,dt*10);
 const moving=speed>3?1:.3;
 playerX+=steer*dt*1.55*a.grip*moving;
 playerX-=curveNow()*(speed/a.top)*dt*.5;
 playerX=clamp(playerX,-2.1,2.1);
 const wantNitro=keys.ShiftLeft||keys.ShiftRight;
 nitroActive=!!(wantNitro&&nitro>0&&speed>8);
 if(keys.ArrowUp||keys.KeyW) speed+=a.accel*dt*(1-.72*speed/a.top);
 if(nitroActive){ nitro=Math.max(0,nitro-dt*34); speed+=(a.accel*.9+75)*dt*(1-.5*speed/(a.top*1.45)); }
 else nitro=Math.min(100,nitro+dt*11);
 if(keys.ArrowDown||keys.KeyS) speed-=175*dt;
 speed-=(10+speed*.012)*dt;
 if(!nitroActive&&speed>a.top) speed-=85*dt;
 if(nitroActive&&Math.random()<.85){ const px=cxOf(1)+playerX*hwOf(1)*.98; dust.push({x:px+rnd(-46,46),y:Hc-38,vx:rnd(-.3,.3),vy:rnd(1.5,3.2),life:rnd(10,20),max:20,r:rnd(4,9),hot:true}); }
 const offroad=Math.abs(playerX)>1.02;
 if(offroad&&speed>0) speed-=55*dt;
 speed=clamp(speed,0,a.top*1.45);
 const ms=speed/3.6;
 distM+=ms*dt;
 if(distM>bestDist+25){ bestDist=Math.floor(distM); try{ localStorage.setItem('bestcar_best',String(bestDist)); }catch(e){} }
 if(offroad&&speed>25&&Math.random()<.55) dust.push({x:Wc/2+playerX*300+rnd(-40,40), y:Hc-58, vx:rnd(-.4,.4), vy:rnd(-1.1,-.3), life:rnd(16,30), max:30, r:rnd(3,7)});
 for(let i=objects.length-1;i>=0;i--){ objects[i].z-=ms*dt; if(objects[i].z<-6) objects.splice(i,1); }
 while(objects.length<16) spawnObject();
 trafficT-=dt;
 if(trafficT<=0){ if(speed>25&&traffic.length<7) spawnTraffic(); trafficT=Math.max(.6, 1.5+Math.random()*1.7-speed/a.top); }
 for(let i=traffic.length-1;i>=0;i--){
  const t=traffic[i]; t.z-=(speed-t.speed)/3.6*dt;
  const tw=t.kind==='truck'?.42:.33;
  if(!t.counted&&t.z<3){ t.counted=true; if(!t.hit){ passed++; const gap=Math.abs(playerX-t.x); if(gap<.55){ combo++; const pts=100*combo+(t.kind==='truck'?50:0); score+=pts; statusT=2.5; $('status').textContent=`Near miss! +${pts} points (combo x${combo}) — skim past cars for big score!`; } else { combo=0; score+=25; } } }
  if(!t.hit&&t.z<8&&t.z>-6&&Math.abs(playerX-t.x)<tw){
   t.hit=true; combo=0; speed=Math.min(speed,t.speed*.55); shake=16; crashes++; statusT=3;
   $('status').textContent='Crash! You clipped a car — slow down, steer around traffic, and watch your speed.';
  }
  if(t.z<-25||t.z>VIEW+50) traffic.splice(i,1);
 }
 for(let i=dust.length-1;i>=0;i--){ const p=dust[i]; p.x+=p.vx; p.y+=p.vy; p.r+=dt*14; p.life-=dt*60; if(p.life<=0) dust.splice(i,1); }
 shake=Math.max(0,shake-dt*42);
 if(statusT>0) statusT-=dt;
 if(offroad&&speed>20&&statusT<=0) $('status').textContent='Off the road! Grass slows you down — steer back onto the highway for top speed.';
}

function drawCarRear(cx,baseY,w,color,tilt,kind){
 const h=w*.46;
 g.save(); g.translate(cx,baseY); g.rotate(tilt||0);
 ell(0,0,w*.52,h*.15,'rgba(0,0,0,.35)');
 g.fillStyle='#14181c'; g.fillRect(-w/2,-h*.3,w*.15,h*.3); g.fillRect(w/2-w*.15,-h*.3,w*.15,h*.3);
 if(kind==='truck'){
  rr(-w*.46,-h*1.88,w*.92,h*1.24,w*.05,'#e6ebef');
  rr(-w*.46,-h*1.88,w*.92,h*.24,w*.05,color);
  g.strokeStyle='rgba(57,66,74,.55)'; g.lineWidth=Math.max(1,w*.012); g.beginPath(); g.moveTo(0,-h*1.8); g.lineTo(0,-h*.66); g.stroke();
 }else{
  rr(-w*.33,-h*1.3,w*.66,h*.55,w*.1,color);
  rr(-w*.27,-h*1.21,w*.54,h*.36,w*.07,'#bcd8e8');
 }
 rr(-w/2,-h*.74,w,h*.74,w*.08,color);
 rr(-w/2,-h*.26,w,h*.26,w*.06,'rgba(0,0,0,.22)');
 rr(-w*.37,-h*.6,w*.16,h*.14,2,'#ff3b30'); rr(w*.21,-h*.6,w*.16,h*.14,2,'#ff3b30');
 if(w>42){ rr(-w*.11,-h*.38,w*.22,h*.16,2,'#f2f2ea'); g.fillStyle='#39424a'; g.fillRect(-w*.08,-h*.31,w*.16,Math.max(1,h*.035)); }
 rr(w*.3,-h*.14,w*.16,h*.1,2,'#8a939c');
 g.restore();
}
function drawObject(o){
 const t=clamp(1-o.z/VIEW,0,1); if(t<=0.01) return;
 const y=yOf(t), x=cxOf(t)+o.side*hwOf(t), sc=o.s*(0.16+2.5*t*t);
 ell(x,y+2,sc*.5,sc*.16,'rgba(0,0,0,.22)');
 if(o.type==='tree'){
  g.fillStyle='#6b4a2f'; g.fillRect(x-sc*.07,y-sc*1.05,sc*.14,sc*1.05);
  ell(x,y-sc*1.45,sc*.62,sc*.55,'#3e6b34'); ell(x-sc*.4,y-sc*1.12,sc*.42,sc*.38,'#4d7d40'); ell(x+sc*.42,y-sc*1.15,sc*.4,sc*.36,'#578a49');
 }else if(o.type==='lamp'){
  const h=sc*1.9, dir=o.side>0?-1:1;
  g.strokeStyle='#39424a'; g.lineWidth=Math.max(1,sc*.07); g.beginPath(); g.moveTo(x,y); g.lineTo(x,y-h); g.lineTo(x+dir*sc*.55,y-h+sc*.08); g.stroke();
  ell(x+dir*sc*.55,y-h+sc*.1,Math.max(1.5,sc*.12),Math.max(1.5,sc*.12),'#ffe9a8');
 }else if(o.type==='sign'){
  const h=sc*1.35, dir=o.side>0?-1:1;
  g.fillStyle='#5a4630'; g.fillRect(x-sc*.05,y-h,sc*.1,h);
  rr(x-sc*.55,y-h-sc*.75,sc*1.1,sc*.72,sc*.08,'#2456a6');
  g.strokeStyle='#fff'; g.lineWidth=Math.max(1,sc*.06); g.strokeRect(x-sc*.55,y-h-sc*.75,sc*1.1,sc*.72);
  poly([[x+dir*sc*.3,y-h-sc*.39],[x-dir*sc*.28,y-h-sc*.52],[x-dir*sc*.28,y-h-sc*.26]],'#fff');
 }else{
  const w=sc*1.5, h=sc*(2.1+o.s);
  rr(x-w/2,y-h,w,h,2,'#8a97a3'); rr(x-w/2,y-h,w,sc*.22,2,'#66727e');
  if(w>30){ g.fillStyle='#dfe9f2'; const cols=Math.max(2,Math.floor(w/14)), rows=Math.max(2,Math.floor(h/16));
   for(let r2=0;r2<rows;r2++) for(let c2=0;c2<cols;c2++) if((r2*7+c2*3)%3) g.fillRect(x-w/2+5+c2*(w-10)/cols, y-h+sc*.32+r2*(h-sc*.45)/rows, Math.max(2,w/cols*.45), Math.max(2,(h-sc*.45)/rows*.45)); }
 }
}
function drawTrafficCar(t){
 const tt=clamp(1-t.z/VIEW,0,1); if(tt<=0.01) return;
 const y=yOf(tt), x=cxOf(tt)+t.x*hwOf(tt), w=8+150*Math.pow(tt,1.6);
 drawCarRear(x,y+3,w,t.color,0,t.kind);
}
function draw(){
 g.save();
 if(shake>0) g.translate(rnd(-shake,shake)*.5, rnd(-shake,shake)*.35);
 const sky=g.createLinearGradient(0,0,0,HOR); sky.addColorStop(0,'#6fb1e6'); sky.addColorStop(.7,'#a8d4f2'); sky.addColorStop(1,'#e6f5ff');
 g.fillStyle=sky; g.fillRect(-20,-20,Wc+40,HOR+24);
 const sg=g.createRadialGradient(Wc-170,62,4,Wc-170,62,78); sg.addColorStop(0,'#fff6cf'); sg.addColorStop(.3,'#ffe9a8cc'); sg.addColorStop(1,'#ffe9a800');
 g.fillStyle=sg; g.beginPath(); g.arc(Wc-170,62,78,0,TAU); g.fill();
 g.fillStyle='#fff3b5'; g.beginPath(); g.arc(Wc-170,62,24,0,TAU); g.fill();
 g.fillStyle='rgba(255,255,255,.85)';
 for(let i=0;i<5;i++){ const cxp=((i*273+distM*.12)%(Wc+240))-120, cyp=34+(i*29)%90; ell(cxp,cyp,52,15,'rgba(255,255,255,.8)'); ell(cxp+34,cyp+4,36,12,'rgba(255,255,255,.7)'); }
 const par=-playerX*16-curveNow()*14;
 g.fillStyle='#7d92a8'; g.beginPath(); g.moveTo(-20,HOR);
 [[60,150],[180,105],[300,158],[430,118],[560,162],[690,112],[820,155],[940,125]].forEach(p=>g.lineTo(p[0]+par,p[1]));
 g.lineTo(Wc+20,HOR); g.closePath(); g.fill();
 g.fillStyle='#5f7388';
 for(let i=0;i<22;i++){ const bx=i*46+par*.4-10, bh=16+((i*37)%31); g.fillRect(bx,HOR-bh,30,bh); }
 // Ground + road strips
 const N=54;
 for(let i=0;i<N;i++){
  const t0=i/N, t1=(i+1)/N, y0=yOf(t0), y1=yOf(t1)+1;
  const zmid=(1-(t0+t1)/2)*VIEW, band=Math.floor((distM+zmid)/14)%2;
  g.fillStyle=band?'#5d8a4a':'#547e43'; g.fillRect(-20,y0,Wc+40,y1-y0);
  const c0=cxOf(t0), c1=cxOf(t1), h0=hwOf(t0), h1=hwOf(t1);
  poly([[c0-h0,y0],[c0+h0,y0],[c1+h1,y1],[c1-h1,y1]], band?'#4a4d52':'#43464b');
  const ec=band?'#c0392b':'#e8e8e8', ew0=Math.max(1,h0*.045), ew1=Math.max(1,h1*.045);
  poly([[c0-h0-ew0,y0],[c0-h0,y0],[c1-h1,y1],[c1-h1-ew1,y1]], ec);
  poly([[c0+h0,y0],[c0+h0+ew0,y0],[c1+h1+ew1,y1],[c1+h1,y1]], ec);
  if(!band){
   for(const f of [-1/3,1/3]) poly([[c0+f*h0-w0(f,h0),y0],[c0+f*h0+w0(f,h0),y0],[c1+f*h1+w1(f,h1),y1],[c1+f*h1-w1(f,h1),y1]],'#e8e8d8');
   poly([[c0-w0(0,h0),y0],[c0+w0(0,h0),y0],[c1+w1(0,h1),y1],[c1-w1(0,h1),y1]],'#f2c230');
  }
 }
 function w0(f,h){ return Math.max(1,h*.016); }
 function w1(f,h){ return Math.max(1,h*.016); }
 [...objects].sort((a,b)=>b.z-a.z).forEach(drawObject);
 [...traffic].sort((a,b)=>b.z-a.z).forEach(drawTrafficCar);
 // Player car (chase view)
 const pcx=cxOf(1)+playerX*hwOf(1)*.98;
 drawCarRear(pcx,Hc-96,215,car().color,steerVis*.045);
 for(const p of dust){ g.globalAlpha=clamp(p.life/p.max,0,1)*.5; ell(p.x,p.y,p.r,p.r*.7,p.hot?'#ff8c3b':'#b09a72'); }
 g.globalAlpha=1;
 if(nitroActive||speed/car().top>.88){ g.strokeStyle='rgba(255,255,255,.22)'; g.lineWidth=3; for(let i=0;i<7;i++){ const ly=90+((i*83+frameN*16)%330), ln=60+((i*37)%70); g.beginPath(); if(i%2){ g.moveTo(Wc-24-ln,ly); g.lineTo(Wc-24,ly); }else{ g.moveTo(24,ly); g.lineTo(24+ln,ly); } g.stroke(); } }
 if(paused){ g.fillStyle='rgba(8,14,20,.55)'; g.fillRect(0,0,Wc,Hc); g.fillStyle='#fff'; g.font='bold 42px Arial'; g.textAlign='center'; g.fillText('PAUSED',Wc/2,Hc/2); g.font='16px Arial'; g.fillText('Press P to resume driving',Wc/2,Hc/2+34); g.textAlign='left'; }
 g.restore();
 drawDash();
}
function drawDash(){
 // Trip computer (bottom left)
 rr(14,Hc-114,236,98,8,'rgba(10,16,22,.82)');
 g.fillStyle='#aee1ff'; g.font='bold 13px Arial'; g.textAlign='left';
 g.fillText(`Distance ${(distM/1000).toFixed(2)} km`,26,Hc-90);
 g.fillStyle='#dfe9f2';
 g.fillText(`Best: ${(bestDist/1000).toFixed(2)} km`,26,Hc-68);
 g.fillText(`Score: ${score} · Passed: ${passed}`,26,Hc-46);
 g.fillText(`Crashes: ${crashes}`,26,Hc-24);
 // Speedometer (bottom right)
 const sx=Wc-108, sy=Hc-104, r=90, frac=clamp(speed/(car().top*(nitroActive?1.45:1)),0,1), a0=Math.PI*.75, sweep=Math.PI*1.5;
 g.fillStyle='rgba(10,16,22,.85)'; g.beginPath(); g.arc(sx,sy,r,0,TAU); g.fill();
 g.strokeStyle='#62717d'; g.lineWidth=3; g.beginPath(); g.arc(sx,sy,r,0,TAU); g.stroke();
 g.strokeStyle='#8fa3b0'; g.lineWidth=2;
 for(let i=0;i<=12;i++){ const aa=a0+sweep*i/12; g.beginPath(); g.moveTo(sx+Math.cos(aa)*(r-10),sy+Math.sin(aa)*(r-10)); g.lineTo(sx+Math.cos(aa)*(r-19),sy+Math.sin(aa)*(r-19)); g.stroke(); }
 const na=a0+sweep*frac;
 g.strokeStyle='#ff5040'; g.lineWidth=4; g.beginPath(); g.moveTo(sx,sy); g.lineTo(sx+Math.cos(na)*(r-22),sy+Math.sin(na)*(r-22)); g.stroke();
 g.fillStyle='#dfe5ea'; g.beginPath(); g.arc(sx,sy,6,0,TAU); g.fill();
 g.textAlign='center'; g.fillStyle='#aee1ff'; g.font='bold 12px Arial'; g.fillText(car().name,sx,sy-38);
 g.fillStyle='#fff'; g.font='bold 30px Arial'; g.fillText(Math.round(speed),sx,sy+34);
 g.font='11px Arial'; g.fillStyle='#aab3c5'; g.fillText('km/h',sx,sy+52);
 g.fillStyle='#aee1ff'; g.font='bold 9px Arial'; g.fillText('NITRO',sx,sy+63);
 const bw=r*1.15; rr(sx-bw/2,sy+67,bw,8,4,'#101820'); rr(sx-bw/2,sy+67,bw*clamp(nitro/100,0,1),8,4,nitroActive?'#ff8c3b':'#58b5e5');
 g.textAlign='left';
}
let prevTs=0;
function frame(ts){
 requestAnimationFrame(frame);
 const dt=prevTs?clamp((ts-prevTs)/1000,0,.05):.016; prevTs=ts;
 if(started&&!paused) update(dt);
 draw();
 frameN++;
 if(frameN%8===0) $('hud').textContent=`${car().name} · ${Math.round(speed)} km/h · ${(distM/1000).toFixed(2)} km · Score ${score} · Passed ${passed} · Crashes ${crashes} · Best ${(bestDist/1000).toFixed(2)} km`;
 if(engOsc&&engCtx){
  const frac=speed/car().top;
  engOsc.frequency.setTargetAtTime(52+frac*260+((keys.ArrowUp||keys.KeyW)?18:0), engCtx.currentTime, .08);
  engGain.gain.setTargetAtTime(muted||!started||paused?0:.032+frac*.04, engCtx.currentTime, .1);
 }
}
requestAnimationFrame(frame);
})();
