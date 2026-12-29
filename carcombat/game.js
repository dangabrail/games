'use strict';
(() => {
const $=id=>document.getElementById(id),c=$('city'),g=c.getContext('2d');
const S=240,W=2880,H=2400,TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mod=(v,m)=>((v%m)+m)%m,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),rnd=(a,b)=>a+Math.random()*(b-a);
const hash=(x,y)=>{let n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)};
const cars=[
{name:'Starter',jet:'Falcon',ship:'Patrol boat',price:0,speed:3.5,kph:100,color:'#c5cbd2',damage:1,rate:4,guns:1},
{name:'Street Sport',jet:'Interceptor',ship:'Fast attack boat',price:300,speed:4.6,kph:140,color:'#e6b92d',damage:1,rate:6,guns:2},
{name:'Muscle Car',jet:'Strike fighter',ship:'Corvette',price:900,speed:5.7,kph:180,color:'#dc7134',damage:2,rate:7,guns:3},
{name:'Supercar',jet:'Stealth fighter',ship:'Destroyer',price:2000,speed:7,kph:230,color:'#cf3540',damage:3,rate:9,guns:4},
{name:'Hypercar',jet:'Thunder jet',ship:'Battlecruiser',price:4000,speed:8.6,kph:310,color:'#9174d0',damage:4,rate:12,guns:6}
];
const waves=[[3,0,0],[6,0,0],[0,5,0],[8,0,0],[0,7,0],[10,0,0],[0,10,0],[12,5,0],[10,10,0],[0,10,10]];
const jobs2={car:[['Beach delivery',400],['Marina pickup',650],['Island courier',900]],jet:[['Coastal patrol',400],['Dishen transfer',650],['Island supply flight',900]],ship:[['Marina patrol',400],['Ferry cargo',650],['Dishen escort',900]]};
const cityNames=['Downtown City','Dishen'];
let cityIdx=0;
const citySaved=[null,null];
const pal1=['#bca98e','#9eb2ba','#b69d8e','#d0c3a8','#a2a8aa','#a7b1a0','#b0a4b5'],pal2=['#ffd9a0','#9fe3d0','#d3b8ff','#a5d8ff','#ffe9a8','#a8e6ff','#ffc4a3'];
function curJobs(){return (cityIdx===1?jobs2:jobs)[mode]}
const jobs={car:[['Food delivery',150],['Airport pickup',250],['Package delivery',350]],jet:[['Air patrol',150],['Airport transfer',250],['Supply flight',350]],ship:[['Dock patrol',150],['Cargo delivery',250],['Coast guard mission',350]]};
let mode='car',owned=[true,false,false,false,false],selected=0,gunUpgrade=0,shieldUpgrade=0,states={},keys={},clock=0,prev=0,muted=false,sirening=false,overlap=0,hubAirport=false,hubDock=false,hubIsland=false,dayDarkC=0,cockpit=false,bigMap=false,shiftFired=false,prevShiftDown=false,mouseFire=false,shieldKeyFired=false,trafficLevel=2,gameStarted=false,startMode='car',landingSwitch=false,engCtx=null,engCore=null,engGain=null,engFilter=null;
const blocks=[];
for(let i=0;i<12;i++)for(let j=0;j<10;j++)blocks.push({x:i*S+78,y:j*S+78,w:84,h:84,type:(i*7+j*3)%8});
const cityDefs=[{islands:[{x:900,y:420,rx:225,ry:160},{x:2200,y:1750,rx:260,ry:180},{x:410,y:1950,rx:200,ry:155}],airport:{x:1440,y:1200,hw:260,hh:35},dock:{x:1440,y:2320},stations:[{x:532,y:532},{x:2452,y:1972},{x:1492,y:2212},{x:1148,y:1148}],boatStations:[{x:900,y:640},{x:1700,y:2100}],lake:{x:960,y:1200,rx:190,ry:140}},{islands:[{x:650,y:650,rx:240,ry:170},{x:2300,y:800,rx:210,ry:150},{x:1500,y:1900,rx:280,ry:170}],airport:{x:2150,y:480,hw:260,hh:35},dock:{x:700,y:2320},stations:[{x:772,y:2212},{x:2212,y:772},{x:2108,y:428},{x:1440,y:1200},{x:2400,y:2160},{x:500,y:1800}],boatStations:[{x:650,y:880},{x:2050,y:1850},{x:1100,y:2250}],lake:{x:700,y:1300,rx:210,ry:150}}];
let islands=[{x:900,y:420,rx:225,ry:160},{x:2200,y:1750,rx:260,ry:180},{x:410,y:1950,rx:200,ry:155}];
let airport={x:1440,y:1200,hw:260,hh:35};
const onAirport=(x,y)=>Math.abs(x-airport.x)<=airport.hw*.92&&Math.abs(y-airport.y)<=airport.hh;
let dock={x:1440,y:2320};
const onDock=(x,y)=>Math.abs(x-dock.x)<=34&&y>=dock.y-95&&y<=dock.y+55;
let plane={x:1290,y:1200},plane2={x:1590,y:1200},lake={x:960,y:1200,rx:190,ry:140};
let stations=[{x:532,y:532},{x:2452,y:1972},{x:1492,y:2212},{x:1148,y:1148}];
let boatStations=[{x:900,y:640},{x:1700,y:2100}];
const inLakeBlock=b=>{const cx=b.x+b.w/2,cy=b.y+b.h/2;return ((cx-lake.x)/(lake.rx*1.25))**2+((cy-lake.y)/(lake.ry*1.25))**2<1};
const land=(x,y,margin=0)=>islands.some(i=>((x-i.x)/(i.rx+margin))**2+((y-i.y)/(i.ry+margin))**2<1);
const player=()=>states[mode].p;
function isSolid(x,y,r=16){return x<r||y<r||x>W-r||y>H-r||blocks.some(b=>!b.destroyed&&!inLakeBlock(b)&&b.type!==7&&x+r>b.x&&x-r<b.x+b.w&&y+r>b.y&&y-r<b.y+b.h)}
function clearLine(a,b,r=3){let n=Math.ceil(dist(a,b)/12);for(let i=1;i<n;i++){let f=i/n;if(isSolid(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f,r))return false}return true}
function newState(m){return {p:{x:720,y:740,a:0,v:0,h:2,damage:0,drift:0},cash:0,level:0,enemies:[],shots:[],explosions:[],bombs:[],rings:[],booms:[],scorch:[],traffic:[],skids:[],smoke:[],sparks:[],wake:[],shake:0,mission:null,immune:0,shieldUntil:0,shieldReady:0,stallT:0,everThrottled:false,fuel:90000,lowWarned:false,towT:0,fireAt:0,crashUntil:0,wallTouch:false,stuck:0,lastSafe:{x:720,y:740},time:0,msg:m==='jet'?'Choose a mission, explore the skies, or land on the airport runway to switch to car mode.':'Choose a mission or explore '+(m==='car'?'the city':'the ocean')+'.'}}
const trafficColors=['#aab8c5','#e1ded2','#a34239','#6b8975','#414b58','#d4a74f','#446f98','#bec1bd'];
function loadCity(idx){
 const carryFuel=states[mode]?states[mode].fuel:90000,carryLow=states[mode]?states[mode].lowWarned:false;
 if(states.car)citySaved[cityIdx]={states};
 cityIdx=idx;
 const def=cityDefs[idx];
 islands=def.islands.map(i=>({...i}));airport={...def.airport};dock={...def.dock};lake={...def.lake};stations=def.stations.map(s2=>({...s2}));boatStations=def.boatStations.map(s2=>({...s2}));
 plane={x:airport.x-150,y:airport.y};plane2={x:airport.x+150,y:airport.y};
 blocks.length=0;
 for(let i=0;i<12;i++)for(let j=0;j<10;j++)blocks.push({x:i*S+78,y:j*S+78,w:84,h:84,type:idx===1?(((i*3+j*7+2)%8)===0?7:(i*3+j*7+2)%8):(i*7+j*3)%8});
 if(citySaved[idx]&&citySaved[idx].states)states=citySaved[idx].states;
 else{states={car:newState('car'),jet:newState('jet'),ship:newState('ship')};for(const m of Object.keys(states)){buildTraffic(states[m],m);applyTrafficDensity(states[m])}buildGroundTargets(states.jet)}
 for(const mk of Object.keys(states)){states[mk].fuel=carryFuel;states[mk].lowWarned=carryLow}mode='car';keys={};
 const cp=states.car.p;cp.x=airport.x;cp.y=airport.y;cp.a=0;cp.v=0;states.car.immune=states.car.time+1500;states.car.crashUntil=states.car.time+400;
 const jp=states.jet.p;jp.x=airport.x-170;jp.y=airport.y;jp.a=0;jp.v=cars[selected].speed*1.65*.8;
 states.jet.enemies=[];states.jet.shots=[];states.jet.level=0;
 states.jet.crashUntil=states.jet.time+400;states.jet.immune=states.jet.time+1500;
 states.jet.msg='Welcome to '+cityNames[idx]+'! Your jet is ready on the runway.';
 states.car.msg='Welcome to '+cityNames[idx]+'! You flew here and were dropped off at the airport — drive into the city!';
 hubAirport=true;hubDock=false;hubIsland=false;
 refresh();c.focus();
}
function flyToCity(idx){if(idx!==cityIdx)loadCity(idx)}
function buildGroundTargets(s){
 s.groundTargets=[];
 for(let i=0;i<12;i++){
 const axis=i%2,lane=1+Math.floor(rnd(1,axis?11:9)),dir=Math.random()<.5?-1:1,len=axis?H:W;
 let pos=rnd(0,len),gx,gy,tries=0;
 do{gx=axis?lane*S-dir*23:pos;gy=axis?pos:lane*S+dir*23;if(Math.hypot(gx-s.p.x,gy-s.p.y)>=520)break;pos=rnd(0,len);tries++}while(tries<8);
 gx=axis?lane*S-dir*23:pos;gy=axis?pos:lane*S+dir*23;
 s.groundTargets.push({x:gx,y:gy,axis,lane,dir,a:axis?dir*Math.PI/2:dir>0?0:Math.PI,v:rnd(1.5,2.3),tank:i>=8,h:i>=8?4:2,color:i>=8?'#5d6b52':'#e6ecf2'});
 }
}
function applyTrafficDensity(s){
 if(trafficLevel===0)s.traffic=[];
 else if(trafficLevel===1)s.traffic=s.traffic.filter((o,i)=>i%3===0);
 else if(trafficLevel===3){const extra=s.traffic.map(o=>({...o,x:mod(o.x+Math.cos(o.a)*46,W),y:mod(o.y+Math.sin(o.a)*46,H)}));s.traffic=s.traffic.concat(extra)}
}
function buildTraffic(s,m){
 if(m==='car'){
 // One or two vehicles in each lane, with different, widely spaced phases. No traffic lights.
 for(let axis=0;axis<2;axis++)for(let lane=1;lane<(axis?12:10);lane++)for(let dir of [-1,1]){
 let count=(lane+axis)%3===0?2:1,max=1.65+(lane%4)*.16,len=axis?H:W,offset=mod(lane*373+axis*613+(dir+1)*251+(cityIdx?977:0),len);
 for(let i=0;i<count;i++){
 let pos=mod(offset+i*len/count,len),x=axis?lane*S-dir*23:pos,y=axis?pos:lane*S+dir*23;
 s.traffic.push({x,y,axis,lane,dir,a:axis?dir*Math.PI/2:dir>0?0:Math.PI,v:max,color:trafficColors[(lane+i+axis*2+cityIdx*3)%8],model:(lane+i+axis)%5});
 }
 }
 }else{
 for(let i=0;i<(m==='jet'?30:22);i++){let x,y;do{x=rnd(40,W-40);y=rnd(40,H-40)}while(m==='ship'&&land(x,y,40));s.traffic.push({x,y,a:rnd(0,TAU),v:rnd(1.2,2.4),color:trafficColors[i%8],model:i%5});}
 }
}
function reset(){owned=[true,false,false,false,false];selected=gunUpgrade=shieldUpgrade=0;states={car:newState('car'),jet:newState('jet'),ship:newState('ship')};for(const m of Object.keys(states)){buildTraffic(states[m],m);applyTrafficDensity(states[m])}buildGroundTargets(states.jet);mode='car';keys={};refresh();c.focus()}
function setMode(m){if(m===mode)return;let prior=mode;if(prior==='jet'&&m==='car'&&!landingSwitch){states.jet.msg='Land at the airport first — fly onto the runway and press S to land!';refresh();return}mode=m;keys={};overlap=0;if(states[m]&&states[prior]){const np=states[m].p,op=states[prior].p;hubAirport=onAirport(np.x,np.y)||onAirport(op.x,op.y);hubDock=onDock(np.x,np.y)||onDock(op.x,op.y);hubIsland=land(np.x,np.y,15)||land(op.x,op.y,15);states[m].fuel=states[prior].fuel;states[m].lowWarned=states[prior].lowWarned}if(engCore)engCore.type=m==='jet'?'sawtooth':'triangle';if(m==='jet'&&prior==='car'&&states.car.level===10){let j=states.jet;if(!j.enemies.some(e=>e.borrowed)&&j.level!==10){states.car.enemies.filter(e=>e.type===2).forEach(e=>j.enemies.push({...e,borrowed:true,next:j.time+5000}));if(j.enemies.some(e=>e.borrowed))j.msg='Ground towers can still fire at your jet!'}}refresh();c.focus()}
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
 curJobs().forEach((j,i)=>{let b=document.createElement('button');b.textContent=j[0]+' · '+money(j[1]);b.disabled=!!s.mission;b.onclick=()=>{let dest;do{dest=(mode==='car')?{x:Math.floor(rnd(1,12))*S,y:Math.floor(rnd(1,10))*S}:{x:rnd(120,W-120),y:rnd(120,H-120)}}while(dist(s.p,dest)<380||(mode==='ship'&&land(dest.x,dest.y,45)));s.mission={...dest,i};s.msg='Follow the blue GPS route.';refresh();c.focus()};$('missions').append(b)});
 if(s.mission){let b=document.createElement('button');b.textContent='Cancel mission';b.onclick=()=>{s.mission=null;s.msg='Mission cancelled.';refresh();c.focus()};$('missions').append(b)}
 $('upgrades').replaceChildren();
 [['Gunner upgrade',gunUpgrade,()=>gunUpgrade++,'Extra damage and faster shooting'],['Shield upgrade',shieldUpgrade,()=>shieldUpgrade++,'Unlocks 5s shield (auto-blocks enemy fire, 5s recharge) +1 building crash/level']].forEach(([name,lv,inc,desc])=>{const cost=(lv+1)*1000,b=document.createElement('button');b.textContent=name+' · Level '+lv+' · '+money(cost);const sm=document.createElement('small');sm.textContent=desc;b.append(sm);b.disabled=s.cash<cost;b.onclick=()=>{if(spend(cost)){inc();s.msg=name+' purchased!';refresh();c.focus()}};$('upgrades').append(b)});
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
function explosion(s,x,y){s.explosions.push({x,y,life:50,max:50,sparks:Array.from({length:20},()=>({a:rnd(0,TAU),v:rnd(.7,3.6)}))});for(let k2=0;k2<6;k2++)s.smoke.push({x:x+rnd(-14,14),y:y+rnd(-14,14),vx:rnd(-.4,.4),vy:rnd(-.8,-.2),life:rnd(50,90),max:90,r:rnd(4,9)});playSound('explosion')}
function lose(s,cost,reason,explode=false){if(explode)explosion(s,s.p.x,s.p.y);s.cash-=cost;s.level=0;s.enemies=[];s.shots=[];s.p.h=2;s.p.damage=0;s.p.v=0;s.immune=s.time+3000;s.msg=reason+' '+(cost?'Lost '+money(cost)+'.':'No repair charge.');if(mode==='car')recover(s,false);refresh()}
function recover(s=states[mode],notify=true){let p=s.p;if(mode==='car'){
 const rgx=Math.round(p.x/S)*S,rgy=Math.round(p.y/S)*S;let done9=false;for(let [cx9,cy9] of [[rgx,rgy],[rgx+S,rgy],[rgx-S,rgy],[rgx,rgy+S],[rgx,rgy-S]]){cx9=clamp(cx9,24,W-24);cy9=clamp(cy9,24,H-24);const dlx9=(cx9-lake.x)/lake.rx,dly9=(cy9-lake.y)/lake.ry;if(dlx9*dlx9+dly9*dly9<1.2||isSolid(cx9,cy9,26))continue;p.x=cx9;p.y=cy9;done9=true;break}if(!done9){p.x=clamp(rgx,24,W-24);p.y=clamp(rgy,24,H-24)}
 }else{p.x=mod(p.x,W);p.y=mod(p.y,H);if(mode==='ship'&&land(p.x,p.y,40)){p.x=720;p.y=740}}
 p.v=0;s.stuck=0;s.wallTouch=false;s.crashUntil=s.time+150;if(notify)s.msg='Vehicle recovered. Keep driving!';c.focus()
}
function unlockEngine(){try{if(engCtx){if(engCtx.state==='suspended')engCtx.resume();return}const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;engCtx=new AC();engFilter=engCtx.createBiquadFilter();engFilter.type='lowpass';engFilter.frequency.value=400;engGain=engCtx.createGain();engGain.gain.value=0;engCore=engCtx.createOscillator();engCore.type=mode==='jet'?'sawtooth':'triangle';engCore.frequency.value=60;engCore.connect(engFilter);engFilter.connect(engGain);engGain.connect(engCtx.destination);engCore.start()}catch(e){}}
function dropBomb(){const s=states[mode];if(mode!=='jet'){s.msg='Bombs only from the air — switch to jet mode (J) to drop a bomb.';return}const now=s.time;if(s.bombReady&&now<s.bombReady){s.msg='Bomb recharging: '+Math.ceil((s.bombReady-now)/1000)+'s';return}s.bombReady=now+5000;const p=s.p;s.bombs.push({x:p.x,y:p.y,tx:p.x,ty:p.y,t:0,dur:42});s.msg='Bomb away!'}
function callTow(s){
 const p=s.p;s.cash-=500;
 if(mode==='jet'){p.x=airport.x;p.y=airport.y;p.a=0;p.v=cars[selected].speed*1.65*.7;s.everThrottled=false;s.stallT=0;hubAirport=true;s.msg='Emergency tow brought you back to the airport (-$500). Tank full!'}
 else if(mode==='ship'){let best2=dock,bd2=1e18;for(let stn of [...boatStations,dock]){const dd=Math.hypot(p.x-stn.x,p.y-stn.y);if(dd<bd2){bd2=dd;best2=stn}}p.x=best2.x;p.y=best2.y;p.a=0;p.v=0;s.msg='Tow boat brought you to the '+(best2===dock?'dock':'boat gas station')+' (-$500). Tank full!'}
 else{let best=stations[0],bd=1e18;for(let stn of stations){const dd=Math.hypot(p.x-stn.x,p.y-stn.y);if(dd<bd){bd=dd;best=stn}}p.x=best.x;p.y=best.y;p.a=0;p.v=0;s.msg='Tow truck took you to the gas station (-$500). Tank full!'}
 s.fuel=90000;s.lowWarned=false;s.towT=0;s.immune=s.time+2000;s.crashUntil=s.time+300;
 refresh();
}
function respawnMiddle(s,reason){
 const p=s.p;s.level=0;s.enemies=[];s.shots=[];s.bombs=[];s.mission=null;
 p.h=2;p.damage=0;p.x=airport.x;p.y=airport.y;p.a=0;
 if(mode==='jet'){p.v=cars[selected].speed*1.65*.7;s.everThrottled=false;s.stallT=0}else p.v=0;
 s.immune=s.time+3000;s.crashUntil=s.time+300;hubAirport=true;s.msg=reason;refresh();
}
function shield(){let s=states[mode];if(shieldUpgrade<1){s.msg='Shield locked — buy the $1,000 Shield upgrade to unlock it.';return}if(s.time>=s.shieldReady){s.shieldUntil=s.time+5000;s.shieldReady=s.time+10000;s.msg='Shield active for five seconds.'}else s.msg='Shield recharging.'}
function fire(s){const a=cars[selected],p=s.p;if(s.time<s.fireAt)return;s.fireAt=s.time+1000/(a.rate+gunUpgrade*1.2);
 const fx=Math.cos(p.a),fy=Math.sin(p.a),rx=-fy,ry=fx;
 for(let i=0;i<a.guns;i++){const off=(i-(a.guns-1)/2)*9,x=p.x+fx*20+rx*off,y=p.y+fy*20+ry*off;s.shots.push({x,y,vx:fx*13,vy:fy*13,bad:false,damage:a.damage+gunUpgrade,life:130})}for(let mi=0;mi<3;mi++)s.sparks.push({x:p.x+Math.cos(p.a)*22,y:p.y+Math.sin(p.a)*22,vx:Math.cos(p.a)*1.5+rnd(-.5,.5),vy:Math.sin(p.a)*1.5+rnd(-.5,.5),life:8});playSound('fire')
}
function moveTraffic(s,dt){for(let gi2=s.groundTargets.length-1;gi2>=0;gi2--){const o=s.groundTargets[gi2];if(o.axis)o.y=mod(o.y+o.dir*o.v*dt,H);else o.x=mod(o.x+o.dir*o.v*dt,W);if(!o.tank){const edx=(o.x-lake.x)/lake.rx,edy=(o.y-lake.y)/lake.ry;if(edx*edx+edy*edy<.55){explosion(s,o.x,o.y);s.msg='Police car sank in the lake!';s.groundTargets.splice(gi2,1);const axis2=Math.random()<.5?1:0,lane2=1+Math.floor(rnd(1,axis2?11:9)),dir2=Math.random()<.5?-1:1,len2=axis2?H:W;let pos2=rnd(0,len2),gx2,gy2,tr2=0;do{gx2=axis2?lane2*S-dir2*23:pos2;gy2=axis2?pos2:lane2*S+dir2*23;if(Math.hypot(gx2-s.p.x,gy2-s.p.y)>=520)break;pos2=rnd(0,len2);tr2++}while(tr2<8);gx2=axis2?lane2*S-dir2*23:pos2;gy2=axis2?pos2:lane2*S+dir2*23;s.groundTargets.push({x:gx2,y:gy2,axis:axis2,lane:lane2,dir:dir2,a:axis2?dir2*Math.PI/2:dir2>0?0:Math.PI,v:rnd(1.5,2.3),tank:false,h:2,color:'#e6ecf2'})}}}
 let p=s.p;
 for(let o of s.traffic){
 if(mode==='car'){let dx=Math.cos(o.a)*o.v*dt,dy=Math.sin(o.a)*o.v*dt,x=mod(o.x+dx,W),y=mod(o.y+dy,H);
 // Traffic yields to the player, but never triggers a chase on its own.
 let yieldP=dist({x,y},p)<39&&dist({x,y},p)<dist(o,p);
 let blocked=!yieldP&&s.traffic.some(q=>q!==o&&dist({x,y},q)<43&&dist({x,y},q)<dist(o,q));
 o.brake=yieldP||blocked;
 const creep=o.brake?.32:1;
 if(!(yieldP&&dist(o,p)<=24)){o.x=mod(o.x+dx*creep,W);o.y=mod(o.y+dy*creep,H)}
  o.stuckT=(o.stuckT||0)+(o.brake?dt:0);if(!o.brake)o.stuckT=0;
  if(o.stuckT>170){o.stuckT=0;const len2=o.axis?H:W;for(let tr3=0;tr3<6;tr3++){const off3=len2*(tr3+1)/7;if(o.axis)o.y=mod(o.y+off3,H);else o.x=mod(o.x+off3,W);if(dist(o,p)>650||tr3===5)break}o.brake=false}
 }else{let x=mod(o.x+Math.cos(o.a)*o.v*dt,W),y=mod(o.y+Math.sin(o.a)*o.v*dt,H);if(mode==='ship'&&land(x,y,35)){o.a+=Math.PI*.7;continue}if(dist({x,y},p)>38||dist({x,y},p)>=dist(o,p)){o.x=x;o.y=y}}
 }
}
function update(s,dt){
 let p=s.p,a=cars[selected],now=s.time,max=a.speed*(mode==='jet'?1.65:mode==='ship'?1.2:1),steer=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0),protectedNow=now<s.shieldUntil;
 const speedFac=Math.abs(p.v)/max,turnFac=.45+.55*Math.min(1,Math.abs(p.v)/1.6);
 p._steer=(p._steer||0)+(steer-(p._steer||0))*Math.min(1,dt*.35);
 p.a+=p._steer*.085*dt*turnFac*(p.v<-.1?-1:1)*(1-.17*speedFac);
 const driftTarget=(mode==='car'&&Math.abs(p.v)>2)?clamp(steer*.20*speedFac,-.20,.20):0;
 p.drift=(p.drift||0)+(driftTarget-(p.drift||0))*Math.min(1,dt*.18);
 if(now<s.crashUntil)p.v=0;else if((mode==='jet'?keys.w:keys.ArrowUp)&&s.fuel>0)p.v=Math.min(max,p.v+.30*dt*(p.v>0?1-.72*speedFac:1));else if(keys.ArrowDown&&mode!=='jet'&&s.fuel>0)p.v=Math.max(-max*.55,p.v-(p.v>0?.50:.20)*dt);else p.v*=Math.pow(.97,dt);
 if(Math.abs(p.v)<.03)p.v=0;
 let nx=p.x+Math.cos(p.a)*p.v*dt,ny=p.y+Math.sin(p.a)*p.v*dt,driving=Math.abs(p.v)>.05;
 if(mode==='car'){if(nx<19)nx+=(W-38);else if(nx>W-19)nx-=(W-38);if(ny<19)ny+=(H-38);else if(ny>H-19)ny-=(H-38)}
  if((mode==='car')&&isSolid(nx,ny,19)){
 const slideX=!isSolid(nx,p.y,19),slideY=!isSolid(p.x,ny,19);
 if(driving&&!s.wallTouch){s.wallTouch=true;s.wallPoint={x:p.x,y:p.y};
 if(!protectedNow){p.damage++;for(let k=0;k<14;k++){let sa=rnd(0,TAU),sv=rnd(.8,3.4);s.sparks.push({x:p.x,y:p.y,vx:Math.cos(sa)*sv,vy:Math.sin(sa)*sv,life:rnd(14,30)})}s.msg='Building crash '+p.damage+'/'+(5+shieldUpgrade)+'.';if(p.damage>=5+shieldUpgrade){lose(s,1000,'Your car exploded!',true);return}}}
 if(slideX||slideY){if(slideX)p.x=nx;if(slideY)p.y=ny;p.v*=Math.pow(.92,dt);s.stuck=0}else if(driving){p.v=0;s.stuck+=dt}
 if(s.stuck>32){p.x=clamp(Math.round(p.x/S)*S,24,W-24);p.y=clamp(Math.round(p.y/S)*S,24,H-24);s.lastSafe={x:p.x,y:p.y};s.stuck=0;recover(s);} 
 }else{
 let hit=driving&&s.traffic.some(o=>dist(o,{x:nx,y:ny})<33&&dist(o,{x:nx,y:ny})<dist(o,p)-.001);
 if(hit){p.v=0;s.crashUntil=now+260;if(!s.level&&now>s.immune)spawn(s,1)}else{p.x=(mode==='car')?nx:mod(nx,W);p.y=(mode==='car')?ny:mod(ny,H);if(driving){s.stuck=0;if(s.wallPoint&&dist(s.wallPoint,p)>12){s.wallTouch=false;s.wallPoint=null}}if((mode==='car')&&!isSolid(p.x,p.y,26))s.lastSafe={x:p.x,y:p.y}}
 }
 if((mode==='car')&&(keys.ArrowUp||keys.ArrowDown)){
 if(!s.stallPos||dist(s.stallPos,p)>7){s.stallPos={x:p.x,y:p.y};s.stall=0}
 else{s.stall=(s.stall||0)+dt;if(s.stall>42){p.x=clamp(Math.round(p.x/S)*S,24,W-24);p.y=clamp(Math.round(p.y/S)*S,24,H-24);p.v=0;s.stuck=0;s.stall=0;s.stallPos={x:p.x,y:p.y};s.wallTouch=false;s.wallPoint=null;s.crashUntil=0;recover(s,false);s.msg='Moved you clear — no getting stuck!';return}}
 }else{s.stall=0;s.stallPos={x:p.x,y:p.y}}
 if(mode==='car'&&(keys.ArrowUp||keys.ArrowDown)){
   if(!s.anchorPos||dist(s.anchorPos,p)>25){s.anchorPos={x:p.x,y:p.y};s.anchorT=now}
   else if(now-(s.anchorT||0)>1200){
    const gx=Math.round(p.x/S)*S,gy=Math.round(p.y/S)*S,cands=[[gx,gy],[gx+S,gy],[gx-S,gy],[gx,gy+S],[gx,gy-S]];
    let placed=false;
    for(let [cx2,cy2] of cands){cx2=clamp(cx2,24,W-24);cy2=clamp(cy2,24,H-24);const dlx2=(cx2-lake.x)/lake.rx,dly2=(cy2-lake.y)/lake.ry;if(dlx2*dlx2+dly2*dly2<1.2||isSolid(cx2,cy2,26))continue;p.x=cx2;p.y=cy2;placed=true;break}
    if(!placed){p.x=clamp(gx,24,W-24);p.y=clamp(gy,24,H-24)}
    p.v=0;s.stuck=0;s.stall=0;s.anchorPos={x:p.x,y:p.y};s.anchorT=now;s.wallTouch=false;s.wallPoint=null;s.crashUntil=0;recover(s,false);s.msg='Moved you clear — no getting stuck!';return;
   }
  }else{s.anchorPos={x:p.x,y:p.y};s.anchorT=now}
  if(mode==='jet'){
   if(keys.w)s.everThrottled=true;
   if(s.everThrottled&&!keys.w&&p.v<max*.35&&s.time>s.immune){
    s.stallT=(s.stallT||0)+dt;s.msg='STALL! Hold W to keep flying!';
    if(s.stallT>80){explosion(s,p.x,p.y);respawnMiddle(s,'Your plane crashed! Back at the middle.');return}
   }else s.stallT=0;
  }
  const hardTurn=Math.abs(steer)>0&&Math.abs(p.v)>2.2&&speedFac>.35;
 const braking=keys.ArrowDown&&p.v>1.2;
 if(mode==='car'&&(hardTurn||braking)&&driving){const bx=p.x-Math.cos(p.a)*16,by=p.y-Math.sin(p.a)*16;for(let side of[-9,9]){const px=bx+Math.cos(p.a+Math.PI/2)*side,py=by+Math.sin(p.a+Math.PI/2)*side;const last=s.skids[s.skids.length-1];if(!last||dist(last,{x:px,y:py})>6)s.skids.push({x:px,y:py,life:420})}if(s.skids.length>520)s.skids.splice(0,s.skids.length-520)}
 if(mode==='car'&&((keys.ArrowUp&&p.v>0&&p.v<1.2)||hardTurn||(p.damage>=3&&Math.abs(p.v)>.5))&&Math.random()<.55)s.smoke.push({x:p.x-Math.cos(p.a)*20,y:p.y-Math.sin(p.a)*20,vx:-Math.cos(p.a)*.5+rnd(-.2,.2),vy:-Math.sin(p.a)*.5+rnd(-.2,.2),life:38,max:38,r:rnd(3,6)});
 if(mode==='jet'&&Math.abs(p.v)>3&&Math.random()<.8)s.smoke.push({x:p.x-Math.cos(p.a)*24,y:p.y-Math.sin(p.a)*24,vx:0,vy:0,life:30,max:30,r:rnd(2,4),contrail:true});
 if(mode==='ship'&&Math.abs(p.v)>.4){s.wake.push({x:p.x-Math.cos(p.a)*24,y:p.y-Math.sin(p.a)*24,a:p.a,life:110});if(s.wake.length>260)s.wake.shift()}
 for(let q of s.smoke){q.x+=q.vx*dt;q.y+=q.vy*dt;q.r+=dt*.12;q.life-=dt}s.smoke=s.smoke.filter(q=>q.life>0);
 for(let q of s.skids)q.life-=dt;s.skids=s.skids.filter(q=>q.life>0);
 for(let q of s.wake)q.life-=dt;s.wake=s.wake.filter(q=>q.life>0);
 for(let q of s.sparks){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=.02*dt;q.life-=dt}s.sparks=s.sparks.filter(q=>q.life>0);
 const atIsland=land(p.x,p.y,15),enterIsland=atIsland&&!hubIsland;hubIsland=atIsland;
 if(enterIsland&&mode==='ship'){setMode('car');let cp=states.car.p;cp.x=clamp(Math.round(p.x/S)*S,24,W-24);cp.y=clamp(Math.round(p.y/S)*S,24,H-24);cp.a=Math.round(p.a/(Math.PI/2))*(Math.PI/2);cp.v=1;states.car.crashUntil=states.car.time+400;states.car.immune=states.car.time+1200;states.car.msg='Arrived at the island. Back in your car!';return}
 if(mode==='jet'&&onAirport(p.x,p.y)&&(keys.ArrowDown||keys.s)){landingSwitch=true;setMode('car');landingSwitch=false;let cp=states.car.p;cp.x=airport.x;cp.y=airport.y;cp.a=Math.cos(p.a)>=0?0:Math.PI;cp.v=clamp(p.v*.35,-cars[selected].speed,cars[selected].speed);states.car.crashUntil=states.car.time+400;states.car.immune=states.car.time+1200;states.car.msg='You landed at the airport. Back in your car!';states.car.fuel=90000;states.car.lowWarned=false;states.jet.fuel=90000;states.jet.lowWarned=false;return}
  const atAirport=onAirport(p.x,p.y),atDock=onDock(p.x,p.y),enterAirport=atAirport&&!hubAirport,enterDock=atDock&&!hubDock;hubAirport=atAirport;hubDock=atDock;
 if(enterAirport&&mode==='jet'&&(keys.ArrowDown||keys.s||Math.abs(p.v)<max*.35)){landingSwitch=true;setMode('car');landingSwitch=false;let cp=states.car.p;cp.x=airport.x;cp.y=airport.y;cp.a=Math.cos(p.a)>=0?0:Math.PI;cp.v=clamp(p.v*.35,-cars[selected].speed,cars[selected].speed);states.car.crashUntil=states.car.time+400;states.car.immune=states.car.time+1200;states.car.msg='You landed at the airport. Back in your car!';states.car.fuel=90000;states.car.lowWarned=false;states.jet.fuel=90000;states.jet.lowWarned=false;return}
 if(enterAirport&&mode==='ship'){setMode('jet');let jp=states.jet.p;jp.x=airport.x-160;jp.y=airport.y;jp.a=0;jp.v=2.2;states.jet.crashUntil=states.jet.time+400;states.jet.immune=states.jet.time+1200;states.jet.msg='Launched from the carrier — you are in the jets!';return}
 if(mode==='car'&&dist(p,plane)<90&&(keys.d||keys.ArrowRight)){flyToCity(1-cityIdx);return}
  if(mode==='car'&&dist(p,plane2)<70){setMode('jet');let jp=states.jet.p;const east=Math.cos(p.a)>=0;jp.x=east?airport.x-160:airport.x+160;jp.y=airport.y;jp.a=east?0:Math.PI;jp.v=2.2;states.jet.crashUntil=states.jet.time+400;states.jet.immune=states.jet.time+1200;states.jet.msg='Boarded the plane — takeoff from the runway!';return}
 if(enterDock&&mode==='jet'){setMode('ship');let bp=states.ship.p;bp.x=dock.x;bp.y=dock.y-40;bp.a=0;bp.v=1.5;states.ship.crashUntil=states.ship.time+400;states.ship.immune=states.ship.time+1200;states.ship.msg='Jet landed at the dock — you boarded the boat!';return}
 if(enterDock&&(mode==='car')){setMode('ship');let bp=states.ship.p;bp.x=dock.x;bp.y=dock.y-40;bp.a=0;bp.v=1.5;states.ship.crashUntil=states.ship.time+400;states.ship.immune=states.ship.time+1200;states.ship.msg='You boarded the boat at the dock!';return}
 {
   const fuelZones=mode==='ship'?[...boatStations,dock]:mode==='jet'?[]:stations;
   const fuelName=mode==='ship'?'the dock':mode==='jet'?'the airport':'a gas station';
   if(s.fuel>0){if(keys.ArrowUp&&Math.abs(p.v)>max*.12)s.fuel-=dt*16.67;if(s.fuel<=0){s.fuel=0;s.towT=30000;s.msg='Out of fuel! Head to '+fuelName+' — or press T for a $500 tow!'}else if(s.fuel<=30000&&!s.lowWarned){s.lowWarned=true;s.msg='Low fuel! Head to '+fuelName+'!'}}
   else{let atStn=false;for(let stn of fuelZones)if(Math.hypot(p.x-stn.x,p.y-stn.y)<(mode==='ship'?95:80))atStn=true;if(atStn){s.towT=30000;s.fuel=Math.min(90000,s.fuel+30*dt*16.67);if(s.fuel>=90000){s.lowWarned=false;s.towT=0;s.refueling=false;s.msg='Refueled at '+fuelName+'!'}else{if(!s.refueling){s.refueling=true;s.msg='Refueling...'}s.msg='Refueling...'}}else{s.refueling=false}}
   if(s.fuel<90000&&s.fuel>0){let atStn2=false;for(let stn of fuelZones)if(Math.hypot(p.x-stn.x,p.y-stn.y)<(mode==='ship'?95:80))atStn2=true;if(atStn2){s.fuel=Math.min(90000,s.fuel+30*dt*16.67);if(s.fuel>=90000){s.lowWarned=false;s.refueling=false;s.msg='Refueled at '+fuelName+'!'}else{if(!s.refueling){s.refueling=true;s.msg='Refueling...'}s.msg='Refueling...'}}else s.refueling=false}
   }
  if(mode==='car'){
   const dlx=(p.x-lake.x)/lake.rx,dly=(p.y-lake.y)/lake.ry,dl2=dlx*dlx+dly*dly;
   if(dl2<1.44){p.v*=.94;for(let k8=0;k8<2;k8++)s.sparks.push({x:p.x+rnd(-16,16),y:p.y+rnd(-16,16),vx:rnd(-.5,.5),vy:rnd(-.8,-.2),life:rnd(10,22)})}
   if(dl2<.55){for(let k8=0;k8<18;k8++)s.sparks.push({x:p.x+rnd(-20,20),y:p.y+rnd(-12,12),vx:rnd(-1.2,1.2),vy:rnd(-1.6,.2),life:rnd(14,30)});explosion(s,p.x,p.y);respawnMiddle(s,'Your car drove into the lake and sank! Back at the middle.');return}
   // Tiny park ponds are shallow: drive straight over, no splash, no sinking.
   for(let i3=s.enemies.length-1;i3>=0;i3--){const e3=s.enemies[i3];if(e3.type!==0)continue;const edx=(e3.x-lake.x)/lake.rx,edy=(e3.y-lake.y)/lake.ry;if(edx*edx+edy*edy<.55){for(let k8=0;k8<14;k8++)s.sparks.push({x:e3.x+rnd(-18,18),y:e3.y+rnd(-10,10),vx:rnd(-1.2,1.2),vy:rnd(-1.6,.2),life:rnd(14,30)});explosion(s,e3.x,e3.y);s.enemies.splice(i3,1);s.msg='Police car sank in the lake!'}}
  }
  if(keys[' ']||mouseFire)fire(s);
 moveTraffic(s,dt);
 for(let e of s.enemies){
 let d=dist(p,e);
 if(e.type===0&&d<30&&!protectedNow&&now>s.immune){lose(s,25,'Police caught you!');return}
 if(e.type!==2){
 if(now>e.think||!e.goal){
 const lead=clamp(d/4,10,40),pred={x:p.x+Math.cos(p.a)*p.v*lead,y:p.y+Math.sin(p.a)*p.v*lead};
 let target=pred;
 if((mode==='car')&&!clearLine(e,pred,17)){
 const cand=route(e,pred).slice(1,-1).filter(q=>dist(e,q)>14),ahead=cand.filter(q=>Math.cos(e.a)*(q.x-e.x)+Math.sin(e.a)*(q.y-e.y)>0);
 target=(ahead.length?ahead:cand).sort((a2,b2)=>(dist(e,a2)+dist(a2,pred))-(dist(e,b2)+dist(b2,pred)))[0]||pred;
 }
 e.goal={x:target.x,y:target.y};e.think=now+180+Math.random()*250;
 }
 let ang=angle(e,e.goal),delta=Math.atan2(Math.sin(ang-e.a),Math.cos(ang-e.a)),turnLimit=(e.type===0&&d<90)?.045:.10;
 e.a+=clamp(delta,-turnLimit*dt,turnLimit*dt);
 let base=(e.type===1?1.25:2.9)+s.level*.10,v=base*(mode==='jet'?1.5:mode==='ship'?.85:1);e._sp=v;
 if(d>(e.type===1?105:protectedNow?42:0)){let x=e.x+Math.cos(e.a)*v*dt,y=e.y+Math.sin(e.a)*v*dt;
 if(mode==='car'){if(!isSolid(x,e.y,16))e.x=x;if(!isSolid(e.x,y,16))e.y=y}else if(mode!=='ship'||!land(x,y,27)){e.x=mod(x,W);e.y=mod(y,H)}
 if(!e.stuckPos||dist(e.stuckPos,e)>8){e.stuckPos={x:e.x,y:e.y};e.stuckT=0}else{e.stuckT=(e.stuckT||0)+dt;if(e.stuckT>45){e.stuckT=0;e.stuckPos={x:e.x,y:e.y};e.goal={x:clamp(Math.round((e.x+Math.cos(e.a)*S)/S)*S,24,W-24),y:clamp(Math.round((e.y+Math.sin(e.a)*S)/S)*S,24,H-24)};e.think=now+400}}
 }else e.a=angle(e,p);
 if(e.type>0&&now>=e.next){const bs=3.3+s.level*.08,tf=clamp(d/bs,6,60)*.85;let a=angle(e,{x:p.x+Math.cos(p.a)*p.v*tf,y:p.y+Math.sin(p.a)*p.v*tf});s.shots.push({x:e.x,y:e.y,vx:Math.cos(a)*(3.3+s.level*.08),vy:Math.sin(a)*(3.3+s.level*.08),bad:true,damage:1,life:240});e.next=now+(e.type===2?5000:10000);if(d<500)playSound('fire')}
 }
 for(let i=s.shots.length-1;i>=0;i--){let q=s.shots[i];q.x+=q.vx*dt;q.y+=q.vy*dt;q.life-=dt;
 if(q.life<0||q.x<0||q.y<0||q.x>W||q.y>H||((mode==='car')&&isSolid(q.x,q.y,2))){s.shots.splice(i,1);continue}
 if(q.bad&&dist(q,p)<20){s.shots.splice(i,1);if(!protectedNow&&now>=s.immune){if(shieldUpgrade>0&&now>=s.shieldReady){s.shieldUntil=now+5000;s.shieldReady=now+10000;s.msg='Shield absorbed enemy fire!'}else{p.h--;if(p.h<=0){lose(s,1000,'Your vehicle was destroyed by enemy fire!',true);return}}}}
 else if(!q.bad){let e=s.enemies.find(e=>dist(e,q)<(e.type===2?28:26));if(e){e.h-=q.damage;e._flash=clock;s.shots.splice(i,1);if(e.h<=0){explosion(s,e.x,e.y);s.enemies=s.enemies.filter(z=>z!==e)}}else{let o=s.traffic.find(o=>dist(o,q)<(mode==='car'?34:30))||(mode==='jet'?(s.groundTargets||[]).find(o=>dist(o,q)<24):null);if(o){o.h=(o.h??(mode==='ship'?3:2))-q.damage;o._flash=clock; s.shots.splice(i,1);for(let k=0;k<6;k++){let sa=rnd(0,TAU),sv=rnd(.6,2.4);s.sparks.push({x:o.x,y:o.y,vx:Math.cos(sa)*sv,vy:Math.sin(sa)*sv,life:rnd(10,22)})}if(o.h<=0){explosion(s,o.x,o.y);if(o.axis===1)o.y=mod(o.y+H/2,H);else if(o.axis===0)o.x=mod(o.x+W/2,W);else{o.x=mod(o.x+W/2+rnd(-200,200),W);o.y=mod(o.y+H/2+rnd(-200,200),H)}o.h=undefined;s._trafficWanted=true;s.msg='Traffic vehicle destroyed!';}}}}}
 }
 if(s._trafficWanted){s._trafficWanted=false;if(!s.level&&now>s.immune)spawn(s,1)}
 if(s.level&&!s.enemies.some(e=>!e.borrowed)){let l=s.level;if(l===3)s.cash+=1000;if(l<10){spawn(s,l+1);if(l===3)s.msg='Level 3 complete! +$1,000. Level 4 begins.'}else{s.cash+=5000;s.level=0;s.shots=[];p.h=2;s.immune=now+3000;s.msg='All 10 levels completed! +$5,000.';refresh()}}
 if(s.mission&&dist(p,s.mission)<32){let reward=curJobs()[s.mission.i][1];s.cash+=reward;s.msg='Mission complete! +'+money(reward)+(s.cash<0?' — paying off tow debt':'');s.mission=null;refresh()}
 for(let i=s.bombs.length-1;i>=0;i--){const b=s.bombs[i];b.t+=dt;{const bf=b.t/b.dur;s.smoke.push({x:b.x+(b.tx-b.x)*bf,y:b.y+(b.ty-b.y)*bf,vx:rnd(-.15,.15),vy:rnd(-.15,.15),life:26,max:26,r:2+bf*4})}if(b.t>=b.dur){s.bombs.splice(i,1);explosion(s,b.tx,b.ty);explosion(s,b.tx+rnd(-18,18),b.ty+rnd(-18,18));s.rings.push({x:b.tx,y:b.ty,r:8,life:26,max:26});s.scorch.push({x:b.tx,y:b.ty,r:75,life:900,max:900});for(let bk=0;bk<3;bk++)s.booms.push({x:b.tx+rnd(-45,45),y:b.ty+rnd(-45,45),t:6+bk*7+rnd(0,4)});let killed=false;for(let e of [...s.enemies]){if(Math.hypot(e.x-b.tx,e.y-b.ty)<130){e.h-=10;if(e.h<=0){explosion(s,e.x,e.y);s.enemies=s.enemies.filter(z=>z!==e);killed=true}}}for(let gi=s.groundTargets.length-1;gi>=0;gi--){const gt=s.groundTargets[gi];if(Math.hypot(gt.x-b.tx,gt.y-b.ty)<130){gt.h-=6;gt._flash=clock;explosion(s,gt.x,gt.y);if(gt.h<=0){s.groundTargets.splice(gi,1);killed=true;const axis2=Math.random()<.5?1:0,lane2=1+Math.floor(rnd(1,axis2?11:9)),dir2=Math.random()<.5?-1:1,len2=axis2?H:W;let pos2=rnd(0,len2),gx2,gy2,tr2=0;do{gx2=axis2?lane2*S-dir2*23:pos2;gy2=axis2?pos2:lane2*S+dir2*23;if(Math.hypot(gx2-s.p.x,gy2-s.p.y)>=520)break;pos2=rnd(0,len2);tr2++}while(tr2<8);gx2=axis2?lane2*S-dir2*23:pos2;gy2=axis2?pos2:lane2*S+dir2*23;s.groundTargets.push({x:gx2,y:gy2,axis:axis2,lane:lane2,dir:dir2,a:axis2?dir2*Math.PI/2:dir2>0?0:Math.PI,v:rnd(1.5,2.3),tank:gt.tank,h:gt.tank?4:2,color:gt.color})}}}
 let bHit=false,bDown=false;
     for(let bl of blocks){
      if(bl.destroyed||bl.type===7||inLakeBlock(bl))continue;
      const dxb=Math.max(bl.x-b.tx,0,b.tx-(bl.x+bl.w)),dyb=Math.max(bl.y-b.ty,0,b.ty-(bl.y+bl.h));
      if(Math.hypot(dxb,dyb)<95){
       bl.hp=(bl.hp??(bl.type<=2?2:bl.type<=4?4:6))-3;bHit=true;
       const bcx=bl.x+bl.w/2,bcy=bl.y+bl.h/2;
       if(bl.hp<=0){bl.destroyed=true;bl.downAt=clock;bDown=true;explosion(s,bcx,bcy);explosion(s,bcx+rnd(-30,30),bcy+rnd(-30,30));s.rings.push({x:bcx,y:bcy,r:10,life:30,max:30});for(let k2=0;k2<10;k2++)s.smoke.push({x:bcx+rnd(-40,40),y:bcy+rnd(-40,40),vx:rnd(-.3,.3),vy:rnd(-.3,.3),life:60,max:60,r:rnd(5,10)})}
       else{explosion(s,clamp(b.tx,bl.x,bl.x+bl.w),clamp(b.ty,bl.y,bl.y+bl.h));for(let k2=0;k2<8;k2++){let sa=rnd(0,TAU),sv=rnd(.8,3);s.sparks.push({x:clamp(b.tx,bl.x,bl.x+bl.w),y:clamp(b.ty,bl.y,bl.y+bl.h),vx:Math.cos(sa)*sv,vy:Math.sin(sa)*sv,life:rnd(12,26)})}}
      }
     }
     s.msg=bDown?'Building destroyed!'+(killed?' Police hit!':''):bHit?'Building damaged!'+(killed?' Police hit!':''):killed?'Bomb hit! Ground targets destroyed.':'Bomb exploded — no ground targets in range.'}}
 for(let r of s.rings){r.r+=dt*4.2;r.life-=dt}s.rings=s.rings.filter(r=>r.life>0);
 s.explosions.forEach(e=>e.life-=dt);s.explosions=s.explosions.filter(e=>e.life>0);
  for(let i2=s.booms.length-1;i2>=0;i2--){const bm=s.booms[i2];bm.t-=dt;if(bm.t<=0){s.booms.splice(i2,1);explosion(s,bm.x,bm.y);s.rings.push({x:bm.x,y:bm.y,r:6,life:20,max:20})}}
  for(let sc of s.scorch)sc.life-=dt;s.scorch=s.scorch.filter(sc2=>sc2.life>0);
  for(let b of blocks){if(b.destroyed&&clock-(b.downAt||0)>6000){const bcx2=b.x+b.w/2,bcy2=b.y+b.h/2;if(Math.hypot(s.p.x-bcx2,s.p.y-bcy2)>(cockpit?2200:750)){b.destroyed=false;b.hp=undefined;b.downAt=undefined}}}
}
function rect(x,y,w,h,r,color){g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function circle(x,y,r,color){g.fillStyle=color;g.beginPath();g.arc(x,y,Math.max(0,r),0,TAU);g.fill()}
function poly(pts,color){g.fillStyle=color;g.beginPath();pts.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.closePath();g.fill()}
function drawBlock(b){
 let {x,y,w,h,type}=b;
 if(b.destroyed){g.fillStyle='#6b6259';g.fillRect(x,y,w,h);g.fillStyle='#575048';for(let k=0;k<9;k++){const rx=x+10+hash(x+k*13,y-k*7)*(w-20),ry=y+10+hash(y+k*11,x+k*3)*(h-20);g.save();g.translate(rx,ry);g.rotate(hash(k,x)*3);g.fillRect(-7,-3,14,6);g.restore()}g.strokeStyle='#3f3833';g.lineWidth=2;g.beginPath();g.moveTo(x+8,y+h-12);g.lineTo(x+w*.4,y+h*.45);g.lineTo(x+w*.7,y+14);g.stroke();circle(x+w*.65,y+h*.6,7,'#4a443e');return}
  if(type===7){g.fillStyle='#648353';g.fillRect(x,y,w,h);for(let gx=x+8;gx<x+w;gx+=19)for(let gy=y+8;gy<y+h;gy+=19){const gh=hash(gx,gy);if(gh<.4)circle(gx+gh*8,gy+gh*6,gh<.15?3:1.8,gh<.2?'#57754a':'#71915e')}g.fillStyle='#c5b99b';g.fillRect(x+52,y,12,h);g.fillRect(x,y+52,w,12);g.fillStyle='#d8cdb2';for(let py=y+6;py<y+h;py+=18)if(hash(x,py)<.7)g.fillRect(x+55,py,6,9);for(let [px3,py3,prx,pry] of [[x+27,y+27,13,9],[x+74,y+27,8,6],[x+26,y+70,11,7],[x+74,y+70,8,6]]){g.fillStyle='#5f97ad';g.beginPath();g.ellipse(px3,py3,prx,pry,0,0,TAU);g.fill();g.fillStyle='#a8d4e6';g.beginPath();g.ellipse(px3-prx*.3,py3-pry*.35,prx*.45,pry*.35,0,0,TAU);g.fill()}}
 else{let bh=9+type*3,sunA2=clock/240000*TAU+1,shX=bh+Math.cos(sunA2)*5,shY=bh+3+Math.max(0,-Math.sin(sunA2))*5;g.fillStyle='#00000026';g.fillRect(x+shX+5,y+shY+5,w,h);g.fillStyle='#0003';g.fillRect(x+shX,y+shY,w,h);g.fillStyle='#67747b';g.fillRect(x,y,w,h);g.fillStyle=(cityIdx?pal2:pal1)[type];g.fillRect(x+3,y+3,w-6,h-6);
  g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=1.4;g.strokeRect(x+6,y+6,w-12,h-12);
  if(hash(x*7,y*3)>.62){g.fillStyle='#22395e';for(let sx2=x+16;sx2<x+w-14;sx2+=13)for(let sy2=y+16;sy2<y+h-14;sy2+=13)g.fillRect(sx2,sy2,10,8)}g.strokeStyle='rgba(0,0,0,.12)';g.lineWidth=1;for(let px2=x+30;px2<x+w-10;px2+=24){g.beginPath();g.moveTo(px2,y+12);g.lineTo(px2,y+h-12);g.stroke()}for(let py2=y+30;py2<y+h-10;py2+=24){g.beginPath();g.moveTo(x+12,py2);g.lineTo(x+w-12,py2);g.stroke()}
 g.fillStyle='#d3d3ca';g.fillRect(x+12,y+12,w-24,h-24);g.strokeStyle='#777f80';g.strokeRect(x+12,y+12,w-24,h-24);g.fillStyle='#ffffff38';g.fillRect(x+12,y+12,w-24,3);g.fillRect(x+12,y+12,3,h-24);g.fillStyle='#0000001f';g.fillRect(x+w-15,y+12,3,h-24);g.fillRect(x+12,y+h-15,w-24,3);g.fillStyle='#00000014';for(let px=x+36;px<x+w-16;px+=24)g.fillRect(px,y+12,1,h-24);for(let py=y+36;py<y+h-16;py+=24)g.fillRect(x+12,py,w-24,1);
 g.fillStyle='#0003';g.fillRect(x+27,y+29,30,20);g.fillStyle='#89969b';g.fillRect(x+23,y+24,30,20);g.strokeStyle='#5d686e';for(let k=0;k<4;k++){g.beginPath();g.moveTo(x+26,y+28+k*4);g.lineTo(x+50,y+28+k*4);g.stroke()}g.fillStyle='#a0a7a5';g.fillRect(x+69,y+65,24,30);
 const rh=hash(x,y);if(rh<.72){const hx=x+22+rh*46,hy=y+24+hash(y,x)*30;rect(hx,hy,22,14,2,'#8b959b');circle(hx+11,hy+7,5,'#39434a');g.strokeStyle='#c3ccd1';g.lineWidth=1;for(let bl=0;bl<3;bl++){let ba=bl*2.1+clock/900;g.beginPath();g.moveTo(hx+11,hy+7);g.lineTo(hx+11+Math.cos(ba)*4,hy+7+Math.sin(ba)*4);g.stroke()}}if(rh>.45){rect(x+w-42,y+26,20,12,2,'#a7b0b5');circle(x+w-32,y+32,3,'#4b565e')}if(hash(y+9,x+9)<.5){g.fillStyle='#7fb2c933';g.fillRect(x+62,y+58,34,24);g.strokeStyle='#5d6d74';g.strokeRect(x+62,y+58,34,24)}rect(x+w/2-14,y+h-16,28,10,2,['#a34a3c','#3f6d8e','#b08a3e','#5d7d5a'][type%4]);if(hash(x*3,y*5)>.78){circle(x+w-24,y+28,9,'#0003');circle(x+w-26,y+26,9,'#8a6a55');circle(x+w-26,y+26,5,'#6e5643')}g.fillStyle='#4b6575';for(let k=0;k<5;k++){g.fillRect(x+9+k*20,y+3,12,6);g.fillRect(x+9+k*20,y+h-10,12,7)}g.fillStyle=['#a34a3c','#3f6d8e','#b08a3e','#5d7d5a'][type%4];g.fillRect(x+14,y+h-6,w-28,4)}
 for(let k=0;k<3;k++){let tx=x+12+k*30,ty=y-7;g.fillStyle='#0000002b';g.beginPath();g.ellipse(tx+6,ty+6,10,7,.5,0,TAU);g.fill();circle(tx,ty,8,'#456d45');circle(tx-2,ty-3,5,'#648e52');circle(tx+3,ty+2,3,'#517a4a')}
}
function drawDock(){
 const{x,y}=dock;
 g.fillStyle='#8a6a4b';g.fillRect(x-25,y-100,50,180);
 g.fillStyle='#755a3e';for(let py=y-96;py<y+78;py+=12)g.fillRect(x-25,py,50,2);
 g.fillStyle='#2f6f8f';g.fillRect(x-25,y+76,50,6);
 for(let py=y-88;py<y+74;py+=36){circle(x-27,py,3,'#5d4832');circle(x+27,py,3,'#5d4832')}
 rect(x-20,y-30,12,10,1,'#a97e52');rect(x+8,y-22,12,10,1,'#96703f');circle(x-14,y+18,5,'#7d8a91');circle(x+13,y+26,5,'#93a1a8');
 circle(x-31,y-96,3,'#ffe9b0');circle(x+31,y-96,3,'#ffe9b0');
 g.save();g.translate(x,y-62);g.rotate(Math.PI/2);g.fillStyle='#3d2c1c';g.font='bold 13px Arial';g.textAlign='center';g.fillText('DOCK',0,4);g.restore();g.textAlign='left';
}
function drawBoardingPlane(cp){
 const{x,y}=cp||plane;g.save();g.translate(x,y);
 g.fillStyle='#0003';g.beginPath();g.ellipse(3,5,27,16,.4,0,TAU);g.fill();
 poly([[-4,-4],[4,-3],[-10,-23],[-17,-23],[-13,-5]],'#c3ccd2');
 poly([[-4,4],[4,3],[-10,23],[-17,23],[-13,5]],'#c3ccd2');
 poly([[26,0],[12,-7],[-18,-7],[-24,-4],[-24,4],[-18,7],[12,7]],'#eef2f4');
 poly([[22,0],[13,-5],[11,0],[13,5]],'#223140');
 poly([[-24,0],[-30,-10],[-26,-11],[-19,-3]],'#c4553b');
 poly([[-24,0],[-30,10],[-26,11],[-19,3]],'#c4553b');
 g.fillStyle='#3f6d8e';g.fillRect(-18,-2,38,4);
 g.fillStyle='#2c4453';for(let wx=-14;wx<=15;wx+=6){g.fillRect(wx,-6,3,2);g.fillRect(wx,4,3,2)}
 circle(-2,-13,3.5,'#8b959b');circle(-2,13,3.5,'#8b959b');
 g.restore();
 rect(x-6,y+17,20,9,2,'#d3d8db');rect(x+2,y+20,5,4,1,'#f2a03d');
 for(let c of[[-30,-16],[30,-12],[-30,16],[30,12]])circle(x+c[0],y+c[1],2.4,'#ff8c3b');
}
function drawCarrier(){
 const ax=airport.x,ay=airport.y;
 g.fillStyle='#00000040';g.fillRect(ax-172,ay-34,350,82);
 poly([[ax+180,ay],[ax+150,ay-40],[ax-160,ay-40],[ax-180,ay-18],[ax-180,ay+18],[ax-160,ay+40],[ax+150,ay+40]],'#5a666e');
 rect(ax-165,ay-34,330,68,3,'#77828a');
 g.strokeStyle='#d8d8ce';g.lineWidth=2;g.strokeRect(ax-165,ay-34,330,68);
 g.fillStyle='#e8e8e0';for(let x=ax-150;x<ax+150;x+=30)g.fillRect(x,ay-2,18,4);
 rect(ax+90,ay-58,34,20,2,'#93a1a8');rect(ax+98,ay-52,18,8,1,'#26363f');
 for(let [jx,jy,ja] of [[ax-120,ay-18,0],[ax+40,ay+18,Math.PI]]){g.save();g.translate(jx,jy);g.rotate(ja);poly([[16,0],[4,-4],[-10,-12],[-13,-12],[-9,-3],[-13,0],[-9,3],[-13,12],[-10,12],[4,4]],'#dfe6ea');g.restore()}
 g.fillStyle='#ffffffd9';g.font='bold 15px Arial';g.textAlign='center';g.fillText('CARRIER',ax,ay-48);g.textAlign='left';
}
function drawAirportRunway(){
 const ax=airport.x,ay=airport.y;
 g.fillStyle='#6b7280';g.fillRect(ax-40,ay-airport.hh-44,80,44);
 g.fillStyle='#454b4f';g.fillRect(ax-airport.hw,ay-airport.hh,airport.hw*2,airport.hh*2);
 g.fillStyle='#565e63';g.fillRect(ax-airport.hw,ay-airport.hh,airport.hw*2,5);
 g.strokeStyle='#e8e8e0';g.lineWidth=2;g.strokeRect(ax-airport.hw+2,ay-airport.hh+2,airport.hw*2-4,airport.hh*2-4);
 g.fillStyle='#f2f2ea';for(let tx of[-1,1])for(let k=-2;k<=2;k++)g.fillRect(ax+tx*(airport.hw-24)+k*8-2,ay-16,4,32);
 for(let x=ax-airport.hw+42;x<ax+airport.hw-40;x+=34)g.fillRect(x,ay-2,20,4);
 for(let tx of[-150,-110,110,150])for(let s of[-1,1])g.fillRect(ax+tx-7,ay+s*12-2,14,4);
 const blink=Math.floor(clock/500)%2===0;for(let lx=ax-airport.hw-14;lx>=ax-airport.hw-66;lx-=13)for(let s of[-1,1])circle(lx,ay+s*(airport.hh-4),2.6,blink?'#7dff9a':'#2e7d46');for(let lx=ax+airport.hw+14;lx<=ax+airport.hw+66;lx+=13)for(let s of[-1,1])circle(lx,ay+s*(airport.hh-4),2.6,blink?'#7dff9a':'#2e7d46');
 g.fillStyle='#ffffffd9';g.font='bold 17px Arial';g.textAlign='center';g.fillText('AIRPORT',ax,ay-airport.hh-10);g.textAlign='left';
  const wsa=Math.sin(clock/900)*.7,wax=ax+airport.hw+46,way=ay-airport.hh-24;
  g.strokeStyle='#39424a';g.lineWidth=3;g.beginPath();g.moveTo(wax,way);g.lineTo(wax,way-26);g.stroke();
  g.fillStyle='#ff8c3b';g.beginPath();g.moveTo(wax,way-26);g.lineTo(wax+Math.cos(wsa)*20,way-22+Math.sin(wsa)*6);g.lineTo(wax,way-18);g.closePath();g.fill();
 if(cityIdx===1){const fx3=ax-airport.hw-46,fy3=ay-airport.hh-24,wv=Math.sin(clock/280)*2;g.strokeStyle='#39424a';g.lineWidth=3;g.beginPath();g.moveTo(fx3,fy3);g.lineTo(fx3,fy3-36);g.stroke();g.fillStyle='#2563eb';g.fillRect(fx3,fy3-36+wv,38,8);g.fillStyle='#dc2626';g.fillRect(fx3,fy3-28+wv,38,8);g.fillStyle='#16a34a';g.fillRect(fx3,fy3-20+wv,38,8);g.strokeStyle='#00000055';g.lineWidth=1;g.strokeRect(fx3,fy3-36+wv,38,24)}
}
function drawAirportTerminal(){
 const ax=airport.x,ay=airport.y;
 g.fillStyle='#70787d';g.fillRect(ax-190,ay-118,470,52);
 g.fillStyle='#4a5054';g.fillRect(ax+132,ay-66,24,31);
 rect(ax+70,ay-118,150,52,4,'#9aa7ad');rect(ax+78,ay-110,134,10,2,'#d8e2e6');
 for(let k=0;k<6;k++)rect(ax+82+k*22,ay-88,12,16,1,'#546a75');
 const wave=Math.sin(clock/180)*4;poly([[ax-190,ay-72],[ax-168,ay-68+wave],[ax-190,ay-62]],'#ff8c3b');
 vehicle({x:ax-150,y:ay-92,a:Math.PI/2,v:0},'#d7dde2',-1,1);
 vehicle({x:ax+250,y:ay-90,a:-Math.PI/2,v:0},'#c8d3da',-1,0);
}
function drawCity(cx,cy){
 g.fillStyle='#8d9d7d';g.fillRect(cx,cy,c.width,c.height);for(let gx=Math.floor(cx/120)*120;gx<cx+c.width+120;gx+=120)for(let gy=Math.floor(cy/120)*120;gy<cy+c.height+120;gy+=120){const gh=hash(gx,gy);if(gh<.55){g.fillStyle=gh<.27?'#7e9168':'#93a87c';g.beginPath();g.ellipse(gx+60,gy+60,58*gh+20,42*gh+16,gh*3,0,TAU);g.fill()}}
 g.fillStyle='#bdbdb4';for(let x=0;x<=W;x+=S)g.fillRect(x-75,0,150,H);for(let y=0;y<=H;y+=S)g.fillRect(0,y-75,W,150);
 g.fillStyle='#42484d';for(let x=0;x<=W;x+=S)g.fillRect(x-66,0,132,H);for(let y=0;y<=H;y+=S)g.fillRect(0,y-66,W,132);
 for(let x=0;x<=W;x+=S)for(let y=0;y<=H;y+=S){if(x<cx-S||x>cx+c.width+S||y<cy-S||y>cy+c.height+S)continue;g.strokeStyle='#e6e2d2';g.lineWidth=2;g.beginPath();g.moveTo(x-46,y+50);g.lineTo(x-46,y+S-50);g.moveTo(x+46,y+50);g.lineTo(x+46,y+S-50);g.moveTo(x+50,y-46);g.lineTo(x+S-50,y-46);g.moveTo(x+50,y+46);g.lineTo(x+S-50,y+46);g.stroke();g.strokeStyle='#d4bd76';g.lineWidth=1.6;g.beginPath();g.moveTo(x-3,y+52);g.lineTo(x-3,y+S-52);g.moveTo(x+3,y+52);g.lineTo(x+3,y+S-52);g.moveTo(x+52,y-3);g.lineTo(x+S-52,y-3);g.moveTo(x+52,y+3);g.lineTo(x+S-52,y+3);g.stroke();g.strokeStyle='#eef0e6';g.lineWidth=1.4;g.setLineDash([13,11]);g.beginPath();g.moveTo(x-24,y+52);g.lineTo(x-24,y+S-52);g.moveTo(x+24,y+52);g.lineTo(x+24,y+S-52);g.moveTo(x+52,y-24);g.lineTo(x+S-52,y-24);g.moveTo(x+52,y+24);g.lineTo(x+S-52,y+24);g.stroke();g.setLineDash([]);g.globalAlpha=.82;g.fillStyle='#eef0e6';for(let k=-40;k<44;k+=11){g.fillRect(x+k,y-64,6,13);g.fillRect(x+k,y+51,6,13);g.fillRect(x-64,y+k,13,6);g.fillRect(x+51,y+k,13,6)}g.globalAlpha=1;circle(x+19,y+19,7,'#2f3538');g.strokeStyle='#6a7276';g.lineWidth=1;g.beginPath();g.arc(x+19,y+19,4,0,TAU);g.stroke();for(let pk=0;pk<4;pk++){const ph=hash(x+pk*61,y-pk*43);if(ph<.45){g.fillStyle='#00000020';g.fillRect(x-40+ph*64,y+34+pk*42,18+ph*20,11)}if(ph>.6){g.fillStyle='#ffffff12';g.fillRect(x-38+ph*70,y+58+pk*40,3,3)}}for(let lc of [[-54,-54],[54,-54],[-54,54],[54,54]]){const lx=x+lc[0],ly=y+lc[1];if(dayDarkC>.25){g.globalAlpha=.10+.16*dayDarkC;circle(lx,ly,17,'#ffe9a8');g.globalAlpha=1}circle(lx+1,ly+1,2.6,'#0006');circle(lx,ly,2.4,'#2b3136');circle(lx,ly,1.2,dayDarkC>.25?'#ffe9a8':'#8b949c')}}
 g.fillStyle='#d8c9a0';g.beginPath();g.ellipse(lake.x,lake.y,lake.rx+16,lake.ry+16,0,0,TAU);g.fill();
  let lg=g.createRadialGradient(lake.x-lake.rx*.3,lake.y-lake.ry*.3,10,lake.x,lake.y,lake.rx);lg.addColorStop(0,'#4aa3cc');lg.addColorStop(1,'#1f6f9f');g.fillStyle=lg;g.beginPath();g.ellipse(lake.x,lake.y,lake.rx,lake.ry,0,0,TAU);g.fill();
  g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=2;for(let wk=0;wk<5;wk++){const wx2=lake.x-lake.rx*.6+wk*lake.rx*.3,wy2=lake.y-lake.ry*.4+((wk*37)%70);g.beginPath();g.arc(wx2+Math.sin(clock/600+wk)*4,wy2,7,Math.PI*1.1,Math.PI*1.9);g.stroke()}
  for(let stn of stations){
   g.fillStyle='rgba(0,0,0,.25)';g.fillRect(stn.x-34,stn.y-24,76,52);
   g.fillStyle='#eef2f5';g.fillRect(stn.x-38,stn.y-28,76,52);
   g.fillStyle='#c73e36';g.fillRect(stn.x-38,stn.y-28,76,12);
   g.fillStyle='#fff';g.font='bold 11px Arial';g.textAlign='center';g.fillText('GAS',stn.x,stn.y-18);
   for(let px3 of[-22,0,22]){g.fillStyle='#39424a';g.fillRect(stn.x+px3-4,stn.y-2,8,16);g.fillStyle='#c73e36';g.fillRect(stn.x+px3-4,stn.y-2,8,4)}
   g.fillStyle='#39424a';for(let px3 of[-30,30])for(let py3 of[-20,20])g.fillRect(stn.x+px3-2,stn.y+py3-2,4,4);
   g.textAlign='left';
  }
  drawAirportRunway();
 drawDock();
 blocks.forEach(b=>{if(b.x<cx+c.width+30&&b.x+b.w>cx-30&&b.y<cy+c.height+30&&b.y+b.h>cy-30&&!inLakeBlock(b))drawBlock(b)});
  for(let [sx4,sy4,adx,ady] of [[airport.x-430,airport.y-54,1,0],[airport.x-54,airport.y-430,0,1],[airport.x+430,airport.y-54,-1,0]]){
   g.fillStyle='#2e7d46';g.fillRect(sx4-34,sy4-11,68,22);g.strokeStyle='#fff';g.lineWidth=1.5;g.strokeRect(sx4-34,sy4-11,68,22);
   g.fillStyle='#fff';g.font='bold 11px Arial';g.textAlign='center';g.fillText('AIRPORT',sx4,sy4+4);
   g.beginPath();const axp=sx4+adx*44,ayp=sy4+ady*44;g.moveTo(axp,ayp);g.lineTo(axp-adx*10-ady*6,ayp-ady*10-adx*6);g.lineTo(axp-adx*10+ady*6,ayp-ady*10+adx*6);g.closePath();g.fill();
  }
  g.textAlign='left';
}
function drawSea(cx,cy){let grad=g.createLinearGradient(cx,cy,cx+c.width,cy+c.height);grad.addColorStop(0,'#176788');grad.addColorStop(1,'#143f6b');g.fillStyle=grad;g.fillRect(cx,cy,c.width,c.height);
 for(let x=Math.floor(cx/65)*65;x<cx+c.width+65;x+=65)for(let y=Math.floor(cy/48)*48;y<cy+c.height+48;y+=48){g.strokeStyle='#94d5dd33';g.lineWidth=1.5;g.beginPath();g.moveTo(x+8*Math.sin(clock/700+y),y);g.quadraticCurveTo(x+12,y-5,x+26,y);g.stroke()}
 for(let i of islands){g.fillStyle='#92d5cc';g.beginPath();g.ellipse(i.x,i.y,i.rx+14,i.ry+14,0,0,TAU);g.fill();g.fillStyle='#dfc99d';g.beginPath();g.ellipse(i.x,i.y,i.rx,i.ry,0,0,TAU);g.fill();g.fillStyle='#77975f';g.beginPath();g.ellipse(i.x,i.y,i.rx-21,i.ry-21,0,0,TAU);g.fill();
 for(let k=0;k<12;k++){let a=k*2.4,x=i.x+Math.cos(a)*i.rx*.6,y=i.y+Math.sin(a)*i.ry*.6;circle(x+4,y+4,12,'#0003');circle(x,y,10,'#486d40');circle(x-3,y-3,6,'#83a66b')}
 g.fillStyle='#8d9692';g.fillRect(i.x-35,i.y-32,70,64);g.strokeStyle='#626d66';g.strokeRect(i.x-35,i.y-32,70,64);g.font='bold 15px Arial';g.textAlign='center';g.fillStyle='#263a31';g.fillText('ISLAND',i.x,i.y+62);g.textAlign='left'}drawCarrier();
 for(let stn of boatStations){
  g.fillStyle='rgba(0,0,0,.25)';g.fillRect(stn.x-46,stn.y-26,92,56);
  g.fillStyle='#eef2f5';g.fillRect(stn.x-48,stn.y-30,96,56);
  g.fillStyle='#c73e36';g.fillRect(stn.x-48,stn.y-30,96,12);
  g.fillStyle='#fff';g.font='bold 12px Arial';g.textAlign='center';g.fillText('GAS',stn.x,stn.y-19);
  for(let px6 of[-26,0,26]){g.fillStyle='#39424a';g.fillRect(stn.x+px6-5,stn.y-4,10,20);g.fillStyle='#c73e36';g.fillRect(stn.x+px6-5,stn.y-4,10,5)}
  g.strokeStyle='#8a6a4b';g.lineWidth=3;g.beginPath();g.moveTo(stn.x-48,stn.y+26);g.lineTo(stn.x-64,stn.y+40);g.moveTo(stn.x+48,stn.y+26);g.lineTo(stn.x+64,stn.y+40);g.stroke();
  g.textAlign='left';
 }
}
function vehicle(o,color,type=-1,model=0,isPlayer=false,s=null,rot=0){
 g.save();g.translate(o.x,o.y);g.rotate(o.a+rot);
  const sunA3=clock/240000*TAU+1;g.fillStyle='rgba(0,0,0,.18)';g.beginPath();g.ellipse(Math.cos(sunA3)*8,6+Math.max(0,-Math.sin(sunA3))*5,26,15,0,0,TAU);g.fill();
 if(type===2){rect(-16,-17,40,40,4,'#0005');rect(-19,-19,38,38,3,'#263238');rect(-15,-15,30,30,2,'#85969d');circle(0,0,11,'#45515a');rect(0,-4,28,8,2,'#45515a')}
 else if(mode==='jet'){
 const l=model>=3?28:24,wing=model===4?22:18;if(isPlayer&&s)g.scale(1,1-Math.abs(s.p._steer||0)*.22);
 poly([[-l+4,-7],[0,-6],[l+5,0],[0,6],[-l+4,7],[-l-3,0]],'#0004');
 poly([[l,0],[6,-6],[-3,-wing],[-13,-wing],[-10,-5],[-l,-10],[-l,-3],[-l-4,0],[-l,3],[-l,10],[-10,5],[-13,wing],[-3,wing],[6,6]],type===1?'#788067':color);
 poly([[l-5,0],[7,-4],[-4,-3],[-4,3],[7,4]],'#294b61');
  rect(2,-3,8,2,1,'#20262c');rect(2,1,8,2,1,'#20262c');
  g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=1.4;g.beginPath();g.moveTo(10,-2);g.lineTo(-14,-7);g.moveTo(10,2);g.lineTo(-14,7);g.stroke();
  g.fillStyle='#ffe08a';g.beginPath();g.arc(-l-3,0,2.4,0,TAU);g.fill();
 rect(-l+1,-5,8,4,1,'#4c555a');rect(-l+1,1,8,4,1,'#4c555a');circle(-l,0,2,'#f6a950');const fl=8+Math.sin(clock/38+o.x*.05)*3+Math.abs(o.v||0)*1.2;poly([[-l-2,-3],[-l-2-fl,0],[-l-2,3]],'#ff9a3c');poly([[-l-2,-1.5],[-l-2-fl*.55,0],[-l-2,1.5]],'#ffe08a');if(Math.abs(o.v||0)<2.2){circle(-2,-10,2.6,'#1c2126');circle(-2,10,2.6,'#1c2126');circle(10,0,2.6,'#1c2126')}
 }else if(mode==='ship'){
 const l=model>=3?33:26,w=model>=3?15:11;g.translate(0,Math.sin(clock/420+o.x*.01+o.y*.01)*1.1);g.rotate(Math.sin(clock/600+o.x*.01+o.y*.013)*.04);
 g.strokeStyle='#bbebf577';g.lineWidth=2;g.beginPath();g.moveTo(-l+2,-w);g.lineTo(-l-30,-w-8);g.moveTo(-l+2,w);g.lineTo(-l-30,w+8);g.stroke();
 poly([[l,0],[l-14,-w],[-l,-w],[-l-3,0],[-l,w],[l-14,w]],type===1?'#74826a':color);
 rect(-l+6,-w+3,14,w*2-6,2,'#455b69');rect(-2,-w+4,12,w*2-8,3,'#c0c8cc');rect(12,-3,10,6,2,'#384852');
  if(type<0){const cc3=['#b5524a','#4a7194','#5d8a5f'];for(let ci=0;ci<3;ci++)rect(-24+ci*7,-w+2,6,w*2-4,1,cc3[ci])}
  g.strokeStyle='#39424a';g.lineWidth=1.6;g.beginPath();g.moveTo(4,0);g.lineTo(4,-w-4);g.moveTo(4,0);g.lineTo(4,w+4);g.stroke();circle(-4,0,4,'#d8dee2');const rma=clock/700;g.strokeStyle='#2b343c';g.lineWidth=2;g.beginPath();g.moveTo(-4,0);g.lineTo(-4+Math.cos(rma)*13,Math.sin(rma)*13);g.stroke();g.fillStyle='#fff';g.font='bold 9px Arial';g.textAlign='center';g.fillText(model+1,6,3);g.textAlign='left';
 }else if(type===1){rect(-21,-10,46,31,4,'#0005');rect(-21,-16,42,8,2,'#242b23');rect(-21,8,42,8,2,'#242b23');rect(-20,-10,40,20,3,'#879268');g.strokeStyle='#414c36';for(let x=-18;x<20;x+=6){g.beginPath();g.moveTo(x,-16);g.lineTo(x,-8);g.moveTo(x,8);g.lineTo(x,16);g.stroke()}circle(0,0,11,'#4b583c');rect(0,-4,30,8,2,'#4b583c')}
 else{
 let l=model===2?24:model>=3?23:21,w=model>=3?11:10;const shA=clock/240000*TAU+1,shx=Math.cos(shA)*7,shy=3+Math.max(0,-Math.sin(shA))*4;g.translate(0,isPlayer&&s?clamp((s.p._steer||0)*Math.abs(s.p.v)/4,-2,2):0);rect(-l+4+shx,-w+4+shy,l*2,w*2+3,5,'#0005');
 const steerVis=isPlayer?clamp(((keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0))*.38,-.38,.38):0;
 for(let wheel of [[-15,-w-3,false],[9,-w-3,true],[-15,w-2,false],[9,w-2,true]]){g.save();g.translate(wheel[0]+4.5,wheel[1]+2.5);g.rotate((o.x*Math.cos(o.a)+o.y*Math.sin(o.a))/6+(wheel[2]?steerVis:0));rect(-4.5,-2.5,9,5,2,'#171b20');g.strokeStyle='#8b949a';g.lineWidth=1.4;g.beginPath();g.moveTo(-3,0);g.lineTo(3,0);g.stroke();g.restore()}
 let grad=g.createLinearGradient(0,-w,0,w);grad.addColorStop(0,'#eeeeee');grad.addColorStop(.16,color);grad.addColorStop(.75,color);grad.addColorStop(1,'#303940');rect(-l,-w,l*2,w*2,model>=3?8:4,grad);
 g.strokeStyle='#00000030';g.lineWidth=1;g.beginPath();g.moveTo(8,-w+2);g.lineTo(8,w-2);g.moveTo(-13,-w+2);g.lineTo(-13,w-2);g.stroke();rect(0,-w-2,4,3,1,'#22282e');rect(0,w-1,4,3,1,'#22282e');
 poly([[-10,-w+2],[8,-w+2],[12,w-2],[-12,w-2]],'#253b4b');
  g.strokeStyle='rgba(0,0,0,.28)';g.lineWidth=1;for(let dx2 of[-6,7]){g.beginPath();g.moveTo(dx2,-w+2);g.lineTo(dx2,w-2);g.stroke()}rect(8,-w-2,4,3,1,o.color);rect(8,w-1,4,3,1,o.color);rect(l-4,-3,3,6,1,'#20262c');
  g.strokeStyle='rgba(255,255,255,.35)';g.beginPath();g.moveTo(l-6,-w+3);g.lineTo(-8,-w+4);g.moveTo(l-6,w-3);g.lineTo(-8,w-4);g.stroke();rect(-13,-w+3,4,w*2-6,1,'#1d2f3d');rect(-8,-w+3,11,w*2-6,2,'#ffffff22');rect(6,-w+3,4,w*2-6,1,'#7493a5');rect(-6,-w+2,10,w*2-4,2,color);
 if(model===1||model===3){rect(-l+2,-w+1,3,w*2-2,1,'#2b3743');rect(l-9,-w+3,4,w*2-6,2,'#4b5861')}
 if(model===2||model===4){rect(-l,0,11,2,1,'#ffffff99');rect(13,0,l-13,2,1,'#ffffff99')}
 if(model>=3)rect(-l,-w-1,4,w*2+2,1,'#222');
 rect(l-3,-4,3,8,1,'#20262c');rect(l-3,-w+1,3,5,1,'#fff4d7');rect(l-3,w-6,3,5,1,'#fff4d7');g.globalAlpha=.35;circle(l-1,-w+3.5,2.2,'#fff6cf');circle(l-1,w-3.5,2.2,'#fff6cf');g.globalAlpha=1;if(dayDarkC>.3){g.globalAlpha=.08+.16*dayDarkC;poly([[l,-w+3],[l+72,-w-8],[l+72,w+8],[l,w-3]],'#ffe9a8');g.globalAlpha=1}
 const braking=isPlayer?(keys.ArrowDown&&o.v>0):!!o.brake,tail=braking?'#ff2d20':'#a52d2d';rect(-l,-w+1,3,5,1,tail);rect(-l,w-6,3,5,1,tail);rect(-l-1,-2,2,4,1,'#e8e8e2');if(braking){g.globalAlpha=.35;circle(-l-1,-w+3.5,4,'#ff4030');circle(-l-1,w-3.5,4,'#ff4030');g.globalAlpha=1}
 const ind=isPlayer&&keys.ArrowRight?1:isPlayer&&keys.ArrowLeft?-1:0;if(ind&&Math.floor(clock/450)%2===0){rect(l-6,ind>0?w-1:-w-2,5,3,1,'#ffb02e');rect(-l-1,ind>0?w-1:-w-2,5,3,1,'#ffb02e')}
 }
 if(type===0){const bl3=Math.floor(clock/180)%2===0;if(mode==='car'){rect(-3,-7,6,14,2,'#20262c');rect(-3,-7,6,7,1,bl3?'#ff4030':'#7a241c');rect(-3,0,6,7,1,bl3?'#2860c8':'#38a5ff')}else{let w=mode==='jet'?10:7;rect(-3,-w,5,w-1,1,bl3?'#ff3030':'#772b2b');rect(-3,1,5,w-1,1,bl3?'#284879':'#38a5ff')}}
 if(isPlayer){const a=cars[selected],targets=s.enemies.filter(e=>mode!=='car'||clearLine(o,e)).sort((a,b)=>dist(o,a)-dist(o,b));for(let i=0;i<a.guns;i++){let mount=TAU*i/a.guns+(a.guns===1?Math.PI:0),ang=targets.length?angle(o,targets[i%targets.length])-o.a:mount;let mx=Math.cos(mount)*10,my=Math.sin(mount)*10;g.save();g.translate(mx,my);g.rotate(ang);circle(0,0,4,'#3f4b55');rect(0,-2,13,4,1,'#303841');g.restore()}}
 if(o._flash&&clock-o._flash<150){g.globalAlpha=.5*(1-(clock-o._flash)/150);g.fillStyle='#ffffff';g.beginPath();g.arc(0,0,27,0,TAU);g.fill();g.globalAlpha=1}
 g.restore();
 if(type>=0){rect(o.x-22,o.y-32,44,6,2,'#151a20');rect(o.x-21,o.y-31,42*Math.max(0,o.h/o.max),4,1,o.h/o.max>.5?'#5dd27a':'#f28b46');g.fillStyle='#fff';g.font='10px Arial';g.textAlign='center';g.fillText(o.h+'/'+o.max,o.x,o.y-36);g.textAlign='left'}
}
function drawGroundTarget(o,cx,cy,s){
 if(o.x<cx-70||o.x>cx+c.width+70||o.y<cy-70||o.y>cy+c.height+70)return;
 g.save();g.translate(o.x,o.y);g.rotate(o.a);
 if(o.tank){
 rect(-18,-12,40,26,4,'#0005');rect(-20,-12,40,6,2,'#23281f');rect(-20,6,40,6,2,'#23281f');
 g.strokeStyle='#4c5546';g.lineWidth=1;for(let tx=-17;tx<19;tx+=6){g.beginPath();g.moveTo(tx,-11);g.lineTo(tx,-7);g.moveTo(tx,7);g.lineTo(tx,11);g.stroke()}
 rect(-18,-8,36,16,3,o.color);
 const ta=angle(o,s.p);g.save();g.rotate(ta-o.a);rect(0,-2,24,4,1,'#2b3324');g.restore();
 circle(0,0,8,'#4c5a41');circle(0,0,3.5,'#39452f');
 }else{
 rect(-16,-6,36,20,5,'#0004');
 for(let wx of[-11,8])for(let wy of[-11,8])rect(wx,wy,7,4,1,'#14171b');
 rect(-18,-9,36,18,4,'#eef2f5');rect(-19,-9,4,18,1,'#2c4f8e');rect(15,-9,4,18,1,'#2c4f8e');
 poly([[-8,-7],[6,-7],[9,7],[-9,7]],'#223140');rect(-11,-7,5,14,1,'#39424a');
 const blink=Math.floor(clock/180)%2===0;rect(-4,-5,4,4,1,blink?'#ff3030':'#7a1f1a');rect(1,-5,4,4,1,blink?'#2860c8':'#38a5ff');rect(-4,2,4,4,1,blink?'#2860c8':'#38a5ff');rect(1,2,4,4,1,blink?'#ff3030':'#7a1f1a');
 }
 g.restore();
}
function drawPerspective(s){
 const p=s.p,Wc=c.width,Hc=c.height,Fx=Math.cos(p.a),Fy=Math.sin(p.a),Rx=-Fy,Ry=Fx;
 const eye=mode==='jet'?18:mode==='ship'?24:14,camX=p.x+Fx*eye,camY=p.y+Fy*eye;
 const camH=mode==='jet'?150:mode==='ship'?15:13,horizon=mode==='jet'?Hc*.34:Hc*.44,focal=mode==='jet'?Hc*.95:Hc*1.05;
 const proj=(x,y,z=0)=>{const dx=x-camX,dy=y-camY,f=dx*Fx+dy*Fy;if(f<3)return null;const l=dx*Rx+dy*Ry,sc=focal/f;return{sx:Wc/2+l*sc,sy:horizon+(camH-z)*sc,f,l,sc}};
 const polyJ=(pts,fill)=>{if(pts.some(q=>!q))return;g.fillStyle=fill;g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q.sx,q.sy):g.moveTo(q.sx,q.sy));g.closePath();g.fill()};
 const shade=(hex,f)=>{if(hex[0]==='#'){const n=parseInt(hex.slice(1),16);return `rgb(${clamp(Math.round(((n>>16)&255)*f),0,255)},${clamp(Math.round(((n>>8)&255)*f),0,255)},${clamp(Math.round((n&255)*f),0,255)})`}const m=hex.match(/\d+/g).map(Number);return `rgb(${clamp(Math.round(m[0]*f),0,255)},${clamp(Math.round(m[1]*f),0,255)},${clamp(Math.round(m[2]*f),0,255)})`};
 const skyTop=dayDarkC<.25?'#6fb1e6':dayDarkC<.65?'#4d6fae':'#081228',skyBot=dayDarkC<.5?'#cfe8f5':'#31436e';
 const sky=g.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,skyTop);sky.addColorStop(1,skyBot);g.fillStyle=sky;g.fillRect(0,0,Wc,horizon+1);
 const sunA=clock/240000*TAU+1,relSun=sunA-p.a;
 if(Math.cos(relSun)>-.2&&Math.sin(sunA)>.05){const sx2=Wc/2+Math.sin(relSun)*330,sy2=horizon-40-Math.sin(sunA)*130;const sg=g.createRadialGradient(sx2,sy2,2,sx2,sy2,52);sg.addColorStop(0,'#fff6cf');sg.addColorStop(.25,'#ffe9a8cc');sg.addColorStop(1,'#ffe9a800');g.fillStyle=sg;g.beginPath();g.arc(sx2,sy2,52,0,TAU);g.fill()}
 for(let i=0;i<5;i++){const clxp=((i*373+clock*.02)%(Wc+360))-180,clyp=18+(i*53)%Math.max(40,horizon*.5);g.fillStyle=dayDarkC>.5?'#ffffff14':'#ffffffe0';g.beginPath();g.ellipse(clxp,clyp,58,15,.3,0,TAU);g.fill()}
 for(let i=0;i<6;i++){const bxx=((i*521+clock*.09)%(Wc+240))-120,byy=24+((i*173)%Math.max(40,horizon*.55))+Math.sin(clock/280+i*1.7)*8,fl=Math.sin(clock/85+i*1.3)*4;g.strokeStyle='#223140cc';g.lineWidth=2;g.beginPath();g.moveTo(bxx-8,byy-fl);g.quadraticCurveTo(bxx-3,byy+2,bxx,byy);g.quadraticCurveTo(bxx+3,byy+2,bxx+8,byy-fl);g.stroke()}
 const groundBase=g.createLinearGradient(0,horizon,0,Hc);
 if(mode==='ship'){groundBase.addColorStop(0,'#2b7fa3');groundBase.addColorStop(1,'#0f4468')}else{groundBase.addColorStop(0,'#9db08a');groundBase.addColorStop(1,'#71855c')}
 g.fillStyle=groundBase;g.fillRect(0,horizon,Wc,Hc-horizon);
 const items=[];
 const quadGround=(pts,color,z=0)=>{polyJ(pts.map(q=>proj(q[0],q[1],z)),color)};
 const rectGround=(cx2,cy2,hd,hw2,hh2,color,z=0)=>{const fx=Math.cos(hd),fy=Math.sin(hd),rx=-fy,ry=fx;quadGround([[cx2+fx*hw2+rx*hh2,cy2+fy*hw2+ry*hh2],[cx2+fx*hw2-rx*hh2,cy2+fy*hw2-ry*hh2],[cx2-fx*hw2-rx*hh2,cy2-fy*hw2-ry*hh2],[cx2-fx*hw2+rx*hh2,cy2-fy*hw2+ry*hh2]],color,z)};
 const pedBox=(x,y,hd,hl,hw2,ht,top,side,z0=0,extra)=>{
  const fx=Math.cos(hd),fy=Math.sin(hd),rx=-fy,ry=fx,loc=[[hl,-hw2],[hl,hw2],[-hl,hw2],[-hl,-hw2]];
  const WP=loc.map(q=>[x+fx*q[0]+rx*q[1],y+fy*q[0]+ry*q[1]]);
  const G=WP.map(q=>proj(q[0],q[1],z0)),T=WP.map(q=>proj(q[0],q[1],z0+ht));
  if(G.some(q=>!q||q.f<18)||T.some(q=>!q))return 0;
  const normals=[[fx,fy],[rx,ry],[-fx,-fy],[-rx,-ry]],depth=G.reduce((acc,q)=>acc+q.f,0)/4;
  items.push({d:depth,fn:()=>{
   for(let i=0;i<4;i++){const j=(i+1)%4,mx2=(WP[i][0]+WP[j][0])/2,my2=(WP[i][1]+WP[j][1])/2;if(normals[i][0]*(camX-mx2)+normals[i][1]*(camY-my2)>0)polyJ([G[i],G[j],T[j],T[i]],i%2?shade(side,.92):side)}
   polyJ(T,top);g.strokeStyle='rgba(0,0,0,.22)';g.lineWidth=1;g.beginPath();T.forEach((q,i)=>i?g.lineTo(q.sx,q.sy):g.moveTo(q.sx,q.sy));g.closePath();g.stroke();
   if(extra)extra(G,T,WP);
  }});
  return depth;
 };
 const shapeProj=(x,y,hd,pts,z,fill)=>{
  const fx=Math.cos(hd),fy=Math.sin(hd),rx=-fy,ry=fx;
  const P=pts.map(q=>proj(x+fx*q[0]+rx*q[1],y+fy*q[0]+ry*q[1],z));
  if(P.some(q=>!q||q.f<18))return 0;const depth=P.reduce((acc,q)=>acc+q.f,0)/P.length;
  items.push({d:depth,fn:()=>{polyJ(P,fill);g.strokeStyle='rgba(0,0,0,.25)';g.stroke()}});
  return depth;
 };
 const tree=(x,y)=>{
  const q=proj(x,y,0);if(!q||q.f>1600)return;const th=clamp(17*q.sc,3,130);
  g.strokeStyle='#75634d';g.lineWidth=clamp(2*q.sc,.7,7);g.beginPath();g.moveTo(q.sx,q.sy);g.lineTo(q.sx,q.sy-th*.45);g.stroke();
  g.fillStyle='#426c4d';g.beginPath();g.ellipse(q.sx,q.sy-th*.72,clamp(11*q.sc,2,72),clamp(13*q.sc,2,84),0,0,TAU);g.fill();
  g.fillStyle='#628b55';g.beginPath();g.ellipse(q.sx-4*q.sc,q.sy-th*.82,clamp(7*q.sc,1,44),clamp(8*q.sc,1,52),0,0,TAU);g.fill();
 };
 const vehBox=(o,color,hl=21,hw2=10,ht=12,isShip=false)=>{
  const d=pedBox(o.x,o.y,o.a,hl,hw2,ht,shade(color,.92),shade(color,.6),0,(G,T,WP)=>{
   const fx=Math.cos(o.a),fy=Math.sin(o.a);
   pedBox(o.x-fx*hl*.12,o.y-fy*hl*.12,o.a,hl*.42,hw2*.68,ht*.55,isShip?'#d8dee2':'#253b4b',isShip?'#9aa7b0':'#1b2c3a',ht);
   vehDetail(o,G,T,WP,isShip);
  });
  return d;
 };
 const jetShape=(o,color,isPolice=false,isAirliner=false)=>{
  const dd=jetMesh(o,color,camH-7,isPolice,isAirliner);
   /* drawn by jetMesh */
   return dd;
 };
 const bilQ=(f,u,v)=>{const a=f[0],b=f[1],c2=f[2],d=f[3];const bx=a.sx+(b.sx-a.sx)*u,by=a.sy+(b.sy-a.sy)*u,tx=d.sx+(c2.sx-d.sx)*u,ty=d.sy+(c2.sy-d.sy)*u;return{sx:bx+(tx-bx)*v,sy:by+(ty-by)*v}};
  const faceQuad=(f,u0,v0,u1,v1,col)=>polyJ([bilQ(f,u0,v0),bilQ(f,u1,v0),bilQ(f,u1,v1),bilQ(f,u0,v1)],col);
  const faceLine=(f,u0,v0,u1,v1,col,w)=>{const a=bilQ(f,u0,v0),b=bilQ(f,u1,v1);g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(a.sx,a.sy);g.lineTo(b.sx,b.sy);g.stroke()};
  const faceDot=(f,u,v,r,col)=>{const a=bilQ(f,u,v);g.fillStyle=col;g.beginPath();g.arc(a.sx,a.sy,r,0,TAU);g.fill()};
  function vehDetail(o,G,T,WP,isShip){
   const faces=[[G[0],G[1],T[1],T[0]],[G[1],G[2],T[2],T[1]],[G[2],G[3],T[3],T[2]],[G[3],G[0],T[0],T[3]]];
   const fx=Math.cos(o.a),fy=Math.sin(o.a),rx=-fy,ry=fx,normals=[[fx,fy],[rx,ry],[-fx,-fy],[-rx,-ry]];
   const vis=i=>{const j=(i+1)%4;return normals[i][0]*(camX-(WP[i][0]+WP[j][0])/2)+normals[i][1]*(camY-(WP[i][1]+WP[j][1])/2)>0};
   const sc=G[0].sc;
   if(isShip){
    for(let i of[1,3]){if(!vis(i))continue;faceQuad(faces[i],.05,.18,.95,.30,'rgba(232,232,226,.85)');faceLine(faces[i],.08,.42,.92,.42,'rgba(0,0,0,.35)',clamp(sc*.7,.6,3));for(let u of[.25,.45,.65,.85])faceDot(faces[i],u,.55,clamp(sc*1.1,.8,6),dayDarkC>.3?'#ffe9a8':'#dfe9ee')}
    return;
   }
   const frontToCam=fx*(camX-o.x)+fy*(camY-o.y)>0,mf=frontToCam?0:2;
   if(vis(mf)){
    faceQuad(faces[mf],.16,.48,.84,.82,'#253b4b');
    faceQuad(faces[mf],.20,.56,.44,.62,'rgba(255,255,255,.22)');
    if(frontToCam){
     faceQuad(faces[mf],.05,.06,.95,.18,'#20262c');
     faceQuad(faces[mf],.30,.22,.70,.34,'#39424a');
     if(dayDarkC>.3){g.globalAlpha=.10+.12*dayDarkC;polyJ([P(21,-7,4),P(85,-16,0),P(85,16,0),P(21,7,4)],'#ffe9a8');g.globalAlpha=1}
     for(let u of[.18,.82]){const a=bilQ(faces[mf],u,.30);g.globalAlpha=.35;g.fillStyle='#fff2bc';g.beginPath();g.arc(a.sx,a.sy,clamp(sc*3.4,1.4,13),0,TAU);g.fill();g.globalAlpha=1;g.fillStyle='#fff4d7';g.beginPath();g.arc(a.sx,a.sy,clamp(sc*2,1,8),0,TAU);g.fill()}
    }else{
     const braking=o===p?(keys.ArrowDown&&o.v>0):!!o.brake;
     faceQuad(faces[mf],.42,.10,.58,.20,'#e8e8e2');
     for(let u of[.16,.84]){faceQuad(faces[mf],u-.08,.28,u+.08,.42,braking?'#ff2d20':'#a52d2d');if(braking){const a=bilQ(faces[mf],u,.35);g.globalAlpha=.35;g.fillStyle='#ff4030';g.beginPath();g.arc(a.sx,a.sy,clamp(sc*3.4,1.4,13),0,TAU);g.fill();g.globalAlpha=1}}
    }
   }
   for(let i of[1,3]){if(!vis(i))continue;
    faceQuad(faces[i],.14,.58,.86,.82,'#253b4b');
    faceQuad(faces[i],.18,.64,.42,.70,'rgba(255,255,255,.18)');
    faceLine(faces[i],.5,.15,.5,.80,'rgba(0,0,0,.4)',clamp(sc*.6,.6,3));
    faceLine(faces[i],.1,.45,.9,.45,'rgba(0,0,0,.35)',clamp(sc*.5,.5,2.5));
    faceDot(faces[i],.56,.50,clamp(sc*.9,.7,4),'#14171b');
    for(let u of[.16,.84]){const aw=bilQ(faces[i],u,.20);g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.ellipse(aw.sx,aw.sy,clamp(4.2*aw.sc,1.6,17),clamp(3*aw.sc,1.2,12),0,0,TAU);g.fill()}
    for(let u of[.16,.84]){const a=bilQ(faces[i],u,.03);g.fillStyle='#14171b';g.beginPath();g.ellipse(a.sx,a.sy,clamp(sc*3.2,1.2,13),clamp(sc*2,.9,8),0,0,TAU);g.fill()}
   }
  }
  function tankDetail(o,G,T,WP,ht){
   const fx=Math.cos(o.a),fy=Math.sin(o.a),rx=-fy,ry=fx,aa=Math.atan2(p.y-o.y,p.x-o.x);
   pedBox(o.x+Math.cos(aa)*2,o.y+Math.sin(aa)*2,aa,9,8,5,'#66755c','#424f39',ht);
   const TP=(lf,lr,z)=>proj(o.x+fx*lf+rx*lr,o.y+fy*lf+ry*lr,z);
   polyJ([TP(-8,-4,ht+.2),TP(2,-7,ht+.2),TP(6,-1,ht+.2),TP(-2,4,ht+.2),TP(-9,2,ht+.2)],'#3f4a37');
   polyJ([TP(-14,3,ht+.2),TP(-6,7,ht+.2),TP(-10,1,ht+.2)],'#76836a');
   const facesT=[[G[1],G[2],T[2],T[1]],[G[3],G[0],T[0],T[3]]],normalsT=[[rx,ry],[-rx,-ry]];
   for(let idx=0;idx<2;idx++){
    const f=facesT[idx],wi=idx===0?[1,2]:[3,0];
    if(normalsT[idx][0]*(camX-(WP[wi[0]][0]+WP[wi[1]][0])/2)+normalsT[idx][1]*(camY-(WP[wi[0]][1]+WP[wi[1]][1])/2)<=0)continue;
    faceQuad(f,.03,.04,.97,.42,'#22281f');
    for(let u of[.18,.38,.58,.78]){const wq=bilQ(f,u,.22);g.fillStyle='#0f130e';g.beginPath();g.arc(wq.sx,wq.sy,clamp(2.2*T[0].sc,1,9),0,TAU);g.fill();g.fillStyle='#5a6650';g.beginPath();g.arc(wq.sx,wq.sy,clamp(.9*T[0].sc,.6,4),0,TAU);g.fill()}
   }
   const tc2=TP(2,0,ht+5.4);
   if(tc2){const rr3=clamp(3.2*tc2.sc,1.5,13);g.fillStyle='#e8e8e2';g.beginPath();for(let si=0;si<10;si++){const ang2=-Math.PI/2+si*Math.PI/5,rad=si%2?rr3*.45:rr3;const sx2=tc2.sx+Math.cos(ang2)*rad,sy2=tc2.sy+Math.sin(ang2)*rad;si?g.lineTo(sx2,sy2):g.moveTo(sx2,sy2)}g.closePath();g.fill()}
   const bcx2=o.x+Math.cos(aa)*2,bcy2=o.y+Math.sin(aa)*2;
   const bp1=proj(bcx2,bcy2,ht+2.5),bp2=proj(bcx2+Math.cos(aa)*28,bcy2+Math.sin(aa)*28,ht+2.5);
   if(bp1&&bp2){g.strokeStyle='#2b3324';g.lineWidth=clamp(4*bp1.sc,1.5,12);g.beginPath();g.moveTo(bp1.sx,bp1.sy);g.lineTo(bp2.sx,bp2.sy);g.stroke();g.fillStyle='#171c14';g.beginPath();g.arc(bp2.sx,bp2.sy,clamp(2*bp1.sc,.8,6),0,TAU);g.fill()}
  }
  function carMesh(o,bodyCol,isPolice){
   const fx=Math.cos(o.a),fy=Math.sin(o.a),rx=-fy,ry=fx;
   const P=(lf,lr,z)=>proj(o.x+fx*lf+rx*lr,o.y+fy*lf+ry*lr,z);
   const V={fbL:P(21,-8,2),fbR:P(21,8,2),fhL:P(20,-9,7),fhR:P(20,9,7),cwL:P(6,-9,9.5),cwR:P(6,9,9.5),rfL:P(2,-7,13.5),rfR:P(2,7,13.5),rrL:P(-12,-7,13.5),rrR:P(-12,7,13.5),trL:P(-20,-9,10),trR:P(-20,9,10),rbL:P(-21,-8,2),rbR:P(-21,8,2)};
   if(Object.values(V).some(q=>!q||q.f<10))return 0;
   const ctr=proj(o.x,o.y,9);if(!ctr)return 0;
   const nF=[fx,fy,0],nR=[rx,ry,0],nU=[0,0,1],bc=(o._flash&&clock-o._flash<150)?'#ffffff':bodyCol,nTiltF=[fx*.5,fy*.5,.85],nTiltB=[-fx*.55,-fy*.55,.83];
   const visN=n=>n[0]*(camX-o.x)+n[1]*(camY-o.y)+n[2]*(camH-9)>0;
   const faces=[
    [['fbL','fbR','fhR','fhL'],nF,shade(bc,.95)],
    [['fhL','fhR','cwR','cwL'],nU,shade(bc,1.06)],
    [['cwL','cwR','rfR','rfL'],nTiltF,'#223140'],
    [['rfL','rfR','rrR','rrL'],nU,shade(bc,.96)],
    [['rrL','rrR','trR','trL'],nTiltB,'#253b4b'],
    [['rbL','rbR','trR','trL'],[-fx,-fy,0],shade(bc,.9)],
    [['fbL','fhL','cwL','rfL','rrL','trL','rbL'],[-rx,-ry,0],shade(bc,.9)],
    [['fbR','rbR','trR','rrR','rfR','cwR','fhR'],nR,shade(bc,.98)],
   ];
   items.push({d:ctr.f,fn:()=>{
    if(isPolice){const gq=proj(o.x,o.y,1);if(gq){const blg=Math.floor(clock/180)%2===0;g.globalAlpha=.20;g.fillStyle=blg?'#ff4030':'#2860c8';g.beginPath();g.ellipse(gq.sx,gq.sy,clamp(27*gq.sc,4,95),clamp(27*gq.sc*.4,2,38),0,0,TAU);g.fill();g.globalAlpha=1}}
     for(let [kk,nn,col] of faces){if(!visN(nn))continue;polyJ(kk.map(k2=>V[k2]),col)}
    if(visN(nTiltF))polyJ([P(5,-6,12.5),P(5,-1,12.5),P(2.6,-3.5,16),P(2.6,-6,16)],'rgba(255,255,255,.28)');
    const frontVis=visN(nF),rearVis=visN([-fx,-fy,0]);
    const dotP=(qq,r2,col)=>{if(!qq)return;g.fillStyle=col;g.beginPath();g.arc(qq.sx,qq.sy,r2,0,TAU);g.fill()};
    if(frontVis){
     polyJ([P(21,-4,4),P(21,4,4),P(21,4,7),P(21,-4,7)],'#39424a');
     polyJ([P(21,-8,2),P(21,8,2),P(21,8,3.6),P(21,-8,3.6)],'#20262c');
     for(let sd of[-1,1]){const hq=P(21,sd*6,7);if(hq){g.globalAlpha=.35;g.fillStyle='#fff2bc';g.beginPath();g.arc(hq.sx,hq.sy,clamp(3*hq.sc,1.4,14),0,TAU);g.fill();g.globalAlpha=1;g.fillStyle='#fff4d7';g.beginPath();g.arc(hq.sx,hq.sy,clamp(1.9*hq.sc,1,8),0,TAU);g.fill()}}
    }
    if(rearVis){
     const braking=!!o.brake;
     polyJ([P(-21,-8,2),P(-21,8,2),P(-21,8,3.6),P(-21,-8,3.6)],'#20262c');
     polyJ([P(-21,-2.5,4),P(-21,2.5,4),P(-21,2.5,6),P(-21,-2.5,6)],'#e8e8e2');
     if(isPolice){const rp1=P(-21,-7,8),rp2=P(-21,7,8);if(rp1&&rp2){let ang=Math.atan2(rp2.sy-rp1.sy,rp2.sx-rp1.sx);if(ang>Math.PI/2||ang<-Math.PI/2)ang+=Math.PI;g.save();g.translate((rp1.sx+rp2.sx)/2,(rp1.sy+rp2.sy)/2);g.rotate(ang);g.fillStyle='#223140';g.font='bold '+clamp(ctr.sc*3.6,3.5,14)+'px Arial';g.textAlign='center';g.fillText('POLICE',0,0);g.textAlign='left';g.restore()}}
     for(let sd of[-1,1]){const tq2=P(-21,sd*7,9);if(tq2){g.fillStyle=braking?'#ff2d20':'#c22e24';g.beginPath();g.ellipse(tq2.sx,tq2.sy,clamp(2.6*tq2.sc,1.2,11),clamp(1.5*tq2.sc,.8,7),0,0,TAU);g.fill();if(braking){g.globalAlpha=.35;g.fillStyle='#ff4030';g.beginPath();g.arc(tq2.sx,tq2.sy,clamp(4*tq2.sc,1.6,16),0,TAU);g.fill();g.globalAlpha=1}}}
    }
    for(let sd of[-1,1]){
     if(!visN(sd<0?[-rx,-ry,0]:nR))continue;
     if(isPolice){polyJ([P(16,sd*10.5,6.5),P(-18,sd*10.5,6.5),P(-18,sd*10.5,8.5),P(16,sd*10.5,8.5)],'#2c4f8e');const tp1=P(12,sd*10.8,7.5),tp2=P(-14,sd*10.8,7.5);if(tp1&&tp2){let ang=Math.atan2(tp2.sy-tp1.sy,tp2.sx-tp1.sx);if(ang>Math.PI/2||ang<-Math.PI/2)ang+=Math.PI;g.save();g.translate((tp1.sx+tp2.sx)/2,(tp1.sy+tp2.sy)/2);g.rotate(ang);g.fillStyle='#ffffff';g.font='bold '+clamp(ctr.sc*4.2,4,16)+'px Arial';g.textAlign='center';g.fillText('POLICE',0,0);g.textAlign='left';g.restore()}}
     for(let lf of[13,-13]){const wq=P(lf,sd*9.8,3);if(wq){g.fillStyle='#14171b';g.beginPath();g.ellipse(wq.sx,wq.sy,clamp(3.6*wq.sc,1.2,16),clamp(2.6*wq.sc,.9,12),0,0,TAU);g.fill();g.fillStyle='#8b949a';g.beginPath();g.arc(wq.sx,wq.sy,clamp(1.5*wq.sc,.7,7),0,TAU);g.fill();g.strokeStyle='#c8cfd4';g.lineWidth=clamp(wq.sc*.7,.6,2.5);for(let sp2=0;sp2<3;sp2++){const aa5=(o.x*fx+o.y*fy)/6+sp2*Math.PI*2/3;g.beginPath();g.moveTo(wq.sx,wq.sy);g.lineTo(wq.sx+Math.cos(aa5)*clamp(2.4*wq.sc,.8,9),wq.sy+Math.sin(aa5)*clamp(2.4*wq.sc,.8,9));g.stroke()}}}
     const mq=P(5,sd*10.5,10);if(mq)dotP(mq,clamp(1.6*mq.sc,.8,7),'#20262c');
    }
    if(isPolice){
     if(frontVis||rearVis){for(let sd of[-1,1]){const wq=P(frontVis?15:-15,sd*9.8,3);if(wq){g.fillStyle='#14171b';g.beginPath();g.ellipse(wq.sx,wq.sy,clamp(3.4*wq.sc,1.2,15),clamp(2.6*wq.sc,.9,12),0,0,TAU);g.fill();g.fillStyle='#8b949a';g.beginPath();g.arc(wq.sx,wq.sy,clamp(1.4*wq.sc,.7,7),0,TAU);g.fill()}}}
     const bl=Math.floor(clock/180)%2===0;
      polyJ([P(-6,-5,16),P(3,-5,16),P(3,0,16),P(-6,0,16)],bl?'#ff5040':'#8a2a22');
      polyJ([P(-6,0,16),P(3,0,16),P(3,5,16),P(-6,5,16)],bl?'#2b6fe0':'#3a7bff');
      polyJ([P(-6,-5,13.5),P(3,-5,13.5),P(3,-5,16),P(-6,-5,16)],bl?'#ff4030':'#7a241c');
      polyJ([P(-6,5,13.5),P(3,5,13.5),P(3,5,16),P(-6,5,16)],bl?'#2860c8':'#38a5ff');
     const gl1=P(-1.5,-2.5,16),gl2=P(-1.5,2.5,16);
     if(gl1){g.globalAlpha=.38;g.fillStyle=bl?'#ff4030':'#2860c8';g.beginPath();g.arc(gl1.sx,gl1.sy,clamp(6*ctr.sc,3,30),0,TAU);g.fill();g.globalAlpha=1}
     if(gl2){g.globalAlpha=.38;g.fillStyle=bl?'#2860c8':'#ff4030';g.beginPath();g.arc(gl2.sx,gl2.sy,clamp(6*ctr.sc,3,30),0,TAU);g.fill();g.globalAlpha=1}
     dotP(P(-5,-3,17),clamp(3.2*ctr.sc,1.5,13),bl?'#ff3030':'#7a1f1a');
     dotP(P(-5,3,17),clamp(3.2*ctr.sc,1.5,13),bl?'#2860c8':'#38a5ff');
     dotP(P(2,-3,17),clamp(3.2*ctr.sc,1.5,13),bl?'#2860c8':'#38a5ff');
     dotP(P(2,3,17),clamp(3.2*ctr.sc,1.5,13),bl?'#ff3030':'#7a1f1a');
    }
   }});
   return ctr.f;
  }
  function jetMesh(o,color,zBase,isPolice=false,isAirliner=false){
   const fx=Math.cos(o.a),fy=Math.sin(o.a),rx=-fy,ry=fx;
   const P=(lf,lr,z)=>proj(o.x+fx*lf*(isAirliner?1.25:1)+rx*lr*(isAirliner?1.7:1),o.y+fy*lf*(isAirliner?1.25:1)+ry*lr*(isAirliner?1.7:1),zBase+z);
   const V={nose:P(26,0,0),fL:P(14,-4,2),fR:P(14,4,2),mL:P(0,-5,3),mR:P(0,5,3),rL:P(-16,-4,2),rR:P(-16,4,2),tail:P(-25,0,1),
    canF:P(13,0,6.5),canFL:P(7,-2.6,6),canFR:P(7,2.6,6),canBL:P(-3,-2.6,5.5),canBR:P(-3,2.6,5.5),
    wFL:P(2,-4,0),wFTL:P(-6,-19,0),wFTR:P(-6,19,0),wFR:P(2,4,0),wRL:P(-12,-4,0),wRR:P(-12,4,0),wTL:P(-11,-19,0),wTR:P(-11,19,0),
    tFL:P(-19,-3,0),tFTL:P(-24,-10,0),tFTR:P(-24,10,0),tFR:P(-19,3,0),tRL:P(-25,-3,0),tRR:P(-25,3,0),tTL:P(-26,-10,0),tTR:P(-26,10,0),
    finB:P(-15,0,3),finT1:P(-21,0,13),finT2:P(-25,0,13),finB2:P(-24,0,3)};
   if(Object.values(V).some(q=>!q||q.f<12))return 0;
   const ctr=proj(o.x,o.y,zBase+2);if(!ctr)return 0;
   let acc='#2563eb';if(isAirliner){acc=['#2563eb','#dc2626','#059669','#d97706','#7c3aed'][Math.floor(hash(o.x,o.y)*5)%5];color='#eef1f4'}
   const visL=(-rx)*(camX-o.x)+(-ry)*(camY-o.y)>0,visR=-visL;
   const frontVis=fx*(camX-o.x)+fy*(camY-o.y)>0;
   items.push({d:ctr.f,fn:()=>{
    polyJ([V.wFL,V.wFTL,V.wTL,V.wRL],shade(color,.82));
    polyJ([V.wFR,V.wRR,V.wTR,V.wFTR],shade(color,.82));
    polyJ([V.tFL,V.tFTL,V.tTL,V.tRL],shade(color,.75));
    polyJ([V.tFR,V.tRR,V.tTR,V.tFTR],shade(color,.75));
    if(visL)polyJ([V.nose,V.fL,V.mL,V.rL,V.tail],shade(color,.78));
    if(visR)polyJ([V.nose,V.tail,V.rR,V.mR,V.fR],shade(color,.92));
    polyJ([V.nose,V.fR,V.mR,V.rR,V.tail,V.rL,V.mL,V.fL],shade(color,1.07));
    g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=clamp(ctr.sc*1.2,.7,4);g.beginPath();g.moveTo(V.nose.sx,V.nose.sy);g.lineTo(V.tail.sx,V.tail.sy);g.stroke();
     if(isPolice){
      polyJ([P(22,-1.6,3.4),P(-20,-1.6,2.6),P(-20,1.6,2.6),P(22,1.6,3.4)],'#2c4f8e');
      polyJ([P(-4,-18,1),P(-7,-18,1),P(-10,-10,1),P(-7,-10,1)],'#2c4f8e');
      polyJ([P(-4,18,1),P(-7,18,1),P(-10,10,1),P(-7,10,1)],'#2c4f8e');
      const bl2=Math.floor(clock/180)%2===0;
      const nav2=(qq,col,r2)=>{if(qq){g.globalAlpha=.45;g.fillStyle=col;g.beginPath();g.arc(qq.sx,qq.sy,r2*2.2,0,TAU);g.fill();g.globalAlpha=1;g.fillStyle=col;g.beginPath();g.arc(qq.sx,qq.sy,r2,0,TAU);g.fill()}};
      const s1=P(-8,-19,1),s2=P(-8,19,1),s3=P(-25,0,13);
      if(s1)nav2(s1,bl2?'#ff4030':'#2860c8',clamp(2.2*s1.sc,1,9));
      if(s2)nav2(s2,bl2?'#2860c8':'#ff4030',clamp(2.2*s2.sc,1,9));
      if(s3)nav2(s3,bl2?'#ffffff':'#ffb02e',clamp(1.8*s3.sc,.8,7));
      const t1=P(12,0,3.8),t2=P(-14,0,3);
      if(t1&&t2){let ang3=Math.atan2(t2.sy-t1.sy,t2.sx-t1.sx);if(ang3>Math.PI/2||ang3<-Math.PI/2)ang3+=Math.PI;g.save();g.translate((t1.sx+t2.sx)/2,(t1.sy+t2.sy)/2);g.rotate(ang3);g.fillStyle='#ffffff';g.font='bold '+clamp(ctr.sc*4,3,15)+'px Arial';g.textAlign='center';g.fillText('POLICE',0,0);g.textAlign='left';g.restore()}
     }
    polyJ([V.canF,V.canFR,V.canBR,V.canBL,V.canFL],'#1d2f45');
     if(isAirliner){
      polyJ([P(18,-4.4,2.6),P(-16,-4.4,2.8),P(-16,-4.9,1.6),P(18,-4.9,1.6)],acc);
      polyJ([P(18,4.9,1.6),P(-16,4.9,1.6),P(-16,4.4,2.8),P(18,4.4,2.6)],acc);
      for(let sd of[-1,1])for(let wp2 of[10,2,-6,-14]){const wq=P(wp2,sd*4.6,3.4);if(wq){g.fillStyle='#223140';g.beginPath();g.arc(wq.sx,wq.sy,clamp(1.1*wq.sc,.7,4.5),0,TAU);g.fill()}}
      for(let sd of[-1,1]){const eq2=P(-3,sd*9,0);if(eq2){g.fillStyle='#39424a';g.beginPath();g.ellipse(eq2.sx,eq2.sy,clamp(3.4*eq2.sc,1.2,13),clamp(2.2*eq2.sc,.9,9),0,0,TAU);g.fill();g.fillStyle='#10151b';g.beginPath();g.ellipse(eq2.sx,eq2.sy,clamp(1.8*eq2.sc,.8,8),clamp(1.2*eq2.sc,.6,5),0,0,TAU);g.fill()}}
     }
    polyJ([P(11,-1.4,6.8),P(11,.6,6.8),P(3,.6,6.2),P(3,-1.4,6.2)],'rgba(255,255,255,.35)');
    polyJ([V.finB,V.finT1,V.finT2,V.finB2],isAirliner?acc:shade(color,.7));
    for(let sd of[-1,1]){const iq=P(16,sd*4.6,1);if(iq){g.fillStyle='#141a20';g.beginPath();g.ellipse(iq.sx,iq.sy,clamp(2.2*iq.sc,.8,9),clamp(1.5*iq.sc,.6,6),0,0,TAU);g.fill()}}
    if(frontVis){const nq=P(25,0,0);if(nq){g.fillStyle='#141a20';g.beginPath();g.ellipse(nq.sx,nq.sy,clamp(2.4*nq.sc,.8,10),clamp(1.8*nq.sc,.6,7),0,0,TAU);g.fill()}}
    const bq=P(-25,0,1);
    if(bq&&Math.abs(o.v||0)>.5){const fl=1+Math.sin(clock/60+o.x*.05)*.25;g.globalAlpha=.85;g.fillStyle='#ff9a3c';g.beginPath();g.ellipse(bq.sx,bq.sy,clamp(3.2*bq.sc*fl,1.2,14),clamp(2*bq.sc*fl,.9,9),0,0,TAU);g.fill();g.fillStyle='#ffe08a';g.beginPath();g.ellipse(bq.sx,bq.sy,clamp(1.7*bq.sc*fl,.8,8),clamp(1.1*bq.sc*fl,.6,5),0,0,TAU);g.fill();g.globalAlpha=1}
    const nav=(qq,col)=>{if(qq){g.fillStyle=col;g.beginPath();g.arc(qq.sx,qq.sy,clamp(1.5*qq.sc,.8,6),0,TAU);g.fill()}};
    nav(V.wFTL,'#ff4030');nav(V.wFTR,'#3ddc68');nav(V.finT1,Math.floor(clock/500)%2?'#ffffff':'#8b949a');
   }});
   return ctr.f;
  }
  function shipMesh(o,color,isPolice=false){
   const fx=Math.cos(o.a),fy=Math.sin(o.a),rx=-fy,ry=fx;
   const P=(lf,lr,z)=>proj(o.x+fx*lf+rx*lr,o.y+fy*lf+ry*lr,z);
   const deck=[[30,0,6],[16,11,6],[-20,11,6],[-26,8,6],[-26,-8,6],[-20,-11,6],[16,-11,6]].map(q=>P(q[0],q[1],q[2]));
   const hullB=[[28,0,0],[14,9,0],[-18,9,0],[-24,7,0],[-24,-7,0],[-18,-9,0],[14,-9,0]].map(q=>P(q[0],q[1],q[2]));
   if(deck.some(q=>!q||q.f<12)||hullB.some(q=>!q))return 0;
   const ctr=proj(o.x,o.y,3);if(!ctr)return 0;
   items.push({d:ctr.f,fn:()=>{
    for(let i=0;i<7;i++){const j=(i+1)%7;polyJ([hullB[i],hullB[j],deck[j],deck[i]],i%2?shade(color,.8):shade(color,.68))}
    polyJ(deck,shade(color,1.06));
    if(isPolice){polyJ([deck[1],deck[2],hullB[2],hullB[1]],'#2c4f8e');polyJ([deck[5],deck[6],hullB[6],hullB[5]],'#2c4f8e')}
    pedBox(o.x-fx*3,o.y-fy*3,o.a,11,7.5,7,'#d8dee2','#9aa7b0',6);
    pedBox(o.x-fx*14,o.y-fy*14,o.a,6,6,5,'#c8d2d8','#8a99a3',6);
    if(!isPolice){const contCols=['#b5524a','#4a7194','#5d8a5f','#c2a44a'];for(let ci=0;ci<3;ci++){const coff=13+ci*6;pedBox(o.x+fx*coff,o.y+fy*coff,o.a,3.5,7.5,4,contCols[ci],shade(contCols[ci],.7),6)}}
    const m1=P(8,0,6),m2=P(8,0,20);
    if(m1&&m2){g.strokeStyle='#39424a';g.lineWidth=clamp(ctr.sc*.8,.7,4);g.beginPath();g.moveTo(m1.sx,m1.sy);g.lineTo(m2.sx,m2.sy);g.stroke();g.fillStyle=Math.floor(clock/500)%2?'#ffffff':'#ffb02e';g.beginPath();g.arc(m2.sx,m2.sy,clamp(1.6*ctr.sc,.8,6),0,TAU);g.fill()}
    const bq=P(29,0,4);if(bq){g.fillStyle='#fff2bc';g.beginPath();g.arc(bq.sx,bq.sy,clamp(1.8*ctr.sc,.8,7),0,TAU);g.fill()}
    for(let sd of[-1,1]){const sp=P(24,sd*11,1);if(sp){g.globalAlpha=.5;g.fillStyle='#eaf7ff';g.beginPath();g.ellipse(sp.sx,sp.sy,clamp(5*sp.sc,1.5,20),clamp(2.4*sp.sc,.9,9),0,0,TAU);g.fill();g.globalAlpha=1}}
    if(isPolice)items.push({d:ctr.f-.01,fn:()=>{
     const bl4=Math.floor(clock/180)%2===0;
     const l1=proj(o.x-fx*3,o.y-fy*3,14.5);
     if(l1){g.globalAlpha=.4;g.fillStyle=bl4?'#ff4030':'#2860c8';g.beginPath();g.arc(l1.sx,l1.sy,clamp(6*ctr.sc,2.5,24),0,TAU);g.fill();g.globalAlpha=1;g.fillStyle=bl4?'#ff5040':'#3a7bff';g.beginPath();g.arc(l1.sx,l1.sy,clamp(2.6*l1.sc,1.2,10),0,TAU);g.fill();g.fillStyle=bl4?'#3a7bff':'#ff5040';g.beginPath();g.arc(l1.sx+clamp(3.5*l1.sc,1.5,12),l1.sy,clamp(2.6*l1.sc,1.2,10),0,TAU);g.fill()}
     const rSide=rx*(camX-o.x)+ry*(camY-o.y)>0;
     const ta=rSide?deck[1]:deck[6],tb=rSide?deck[2]:deck[5];
     if(ta&&tb){let ang4=Math.atan2(tb.sy-ta.sy,tb.sx-ta.sx);if(ang4>Math.PI/2||ang4<-Math.PI/2)ang4+=Math.PI;g.save();g.translate((ta.sx+tb.sx)/2,(ta.sy+tb.sy)/2);g.rotate(ang4);g.fillStyle='#ffffff';g.font='bold '+clamp(ctr.sc*4,3,14)+'px Arial';g.textAlign='center';g.fillText('POLICE',0,0);g.textAlign='left';g.restore()}
    }});
   }});
   return ctr.f;
  }
  if(mode==='ship'){
   g.strokeStyle='rgba(190,235,245,.35)';
  for(let wx=Math.floor((camX-1600)/70)*70;wx<camX+1600;wx+=70)for(let wy=Math.floor((camY-1600)/70)*70;wy<camY+1600;wy+=70){const q1=proj(wx,wy,1),q2=proj(wx+26,wy,1);if(q1&&q2&&q1.f<1500){g.lineWidth=clamp(q1.sc*.8,.6,2.6);g.beginPath();g.moveTo(q1.sx,q1.sy);g.lineTo(q2.sx,q2.sy);g.stroke()}}
  for(let o of s.traffic){const fx=Math.cos(o.a),fy=Math.sin(o.a),rx=-fy,ry=fx,sx3=o.x-fx*28,sy3=o.y-fy*28;quadGround([[sx3+rx*10,sy3+ry*10],[sx3-rx*10,sy3-ry*10],[sx3-fx*78-rx*20,sy3-fy*78-ry*20],[sx3-fx*78+rx*20,sy3-fy*78+ry*20]],'rgba(190,235,245,.20)',1)}
  for(let isl of islands){
   const pts=[];for(let k=0;k<14;k++){const aa=k*Math.PI*2/14;pts.push([isl.x+Math.cos(aa)*(isl.rx+16),isl.y+Math.sin(aa)*(isl.ry+16)])}
   polyJ(pts.map(q=>proj(q[0],q[1],1)),'#dfc99d');
   const pts2=[];for(let k=0;k<14;k++){const aa=k*Math.PI*2/14;pts2.push([isl.x+Math.cos(aa)*isl.rx*.8,isl.y+Math.sin(aa)*isl.ry*.8])}
   polyJ(pts2.map(q=>proj(q[0],q[1],2)),'#77975f');
   const dd=pedBox(isl.x,isl.y,0,35,32,16,'#8d9692','#626d66',2);if(dd)items.push({d:dd,fn:()=>{}});
   for(let k=0;k<7;k++){const aa=k*2.4;tree(isl.x+Math.cos(aa)*isl.rx*.55,isl.y+Math.sin(aa)*isl.ry*.55)}
  }
  for(let stn of boatStations){
    const sq=proj(stn.x,stn.y,0);if(!sq||sq.f>1600)continue;
    const dPlat=pedBox(stn.x,stn.y,0,48,28,5,'#d8dee2','#8a99a3',0);
    const dCan2=pedBox(stn.x,stn.y,0,42,24,3,'#eef2f5','#c73e36',16);
    items.push({d:sq.f,fn:()=>{
     g.strokeStyle='#39424a';g.lineWidth=clamp(sq.sc*.8,.7,4);
     for(let [px4,py4] of [[-36,-20],[36,-20],[36,20],[-36,20]]){const b1=proj(stn.x+px4,stn.y+py4,5),b2=proj(stn.x+px4,stn.y+py4,16);if(b1&&b2){g.beginPath();g.moveTo(b1.sx,b1.sy);g.lineTo(b2.sx,b2.sy);g.stroke()}}
     for(let px5 of[-24,0,24]){const pq=proj(stn.x+px5,stn.y,5);if(pq){g.fillStyle='#c73e36';g.fillRect(pq.sx-clamp(3*pq.sc,1.5,10),pq.sy-clamp(10*pq.sc,3,26),clamp(6*pq.sc,3,20),clamp(10*pq.sc,3,26))}}
    }});
    if(dCan2>0)items.push({d:dCan2,fn:()=>{}});
   }
   rectGround(airport.x,airport.y,0,180,34,'#5a666e',2);
  rectGround(dock.x,dock.y-10,Math.PI/2,95,25,'#8a6a4b',2);
 }else{
  for(let ai=0;ai<13;ai++){const X=ai*S;for(let ys=0;ys<H;ys+=120){const mx3=X,my3=ys+60;const q=proj(mx3,my3,0);if(!q||q.f>2400||Math.abs(q.l)>2800)continue;quadGround([[X-48,ys],[X+48,ys],[X+48,ys+120],[X-48,ys+120]],'#42484d',.5);if(q.f<1200){quadGround([[X-3,ys+12],[X+3,ys+12],[X+3,ys+58],[X-3,ys+58]],'#d4bd76',1);quadGround([[X-46,ys],[X-44,ys],[X-44,ys+120],[X-46,ys+120]],'#ddd8c4',1);quadGround([[X+44,ys],[X+46,ys],[X+46,ys+120],[X+44,ys+120]],'#ddd8c4',1);if(ys%240===0)for(let kx=-40;kx<=40;kx+=16)quadGround([[X+kx,ys+52],[X+kx+7,ys+52],[X+kx+7,ys+64],[X+kx,ys+64]],'#eef0e6',1.2);if(ys%240===120)for(let kx=-40;kx<=40;kx+=16)quadGround([[X+kx,ys+56],[X+kx+7,ys+56],[X+kx+7,ys+68],[X+kx,ys+68]],'#eef0e6',1.2)}}}
  for(let aj=0;aj<11;aj++){const Y=aj*S;for(let xs=0;xs<W;xs+=120){const q=proj(xs+60,Y,0);if(!q||q.f>2400||Math.abs(q.l)>2800)continue;quadGround([[xs,Y-48],[xs+120,Y-48],[xs+120,Y+48],[xs,Y+48]],'#42484d',.5);if(q.f<1200){quadGround([[xs+12,Y-3],[xs+58,Y-3],[xs+58,Y+3],[xs+12,Y+3]],'#d4bd76',1);quadGround([[xs,Y-46],[xs+120,Y-46],[xs+120,Y-44],[xs,Y-44]],'#ddd8c4',1);quadGround([[xs,Y+44],[xs+120,Y+44],[xs+120,Y+46],[xs,Y+46]],'#ddd8c4',1);if(xs%240===0)for(let ky=-40;ky<=40;ky+=16)quadGround([[xs+52,Y+ky],[xs+64,Y+ky],[xs+64,Y+ky+7],[xs+52,Y+ky+7]],'#eef0e6',1.2)}}}
  for(let ai2=0;ai2<13;ai2++){const X2=ai2*S;for(let ys2=60;ys2<H;ys2+=120){
    const sd2=((ai2+ys2/120)%2)?56:-56,lx=X2+sd2,ly=ys2;
    const q0=proj(lx,ly,0);if(!q0||q0.f>1000||Math.abs(q0.l)>1150)continue;
    const ax2=lx-sd2*.22;
    items.push({d:q0.f,fn:()=>{const a0=proj(lx,ly,0),a1=proj(lx,ly,15),a2=proj(ax2,ly,15);if(!a0||!a1||!a2)return;g.strokeStyle='#2b3136';g.lineWidth=clamp(a0.sc*.7,.7,4);g.beginPath();g.moveTo(a0.sx,a0.sy);g.lineTo(a1.sx,a1.sy);g.lineTo(a2.sx,a2.sy);g.stroke();if(dayDarkC>.25){g.globalAlpha=.25+.4*dayDarkC;g.fillStyle='#ffe9a8';g.beginPath();g.arc(a2.sx,a2.sy,clamp(3*a0.sc,1.2,12),0,TAU);g.fill();g.globalAlpha=1;g.fillStyle='#ffedb5';g.beginPath();g.arc(a2.sx,a2.sy,clamp(1.5*a0.sc,.8,6),0,TAU);g.fill()}else{g.fillStyle='#3a4249';g.beginPath();g.arc(a2.sx,a2.sy,clamp(1.4*a0.sc,.7,6),0,TAU);g.fill()}}});
   }}
   for(let aj2=0;aj2<11;aj2++){const Y2=aj2*S;for(let xs2=60;xs2<W;xs2+=120){
    const sd2=((aj2+xs2/120)%2)?56:-56,lx=xs2,ly=Y2+sd2;
    const q0=proj(lx,ly,0);if(!q0||q0.f>1000||Math.abs(q0.l)>1150)continue;
    const ay2=ly-sd2*.22;
    items.push({d:q0.f,fn:()=>{const a0=proj(lx,ly,0),a1=proj(lx,ly,15),a2=proj(lx,ay2,15);if(!a0||!a1||!a2)return;g.strokeStyle='#2b3136';g.lineWidth=clamp(a0.sc*.7,.7,4);g.beginPath();g.moveTo(a0.sx,a0.sy);g.lineTo(a1.sx,a1.sy);g.lineTo(a2.sx,a2.sy);g.stroke();if(dayDarkC>.25){g.globalAlpha=.25+.4*dayDarkC;g.fillStyle='#ffe9a8';g.beginPath();g.arc(a2.sx,a2.sy,clamp(3*a0.sc,1.2,12),0,TAU);g.fill();g.globalAlpha=1;g.fillStyle='#ffedb5';g.beginPath();g.arc(a2.sx,a2.sy,clamp(1.5*a0.sc,.8,6),0,TAU);g.fill()}else{g.fillStyle='#3a4249';g.beginPath();g.arc(a2.sx,a2.sy,clamp(1.4*a0.sc,.7,6),0,TAU);g.fill()}}});
   }}
   for(let ai3=1;ai3<12;ai3++)for(let aj3=1;aj3<10;aj3++){
    const lx=ai3*S+54,ly=aj3*S+54,q0=proj(lx,ly,0);if(!q0||q0.f>1100||Math.abs(q0.l)>1200)continue;
    const ph=(ai3*3+aj3*5)%9;
    items.push({d:q0.f,fn:()=>{const a0=proj(lx,ly,0),a1=proj(lx,ly,13);if(!a0||!a1)return;g.strokeStyle='#242a30';g.lineWidth=clamp(a0.sc*.8,.7,4);g.beginPath();g.moveTo(a0.sx,a0.sy);g.lineTo(a1.sx,a1.sy);g.stroke();const bw=clamp(3*a0.sc,2,13),bh=bw*2.6;rect(a1.sx-bw/2,a1.sy-bh,bw,bh,2,'#171c21');const cyc=(clock/1000+ph)%8,act=cyc<3.5?'#3ddc68':cyc<4.2?'#ffb02e':'#ff4030';const cols3=['#ff4030','#ffb02e','#3ddc68'];for(let di=0;di<3;di++){g.globalAlpha=cols3[di]===act?1:.22;g.fillStyle=cols3[di];g.beginPath();g.arc(a1.sx,a1.sy-bh+bh*(di+.5)/3,clamp(bw*.26,.7,4),0,TAU);g.fill()}g.globalAlpha=1}});
   }
   const lakePtsS=[],lakePtsW=[];for(let lk=0;lk<18;lk++){const aa2=lk*Math.PI*2/18;lakePtsS.push(proj(lake.x+Math.cos(aa2)*(lake.rx+16),lake.y+Math.sin(aa2)*(lake.ry+16),1));lakePtsW.push(proj(lake.x+Math.cos(aa2)*lake.rx,lake.y+Math.sin(aa2)*lake.ry,1.5))}
   polyJ(lakePtsS,'#d8c9a0');polyJ(lakePtsW,'#2b7fa3');
   for(let stn of stations){
    const sq=proj(stn.x,stn.y,0);if(!sq||sq.f>1600)continue;
    const dCan=pedBox(stn.x,stn.y,0,38,26,3,'#eef2f5','#c73e36',15);
    items.push({d:sq.f,fn:()=>{
     g.strokeStyle='#39424a';g.lineWidth=clamp(sq.sc*.8,.7,4);
     for(let [px4,py4] of [[-30,-20],[30,-20],[30,20],[-30,20]]){const b1=proj(stn.x+px4,stn.y+py4,0),b2=proj(stn.x+px4,stn.y+py4,15);if(b1&&b2){g.beginPath();g.moveTo(b1.sx,b1.sy);g.lineTo(b2.sx,b2.sy);g.stroke()}}
     for(let px5 of[-20,0,20]){const pq=proj(stn.x+px5,stn.y,0);if(pq){g.fillStyle='#c73e36';g.fillRect(pq.sx-clamp(3*pq.sc,1.5,10),pq.sy-clamp(9*pq.sc,3,26),clamp(6*pq.sc,3,20),clamp(9*pq.sc,3,26))}}
    }});
    if(dCan>0)items.push({d:dCan,fn:()=>{}});
   }
   rectGround(airport.x,airport.y-airport.hh-22,0,40,22,'#6b7280',.8);
   rectGround(airport.x,airport.y,0,airport.hw,airport.hh,'#454b4f',1);
  for(let rx2=airport.x-airport.hw+42;rx2<airport.x+airport.hw-40;rx2+=34)quadGround([[rx2,airport.y-2],[rx2+20,airport.y-2],[rx2+20,airport.y+2],[rx2,airport.y+2]],'#f2f2ea',2);
  rectGround(dock.x,dock.y-10,Math.PI/2,95,25,'#8a6a4b',1);
  if(mode!=='ship'){const dd=pedBox(airport.x+40,airport.y-92,0,235,26,14,'#9aa7ad','#5f6a70',0);if(dd>0)items.push({d:dd,fn:()=>{}});jetMesh({x:airport.x-150,y:airport.y-92,a:Math.PI/2,v:0},'#cfd8de',0);jetMesh({x:airport.x+250,y:airport.y-90,a:-Math.PI/2,v:0},'#c3ccd2',0)}
  const pal=cityIdx?pal2:pal1;
  for(let b of blocks){
   if(inLakeBlock(b))continue;const ccx=b.x+b.w/2,ccy=b.y+b.h/2,qq=proj(ccx,ccy,0);
   quadGround([[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]],b.type===7?'#648353':b.destroyed?'#6b6259':'#bdbdb4',.7);
   if(!qq||qq.f>3400)continue;
   if(b.destroyed){for(let k=0;k<4;k++){const ox2=(hash(b.x+k*17,b.y-k*9)-.5)*70,oy2=(hash(b.y+k*13,b.x+k*5)-.5)*70,dd3=pedBox(ccx+ox2,ccy+oy2,hash(k,b.x)*3,9+hash(k,b.y)*7,7+hash(b.y,k)*6,3+hash(k*3,b.x)*4,'#7a7166','#544c44',0);if(dd3>0)items.push({d:dd3,fn:()=>{}})}continue}
    if(b.type===7){for(let [px3,py3,prx,pry] of [[b.x+27,b.y+27,13,9],[b.x+74,b.y+27,8,6],[b.x+26,b.y+70,11,7],[b.x+74,b.y+70,8,6]]){const pts=[];for(let k9=0;k9<8;k9++){const aa=k9*Math.PI/4;pts.push([px3+Math.cos(aa)*prx,py3+Math.sin(aa)*pry])}quadGround(pts,'#5f97ad',1.2)}for(let k=0;k<3;k++)tree(b.x+24+k*38,b.y+58);continue}
   const ht2=26+b.type*14,topC=pal[b.type];
   const dd=pedBox(ccx,ccy,0,b.w/2-16,b.h/2-16,ht2,shade(topC,1.08),shade(topC,.85),0,(G,T,WP)=>{
    const facesB=[[G[0],G[1],T[1],T[0]],[G[1],G[2],T[2],T[1]],[G[2],G[3],T[3],T[2]],[G[3],G[0],T[0],T[3]]];
     const normalsB=[[1,0],[0,1],[-1,0],[0,-1]],floors=Math.max(2,Math.round(ht2/9)),colsB=6;
     for(let i=0;i<4;i++){
      const j=(i+1)%4;
      if(normalsB[i][0]*(camX-(WP[i][0]+WP[j][0])/2)+normalsB[i][1]*(camY-(WP[i][1]+WP[j][1])/2)<=0)continue;
      const f=facesB[i];
      faceQuad(f,.02,.02,.98,.14,'rgba(0,0,0,.18)');
      faceQuad(f,.05,.03,.95,.13,'#1d2f45');
      for(let mx2=1;mx2<6;mx2++)faceLine(f,mx2/6,.03,mx2/6,.13,'rgba(255,255,255,.25)',clamp(G[0].sc*.5,.5,2.5));
      faceQuad(f,.03,.14,.97,.18,['#a34a3c','#3f6d8e','#b08a3e','#5d7d5a'][b.type%4]);
      {const sp1=bilQ(f,.5,.16),sp2=bilQ(f,.56,.16);let ang6=Math.atan2(sp2.sy-sp1.sy,sp2.sx-sp1.sx);if(ang6>Math.PI/2||ang6<-Math.PI/2)ang6+=Math.PI;g.save();g.translate(sp1.sx,sp1.sy);g.rotate(ang6);g.fillStyle='#ffffff';g.font='bold '+clamp(G[0].sc*4.5,4,15)+'px Arial';g.textAlign='center';g.fillText(['CAFE','SHOP','BAKERY','BOOKS','PIZZA'][Math.floor(hash(b.x,b.y)*5)%5],0,0);g.textAlign='left';g.restore()}
      faceLine(f,0,.97,1,.97,'rgba(255,255,255,.35)',clamp(G[0].sc*.7,.6,3));
      if(i===1||i===2){faceQuad(f,.42,.02,.58,.30,'#2b2118');faceQuad(f,.40,.30,.60,.34,'#5d4a3a')}
      for(let r=0;G[0].sc>.35&&r<floors;r++)for(let c2=0;c2<colsB;c2++){
       const u0=.07+c2*.145,u1=u0+.085,v0=.20+r*(.72/floors),v1=v0+Math.min(.11,.55/floors);
       const wh=hash(b.x*3+r*17+c2*31,b.y+c2*7+r*13);
       const wc=(dayDarkC>.3&&wh<.42)?(wh<.2?'#ffd98a':'#ffbf66'):(wh<.14?'#d8e6ea':wh<.55?'#54707f':'#2c4f62');
       faceQuad(f,u0,v0,u1,v1,wc);
      }
      for(let c2=1;c2<colsB;c2++)faceLine(f,c2*.145,.15,c2*.145,.92,'rgba(0,0,0,.15)',clamp(G[0].sc*.4,.5,1.6));
     }
    const rq=(x1,y1,x2,y2,z2,col)=>polyJ([proj(x1,y1,z2),proj(x2,y1,z2),proj(x2,y2,z2),proj(x1,y2,z2)],col);
     if(hash(b.x,b.y)>.55){rq(ccx-28,ccy-20,ccx-9,ccy-8,ht2,'#7c8890');rq(ccx-24,ccy-16,ccx-13,ccy-12,ht2+4,'#39434a')}
    if(hash(b.y,b.x)>.8){const wq=proj(ccx+26,ccy+18,ht2+10);if(wq){g.fillStyle='#8a6a55';g.beginPath();g.arc(wq.sx,wq.sy,clamp(5*wq.sc,1,24),0,TAU);g.fill();const lb=proj(ccx+26,ccy+18,ht2);if(lb){g.strokeStyle='#6e5643';g.lineWidth=clamp(wq.sc*.8,.6,4);g.beginPath();g.moveTo(wq.sx,wq.sy);g.lineTo(lb.sx,lb.sy);g.stroke()}}}
   });
   if(dd>0)items.push({d:dd,fn:()=>{}});
  }
 }
 if(mode!=='ship'){
  items.push({d:0,fn:()=>{jetMesh({x:plane.x,y:plane.y,a:0,v:0},'#dfe5ea',0);jetMesh({x:plane2.x,y:plane2.y,a:0,v:0},'#dfe5ea',0);}});
 }
 if(mode==='jet')for(let gt of (s.groundTargets||[])){
  const isTk=gt.tank;
  const dd=isTk?pedBox(gt.x,gt.y,gt.a,22,13,13,'#5d6b52','#3f4a37',0,(G,T,WP)=>{
   const tq=proj(gt.x,gt.y,(isTk?13:11)+3);if(!tq)return;if(isTk)tankDetail(gt,G,T,WP,13);
   if(isTk){const tp2={x:s.p.x,y:s.p.y},aa=Math.atan2(tp2.y-gt.y,tp2.x-gt.x),eq=proj(gt.x+Math.cos(aa)*24,gt.y+Math.sin(aa)*24,15);if(eq){g.strokeStyle='#2b3324';g.lineWidth=clamp(3*tq.sc,1,9);g.beginPath();g.moveTo(tq.sx,tq.sy);g.lineTo(eq.sx,eq.sy);g.stroke();g.fillStyle='#39452f';g.beginPath();g.arc(tq.sx,tq.sy,clamp(4*tq.sc,1,16),0,TAU);g.fill();const fx3=Math.cos(gt.a),fy3=Math.sin(gt.a),rx3=-fy3,ry3=fx3,fcs3=[[G[1],G[2],T[2],T[1]],[G[3],G[0],T[0],T[3]]];for(let fi3=1;fi3<4;fi3+=2){const fj3=(fi3+1)%4,fn3=fi3===1?[rx3,ry3]:[-rx3,-ry3];if(fn3[0]*(camX-(WP[fi3][0]+WP[fj3][0])/2)+fn3[1]*(camY-(WP[fi3][1]+WP[fj3][1])/2)<=0)continue;const ff3=fcs3[fi3===1?0:1];faceLine(ff3,0,.35,1,.35,'rgba(0,0,0,.45)',clamp(tq.sc*.8,.6,4));for(let uu3 of[.2,.4,.6,.8])faceLine(ff3,uu3,.12,uu3,.45,'rgba(0,0,0,.4)',clamp(tq.sc*.5,.5,2.5))}}}
   else{const bl=Math.floor(clock/180)%2===0;g.fillStyle=bl?'#ff3030':'#2860c8';g.beginPath();g.arc(tq.sx,tq.sy,clamp(2.4*tq.sc,1,11),0,TAU);g.fill();vehDetail(gt,G,T,WP,false)}}):carMesh(gt,'#eef2f5',true);
  if(dd>0)items.push({d:dd,fn:()=>{}});
 }
 for(let o of s.traffic){
  let dd=0;
  if(mode==='jet')dd=jetShape(o,o.color,false,true);
  else if(mode==='ship')dd=shipMesh(o,o.color);
  else dd=carMesh(o,o.color,false);
  if(dd>0)items.push({d:dd,fn:()=>{}});
 }
 for(let e of s.enemies){
  let dd=0;
  if(e.type===2)dd=pedBox(e.x,e.y,e.a,17,17,14,'#85969d','#263238',0,(G,T)=>{const tq=proj(e.x,e.y,17);if(tq){const eq=proj(e.x+Math.cos(angle(e,p))*30,e.y+Math.sin(angle(e,p))*30,17);if(eq){g.strokeStyle='#1c2126';g.lineWidth=clamp(3*tq.sc,1,9);g.beginPath();g.moveTo(tq.sx,tq.sy);g.lineTo(eq.sx,eq.sy);g.stroke()}}});
  else if(mode==='jet')dd=jetShape(e,e.type===1?'#788067':'#d5dde4',e.type===0);
  else if(mode==='ship')dd=shipMesh(e,'#d5dde4',e.type===0);
  else if(e.type===1)dd=pedBox(e.x,e.y,e.a,22,13,13,'#5d6b52','#3f4a37',0,(G,T,WP)=>{const tq=proj(e.x,e.y,16);if(tq){const eq=proj(e.x+Math.cos(angle(e,p))*26,e.y+Math.sin(angle(e,p))*26,16);if(eq){g.strokeStyle='#2b3324';g.lineWidth=clamp(3*tq.sc,1,9);g.beginPath();g.moveTo(tq.sx,tq.sy);g.lineTo(eq.sx,eq.sy);g.stroke();g.fillStyle='#39452f';g.beginPath();g.arc(tq.sx,tq.sy,clamp(4*tq.sc,1,16),0,TAU);g.fill();tankDetail(e,G,T,WP,13)}}});
  else dd=carMesh(e,'#eef2f5',true);
  if(dd>0)items.push({d:dd,fn:()=>{}});
 }
 items.sort((u,v)=>v.d-u.d);
 for(let it of items)it.fn();
 if(s.mission){
  const ptsR=mode==='car'?route(p,s.mission):[p,s.mission];
  g.strokeStyle='#389dffcc';g.lineJoin='round';
  for(let i=1;i<ptsR.length;i++){const q1=proj(ptsR[i-1].x,ptsR[i-1].y,1),q2=proj(ptsR[i].x,ptsR[i].y,1);if(q1&&q2){g.lineWidth=clamp(q1.sc*3,1.2,8);g.beginPath();g.moveTo(q1.sx,q1.sy);g.lineTo(q2.sx,q2.sy);g.stroke()}}
  const mq=proj(s.mission.x,s.mission.y,1);
  if(mq){const rx3=23*mq.sc,ry3=rx3*clamp(camH/Math.hypot(mq.f,camH),.08,1);g.strokeStyle='#389dff';g.lineWidth=clamp(2*mq.sc,1,6);g.beginPath();g.ellipse(mq.sx,mq.sy,rx3,ry3,0,0,TAU);g.stroke()}
 }
 for(let sc3 of (s.scorch||[])){const ptsS=[];for(let k3=0;k3<12;k3++){const aa3=k3*Math.PI*2/12;ptsS.push(proj(sc3.x+Math.cos(aa3)*sc3.r,sc3.y+Math.sin(aa3)*sc3.r*.62,1))}g.globalAlpha=clamp(sc3.life/sc3.max,0,1)*.5;polyJ(ptsS,'#141210');g.globalAlpha=1}
  for(let q of s.skids){const qq=proj(q.x,q.y,1);if(qq){g.globalAlpha=Math.min(.5,q.life/420*.5);g.fillStyle='#1d2124';g.beginPath();g.ellipse(qq.sx,qq.sy,clamp(3*qq.sc,.8,10),clamp(3*qq.sc*.3,.4,4),0,0,TAU);g.fill()}}g.globalAlpha=1;
 for(let q of s.wake){const q1=proj(q.x,q.y,1),q2=proj(q.x-Math.cos(q.a-.5)*24,q.y-Math.sin(q.a-.5)*24,1),q3=proj(q.x-Math.cos(q.a+.5)*24,q.y-Math.sin(q.a+.5)*24,1);if(q1&&q2&&q3){g.globalAlpha=Math.max(0,q.life/110)*.45;g.strokeStyle='#dff8ff';g.lineWidth=1.4;g.beginPath();g.moveTo(q1.sx,q1.sy);g.lineTo(q2.sx,q2.sy);g.moveTo(q1.sx,q1.sy);g.lineTo(q3.sx,q3.sy);g.stroke();g.globalAlpha=1}}
 s.shots.forEach(q=>{const zz=mode==='jet'?camH-8:12,qq=proj(q.x,q.y,zz),qp=proj(q.x-q.vx*2.6,q.y-q.vy*2.6,zz);if(qq){if(qp){g.strokeStyle=q.bad?'#ff754f':'#ffe38a';g.lineWidth=clamp(qq.sc*1.3,1.8,5);g.beginPath();g.moveTo(qp.sx,qp.sy);g.lineTo(qq.sx,qq.sy);g.stroke()}g.fillStyle=q.bad?'#ff754f':'#fff3b5';g.beginPath();g.arc(qq.sx,qq.sy,clamp((q.bad?5:3)*qq.sc,2.2,10),0,TAU);g.fill()}});
 for(let b of s.bombs){
  const f=b.t/b.dur,tq=proj(b.tx,b.ty,1);
  if(tq){const rx3=(10+f*14)*tq.sc,ry3=rx3*clamp(camH/Math.hypot(tq.f,camH),.08,1);g.globalAlpha=.7;g.strokeStyle='#ff5040';g.lineWidth=clamp(2*tq.sc,1,5);g.beginPath();g.ellipse(tq.sx,tq.sy,rx3,ry3,0,0,TAU);g.stroke();g.globalAlpha=1}
  const bx=b.x+(b.tx-b.x)*f,by=b.y+(b.ty-b.y)*f,bq=proj(bx,by,(1-f*f)*(camH-4));
  if(bq){g.fillStyle='#20262b';g.beginPath();g.ellipse(bq.sx,bq.sy,clamp((5+f*9)*bq.sc,2,26),clamp((3.5+f*6)*bq.sc,1.4,18),(aa-p.a)+b.t*.3,0,TAU);g.fill()}
 }
 for(let r of s.rings){const rq=proj(r.x,r.y,1);if(rq){const ry3=r.r*rq.sc*clamp(camH/Math.hypot(rq.f,camH),.08,1);g.globalAlpha=clamp(r.life/r.max,0,1)*.8;g.strokeStyle='#ffb33f';g.lineWidth=clamp(3*rq.sc,1,7);g.beginPath();g.ellipse(rq.sx,rq.sy,r.r*rq.sc,ry3,0,0,TAU);g.stroke();g.globalAlpha=1}}
 for(let e of s.explosions){const eq=proj(e.x,e.y,18);if(!eq)continue;const f=1-e.life/e.max;g.globalAlpha=1-f;g.fillStyle='#e76b2d';g.beginPath();g.arc(eq.sx,eq.sy,clamp((8+f*45)*eq.sc,2,150),0,TAU);g.fill();g.fillStyle='#ffb33f';g.beginPath();g.arc(eq.sx,eq.sy,clamp((8+f*45)*eq.sc*.65,1,100),0,TAU);g.fill();g.fillStyle='#fff1b5';g.beginPath();g.arc(eq.sx,eq.sy,clamp((8+f*45)*eq.sc*.35,1,60),0,TAU);g.fill();g.globalAlpha=1}
 for(let q of s.smoke){const qq=proj(q.x,q.y,mode==='jet'?camH-10:14);if(qq){g.globalAlpha=(q.contrail?.18:.26)*clamp(q.life/q.max,0,1);g.fillStyle=q.contrail?'#ffffff':'#9aa0a3';g.beginPath();g.arc(qq.sx,qq.sy,clamp(q.r*qq.sc,1,44),0,TAU);g.fill()}}g.globalAlpha=1;
 for(let q of s.sparks){const qq=proj(q.x,q.y,14);if(qq){g.globalAlpha=clamp(q.life/24,0,1);g.fillStyle='#ffd27a';g.beginPath();g.arc(qq.sx,qq.sy,clamp(1.8*qq.sc,1,5),0,TAU);g.fill()}}g.globalAlpha=1;
}
function drawCockpit(s){
 const p=s.p,a=cars[selected],Wc=c.width,Hc=c.height,dh=Hc*.27,st=p._steer||0;
 const maxV=a.speed*(mode==='jet'?1.65:mode==='ship'?1.2:1),topV=a.kph*(mode==='jet'?3:mode==='ship'?.64:1),sp=Math.round(Math.abs(p.v)/maxV*topV),frac=clamp(Math.abs(p.v)/maxV,0,1);
 function gauge(x,y,r,f,label){g.fillStyle='#0b0e12';g.beginPath();g.arc(x,y,r,0,TAU);g.fill();g.strokeStyle='#8b949c';g.lineWidth=2;g.stroke();g.strokeStyle='#c8cfd4';for(let i=0;i<=10;i++){const aa=-Math.PI*.75+i*(Math.PI*1.5/10);g.beginPath();g.moveTo(x+Math.cos(aa)*(r-4),y+Math.sin(aa)*(r-4));g.lineTo(x+Math.cos(aa)*(r-9),y+Math.sin(aa)*(r-9));g.stroke()}const na=-Math.PI*.75+f*Math.PI*1.5;g.strokeStyle='#e5483c';g.lineWidth=3;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(na)*(r-6),y+Math.sin(na)*(r-6));g.stroke();g.fillStyle='#dfe5ea';g.beginPath();g.arc(x,y,3,0,TAU);g.fill();g.font='bold 10px Arial';g.textAlign='center';g.fillText(label,x,y+r-2);g.textAlign='left'}
 poly([[0,0],[150,0],[70,dh+70],[0,dh+120]],'#10151bcc');poly([[Wc,0],[Wc-150,0],[Wc-70,dh+70],[Wc,dh+120]],'#10151bcc');
 let shade=g.createLinearGradient(0,0,0,90);shade.addColorStop(0,'rgba(0,0,0,.45)');shade.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=shade;g.fillRect(0,0,Wc,90);
   poly([[Wc*.15,0],[Wc*.35,0],[Wc*.2,90],[Wc*.05,90]],'rgba(255,255,255,.06)');poly([[Wc*.55,0],[Wc*.65,0],[Wc*.58,90],[Wc*.5,90]],'rgba(255,255,255,.045)');g.fillStyle='#ffffffd9';g.font='bold 13px Arial';g.textAlign='center';g.fillText('COCKPIT VIEW — PRESS A FOR TOP VIEW · HOLD F/CLICK TO FIRE',Wc/2,60);
   if(s.time<s.shieldUntil){g.strokeStyle=`rgba(110,220,255,${.55+.3*Math.sin(clock/90)})`;g.lineWidth=5;g.strokeRect(6,6,Wc-12,Hc-12);g.fillStyle='#9fe8ff';g.font='bold 15px Arial';g.textAlign='center';g.fillText('SHIELD '+Math.ceil((s.shieldUntil-s.time)/1000)+'s',Wc/2,82);g.textAlign='left'}g.textAlign='left';
 rect(Wc/2-52,12,104,26,8,'#141a20e6');rect(Wc/2-46,17,92,16,5,'#3d5a6b');
 if(mode==='jet'){
 g.save();g.translate(Wc/2,Hc*.42);g.rotate(-st*.25);
 g.strokeStyle='#5eff8a';g.lineWidth=2;for(let i=-2;i<=2;i++){const wdt=i===0?90:56;g.beginPath();g.moveTo(-wdt/2,i*22);g.lineTo(wdt/2,i*22);g.stroke()}
 g.beginPath();g.moveTo(-24,0);g.lineTo(-6,0);g.lineTo(0,8);g.lineTo(6,0);g.lineTo(24,0);g.stroke();g.restore();
 g.font='bold 17px Arial';g.fillStyle='#5eff8a';g.fillText('SPD '+sp,Wc/2-190,Hc*.36);g.fillText('HDG '+String(Math.round(((p.a*180/Math.PI)%360+360)%360)).padStart(3,'0'),Wc/2+120,Hc*.36);
 g.fillStyle='#ffb02e';g.font='bold 13px Arial';g.fillText('BOMB '+(s.bombReady&&s.time<s.bombReady?Math.ceil((s.bombReady-s.time)/1000)+'s':'READY'),Wc/2-70,Hc*.36+22);
 poly([[0,Hc],[0,Hc-dh*.62],[Wc*.22,Hc-dh*.28],[Wc*.78,Hc-dh*.28],[Wc,Hc-dh*.62],[Wc,Hc]],'#12181f');
 rect(Wc*.16,Hc-dh*.52,110,64,6,'#0a2e22');rect(Wc*.16+8,Hc-dh*.52+8,94,4,1,'#5eff8a');rect(Wc*.16+8,Hc-dh*.52+20,70,4,1,'#5eff8a');rect(Wc*.16+8,Hc-dh*.52+34,84,4,1,'#ffb02e');
 rect(Wc*.72,Hc-dh*.52,110,64,6,'#2e1f08');rect(Wc*.72+8,Hc-dh*.52+10,94,4,1,'#ffb02e');rect(Wc*.72+8,Hc-dh*.52+24,60,4,1,'#5eff8a');
 const sx=Wc*.5+st*26,sy=Hc-dh*.30-(keys.ArrowUp?10:0);g.strokeStyle='#2b3238';g.lineWidth=7;g.beginPath();g.moveTo(Wc*.5,Hc-dh*.08);g.lineTo(sx,sy);g.stroke();circle(sx,sy,9,'#39424a');rect(sx-10,sy-14,20,8,3,'#c23b31');
 }else if(mode==='ship'){
 g.fillStyle='#131e29';g.fillRect(Wc*.3,0,16,Hc*.44);g.fillRect(Wc*.52,0,16,Hc*.44);g.fillRect(Wc*.74,0,16,Hc*.44);g.fillRect(0,0,Wc,10);
 let sg=g.createLinearGradient(0,Hc-dh,0,Hc);sg.addColorStop(0,'#1d2c3d');sg.addColorStop(1,'#0c141f');rect(0,Hc-dh,Wc,dh,0,sg);
 rect(0,Hc-dh,Wc,6,0,'#7d8b96');
 g.save();g.translate(Wc*.36,Hc-dh*.42);g.rotate(st*2.2);g.strokeStyle='#8a6a4b';g.lineWidth=7;g.beginPath();g.arc(0,0,44,0,TAU);g.stroke();for(let i=0;i<5;i++){const aa=i*TAU/5;g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(aa)*54,Math.sin(aa)*54);g.stroke()}g.fillStyle='#5d4832';g.beginPath();g.arc(0,0,10,0,TAU);g.fill();g.restore();
 circle(Wc*.5,Hc-dh*.48,24,'#c9a45c');circle(Wc*.5,Hc-dh*.48,18,'#f2e7c9');g.fillStyle='#223140';g.font='bold 12px Arial';g.textAlign='center';g.fillText(Math.round(((p.a*180/Math.PI)%360+360)%360)+'°',Wc*.5,Hc-dh*.48+4);g.textAlign='left';
 circle(Wc*.76,Hc-dh*.44,46,'#06231a');g.strokeStyle='#2e7d5b';g.lineWidth=1.5;for(let rr of[16,30,44]){g.beginPath();g.arc(Wc*.76,Hc-dh*.44,rr,0,TAU);g.stroke()}const ra=clock/600;g.strokeStyle='#5eff8a';g.lineWidth=3;g.beginPath();g.moveTo(Wc*.76,Hc-dh*.44);g.lineTo(Wc*.76+Math.cos(ra)*44,Hc-dh*.44+Math.sin(ra)*44);g.stroke();circle(Wc*.76+22,Hc-dh*.44-14,3,'#ffb02e');circle(Wc*.76-18,Hc-dh*.44+20,3,'#ffb02e');
 const tg=clamp(frac,0,1);g.strokeStyle='#c9a45c';g.lineWidth=6;g.beginPath();g.moveTo(Wc*.9,Hc-12);g.lineTo(Wc*.9-30+tg*60,Hc-dh*.66);g.stroke();circle(Wc*.9-30+tg*60,Hc-dh*.66,8,'#8c2f26');
 }else{
 let dg=g.createLinearGradient(0,Hc-dh,0,Hc);dg.addColorStop(0,'#232b33');dg.addColorStop(1,'#0d1116');rect(0,Hc-dh,Wc,dh,0,dg);
 rect(0,Hc-dh,Wc,7,0,'#3a454f');
  poly([[Wc*.30,Hc-dh+4],[Wc*.70,Hc-dh+4],[Wc*.63,Hc-dh-34],[Wc*.37,Hc-dh-34]],a.color);
  poly([[Wc*.46,Hc-dh+4],[Wc*.54,Hc-dh+4],[Wc*.52,Hc-dh-34],[Wc*.48,Hc-dh-34]],'rgba(0,0,0,.18)');
  g.strokeStyle='#10151b';g.lineWidth=3;g.beginPath();g.moveTo(Wc*.5,Hc-dh+2);g.lineTo(Wc*.35,Hc-dh-30);g.moveTo(Wc*.5,Hc-dh+2);g.lineTo(Wc*.65,Hc-dh-30);g.stroke();
 gauge(Wc*.30,Hc-dh*.46,40,frac,sp+' km/h');
 gauge(Wc*.42,Hc-dh*.46,26,keys.ArrowUp?clamp(.35+frac*.6,0,1):frac*.3,'RPM');
 g.save();g.translate(Wc*.30,Hc-dh*.30);g.rotate(st*1.7);g.strokeStyle='#171c21';g.lineWidth=11;g.beginPath();g.arc(0,0,58,0,TAU);g.stroke();g.strokeStyle='#39424a';g.lineWidth=7;for(let aa of[Math.PI*.5,Math.PI*1.18,Math.PI*1.82]){g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(aa)*54,Math.sin(aa)*54);g.stroke()}g.fillStyle='#232a31';g.beginPath();g.arc(0,0,15,0,TAU);g.fill();g.restore();
 rect(Wc*.56,Hc-dh*.62,150,74,8,'#151b21');rect(Wc*.56+10,Hc-dh*.62+10,130,26,4,'#0e2e22');g.fillStyle='#5eff8a';g.font='bold 15px Arial';g.fillText('98.7 FM',Wc*.56+18,Hc-dh*.62+29);
 for(let i=0;i<4;i++)rect(Wc*.56+12+i*34,Hc-dh*.62+46,24,16,3,'#2b333b');
 circle(Wc*.82,Hc-dh*.40,11,'#39424a');g.fillStyle='#c23b31';g.beginPath();g.arc(Wc*.82,Hc-dh*.40,6,0,TAU);g.fill();
 for(let i=0;i<3;i++)rect(Wc*.78+i*36,Hc-dh*.66,24,12,3,'#11161c');
 rect(Wc*.74,Hc-dh*.30,150,10,4,'#8a6a4b');
 }
}
function draw(s){
 const p=s.p,a=cars[selected],leadF=cockpit?1:clamp(Math.abs(p.v),0,8)/8,lead=cockpit?190:mode==='ship'?26:64,cx=clamp(p.x+Math.cos(p.a)*lead*leadF-c.width/2,0,W-c.width),cy=clamp(p.y+Math.sin(p.a)*lead*leadF-c.height/2,0,H-c.height);
 if(cockpit)drawPerspective(s);else{g.save();g.translate(-cx,-cy);
 if(mode==='ship')drawSea(cx,cy);else{drawCity(cx,cy);if(mode==='jet'){drawAirportTerminal();g.fillStyle='#8ad7ef35';g.fillRect(cx,cy,c.width,c.height);for(let i=0;i<8;i++){let x=cx+(i*179+Math.sin(clock/4000+i)*35)%c.width,y=cy+(i*107)%c.height;g.fillStyle='#fcffff35';g.beginPath();g.ellipse(x,y,52,16,0,0,TAU);g.fill()}}}
 for(let i=0;i<5;i++){const clx=cx+((i*373+clock*.025)%(c.width+420))-210,cly=cy+((i*197)%c.height)+Math.sin(clock/2400+i)*14;g.fillStyle='#00102010';g.beginPath();g.ellipse(clx,cly,120,44,.3,0,TAU);g.fill()}
 for(let i=0;i<6;i++){const bxx=cx+((i*521+clock*.085)%(c.width+240))-120,byy=cy+((i*173)%c.height)+Math.sin(clock/280+i*1.7)*9,fl=Math.sin(clock/85+i*1.3)*4;g.strokeStyle='#223140cc';g.lineWidth=2;g.beginPath();g.moveTo(bxx-8,byy-fl);g.quadraticCurveTo(bxx-3,byy+2,bxx,byy);g.quadraticCurveTo(bxx+3,byy+2,bxx+8,byy-fl);g.stroke()}
 if(s.mission){let pts=(mode==='car')?route(p,s.mission):[p,s.mission];g.strokeStyle='#389dffbb';g.lineWidth=7;g.lineJoin='round';g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y));g.stroke();g.beginPath();g.arc(s.mission.x,s.mission.y,23,0,TAU);g.stroke()}
 for(let q of s.wake){g.save();g.globalAlpha=Math.max(0,q.life/110)*.5;g.strokeStyle='#dff8ff';g.lineWidth=2;g.beginPath();g.moveTo(q.x,q.y);g.lineTo(q.x-Math.cos(q.a-.5)*24,q.y-Math.sin(q.a-.5)*24);g.moveTo(q.x,q.y);g.lineTo(q.x-Math.cos(q.a+.5)*24,q.y-Math.sin(q.a+.5)*24);g.stroke();g.restore()}
 for(let q of s.skids){g.globalAlpha=Math.min(.55,q.life/420*.55);circle(q.x,q.y,3.2,'#1d2124')}g.globalAlpha=1;
  for(let sc3 of (s.scorch||[])){g.globalAlpha=clamp(sc3.life/sc3.max,0,1)*.55;g.fillStyle='#141210';g.beginPath();g.ellipse(sc3.x,sc3.y,sc3.r,sc3.r*.62,0,0,TAU);g.fill()}g.globalAlpha=1;
 if(mode!=='ship'){drawBoardingPlane(plane);drawBoardingPlane(plane2)}
 if(mode==='jet')for(let gt of (s.groundTargets||[]))drawGroundTarget(gt,cx,cy,s);
 for(let o of s.traffic)if(o.x>cx-50&&o.y>cy-50&&o.x<cx+c.width+50&&o.y<cy+c.height+50)vehicle(o,o.color,-1,o.model);
 for(let e of s.enemies)if(e.x>cx-50&&e.y>cy-50&&e.x<cx+c.width+50&&e.y<cy+c.height+50)vehicle(e,'#e0e6ed',e.type,0);
 s.shots.forEach(q=>{g.strokeStyle=q.bad?'#ff754f':'#ffe38a';g.lineWidth=2.4;g.beginPath();g.moveTo(q.x-q.vx*2.2,q.y-q.vy*2.2);g.lineTo(q.x,q.y);g.stroke();circle(q.x,q.y,q.bad?4:2.6,q.bad?'#ff754f':'#fff3b5')});
 for(let q of s.sparks){g.globalAlpha=clamp(q.life/24,0,1);circle(q.x,q.y,1.8,'#ffd27a')}g.globalAlpha=1;
 for(let e of s.explosions){let f=1-e.life/e.max,r=8+f*45;g.globalAlpha=1-f;circle(e.x,e.y,r,'#e76b2d');circle(e.x,e.y,r*.65,'#ffb33f');circle(e.x,e.y,r*.35,'#fff1b5');for(let k of e.sparks){circle(e.x+Math.cos(k.a)*k.v*f*30,e.y+Math.sin(k.a)*k.v*f*30,2.6*(1-f),'#ffdb7f')}g.globalAlpha=1}
 for(let r of s.rings){g.globalAlpha=clamp(r.life/r.max,0,1)*.8;g.strokeStyle='#ffb33f';g.lineWidth=5;g.beginPath();g.arc(r.x,r.y,r.r,0,TAU);g.stroke()}g.globalAlpha=1;
 for(let b of s.bombs){const f=b.t/b.dur,bx=b.x+(b.tx-b.x)*f,by=b.y+(b.ty-b.y)*f,aa=Math.atan2(b.ty-b.y,b.tx-b.x);g.globalAlpha=.25+f*.3;g.fillStyle='#000';g.beginPath();g.ellipse(b.tx,b.ty,6+f*12,4+f*8,0,0,TAU);g.fill();g.globalAlpha=.6;g.strokeStyle='#ff5040';g.lineWidth=2;g.beginPath();g.arc(b.tx,b.ty,13+5*Math.sin(clock/90),0,TAU);g.stroke();g.save();g.translate(bx,by);g.rotate(aa+b.t*.3);g.globalAlpha=Math.min(1,.4+f*.6);g.fillStyle='#20262b';g.beginPath();g.ellipse(0,0,5+f*9,3.5+f*6,0,0,TAU);g.fill();g.fillStyle='#59636a';g.fillRect(-(5+f*9),-2,4+f*5,4);g.restore();g.globalAlpha=1}
 for(let q of s.smoke){g.globalAlpha=(q.contrail?.18:.26)*clamp(q.life/q.max,0,1);circle(q.x,q.y,q.r,q.contrail?'#ffffff':'#9aa0a3')}g.globalAlpha=1;
 if(!cockpit)vehicle(p,a.color,-1,selected,true,s,p.drift||0);if(!cockpit&&s.time<s.shieldUntil){g.strokeStyle='#83d8ff';g.lineWidth=3;g.beginPath();g.arc(p.x,p.y,34,0,TAU);g.stroke();circle(p.x,p.y,33,'#6bd7ff24')}g.restore();}
 if(dayDarkC>.03){g.fillStyle=`rgba(10,18,52,${dayDarkC*.26})`;g.fillRect(0,0,c.width,c.height);}const goldenC=clamp(1-Math.abs(dayDarkC-.5)*3.2,0,1);if(goldenC>.05){g.fillStyle=`rgba(255,138,54,${goldenC*.08})`;g.fillRect(0,0,c.width,c.height);}
 let vg=g.createRadialGradient(c.width/2,c.height/2,Math.min(c.width,c.height)*.42,c.width/2,c.height/2,Math.max(c.width,c.height)*.72);vg.addColorStop(0,'#00000000');vg.addColorStop(1,'#0000002e');g.fillStyle=vg;g.fillRect(0,0,c.width,c.height);
 if(!cockpit)bigMap=false;if(bigMap&&cockpit){g.fillStyle='rgba(6,12,18,.78)';g.fillRect(0,0,c.width,c.height)}
 const mw=bigMap&&cockpit?760:cockpit?242:135,mh=bigMap&&cockpit?460:cockpit?200:112,mx=bigMap&&cockpit?(c.width-mw)/2:c.width-mw-10,my=bigMap&&cockpit?36:10;rect(mx,my,mw,mh,5,'#101c26f2');g.fillStyle=mode==='ship'?'#143f6b':'#24382c';g.fillRect(mx,my,mw,mh);g.strokeStyle='#71808b';g.lineWidth=1.2;
 if(mode!=='ship'){for(let b of blocks){g.fillStyle=inLakeBlock(b)?'#2b7fa3':b.destroyed?'#575048':b.type===7?'#4a7a52':'#3d5a44';g.fillRect(mx+b.x/W*mw,my+b.y/H*mh,Math.max(1.5,b.w/W*mw),Math.max(1.5,b.h/H*mh))}for(let i=0;i<=12;i++){g.beginPath();g.moveTo(mx+i*mw/12,my);g.lineTo(mx+i*mw/12,my+mh);g.stroke()}for(let i=0;i<=10;i++){g.beginPath();g.moveTo(mx,my+i*mh/10);g.lineTo(mx+mw,my+i*mh/10);g.stroke()}}else islands.forEach(i=>{g.fillStyle='#a8b986';g.beginPath();g.ellipse(mx+i.x/W*mw,my+i.y/H*mh,i.rx/W*mw,i.ry/H*mh,0,0,TAU);g.fill()});
 if(mode==='jet'){g.strokeStyle='#ff9f1a';g.lineWidth=1.6;g.strokeRect(mx+(airport.x-airport.hw)/W*mw,my+(airport.y-airport.hh)/H*mh,airport.hw*2/W*mw,Math.max(2,airport.hh*2/H*mh))}
 if(mode==='car'){g.fillStyle='#d9a45b';g.fillRect(mx+dock.x/W*mw-Math.max(3,Math.min(9,mw/34))/2,my+dock.y/H*mh-Math.max(3,Math.min(9,mw/34))/2,Math.max(3,Math.min(9,mw/34)),Math.max(3,Math.min(9,mw/34)));circle(mx+plane.x/W*mw,my+plane.y/H*mh,Math.max(4,Math.min(10,mw/30)),'#ff9f1a');g.strokeStyle='#fff';g.lineWidth=1.4;g.beginPath();g.arc(mx+plane.x/W*mw,my+plane.y/H*mh,Math.max(4,Math.min(10,mw/30)),0,TAU);g.stroke();circle(mx+plane2.x/W*mw,my+plane2.y/H*mh,Math.max(2,Math.min(6,mw/54)),'#fff');}for(let stn of stations){g.fillStyle='#ffd23d';const gs3=Math.max(3,Math.min(8,mw/34));g.fillRect(mx+stn.x/W*mw-gs3/2,my+stn.y/H*mh-gs3/2,gs3,gs3)}for(let stn of boatStations){g.fillStyle='#ffd23d';const gs4=Math.max(3,Math.min(8,mw/34));g.fillRect(mx+stn.x/W*mw-gs4/2,my+stn.y/H*mh-gs4/2,gs4,gs4)}
 if(mode==='jet'){g.fillStyle='#d9a45b';g.fillRect(mx+dock.x/W*mw-Math.max(3,Math.min(9,mw/34))/2,my+dock.y/H*mh-Math.max(3,Math.min(9,mw/34))/2,Math.max(3,Math.min(9,mw/34)),Math.max(3,Math.min(9,mw/34)))}
 if(mode==='ship'){g.strokeStyle='#ff9f1a';g.lineWidth=1.6;g.strokeRect(mx+(airport.x-170)/W*mw,my+(airport.y-35)/H*mh,340/W*mw,Math.max(2,70/H*mh))}
  g.fillStyle='#ff9f1a';g.font='bold '+clamp(mw/22,7,13)+'px Arial';g.textAlign='center';g.fillText('AIRPORT',mx+airport.x/W*mw,my+(airport.y-airport.hh)/H*mh-4);g.textAlign='left';g.fillStyle='#ff9f1a';g.beginPath();g.arc(mx+airport.x/W*mw,my+airport.y/H*mh,Math.max(3.5,Math.min(8,mw/30)),0,TAU);g.fill();
  islands.forEach(i=>{g.fillStyle='#c9b183';g.beginPath();g.ellipse(mx+i.x/W*mw,my+i.y/H*mh,Math.max(3,i.rx/W*mw),Math.max(2,i.ry/H*mh),0,0,TAU);g.fill()});
 if(mode==='jet')for(let gt of (s.groundTargets||[])){g.fillStyle=gt.tank?'#ff8c3b':'#ffb02e';const gs2=Math.max(3,Math.min(8,mw/40));g.fillRect(mx+gt.x/W*mw-gs2/2,my+gt.y/H*mh-gs2/2,gs2,gs2)}
 s.enemies.forEach(e=>{const er=Math.max(2,Math.min(5,mw/60));circle(mx+e.x/W*mw,my+e.y/H*mh,er,'#f16b60');g.strokeStyle='#ffffffaa';g.lineWidth=1;g.beginPath();g.arc(mx+e.x/W*mw,my+e.y/H*mh,er,0,TAU);g.stroke()});
  g.save();g.translate(mx+p.x/W*mw,my+p.y/H*mh);g.rotate(p.a);g.fillStyle='#fff';g.strokeStyle='#10151b';g.lineWidth=1.4;const as2=Math.max(5,Math.min(14,mw/24));g.beginPath();g.moveTo(as2,0);g.lineTo(-as2*.6,-as2*.6);g.lineTo(-as2*.3,0);g.lineTo(-as2*.6,as2*.6);g.closePath();g.fill();g.stroke();g.restore();
  g.strokeStyle='#8fa3b0';g.lineWidth=1.4;g.strokeRect(mx,my,mw,mh);
  g.fillStyle='#fff';g.font='bold 12px Arial';g.textAlign='left';g.fillText('N',mx+6,my+16);
  if(cityIdx===1){const fw=clamp(mw/5,20,38),fh=fw*.62,fx2=mx+mw-fw-10,fy2=my+8;g.strokeStyle='#39424a';g.lineWidth=2;g.beginPath();g.moveTo(fx2-3,fy2-2);g.lineTo(fx2-3,fy2+fh+3);g.stroke();g.fillStyle='#2563eb';g.fillRect(fx2,fy2,fw,fh/3);g.fillStyle='#dc2626';g.fillRect(fx2,fy2+fh/3,fw,fh/3);g.fillStyle='#16a34a';g.fillRect(fx2,fy2+fh*2/3,fw,fh/3);g.strokeStyle='#ffffff88';g.lineWidth=1;g.strokeRect(fx2,fy2,fw,fh);g.fillStyle='#fff';g.font='bold '+clamp(mw/26,7,11)+'px Arial';g.textAlign='right';g.fillText('DISHEN',mx+mw-8,fy2+fh+13);g.textAlign='left'}
  g.fillStyle=s.fuel<=0?'#ff5040':s.fuel<=30000?'#ffd23d':'#3ddc68';g.font='bold '+clamp(mw/18,9,13)+'px Arial';g.fillText('FUEL '+Math.max(0,Math.ceil(s.fuel/1000))+'s',mx+6,my+mh-8);g.fillStyle='#fff';
  if(bigMap&&cockpit){g.font='bold 14px Arial';g.fillStyle='#cfe3ef';g.textAlign='center';g.fillText('MAP — PRESS M TO CLOSE',mx+mw/2,my+mh-10);g.textAlign='left'}
 if(s.mission){circle(mx+s.mission.x/W*mw,my+s.mission.y/H*mh,Math.max(3,Math.min(9,mw/34)),'#38bdf8');rect(10,10,244,31,5,'#17232de8');g.fillStyle='#fff';g.font='bold 13px Arial';g.fillText('GPS: '+Math.round(dist(p,s.mission))+' m to destination',20,30)}
 if(mode==='jet'){rect(10,s.mission?48:10,430,31,5,'#17232de8');g.fillStyle='#fff';g.font='bold 13px Arial';g.fillText('AIRPORT: '+Math.round(dist(p,airport))+' m — fly onto the runway and press S to land',20,(s.mission?48:10)+20);const ddc=dist(p,dock);if(ddc<420){rect(10,(s.mission?48:10)+38,380,31,5,'#17232de8');g.fillStyle='#fff';g.font='bold 13px Arial';g.fillText('DOCK: '+Math.round(ddc)+' m — fly onto the pier to board the boat',20,(s.mission?48:10)+58)}}
 if(mode==='ship'){const dcv=dist(p,airport);if(dcv<520){rect(10,s.mission?48:10,390,31,5,'#17232de8');g.fillStyle='#fff';g.font='bold 13px Arial';g.fillText('CARRIER: '+Math.round(dcv)+' m — sail onto the carrier deck to launch the jet',20,(s.mission?48:10)+20)}}
 if(mode==='jet'&&!(s.bombReady&&s.time<s.bombReady)){rect(c.width-310,128,300,34,8,'#7a2d1acc');g.fillStyle='#fff';g.font='bold 14px Arial';g.textAlign='center';g.fillText('BOMB AVAILABLE - PRESS SPACE',c.width-160,150);g.textAlign='left'}
   if(mode==='car'){const py=s.mission?48:10;const dp=dist(p,plane);if(dp<420){rect(10,py,500,31,5,'#17232de8');g.fillStyle='#fff';g.font='bold 13px Arial';g.fillText(dp<90?'PLANE: Press D to enter the airplane and fly to '+cityNames[1-cityIdx]+'!':'FLIGHT: '+Math.round(dp)+' m — drive to the orange dot at the airport, then press D at the plane to Dishen',20,py+20)}const dp2=dist(p,plane2);if(dp2<420){rect(10,py+38,500,31,5,'#17232de8');g.fillStyle='#fff';g.font='bold 13px Arial';g.fillText('LOCAL JET: '+Math.round(dp2)+' m — drive to the east plane to board your jet',20,py+58)}const dd=dist(p,dock);if(dd<420){rect(10,py+76,430,31,5,'#17232de8');g.fillStyle='#fff';g.font='bold 13px Arial';g.fillText('DOCK: '+Math.round(dd)+' m — drive onto the pier to board the boat',20,py+96)}}
 let max=a.speed*(mode==='jet'?1.65:mode==='ship'?1.2:1),top=a.kph*(mode==='jet'?3:mode==='ship'?.64:1),sp=Math.round(Math.abs(p.v)/max*top),sx=c.width-65,sy=c.height-65;
 circle(sx,sy,54,'#15212be8');g.strokeStyle='#62717d';g.lineWidth=6;g.beginPath();g.arc(sx,sy,44,.75*Math.PI,2.25*Math.PI);g.stroke();g.strokeStyle='#71c7e9';g.beginPath();g.arc(sx,sy,44,.75*Math.PI,.75*Math.PI+1.5*Math.PI*sp/top);g.stroke();g.fillStyle='#fff';g.textAlign='center';g.font='bold 25px Arial';g.fillText(sp,sx,sy+5);g.font='11px Arial';g.fillText('km/h',sx,sy+22);g.textAlign='left';
  const gf=clamp(s.fuel/90000,0,1),gx2=c.width-30,gy2=225,gh2=250,gw2=18;
  if(s.fuel<=30000&&s.fuel>0){g.strokeStyle=`rgba(255,160,40,${.35+.3*Math.sin(clock/200)})`;g.lineWidth=6;g.strokeRect(3,3,c.width-6,c.height-6)}
  g.fillStyle='#10151bcc';g.fillRect(gx2-3,gy2-20,gw2+6,gh2+34);
  g.strokeStyle='#8fa3b0';g.lineWidth=1.2;g.strokeRect(gx2-3,gy2-20,gw2+6,gh2+34);
  const gcol=s.fuel<=0?'#e5483c':s.fuel<=30000?'#f5c542':'#3ddc68';
  if(s.fuel<=30000&&s.fuel>0)g.globalAlpha=.65+.35*Math.sin(clock/200);
  g.fillStyle=gcol;g.fillRect(gx2,gy2+gh2*(1-gf),gw2,gh2*gf);g.globalAlpha=1;
  g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=1;for(let gy3=1;gy3<3;gy3++){g.beginPath();g.moveTo(gx2,gy2+gh2*gy3/3);g.lineTo(gx2+gw2,gy2+gh2*gy3/3);g.stroke()}
  g.fillStyle='#fff';g.font='bold 10px Arial';g.textAlign='center';g.fillText('FUEL',gx2+gw2/2,gy2-8);
  g.font='bold 11px Arial';g.fillStyle=s.fuel<=0?'#ff5040':s.fuel<=30000?'#ffd23d':'#3ddc68';g.fillText(Math.max(0,Math.ceil(s.fuel/1000))+'s',gx2+gw2/2,gy2+gh2+24);g.textAlign='left';
 let shieldText=shieldUpgrade<1?'Shield locked ($1,000)':s.time<s.shieldUntil?'Shield '+Math.ceil((s.shieldUntil-s.time)/1000)+'s':s.time<s.shieldReady?'Recharge '+Math.ceil((s.shieldReady-s.time)/1000)+'s':'Shield ready';
 document.querySelector('[data-key=" "]').textContent=mode==='jet'?'Space: drop bomb':'Space: fire';
 if(cockpit)drawCockpit(s);$('cockpit').textContent=cockpit?'Cockpit: on (A/Shift)':'A/Shift: cockpit';
 $('towBtn').disabled=states[mode].fuel>0;$('bomb').textContent=mode==='jet'?(s.bombReady&&s.time<s.bombReady?'Bomb '+Math.ceil((s.bombReady-s.time)/1000)+'s':'BOMB READY (SPACE)'):'Bomb (jet only)';
 $('hud').textContent='Cash: '+money(s.cash)+(s.cash<0?' (debt)':'')+'   |   Wanted: '+s.level+'/10   |   Enemies: '+s.enemies.length+'   |   Health: '+p.h+'/2   |   '+((mode==='car')?'Crashes: '+p.damage+'/'+(5+shieldUpgrade)+'   |   ':'')+(mode==='jet'?'Bomb: '+(s.bombReady&&s.time<s.bombReady?Math.ceil((s.bombReady-s.time)/1000)+'s':'READY (SPACE)')+'   |   ':'')+('Fuel: '+Math.max(0,Math.ceil(s.fuel/1000))+'s'+(s.fuel<=0?' OUT OF FUEL!':s.fuel<=30000?' LOW!':'')+'   |   ')+shieldText;
 $('status').textContent=s.msg;
}
function frame(t){requestAnimationFrame(frame);clock=t;const sdNow=!!keys.Shift;if(sdNow&&!prevShiftDown&&!shiftFired){cockpit=!cockpit;shiftFired=true}prevShiftDown=sdNow;dayDarkC=clamp(.5-.5*Math.sin(clock/240000*TAU+1),0,1);if(engGain){const pv=Math.abs(states[mode].p.v),mx2=cars[selected].speed*(mode==='jet'?1.65:mode==='ship'?1.2:1),fr=clamp(pv/mx2,0,1);engCore.frequency.setTargetAtTime((mode==='jet'?160:55)+fr*(mode==='jet'?420:150),engCtx.currentTime,.08);engFilter.frequency.setTargetAtTime((mode==='jet'?700:320)+fr*(mode==='jet'?1400:500),engCtx.currentTime,.1);engGain.gain.setTargetAtTime(muted?0:.015+fr*.05,engCtx.currentTime,.1)}let dt=Math.min(2,(t-prev)/16.67||1);prev=t;const s=states[mode];s.time+=dt*16.67;if(gameStarted)update(s,dt);try{draw(states[mode])}catch(err){if(window._drawErr!==err.message){window._drawErr=err.message;console.error(err)}}siren((mode==='car')&&states[mode].enemies.some(e=>e.type===0));}
const ctrl=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '];
window.addEventListener('keydown',e=>{if((e.key==='Shift'||e.code==='ShiftLeft'||e.code==='ShiftRight')&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey){cockpit=!cockpit;shiftFired=true}});
window.addEventListener('keydown',e=>{if((e.key==='a'||e.key==='A'||e.code==='KeyA')&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey){cockpit=!cockpit}});
window.addEventListener('keydown',e=>{if((e.key==='m'||e.key==='M'||e.code==='KeyM')&&!e.repeat&&cockpit){bigMap=!bigMap}});
window.addEventListener('keydown',e=>{unlockEngine();if(e.key==='Shift'||e.code==='ShiftLeft'||e.code==='ShiftRight')keys.Shift=true;if(e.key==='w'||e.key==='W'){keys.ArrowUp=true;keys.w=true;e.preventDefault()}if(e.key==='s'||e.key==='S'){keys.ArrowDown=true;keys.s=true;e.preventDefault()}if(e.key==='d'||e.key==='D')keys.ArrowRight=true;let k=e.key.length===1?e.key.toLowerCase():e.key;if(ctrl.includes(k)){e.preventDefault();if(!(k===' '&&mode==='jet'))keys[k]=true}if(!e.repeat){if(k==='e'||k==='Enter'){e.preventDefault();shield();shieldKeyFired=true}if(k==='r'){e.preventDefault();recover()}if(k==='j'){e.preventDefault();setMode(mode==='jet'?'car':'jet')}if(k==='b'){e.preventDefault();setMode(mode==='ship'?'car':'ship')}if(k==='c'){e.preventDefault();setMode('car')}if(k==='v'){e.preventDefault();cockpit=!cockpit}if(k==='t'){e.preventDefault();if(states[mode].fuel<=0)callTow(states[mode])}if(k==='f')keys[' ']=true;if(k==='g'||k==='n'||(k===' '&&mode==='jet')){e.preventDefault();dropBomb()}}});
window.addEventListener('keyup',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;keys[k]=false;if(k==='f')keys[' ']=false;if(e.key==='Enter'||e.code==='Enter'||e.code==='NumpadEnter'){if(!shieldKeyFired)shield();shieldKeyFired=false}if(k==='w')keys.ArrowUp=false;if(k==='s')keys.ArrowDown=false;if(k==='d')keys.ArrowRight=false;if(e.key==='Shift'||e.code==='ShiftLeft'||e.code==='ShiftRight'){if(!shiftFired)cockpit=!cockpit;shiftFired=false;keys.Shift=false}});
window.addEventListener('blur',()=>{keys={};mouseFire=false;shiftFired=false;prevShiftDown=false;siren(false)});
document.querySelectorAll('[data-key]').forEach(b=>{b.addEventListener('pointerdown',e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch(_e){}let k=b.dataset.key;if(k==='e')shield();else if(k===' '&&mode==='jet')dropBomb();else if(k==='f')keys[' ']=true;else keys[k]=true;b.classList.add('pressed')});const release=()=>{keys[b.dataset.key]=false;if(b.dataset.key==='f')keys[' ']=false;b.classList.remove('pressed')};b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release)});
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$('recover').onclick=()=>recover();$('bomb').onclick=()=>dropBomb();$('cockpit').onclick=()=>{cockpit=!cockpit;c.focus()};$('mapbtn').onclick=()=>{if(cockpit)bigMap=!bigMap;c.focus()};$('towBtn').onclick=()=>{if(states[mode].fuel<=0)callTow(states[mode])};$('restart').onclick=()=>{if(confirm('Restart all three game modes and reset your progress?'))reset()};c.addEventListener('pointerdown',()=>{c.focus();unlockEngine();mouseFire=true});c.addEventListener('pointerup',()=>{mouseFire=false});c.addEventListener('pointercancel',()=>{mouseFire=false});c.addEventListener('pointerleave',()=>{mouseFire=false});
document.querySelectorAll('[data-traffic]').forEach(b=>b.onclick=()=>{trafficLevel=+b.dataset.traffic;document.querySelectorAll('[data-traffic]').forEach(x=>x.classList.toggle('active',x===b))});
document.querySelectorAll('[data-startmode]').forEach(b=>b.onclick=()=>{startMode=b.dataset.startmode;document.querySelectorAll('[data-startmode]').forEach(x=>x.classList.toggle('active',x===b))});
document.querySelectorAll('[data-car]').forEach(b=>b.onclick=()=>{selected=+b.dataset.car;owned[selected]=true;player().v=0;document.querySelectorAll('[data-car]').forEach(x=>x.classList.toggle('active',x===b));refresh()});
$('trafficStart').onclick=()=>{$('trafficMenu').style.display='none';gameStarted=true;for(const mk of Object.keys(states)){states[mk].traffic=[];buildTraffic(states[mk],mk);applyTrafficDensity(states[mk])}if(startMode&&startMode!==mode)setMode(startMode);c.focus()};
$('trafficBtn').onclick=()=>{$('trafficMenu').style.display='grid';gameStarted=false};
try{reset()}catch(e){document.getElementById('hud').textContent='LOAD ERROR: '+e.message+' | '+(e.stack||'').split('\n')[1]}requestAnimationFrame(frame);
})();
