'use strict';
(() => {
const $=id=>document.getElementById(id),c=$('city'),g=c.getContext('2d');
const S=240,W=2880,H=2400,TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mod=(v,m)=>((v%m)+m)%m,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),rnd=(a,b)=>a+Math.random()*(b-a);
const cars=[
{name:'Starter',jet:'Falcon',ship:'Patrol boat',price:0,speed:3.5,kph:100,color:'#c5cbd2',damage:1,rate:4,guns:1},
{name:'Street Sport',jet:'Interceptor',ship:'Fast attack boat',price:400,speed:4.6,kph:140,color:'#e6b92d',damage:1,rate:6,guns:2},
{name:'Muscle Car',jet:'Strike fighter',ship:'Corvette',price:1200,speed:5.7,kph:180,color:'#dc7134',damage:2,rate:7,guns:3},
{name:'Supercar',jet:'Stealth fighter',ship:'Destroyer',price:2800,speed:7,kph:230,color:'#cf3540',damage:3,rate:9,guns:4},
{name:'Hypercar',jet:'Thunder jet',ship:'Battlecruiser',price:5600,speed:8.6,kph:310,color:'#9174d0',damage:4,rate:12,guns:6}
];
const waves=[[3,0,0],[6,0,0],[0,5,0],[8,0,0],[0,7,0],[10,0,0],[0,10,0],[12,5,0],[10,10,0],[0,10,10]];
const jobs={car:[['Food delivery',150],['Airport pickup',250],['Package delivery',350]],jet:[['Air patrol',150],['Airport transfer',250],['Supply flight',350]],ship:[['Harbor patrol',150],['Cargo delivery',250],['Coast guard mission',350]]};
let mode='car',owned=[true,false,false,false,false],selected=0,gunUpgrade=0,shieldUpgrade=0,states={},keys={},clock=0,prev=0,muted=false,sirening=false,overlap=0;
const blocks=[];
for(let i=0;i<12;i++)for(let j=0;j<10;j++)blocks.push({x:i*S+62,y:j*S+62,w:116,h:116,type:(i*7+j*3)%8});
const islands=[{x:900,y:420,rx:225,ry:160},{x:2200,y:1750,rx:260,ry:180},{x:410,y:1950,rx:200,ry:155}];
const land=(x,y,margin=0)=>islands.some(i=>((x-i.x)/(i.rx+margin))**2+((y-i.y)/(i.ry+margin))**2<1);
const player=()=>states[mode].p;
function isSolid(x,y,r=16){return x<r||y<r||x>W-r||y>H-r||blocks.some(b=>b.type!==7&&x+r>b.x&&x-r<b.x+b.w&&y+r>b.y&&y-r<b.y+b.h)}
function clearLine(a,b,r=3){let n=Math.ceil(dist(a,b)/12);for(let i=1;i<n;i++){let f=i/n;if(isSolid(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f,r))return false}return true}
function newState(m){return {p:{x:720,y:740,a:0,v:0,h:2,damage:0},cash:0,level:0,enemies:[],shots:[],explosions:[],traffic:[],mission:null,immune:0,shieldUntil:0,shieldReady:0,fireAt:0,crashUntil:0,wallTouch:false,stuck:0,lastSafe:{x:720,y:740},time:0,msg:'Choose a mission or explore '+(m==='car'?'the city':m==='jet'?'the skies':'the ocean')+'.'}}
const trafficColors=['#aab8c5','#e1ded2','#a34239','#6b8975','#414b58','#d4a74f','#446f98','#bec1bd'];
function buildTraffic(s,m){
 if(m==='car'){
 // One or two vehicles in each lane, with different, widely spaced phases. No traffic lights.
 for(let axis=0;axis<2;axis++)for(let lane=1;lane<(axis?12:10);lane++)for(let dir of [-1,1]){
 let count=(lane+axis)%3===0?2:1,max=1.65+(lane%4)*.16,len=axis?H:W,offset=mod(lane*373+axis*613+(dir+1)*251,len);
 for(let i=0;i<count;i++){
 let pos=mod(offset+i*len/count,len),x=axis?lane*S-dir*23:pos,y=axis?pos:lane*S+dir*23;
 s.traffic.push({x,y,axis,lane,dir,a:axis?dir*Math.PI/2:dir>0?0:Math.PI,v:max,color:trafficColors[(lane+i+axis*2)%8],model:(lane+i+axis)%5});
 }
 }
 }else{
 for(let i=0;i<(m==='jet'?30:22);i++){let x,y;do{x=rnd(40,W-40);y=rnd(40,H-40)}while(m==='ship'&&land(x,y,40));s.traffic.push({x,y,a:rnd(0,TAU),v:rnd(1.2,2.4),color:trafficColors[i%8],model:i%5});}
 }
}
function reset(){owned=[true,false,false,false,false];selected=gunUpgrade=shieldUpgrade=0;states={car:newState('car'),jet:newState('jet'),ship:newState('ship')};for(const m of Object.keys(states))buildTraffic(states[m],m);mode='car';keys={};refresh();c.focus()}
function setMode(m){if(m===mode)return;let prior=mode;mode=m;keys={};overlap=0;if(m==='jet'&&prior==='car'&&states.car.level===10){let j=states.jet;if(!j.enemies.some(e=>e.borrowed)&&j.level!==10){states.car.enemies.filter(e=>e.type===2).forEach(e=>j.enemies.push({...e,borrowed:true,next:j.time+5000}));if(j.enemies.some(e=>e.borrowed))j.msg='Ground towers can still fire at your jet!'}}refresh();c.focus()}
function money(n){return '$'+n.toLocaleString('en-US')}
function spend(n){let s=states[mode];if(s.cash<n)return false;s.cash-=n;return true}
function modelName(a,m){return m==='car'?a.name:m==='jet'?a.jet:a.ship}
function refresh(){
 const s=states[mode];document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
 $('garage-title').textContent=mode==='car'?'Car dealership':mode==='jet'?'Jet hangar':'Ship dock';
 $('dealer').replaceChildren();
 cars.forEach((a,i)=>{
 let b=document.createElement('button');b.style.borderLeft='8px solid '+a.color;b.textContent=modelName(a,mode)+' · '+(mode==='car'?a.kph:Math.round(a.kph*(mode==='jet'?3:.45)))+' km/h · '+a.guns+' guns';
 const small=document.createElement('small');small.textContent=selected===i?'Driving / selected':owned[i]?'Owned · select':money(a.price)+' · unlocks all three vehicles';b.append(small);
 b.disabled=selected===i||(!owned[i]&&s.cash<a.price);b.onclick=()=>{if(!owned[i]){if(!spend(a.price))return;owned[i]=true}selected=i;player().v=0;refresh();c.focus()};$('dealer').append(b)
 });
 $('missions').replaceChildren();
 jobs[mode].forEach((j,i)=>{let b=document.createElement('button');b.textContent=j[0]+' · '+money(j[1]);b.disabled=!!s.mission;b.onclick=()=>{let dest;do{dest=mode==='car'?{x:Math.floor(rnd(1,12))*S,y:Math.floor(rnd(1,10))*S}:{x:rnd(120,W-120),y:rnd(120,H-120)}}while(dist(s.p,dest)<380||(mode==='ship'&&land(dest.x,dest.y,45)));s.mission={...dest,i};s.msg='Follow the blue GPS route.';refresh();c.focus()};$('missions').append(b)});
 if(s.mission){let b=document.createElement('button');b.textContent='Cancel mission';b.onclick=()=>{s.mission=null;s.msg='Mission cancelled.';refresh();c.focus()};$('missions').append(b)}
 $('upgrades').replaceChildren();
 [['Gunner upgrade',gunUpgrade,()=>gunUpgrade++,'Extra damage and faster shooting'],['Shield upgrade',shieldUpgrade,()=>shieldUpgrade++,'One extra building crash before repairs']].forEach(([name,lv,inc,desc])=>{const cost=(lv+1)*1000,b=document.createElement('button');b.textContent=name+' · Level '+lv+' · '+money(cost);const sm=document.createElement('small');sm.textContent=desc;b.append(sm);b.disabled=s.cash<cost;b.onclick=()=>{if(spend(cost)){inc();s.msg=name+' purchased!';refresh();c.focus()}};$('upgrades').append(b)});
}
function route(a,b){let ax=clamp(Math.round(a.x/S)*S,24,W-24),ay=clamp(Math.round(a.y/S)*S,24,H-24),bx=clamp(Math.round(b.x/S)*S,24,W-24),by=clamp(Math.round(b.y/S)*S,24,H-24);
 let av=Math.abs(ax-a.x)<Math.abs(ay-a.y),bv=Math.abs(bx-b.x)<Math.abs(by-b.y),u=av?{x:ax,y:a.y}:{x:a.x,y:ay},v=bv?{x:bx,y:b.y}:{x:b.x,y:by};let p=[a,u];
 if(av&&bv)p.push({x:ax,y:by},{x:bx,y:by});else if(!av&&!bv)p.push({x:bx,y:ay},{x:bx,y:by});else if(av)p.push({x:ax,y:by});else p.push({x:bx,y:ay});return [...p,v,b]
}
const effects={siren:new Audio('assets/siren.wav'),fire:new Audio('assets/fire.wav'),explosion:new Audio('assets/explosion.wav')};effects.siren.loop=true;effects.siren.volume=.23;effects.fire.volume=.27;effects.explosion.volume=.45;
function playSound(name){if(muted||name==='siren')return;const a=effects[name];if(!a)return;const clone=a.cloneNode();clone.volume=a.volume;clone.play().catch(()=>{});}
function siren(on){if(on&&!muted){if(!sirening){sirening=true;effects.siren.play().catch(()=>{sirening=false})}}else if(sirening){effects.siren.pause();effects.siren.currentTime=0;sirening=false}}
$('sound').onclick=()=>{muted=!muted;$('sound').textContent='Sound: '+(muted?'off':'on');$('sound').setAttribute('aria-pressed',String(!muted));if(muted)siren(false);c.focus()};
function spawn(s,l){s.level=l;s.enemies=l===10?[]:s.enemies.filter(e=>e.borrowed);s.shots=[];let candidates=[];const p=s.p;
 if(mode==='car'){for(let x=S;x<W;x+=S)for(let y=S;y<H;y+=S){let d=dist(p,{x,y});if(d>230&&d<1050)candidates.push({x,y,d})}}else{for(let i=0;i<50;i++){let a=i*2.399,d=rnd(300,850),x=clamp(p.x+Math.cos(a)*d,30,W-30),y=clamp(p.y+Math.sin(a)*d,30,H-30);if(mode!=='ship'||!land(x,y,40))candidates.push({x,y,d})}}
 candidates.sort((a,b)=>Math.abs(a.d-520)-Math.abs(b.d-520));
 let n=0;waves[l-1].forEach((count,type)=>{for(let i=0;i<count;i++){let pos=candidates[n++%candidates.length];if(!pos)continue;let hp=[3,6,10][type]+Math.floor(Math.max(0,l-(type===1?3:1))/2)*(type===1?2:1);s.enemies.push({x:pos.x,y:pos.y,a:0,type,h:hp,max:hp,next:s.time+(type===2?5000:10000),think:0,goal:null})}});
 s.msg='Wanted level '+l+'! '+s.enemies.length+' enemies remaining.';refresh()
}
function explosion(s,x,y){s.explosions.push({x,y,life:50,max:50,sparks:Array.from({length:20},()=>({a:rnd(0,TAU),v:rnd(.7,3.6)}))});playSound('explosion')}
function lose(s,cost,reason,explode=false){if(explode)explosion(s,s.p.x,s.p.y);s.cash-=cost;s.level=0;s.enemies=[];s.shots=[];s.p.h=2;s.p.damage=0;s.p.v=0;s.immune=s.time+3000;s.msg=reason+' '+(cost?'Lost '+money(cost)+'.':'No repair charge.');if(mode==='car')recover(s,false);refresh()}
function recover(s=states[mode],notify=true){let p=s.p;if(mode==='car'){
 p.x=clamp(Math.round(p.x/S)*S,24,W-24);p.y=clamp(Math.round(p.y/S)*S,24,H-24)
 }else{p.x=mod(p.x,W);p.y=mod(p.y,H);if(mode==='ship'&&land(p.x,p.y,40)){p.x=720;p.y=740}}
 p.v=0;s.stuck=0;s.wallTouch=false;s.crashUntil=s.time+150;if(notify)s.msg='Vehicle recovered. Keep driving!';c.focus()
}
function shield(){let s=states[mode];if(s.time>=s.shieldReady){s.shieldUntil=s.time+5000;s.shieldReady=s.time+20000;s.msg='Shield active for five seconds.'}else s.msg='Shield recharging.'}
function fire(s){const a=cars[selected],p=s.p;if(s.time<s.fireAt)return;s.fireAt=s.time+1000/(a.rate+gunUpgrade*1.2);
 const targets=s.enemies.filter(e=>mode!=='car'||clearLine(p,e)).sort((a,b)=>dist(p,a)-dist(p,b));
 for(let i=0;i<a.guns;i++){let target=targets.length?targets[i%targets.length]:null,mount=p.a+TAU*i/a.guns+(a.guns===1?Math.PI:0),theta=target?angle(p,target):mount;let x=p.x+Math.cos(theta)*20,y=p.y+Math.sin(theta)*20;s.shots.push({x,y,vx:Math.cos(theta)*11,vy:Math.sin(theta)*11,bad:false,damage:a.damage+gunUpgrade,life:100})}playSound('fire')
}
function moveTraffic(s,dt){
 let p=s.p;
 for(let o of s.traffic){
 if(mode==='car'){let dx=Math.cos(o.a)*o.v*dt,dy=Math.sin(o.a)*o.v*dt,x=mod(o.x+dx,W),y=mod(o.y+dy,H);
 // Traffic yields to the player, but never triggers a chase on its own.
 if(dist({x,y},p)<39&&dist({x,y},p)<dist(o,p))continue;
 let blocked=s.traffic.some(q=>q!==o&&dist({x,y},q)<43&&dist({x,y},q)<dist(o,q));
 if(!blocked){o.x=x;o.y=y}
 }else{let x=mod(o.x+Math.cos(o.a)*o.v*dt,W),y=mod(o.y+Math.sin(o.a)*o.v*dt,H);if(mode==='ship'&&land(x,y,35)){o.a+=Math.PI*.7;continue}if(dist({x,y},p)>38||dist({x,y},p)>=dist(o,p)){o.x=x;o.y=y}}
 }
}
function update(s,dt){
 let p=s.p,a=cars[selected],now=s.time,max=a.speed*(mode==='jet'?1.65:mode==='ship'?.85:1),steer=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0),protectedNow=now<s.shieldUntil;
 p.a+=steer*.115*dt*(p.v<-.1?-1:1)*(1-.17*Math.abs(p.v)/max);
 if(now<s.crashUntil)p.v=0;else if(keys.ArrowUp)p.v=Math.min(max,p.v+.22*dt);else if(keys.ArrowDown)p.v=Math.max(-max*.55,p.v-.28*dt);else p.v*=Math.pow(.91,dt);
 if(Math.abs(p.v)<.03)p.v=0;
 let nx=p.x+Math.cos(p.a)*p.v*dt,ny=p.y+Math.sin(p.a)*p.v*dt,driving=Math.abs(p.v)>.05;
 if(mode==='car'&&isSolid(nx,ny,19)){
 if(driving){p.v=0;s.stuck+=dt;if(!s.wallTouch){s.wallTouch=true;s.wallPoint={x:p.x,y:p.y};
 if(!protectedNow){p.damage++;s.msg='Building crash '+p.damage+'/'+(5+shieldUpgrade)+'.';if(p.damage>=5+shieldUpgrade){lose(s,1000,'Your car exploded!',true);return}}}}
 if(s.stuck>55){p.x=clamp(Math.round(p.x/S)*S,24,W-24);p.y=clamp(Math.round(p.y/S)*S,24,H-24);s.lastSafe={x:p.x,y:p.y};recover(s);} 
 }else{
 let hit=driving&&s.traffic.some(o=>dist(o,{x:nx,y:ny})<33&&dist(o,{x:nx,y:ny})<dist(o,p)-.001);
 if(hit){p.v=0;s.crashUntil=now+260;if(!s.level&&now>s.immune)spawn(s,1)}else{p.x=mode==='car'?nx:mod(nx,W);p.y=mode==='car'?ny:mod(ny,H);if(driving){s.stuck=0;if(s.wallPoint&&dist(s.wallPoint,p)>12){s.wallTouch=false;s.wallPoint=null}}if(mode==='car'&&!isSolid(p.x,p.y,26))s.lastSafe={x:p.x,y:p.y}}
 }
 if(mode==='ship'&&land(p.x,p.y,15)){setMode('car');states.car.msg='Arrived at the island. Back in your car!';return}
 if(keys[' '])fire(s);
 moveTraffic(s,dt);
 for(let e of s.enemies){
 let d=dist(p,e);
 if(e.type===0&&d<30&&!protectedNow&&now>s.immune){lose(s,25,'Police caught you!');return}
 if(e.type!==2){
 if(now>e.think||!e.goal){let target=p;if(mode==='car'&&!clearLine(e,p,17)){target=route(e,p).slice(1).find(q=>dist(e,q)>11)||p}e.goal={x:target.x,y:target.y};e.think=now+180+Math.random()*250}
 let ang=angle(e,e.goal),delta=Math.atan2(Math.sin(ang-e.a),Math.cos(ang-e.a));e.a+=clamp(delta,-.10*dt,.10*dt);
 let base=(e.type===1?1.25:2.9)+s.level*.10,v=base*(mode==='jet'?1.5:mode==='ship'?.85:1);
 if(d>(e.type===1?105:protectedNow?42:0)){let x=e.x+Math.cos(e.a)*v*dt,y=e.y+Math.sin(e.a)*v*dt;
 if(mode==='car'){if(!isSolid(x,e.y,16))e.x=x;if(!isSolid(e.x,y,16))e.y=y}else if(mode!=='ship'||!land(x,y,27)){e.x=mod(x,W);e.y=mod(y,H)}}
 }else e.a=angle(e,p);
 if(e.type>0&&now>=e.next){let a=angle(e,p);s.shots.push({x:e.x,y:e.y,vx:Math.cos(a)*(3.3+s.level*.08),vy:Math.sin(a)*(3.3+s.level*.08),bad:true,damage:1,life:240});e.next=now+(e.type===2?5000:10000);if(d<500)playSound('fire')}
 }
 for(let i=s.shots.length-1;i>=0;i--){let q=s.shots[i];q.x+=q.vx*dt;q.y+=q.vy*dt;q.life-=dt;
 if(q.life<0||q.x<0||q.y<0||q.x>W||q.y>H||(mode==='car'&&isSolid(q.x,q.y,2))){s.shots.splice(i,1);continue}
 if(q.bad&&dist(q,p)<20){s.shots.splice(i,1);if(!protectedNow&&now>=s.immune){p.h--;if(p.h<=0){lose(s,1000,'Your vehicle was destroyed by enemy fire!',true);return}}}
 else if(!q.bad){let e=s.enemies.find(e=>dist(e,q)<(e.type===2?25:22));if(e){e.h-=q.damage;s.shots.splice(i,1);if(e.h<=0){explosion(s,e.x,e.y);s.enemies=s.enemies.filter(z=>z!==e)}}}
 }
 if(s.level&&!s.enemies.some(e=>!e.borrowed)){let l=s.level;if(l===3)s.cash+=1000;if(l<10){spawn(s,l+1);if(l===3)s.msg='Level 3 complete! +$1,000. Level 4 begins.'}else{s.cash+=5000;s.level=0;s.shots=[];p.h=2;s.immune=now+3000;s.msg='All 10 levels completed! +$5,000.';refresh()}}
 if(s.mission&&dist(p,s.mission)<32){let reward=jobs[mode][s.mission.i][1];s.cash+=reward;s.msg='Mission complete! +'+money(reward);s.mission=null;refresh()}
 s.explosions.forEach(e=>e.life-=dt);s.explosions=s.explosions.filter(e=>e.life>0);
}
function rect(x,y,w,h,r,color){g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function circle(x,y,r,color){g.fillStyle=color;g.beginPath();g.arc(x,y,Math.max(0,r),0,TAU);g.fill()}
function poly(pts,color){g.fillStyle=color;g.beginPath();pts.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.closePath();g.fill()}
function drawBlock(b){
 let {x,y,w,h,type}=b;
 if(type===7){g.fillStyle='#648353';g.fillRect(x,y,w,h);g.fillStyle='#c5b99b';g.fillRect(x+52,y,12,h);g.fillRect(x,y+52,w,12);circle(x+58,y+58,18,'#76a9ba')}
 else{let bh=9+type*3;g.fillStyle='#0004';g.fillRect(x+bh,y+bh,w,h);g.fillStyle='#67747b';g.fillRect(x,y,w,h);g.fillStyle=['#bca98e','#9eb2ba','#b69d8e','#d0c3a8','#a2a8aa','#a7b1a0','#b0a4b5'][type];g.fillRect(x+3,y+3,w-6,h-6);
 g.fillStyle='#d3d3ca';g.fillRect(x+12,y+12,w-24,h-24);g.strokeStyle='#777f80';g.strokeRect(x+12,y+12,w-24,h-24);
 g.fillStyle='#0003';g.fillRect(x+27,y+29,30,20);g.fillStyle='#89969b';g.fillRect(x+23,y+24,30,20);g.strokeStyle='#5d686e';for(let k=0;k<4;k++){g.beginPath();g.moveTo(x+26,y+28+k*4);g.lineTo(x+50,y+28+k*4);g.stroke()}g.fillStyle='#a0a7a5';g.fillRect(x+69,y+65,24,30);
 g.fillStyle='#4b6575';for(let k=0;k<5;k++){g.fillRect(x+9+k*20,y+3,12,6);g.fillRect(x+9+k*20,y+h-10,12,7)}}
 for(let k=0;k<3;k++){let tx=x+15+k*40,ty=y-7;circle(tx+4,ty+4,9,'#0003');circle(tx,ty,8,'#456d45');circle(tx-2,ty-3,5,'#648e52')}
}
function drawCity(cx,cy){
 g.fillStyle='#8d9d7d';g.fillRect(cx,cy,c.width,c.height);
 g.fillStyle='#bdbdb4';for(let x=0;x<=W;x+=S)g.fillRect(x-59,0,118,H);for(let y=0;y<=H;y+=S)g.fillRect(0,y-59,W,118);
 g.fillStyle='#42484d';for(let x=0;x<=W;x+=S)g.fillRect(x-48,0,96,H);for(let y=0;y<=H;y+=S)g.fillRect(0,y-48,W,96);
 for(let x=0;x<=W;x+=S)for(let y=0;y<=H;y+=S){if(x<cx-S||x>cx+c.width+S||y<cy-S||y>cy+c.height+S)continue;g.strokeStyle='#d4bd76';g.lineWidth=2;g.setLineDash([14,12]);g.beginPath();g.moveTo(x,y+58);g.lineTo(x,y+S-58);g.moveTo(x+58,y);g.lineTo(x+S-58,y);g.stroke();g.setLineDash([]);g.fillStyle='#e2e1d7';for(let k=-40;k<44;k+=11){g.fillRect(x+k,y-48,6,9);g.fillRect(x+k,y+39,6,9);g.fillRect(x-48,y+k,9,6);g.fillRect(x+39,y+k,9,6)}}
 blocks.forEach(b=>{if(b.x<cx+c.width+30&&b.x+b.w>cx-30&&b.y<cy+c.height+30&&b.y+b.h>cy-30)drawBlock(b)});
}
function drawSea(cx,cy){let grad=g.createLinearGradient(cx,cy,cx+c.width,cy+c.height);grad.addColorStop(0,'#176788');grad.addColorStop(1,'#143f6b');g.fillStyle=grad;g.fillRect(cx,cy,c.width,c.height);
 for(let x=Math.floor(cx/65)*65;x<cx+c.width+65;x+=65)for(let y=Math.floor(cy/48)*48;y<cy+c.height+48;y+=48){g.strokeStyle='#94d5dd33';g.lineWidth=1.5;g.beginPath();g.moveTo(x+8*Math.sin(clock/700+y),y);g.quadraticCurveTo(x+12,y-5,x+26,y);g.stroke()}
 for(let i of islands){g.fillStyle='#92d5cc';g.beginPath();g.ellipse(i.x,i.y,i.rx+14,i.ry+14,0,0,TAU);g.fill();g.fillStyle='#dfc99d';g.beginPath();g.ellipse(i.x,i.y,i.rx,i.ry,0,0,TAU);g.fill();g.fillStyle='#77975f';g.beginPath();g.ellipse(i.x,i.y,i.rx-21,i.ry-21,0,0,TAU);g.fill();
 for(let k=0;k<12;k++){let a=k*2.4,x=i.x+Math.cos(a)*i.rx*.6,y=i.y+Math.sin(a)*i.ry*.6;circle(x+4,y+4,12,'#0003');circle(x,y,10,'#486d40');circle(x-3,y-3,6,'#83a66b')}
 g.fillStyle='#8d9692';g.fillRect(i.x-35,i.y-32,70,64);g.strokeStyle='#626d66';g.strokeRect(i.x-35,i.y-32,70,64);g.font='bold 15px Arial';g.textAlign='center';g.fillStyle='#263a31';g.fillText('ISLAND',i.x,i.y+62);g.textAlign='left'}
}
function vehicle(o,color,type=-1,model=0,isPlayer=false,s=null){
 g.save();g.translate(o.x,o.y);g.rotate(o.a);
 if(type===2){rect(-16,-17,40,40,4,'#0005');rect(-19,-19,38,38,3,'#263238');rect(-15,-15,30,30,2,'#85969d');circle(0,0,11,'#45515a');rect(0,-4,28,8,2,'#45515a')}
 else if(mode==='jet'){
 const l=model>=3?28:24,wing=model===4?22:18;
 poly([[-l+4,-7],[0,-6],[l+5,0],[0,6],[-l+4,7],[-l-3,0]],'#0004');
 poly([[l,0],[6,-6],[-3,-wing],[-13,-wing],[-10,-5],[-l,-10],[-l,-3],[-l-4,0],[-l,3],[-l,10],[-10,5],[-13,wing],[-3,wing],[6,6]],type===1?'#788067':color);
 poly([[l-5,0],[7,-4],[-4,-3],[-4,3],[7,4]],'#294b61');
 rect(-l+1,-5,8,4,1,'#4c555a');rect(-l+1,1,8,4,1,'#4c555a');circle(-l,0,2,'#f6a950');
 }else if(mode==='ship'){
 const l=model>=3?33:26,w=model>=3?15:11;
 g.strokeStyle='#bbebf577';g.lineWidth=2;g.beginPath();g.moveTo(-l+2,-w);g.lineTo(-l-30,-w-8);g.moveTo(-l+2,w);g.lineTo(-l-30,w+8);g.stroke();
 poly([[l,0],[l-14,-w],[-l,-w],[-l-3,0],[-l,w],[l-14,w]],type===1?'#74826a':color);
 rect(-l+6,-w+3,14,w*2-6,2,'#455b69');rect(-2,-w+4,12,w*2-8,3,'#c0c8cc');rect(12,-3,10,6,2,'#384852');
 }else if(type===1){rect(-21,-10,46,31,4,'#0005');rect(-21,-16,42,8,2,'#242b23');rect(-21,8,42,8,2,'#242b23');rect(-20,-10,40,20,3,'#879268');g.strokeStyle='#414c36';for(let x=-18;x<20;x+=6){g.beginPath();g.moveTo(x,-16);g.lineTo(x,-8);g.moveTo(x,8);g.lineTo(x,16);g.stroke()}circle(0,0,11,'#4b583c');rect(0,-4,30,8,2,'#4b583c')}
 else{
 let l=model===2?24:model>=3?23:21,w=model>=3?11:10;rect(-l+4,-w+4,l*2,w*2+3,5,'#0005');
 for(let x of [-15,9])for(let y of [-w-3,w-2]){rect(x,y,9,5,2,'#171b20');rect(x+2,y+1,5,2,1,'#777d82')}
 let grad=g.createLinearGradient(0,-w,0,w);grad.addColorStop(0,'#eeeeee');grad.addColorStop(.16,color);grad.addColorStop(.75,color);grad.addColorStop(1,'#303940');rect(-l,-w,l*2,w*2,model>=3?8:4,grad);
 poly([[-10,-w+2],[8,-w+2],[12,w-2],[-12,w-2]],'#253b4b');rect(6,-w+3,4,w*2-6,1,'#7493a5');rect(-6,-w+2,10,w*2-4,2,color);
 if(model===1||model===3){rect(-l+2,-w+1,3,w*2-2,1,'#2b3743');rect(l-9,-w+3,4,w*2-6,2,'#4b5861')}
 if(model===2||model===4){rect(-l,0,11,2,1,'#ffffff99');rect(13,0,l-13,2,1,'#ffffff99')}
 if(model>=3)rect(-l,-w-1,4,w*2+2,1,'#222');
 rect(l-3,-w+1,3,5,1,'#fff4d7');rect(l-3,w-6,3,5,1,'#fff4d7');rect(-l,-w+1,3,5,1,isPlayer&&keys.ArrowDown?'#ff3333':'#a52d2d');rect(-l,w-6,3,5,1,'#a52d2d')
 }
 if(type===0){let w=mode==='car'?10:7;rect(-3,-w,5,w-1,1,Math.floor(clock/150)%2?'#ff3030':'#772b2b');rect(-3,1,5,w-1,1,Math.floor(clock/150)%2?'#284879':'#38a5ff')}
 if(isPlayer){const a=cars[selected],targets=s.enemies.filter(e=>mode!=='car'||clearLine(o,e)).sort((a,b)=>dist(o,a)-dist(o,b));for(let i=0;i<a.guns;i++){let mount=TAU*i/a.guns+(a.guns===1?Math.PI:0),ang=targets.length?angle(o,targets[i%targets.length])-o.a:mount;let mx=Math.cos(mount)*10,my=Math.sin(mount)*10;g.save();g.translate(mx,my);g.rotate(ang);circle(0,0,4,'#3f4b55');rect(0,-2,13,4,1,'#303841');g.restore()}}
 g.restore();
 if(type>=0){rect(o.x-22,o.y-32,44,6,2,'#151a20');rect(o.x-21,o.y-31,42*Math.max(0,o.h/o.max),4,1,o.h/o.max>.5?'#5dd27a':'#f28b46');g.fillStyle='#fff';g.font='10px Arial';g.textAlign='center';g.fillText(o.h+'/'+o.max,o.x,o.y-36);g.textAlign='left'}
}
function draw(s){
 const p=s.p,a=cars[selected],cx=clamp(p.x-c.width/2,0,W-c.width),cy=clamp(p.y-c.height/2,0,H-c.height);
 g.save();g.translate(-cx,-cy);
 if(mode==='ship')drawSea(cx,cy);else{drawCity(cx,cy);if(mode==='jet'){g.fillStyle='#8ad7ef35';g.fillRect(cx,cy,c.width,c.height);for(let i=0;i<8;i++){let x=cx+(i*179+Math.sin(clock/4000+i)*35)%c.width,y=cy+(i*107)%c.height;g.fillStyle='#fcffff35';g.beginPath();g.ellipse(x,y,52,16,0,0,TAU);g.fill()}}}
 if(s.mission){let pts=mode==='car'?route(p,s.mission):[p,s.mission];g.strokeStyle='#389dffbb';g.lineWidth=7;g.lineJoin='round';g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y));g.stroke();g.beginPath();g.arc(s.mission.x,s.mission.y,23,0,TAU);g.stroke()}
 for(let o of s.traffic)if(o.x>cx-50&&o.y>cy-50&&o.x<cx+c.width+50&&o.y<cy+c.height+50)vehicle(o,o.color,-1,o.model);
 for(let e of s.enemies)if(e.x>cx-50&&e.y>cy-50&&e.x<cx+c.width+50&&e.y<cy+c.height+50)vehicle(e,'#e0e6ed',e.type,0);
 s.shots.forEach(q=>{circle(q.x,q.y,q.bad?5:3,q.bad?'#ff754f':'#ffe38a')});
 for(let e of s.explosions){let f=1-e.life/e.max,r=8+f*45;g.globalAlpha=1-f;circle(e.x,e.y,r,'#e76b2d');circle(e.x,e.y,r*.65,'#ffb33f');circle(e.x,e.y,r*.35,'#fff1b5');for(let k of e.sparks){circle(e.x+Math.cos(k.a)*k.v*f*30,e.y+Math.sin(k.a)*k.v*f*30,2.6*(1-f),'#ffdb7f')}g.globalAlpha=1}
 vehicle(p,a.color,-1,selected,true,s);if(s.time<s.shieldUntil){g.strokeStyle='#83d8ff';g.lineWidth=3;g.beginPath();g.arc(p.x,p.y,34,0,TAU);g.stroke();circle(p.x,p.y,33,'#6bd7ff24')}g.restore();
 const mx=c.width-145,my=10,mw=135,mh=112;rect(mx,my,mw,mh,5,'#17232de8');g.strokeStyle='#71808b';g.lineWidth=.7;
 if(mode!=='ship'){for(let i=0;i<=12;i++){g.beginPath();g.moveTo(mx+i*mw/12,my);g.lineTo(mx+i*mw/12,my+mh);g.stroke()}for(let i=0;i<=10;i++){g.beginPath();g.moveTo(mx,my+i*mh/10);g.lineTo(mx+mw,my+i*mh/10);g.stroke()}}else islands.forEach(i=>{g.fillStyle='#a8b986';g.beginPath();g.ellipse(mx+i.x/W*mw,my+i.y/H*mh,i.rx/W*mw,i.ry/H*mh,0,0,TAU);g.fill()});
 s.enemies.forEach(e=>circle(mx+e.x/W*mw,my+e.y/H*mh,2,'#f16b60'));circle(mx+p.x/W*mw,my+p.y/H*mh,3,'#fff');
 if(s.mission){circle(mx+s.mission.x/W*mw,my+s.mission.y/H*mh,4,'#38bdf8');rect(10,10,244,31,5,'#17232de8');g.fillStyle='#fff';g.font='bold 13px Arial';g.fillText('GPS: '+Math.round(dist(p,s.mission))+' m to destination',20,30)}
 let max=a.speed*(mode==='jet'?1.65:mode==='ship'?.85:1),top=a.kph*(mode==='jet'?3:mode==='ship'?.45:1),sp=Math.round(Math.abs(p.v)/max*top),sx=c.width-65,sy=c.height-65;
 circle(sx,sy,54,'#15212be8');g.strokeStyle='#62717d';g.lineWidth=6;g.beginPath();g.arc(sx,sy,44,.75*Math.PI,2.25*Math.PI);g.stroke();g.strokeStyle='#71c7e9';g.beginPath();g.arc(sx,sy,44,.75*Math.PI,.75*Math.PI+1.5*Math.PI*sp/top);g.stroke();g.fillStyle='#fff';g.textAlign='center';g.font='bold 25px Arial';g.fillText(sp,sx,sy+5);g.font='11px Arial';g.fillText('km/h',sx,sy+22);g.textAlign='left';
 let shieldText=s.time<s.shieldUntil?'Shield '+Math.ceil((s.shieldUntil-s.time)/1000)+'s':s.time<s.shieldReady?'Recharge '+Math.ceil((s.shieldReady-s.time)/1000)+'s':'Shield ready';
 $('hud').textContent='Cash: '+money(s.cash)+'   |   Wanted: '+s.level+'/10   |   Enemies: '+s.enemies.length+'   |   Health: '+p.h+'/2   |   '+(mode==='car'?'Crashes: '+p.damage+'/'+(5+shieldUpgrade)+'   |   ':'')+shieldText;
 $('status').textContent=s.msg;
}
function frame(t){clock=t;let dt=Math.min(2,(t-prev)/16.67||1);prev=t;const s=states[mode];s.time+=dt*16.67;update(s,dt);draw(states[mode]);siren(mode==='car'&&states.car.enemies.some(e=>e.type===0));requestAnimationFrame(frame)}
const ctrl=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '];
window.addEventListener('keydown',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;if(ctrl.includes(k)){e.preventDefault();keys[k]=true}if(!e.repeat){if(k==='e'){e.preventDefault();shield()}if(k==='r'){e.preventDefault();recover()}if(k==='j'){e.preventDefault();setMode(mode==='jet'?'car':'jet')}if(k==='b'){e.preventDefault();setMode(mode==='ship'?'car':'ship')}if(k==='c'){e.preventDefault();setMode('car')}if(k==='f')keys[' ']=true}});
window.addEventListener('keyup',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;keys[k]=false;if(k==='f')keys[' ']=false});
window.addEventListener('blur',()=>{keys={};siren(false)});
document.querySelectorAll('[data-key]').forEach(b=>{b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);let k=b.dataset.key;if(k==='e')shield();else keys[k]=true;b.classList.add('pressed')});const release=()=>{keys[b.dataset.key]=false;b.classList.remove('pressed')};b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release)});
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$('recover').onclick=()=>recover();$('restart').onclick=()=>{if(confirm('Restart all three game modes and reset your progress?'))reset()};c.addEventListener('pointerdown',()=>c.focus());
reset();requestAnimationFrame(frame);
})();
