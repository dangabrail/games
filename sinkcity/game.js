(()=>{
'use strict';
const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d'),map=$('map'),mc=map.getContext('2d');
const W=6780,H=4540,CELL=330,CW=1980,CH=1980,GAP=200,ox=110,oy=190;
const cities=['Harborview','Westbrook','Cedar Heights','Silver Lake','Northgate','Stonebridge'];
const road='#60686a',paved='#b9bab0',green='#81986a',water='#688f94';
const palettes=['#cdb8a7','#b4bac0','#c5b49a','#aab8b0','#d8d4c9','#adaab0','#bca19a'];
const shirts=['#c56855','#ccad61','#4b7994','#667d5c','#695e8d','#db775e','#d4e5d8','#477ead'];
const skinTones=['#f0c5a0','#c99a76','#a96f50','#8f5a42','#e1b18e'];
const towerColors=['#7694a5','#9cb9c2','#92a1a3','#748597','#c3bdb0','#aebfc5'];
let objects=[],blocks=[],holes=[],player,camX=0,camY=0,zoom=1,w=1,h=1,mode='menu',keys={},pointer=null,particles=[],rewardPopups=[],clock=0,last=0,toastTimer=0,lastHud=0,lastScore=-1,sound=true,audio=null,lastScream=-Infinity,dayDark=0,sunDX=.5,sunDY=.4,cockpit=false,shiftFired=false;
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)],clamp=(x,a,b)=>Math.max(a,Math.min(x,b)),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const hash=(x,y)=>{let n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)};
function rect(x,y,ww,hh,color,r=0){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,ww,hh,r);ctx.fill();}
function circle(x,y,r,color){if(r<=0)return;ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
function line(x,y,x2,y2,c,width=1){ctx.strokeStyle=c;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();}
function polygon(pts,c){ctx.fillStyle=c;ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
function resize(){let d=Math.min(window.devicePixelRatio||1,2);w=canvas.clientWidth;h=canvas.clientHeight;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}
window.addEventListener('resize',resize);resize();
const isBuilding=type=>['house','building','apartment','tower'].includes(type);
function buildingReward(r,height){return Math.round(5+.055*r*r+.40*height);}
function add(type,x,y,r,points,extra={}){
 if(isBuilding(type))points=buildingReward(r,extra.height||0);
 objects.push({type,x,y,r,points,alive:true,color:pick(palettes),seed:rnd(0,1000),homeX:x,homeY:y,respawn:0,...extra});
}
function addPerson(x,y,axis=null,span=20){
 add('person',x,y,4.5,1,{phase:rnd(0,Math.PI*2),shirt:pick(shirts),skin:pick(skinTones),hair:pick(['#302b27','#4a362a','#7e5c3a','#352b24']),walkAxis:axis,walkSpan:span,walkSpeed:rnd(.40,.65)});
}
function generate(){
 objects=[];blocks=[];particles=[];rewardPopups=[];
 for(let cy=0;cy<2;cy++)for(let cx=0;cx<3;cx++){
  const bx=ox+cx*(CW+GAP),by=oy+cy*(CH+GAP);
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
   const x=bx+i*CELL,y=by+j*CELL,market=i===2&&j===2,park=market||(i+j+cx+cy)%7===0;
   blocks.push({x,y,park,market});
   for(let u=0;u<8;u++){
    if(u%2===0){add('lamp',x+50+u*32,y+46,6,2);add('tree',x+48+u*32,y+285,rnd(9,14),3);}
    addPerson(x+45+u*34,y+35,'x',22);
    addPerson(x+35,y+53+u*32,'y',22);
    if(u%2===0){addPerson(x+65+u*34,y+293,'x',25);addPerson(x+293,y+70+u*34,'y',25);}

   }
   for(let k=0;k<5;k++)add(pick(['bin','bench','hydrant','sign']),x+rnd(55,277),y+(Math.random()<.5?57:271),rnd(4,7),1);
   if(market){
    for(let ix=0;ix<7;ix++)for(let iy=0;iy<7;iy++){
      let xx=x+67+ix*32+rnd(-5,5),yy=y+66+iy*32+rnd(-5,5);
      const kind=pick(['person','person','hydrant','bin','sign','bench','crate']);
      if(kind==='person')addPerson(xx,yy);else add(kind,xx,yy,rnd(4,7),1);
    }
    for(let k=0;k<6;k++)add('stall',x+85+(k%3)*80,y+104+Math.floor(k/3)*115,17,6,{color:pick(['#b65d51','#729b91','#bf9f60','#5c8296'])});
    add('fountain',x+165,y+165,22,10);
   }else if(park){
    for(let k=0;k<6;k++)add('tree',x+rnd(75,265),y+rnd(75,255),rnd(10,16),3);
    add('fountain',x+170,y+165,22,10);add('bench',x+120,y+126,8,2);
   }else{
    for(let k=0;k<3;k++){
     const xx=x+92+(k%2)*140,yy=y+102+Math.floor(k/2)*119;
     const big=(i+j+k+cx)%4===0;
     add(big?'apartment':'building',xx,yy,big?rnd(40,48):rnd(24,35),big?28:12,{bw:big?82:rnd(44,62),bh:big?68:rnd(40,58),height:big?rnd(44,67):rnd(20,34),floors:big?5:2,minLevel:big?4:2});
    }
    if((i+j*2+cx+cy)%9===0)add('tower',x+224,y+221,108,165,{bw:148,bh:128,height:rnd(475,555),floors:49,color:pick(towerColors),spire:true,minLevel:10});
    else if((i+j+cx+cy)%3===0)add('tower',x+232,y+224,62,60,{bw:104,bh:90,height:rnd(215,295),floors:24,color:pick(towerColors),spire:(i+j)%2===0,minLevel:6});
    else if((i+j+cx)%4===0)add('tower',x+232,y+224,83,100,{bw:135,bh:122,height:rnd(365,450),floors:39,color:pick(towerColors),spire:true,minLevel:8});
    else add('house',x+230,y+225,21,8,{bw:48,bh:39,height:16,floors:1,minLevel:2});
   }
  }
  for(let i=0;i<7;i++){
   for(let k=0;k<12;k++){
    const horizontal=k%4<2,dir=k%2===0?1:-1,spacing=CW/3;
    const pos=(Math.floor(k/4)*spacing+rnd(30,spacing-30))%CW;
    const x=horizontal?bx+pos:bx+i*CELL+dir*10;
    const y=horizontal?by+i*CELL+dir*10:by+pos;
    add('car',x,y,14,8,{horizontal,dir,speed:rnd(42,78),rangeStart:horizontal?bx-10:by-10,rangeEnd:horizontal?bx+CW+10:by+CH+10,color:pick(['#d2d8dc','#747e86','#b55d4e','#d5b872','#4a718b','#293b43'])});
   }
  }
 }
}
function createHole(name,x,y,color,bot){return{name,x,y,color,bot,r:18,score:0,vx:0,vy:0,mx:0,my:0,think:0,target:null,shield:2};}
function init(){generate();player=createHole('You',ox+2*CELL+125,oy+2*CELL+37,'#c4f07b',false);holes=[player];const bots=[['Nova','#ff9b78'],['Bolt','#8bddff'],['Mango','#ffcb63'],['Echo','#c5a9ff'],['Pearl','#ffc8de'],['Orbit','#66d6b3'],['Pixel','#f8ed9b']];bots.forEach(([n,c],i)=>{let j=i%6;holes.push(createHole(n,ox+(j%3)*(CW+GAP)+rnd(300,1700),oy+Math.floor(j/3)*(CH+GAP)+rnd(300,1600),c,true));});camX=player.x;camY=player.y;zoom=1.48;clock=0;lastHud=0;toastTimer=0;$('toast').classList.remove('show');pointer=null;keys={};lastScore=-1;updateHud();}
function levelFor(s){return Math.floor(Math.sqrt(s/30))+1;}
function xpFor(l){return 30*(l-1)*(l-1);}
function radiusFor(score){
 const raw=18+2.25*Math.sqrt(Math.max(0,score));
 // Smoothly slow late-game growth without ever flattening different scores to one size.
 return raw<=310?raw:310+140*Math.log1p((raw-310)/140);
}
function updateRadius(p){p.r=radiusFor(p.score);}
function notify(message){$('toast').textContent=message;$('toast').classList.add('show');toastTimer=2.2;}
function growth(p,points){const old=levelFor(p.score);p.score+=points;updateRadius(p);const now=levelFor(p.score);if(p===player&&now>old){
 const unlocked={2:'Houses and shops',4:'Apartment buildings',6:'Tall towers',8:'Skyscrapers',10:'Mega skyscrapers'};
 const upgrade=Object.keys(unlocked).map(Number).filter(l=>old<l&&l<=now).pop();
 notify('Level '+now+'!'+(upgrade?' '+unlocked[upgrade]+' unlocked.':''));
 tone('level');
}}
function unlockAudio(){if(!sound)return;try{audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();}catch(e){}}
function tone(type){if(!sound||!audio||audio.state!=='running')return;
 const t=audio.currentTime;
 if(type==='scream'){
  // A short, playful cartoon "ahh", with a voice-like filter and falling pitch.
  if(t-lastScream<.09)return;lastScream=t;
  const voice=audio.createOscillator(),vibrato=audio.createOscillator(),vibratoDepth=audio.createGain(),envelope=audio.createGain();
  voice.type='sawtooth';const pitch=rnd(390,510);
  voice.frequency.setValueAtTime(pitch,t);
  voice.frequency.exponentialRampToValueAtTime(pitch*1.40,t+.06);
  voice.frequency.exponentialRampToValueAtTime(pitch*.73,t+.29);
  vibrato.frequency.value=19;vibratoDepth.gain.value=17;vibrato.connect(vibratoDepth).connect(voice.frequency);
  const formants=[{f:880,q:3,g:.9},{f:1450,q:4,g:.6},{f:2300,q:5,g:.25}];
  for(const {f,q,g} of formants){const filter=audio.createBiquadFilter(),gain=audio.createGain();filter.type='bandpass';filter.frequency.value=f;filter.Q.value=q;gain.gain.value=g;voice.connect(filter).connect(gain).connect(envelope);}
  envelope.gain.setValueAtTime(.0001,t);envelope.gain.exponentialRampToValueAtTime(.090,t+.025);envelope.gain.exponentialRampToValueAtTime(.05,t+.10);envelope.gain.exponentialRampToValueAtTime(.0001,t+.32);envelope.connect(audio.destination);
  voice.start(t);vibrato.start(t);voice.stop(t+.34);vibrato.stop(t+.34);return;
 }
 const notes=type==='honk'?[390,480]:type==='crumble'?[62,93]:type==='level'?[440,587,740]:[165];
 notes.forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain(),start=t+(type==='level'?i*.09:0);o.type=type==='honk'?'sawtooth':type==='crumble'?'triangle':'sine';o.frequency.setValueAtTime(f,start);g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(type==='honk'?.032:.05,start+.018);g.gain.exponentialRampToValueAtTime(.0001,start+(type==='crumble'?.35:.19));o.connect(g).connect(audio.destination);o.start(start);o.stop(start+.38);});
}
function burst(o,p){const building=['apartment','building','house','tower'].includes(o.type);
 for(let i=0;i<(building?24:7);i++){const a=rnd(0,6.28),v=rnd(18,building?130:65);particles.push({x:o.x+rnd(-o.r*.6,o.r*.6),y:o.y+rnd(-o.r*.6,o.r*.6),vx:Math.cos(a)*v,vy:Math.sin(a)*v,size:building?rnd(4,13):rnd(2,5),life:rnd(.45,building?1.4:.8),max:1.4,c:building?pick([o.color,'#c6bfad','#8e8981','#d8d0bd']):p.color,debris:building,angle:rnd(0,6.28),sink:p});}
 if(p===player&&o.type==='car')tone('honk');
 if(p===player&&building)tone('crumble');
}
function swallow(p,o){
 o.alive=false;o.respawn=clock+rnd(28,54);burst(o,p);
 if(p===player&&o.type==='person')tone('scream');
 if(p===player&&isBuilding(o.type)){
  const stack=rewardPopups.filter(r=>r.life>1.0).length;
  rewardPopups.push({x:p.x,y:p.y-p.r-34/zoom-stack*21/zoom,points:o.points,life:1.65});
  if(rewardPopups.length>12)rewardPopups.shift();
 }
 growth(p,o.points);
}
function canEat(p,o,ratio=.87){return o.alive&&o.r<=p.r*ratio&&(!o.minLevel||levelFor(p.score)>=o.minLevel);}
function eat(p){for(const o of objects){if(!canEat(p,o)||Math.abs(o.x-p.x)>p.r+4||Math.abs(o.y-p.y)>p.r+4)continue;if(distance(p,o)<p.r-o.r*.23)swallow(p,o);}}
function botMove(p,dt){p.think-=dt;if(p.think<=0||!p.target||p.target.alive===false){
 let target=null,best=Infinity;for(const o of objects){if(!canEat(p,o,.85))continue;const d=(o.x-p.x)**2+(o.y-p.y)**2;if(d<best){target=o;best=d;}}
 for(const other of holes){if(other!==p&&p.r>other.r+2&&other.shield<=0){const d=distance(p,other);if(d<230&&d*d<best*2){target=other;best=d*d;}}}p.target=target;p.think=rnd(.7,1.3);}
 if(p.target){let dx=p.target.x-p.x,dy=p.target.y-p.y,d=Math.hypot(dx,dy)||1;p.vx=dx/d;p.vy=dy/d;}else{p.vx=p.vy=0;}
}
function update(dt){
 clock+=dt;const ang=Math.PI*2*((clock%300)/300)+1.0,sun=Math.sin(ang);dayDark=clamp(.5-.5*sun,0,1);sunDX=Math.cos(ang);sunDY=.45-Math.sin(ang)*.2;
 let dx=(keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0),dy=(keys.ArrowDown||keys.s?1:0)-(keys.ArrowUp||keys.w?1:0),mag=(dx||dy)?1:0;
 if(pointer&&!dx&&!dy){dx=pointer.x-w/2;dy=pointer.y-h/2;const pd=Math.hypot(dx,dy);mag=clamp((pd-10)/130,0,1);if(pd<12)dx=dy=0;}
 const len=Math.hypot(dx,dy)||1;player.vx=len?dx/len*mag:0;player.vy=len?dy/len*mag:0;
 for(const o of objects){
  if(!o.alive){if(clock>o.respawn&&!holes.some(p=>Math.hypot(p.x-o.homeX,p.y-o.homeY)<p.r+40)){o.alive=true;o.x=o.homeX;o.y=o.homeY;}continue;}
  if(o.type==='car'){if(o.horizontal){o.x+=o.dir*o.speed*dt;if(o.x>o.rangeEnd)o.x=o.rangeStart;if(o.x<o.rangeStart)o.x=o.rangeEnd;}else{o.y+=o.dir*o.speed*dt;if(o.y>o.rangeEnd)o.y=o.rangeStart;if(o.y<o.rangeStart)o.y=o.rangeEnd;}}
  if(o.type==='person'){
   const phase=o.phase+clock*(o.walkSpeed||.45),span=o.walkSpan||20;
   if(o.walkAxis==='x'){o.x=o.homeX+Math.sin(phase)*span;o.y=o.homeY+Math.cos(phase)*1.5;}
   else if(o.walkAxis==='y'){o.x=o.homeX+Math.cos(phase)*1.5;o.y=o.homeY+Math.sin(phase)*span;}
   else{o.x=o.homeX+Math.sin(phase)*span;o.y=o.homeY+Math.cos(phase)*13;}
  }
 }
 for(const p of holes){p.shield=Math.max(0,p.shield-dt);if(p.bot)botMove(p,dt);const speed=(p.bot?76:138)*Math.max(.64,1-(p.r-18)/450),ease=Math.min(1,dt*(p.bot?2.4:5.5)/(1+p.r/240));p.mx=(p.mx||0)+(p.vx*speed-(p.mx||0))*ease;p.my=(p.my||0)+(p.vy*speed-(p.my||0))*ease;p.x=clamp(p.x+p.mx*dt,10,W-10);p.y=clamp(p.y+p.my*dt,10,H-10);eat(p);}
 for(const a of holes)for(const b of holes){if(a===b||b.shield>0||a.r<=b.r+.7)continue;if(distance(a,b)<a.r-b.r*.38){const value=Math.max(8,Math.floor(b.score*.30));burst({x:b.x,y:b.y,r:b.r,type:'rival'},a);growth(a,value);if(a===player)notify('You swallowed '+b.name+'!  +'+value);b.score=Math.floor(b.score*.75);updateRadius(b);b.x=rnd(ox+10,W-100);b.y=rnd(oy+10,H-100);b.shield=4;b.target=null;if(b===player){camX=b.x;camY=b.y;notify('You were swallowed! Keep growing.');}}}
 camX+=(player.x+(player.mx||0)*.38-camX)*Math.min(1,dt*8);camY+=(player.y+(player.my||0)*.38-camY)*Math.min(1,dt*8);const levelZoom=clamp(1.48-.055*(levelFor(player.score)-1),.46,1.48);
 const goal=cockpit?levelZoom*2.2:Math.min(levelZoom,Math.max(100,Math.min(w,h)*.28)/player.r);zoom+=(goal-zoom)*Math.min(1,dt*3);
 particles=particles.filter(p=>p.life>0);for(const p of particles){p.life-=dt;const pull=p.debris?1.7:3.5,dxp=p.sink.x-p.x,dyp=p.sink.y-p.y;p.vx+=dxp*pull*dt;p.vy+=dyp*pull*dt;if(p.debris){p.vx+=-dyp*1.1*dt;p.vy+=dxp*1.1*dt}p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=dt*5;}
 rewardPopups=rewardPopups.filter(p=>p.life>0);for(const p of rewardPopups){p.life-=dt;p.y-=24*dt/zoom;}
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').classList.remove('show');}
 if(clock-lastHud>.18){updateHud();lastHud=clock;}
}
function visible(x,y,margin=120){return Math.abs(x-camX)<w/zoom/2+margin&&Math.abs(y-camY)<h/zoom/2+margin;}
function drawGround(){
 rect(0,0,W,H,'#81946c');rect(0,0,W,100,water);rect(0,0,65,H,water);
 const vx0=camX-w/zoom/2-80,vy0=camY-h/zoom/2-80,vx1=camX+w/zoom/2+80,vy1=camY+h/zoom/2+80;
 for(let wx=Math.max(8,Math.floor(vx0/70)*70);wx<Math.min(W,vx1);wx+=70){for(let wy=14;wy<92;wy+=24)line(wx+Math.sin(clock*1.4+wx*.3+wy)*5,wy,wx+26,wy,'#a8ccd133',1.6);for(let wy=Math.max(8,Math.floor(vy0/70)*70);wy<Math.min(H,vy1);wy+=70)line(14+Math.sin(clock*1.4+wy)*4,wy,14,wy+24,'#a8ccd133',1.6);}
 for(let cy=0;cy<2;cy++)for(let cx=0;cx<3;cx++){
 const x=ox+cx*(CW+GAP),y=oy+cy*(CH+GAP);
 if(!visible(x+CW/2,y+CH/2,1550))continue;
 rect(x-27,y-27,CW+54,CH+54,road,10);
 for(let i=0;i<=6;i++){
 const r=x+i*CELL,s=y+i*CELL;
 line(r-24,y-24,r-24,y+CH+24,'#ddd8c4',2);line(r+24,y-24,r+24,y+CH+24,'#ddd8c4',2);
 line(x-24,s-24,x+CW+24,s-24,'#ddd8c4',2);line(x-24,s+24,x+CW+24,s+24,'#ddd8c4',2);
 line(r-2.5,y+32,r-2.5,y+CH-32,'#cbb26a',1.6);line(r+2.5,y+32,r+2.5,y+CH-32,'#cbb26a',1.6);
 line(x+32,s-2.5,x+CW-32,s-2.5,'#cbb26a',1.6);line(x+32,s+2.5,x+CW-32,s+2.5,'#cbb26a',1.6);
 ctx.setLineDash([14,18]);line(r-12,y-24,r-12,y+CH+24,'#f0ead8',1.4);line(r+12,y-24,r+12,y+CH+24,'#f0ead8',1.4);line(x-24,s-12,x+CW+24,s-12,'#f0ead8',1.4);line(x-24,s+12,x+CW+24,s+12,'#f0ead8',1.4);ctx.setLineDash([]);
 ctx.globalAlpha=.8;for(let k=-20;k<=20;k+=10){rect(r+k-3,s-38,5,16,'#e8e2cf');rect(r+k-3,s+22,5,16,'#e8e2cf');rect(r-38,s+k-3,16,5,'#e8e2cf');rect(r+22,s+k-3,16,5,'#e8e2cf')}ctx.globalAlpha=1;
 }
 if(cx<2){rect(x+CW-20,y+CW/2-24,GAP+40,48,road,5);ctx.setLineDash([16,20]);line(x+CW-20,y+CW/2,x+CW+GAP+20,y+CW/2,'#d3c69d',2);ctx.setLineDash([]);}
 if(cy<1){rect(x+CW/2-24,y+CH-20,48,GAP+40,road,5);ctx.setLineDash([16,20]);line(x+CW/2,y+CH-20,x+CW/2,y+CH+GAP+20,'#d3c69d',2);ctx.setLineDash([]);}
 }
 for(const b of blocks){const {x,y,park,market}=b;if(!visible(x+165,y+165,260))continue;
 rect(x+23,y+23,284,284,'#a8a9a1',7);rect(x+28,y+28,274,274,paved,5);
 rect(x+50,y+50,230,230,park?'#8ea66e':'#aaa99d',5);
 if(market){rect(x+50,y+50,230,230,'#b6b6a4',4);for(let k=0;k<7;k++){line(x+50+k*38,y+50,x+50+k*38,y+280,'#999c90',1);line(x+50,y+50+k*38,x+280,y+50+k*38,'#999c90',1);}}
 else if(park){rect(x+155,y+50,18,230,'#d4cbb4',2);rect(x+50,y+155,230,18,'#d4cbb4',2);for(let gx=x+58;gx<x+272;gx+=23)for(let gy=y+58;gy<y+272;gy+=23){const hh2=hash(gx,gy);if(hh2<.32)circle(gx+hh2*9,gy+hh2*7,hh2<.12?2.6:1.5,hh2<.16?'#7d9a5f':'#9db884')}}
 else{rect(x+55,y+55,220,220,'#bcb9ac',3);for(let k=0;k<4;k++)line(x+57+k*52,y+267,x+57+k*52,y+276,'#e3e1d7',1);for(let gx=x+64;gx<x+268;gx+=23)for(let gy=y+64;gy<y+268;gy+=23){const hh2=hash(gx,gy);if(hh2<.3)circle(gx+hh2*9,gy+hh2*7,hh2<.12?2.4:1.4,'#a3a296')}}
 for(let k=0;k<4;k++){rect(x+7,y+27+k*5,17,3,'#e1e0d2');rect(x+27+k*5,y+7,3,17,'#e1e0d2');}
 }
}
function drawBuilding(o){
 const {x,y,bw:a,bh:b,height:hh}=o,tower=o.type==='tower';
 // Upright buildings share a true three-face projection. The roof sits directly above its ground footprint.
 const frontY=y+b*.35,w=a*.87,dx=Math.min(a*.20,b*.29),depth=b*.42,xx=x-w/2-dx/2;
 const lift=hh*(tower?.80:.90),topY=frontY-lift,right=xx+w;
 const projected=player.x+player.r>xx&&player.x-player.r<right+dx&&player.y+player.r>topY-depth-30&&player.y-player.r<frontY;
 ctx.save();
 if(projected)ctx.globalAlpha=.47;
 // The shadow stays on the ground rather than looking like a second sideways building.
 const sx=hh*.22*sunDX,sy=hh*.10;
 polygon([[xx,frontY],[right,frontY],[right+dx+sx,frontY+sy],[xx+sx,frontY+sy]],'#253e3949');
 polygon([[right,topY],[right+dx,topY-depth],[right+dx,frontY-depth],[right,frontY]],tower?'#415963':'#817c73');
 const facade=ctx.createLinearGradient(xx,topY,xx,frontY),fc=tower?['#6d93a6','#486b7e']:o.type==='apartment'?['#9db4b5','#718b90']:['#bfb09a','#978a76'];facade.addColorStop(0,fc[0]);facade.addColorStop(1,fc[1]);rect(xx,topY,w,lift,facade,1);
 const floors=Math.max(1,o.floors||1),gap=lift/floors,cols=Math.max(1,Math.floor((w-8)/12));
 for(let floor=0;floor<floors;floor++){
  const fy=topY+floor*gap;
  for(let c=0;c<cols;c++){
   const wh=hash((o.seed||1)+floor*37.7,c*91.3),winColor=(dayDark>.28&&wh<.42)?(wh<.18?'#ffd98a':'#ffbf66'):(wh<.12?'#d8e6ea':wh<.5?'#54707f':'#2c4f62');
   rect(xx+5+c*(w-8)/cols,fy+Math.min(2,gap*.18),Math.min(9,(w-8)/cols-3),Math.max(2,gap*.60),winColor,1);
  }
  if(tower)line(xx+1,fy+gap, right-1,fy+gap,'#8cabb4',.8);
  const sideInset=dx*.20,sideWidth=dx*.55;
  polygon([[right+sideInset,fy+gap*.22-depth*.2],[right+sideInset+sideWidth,fy+gap*.22-depth*.75],[right+sideInset+sideWidth,fy+gap*.78-depth*.75],[right+sideInset,fy+gap*.78-depth*.2]],tower?'#294957':'#52636a');
 }
 if(tower){
  for(let c=0;c<=Math.floor(w/25);c++)line(xx+c*25,topY,xx+c*25,frontY,'#9cb3bb',1);
 }
 polygon([[xx,topY],[right,topY],[right+dx,topY-depth],[xx+dx,topY-depth]],tower?'#b4c6ca':o.color);
 line(xx,topY,right,topY,tower?'#d8e6e9':'#e9dcc8',1.5);
 line(right,topY,right+dx,topY-depth,tower?'#c6d9df':'#ddd0bf',1.4);
 line(right,topY,right,frontY,tower?'#c2d1d7':'#b5aa9a',1);
 const rh=hash((o.seed||3)*3.1,7.7);
 if(o.type!=='house'&&rh<.75){const hx=xx+w*(.18+rh*.4),hy=topY-depth*.48;polygon([[hx,hy],[hx+16,hy],[hx+19,hy-7],[hx+3,hy-7]],'#75828a');rect(hx+3,hy-16,12,9,'#93a3ab',1);circle(hx+9,hy-12,3,'#46545c');}
 if(tower&&hash((o.seed||5)*5.3,2.2)<.5){const tx2=xx+w*.72,ty2=topY-depth*.55;rect(tx2-5,ty2-14,10,13,'#8a6f5c',2);polygon([[tx2-7,ty2-14],[tx2,ty2-20],[tx2+7,ty2-14]],'#6e5747');}
 if(o.type==='house'){
  // Pitched roof, with a ridge facing up toward the top of the screen.
  polygon([[xx,topY],[xx+w/2,topY-12],[xx+w/2+dx,topY-depth-12],[xx+dx,topY-depth]],'#a87e63');
  polygon([[xx+w/2,topY-12],[right,topY],[right+dx,topY-depth],[xx+w/2+dx,topY-depth-12]],'#795d4e');
 }else{
  const inset=w*.19,qx=xx+inset+dx*.34,qy=topY-depth*.31,ww=w*.55,roofDepth=depth*.42;
  polygon([[qx,qy],[qx+ww,qy],[qx+ww+dx*.42,qy-roofDepth],[qx+dx*.42,qy-roofDepth]],tower?'#809ca5':'#9a9b91');
  if(o.spire){const sx=xx+w*.52+dx*.48,sy=topY-depth*.50;line(sx,sy,sx,sy-36,'#e3e9e6',2.3);circle(sx,sy-36,2.8,dayDark>.25?(Math.floor(clock*1.4)%2?'#ff5040':'#7a241c'):'#ef7b6b');}
 }
 if(projected&&o.minLevel>levelFor(player.score)&&Math.abs(player.y-y)<100&&Math.abs(player.x-x)<100){
  ctx.globalAlpha=.92;ctx.font='bold 11px system-ui';ctx.textAlign='center';rect(x-32,frontY+4,64,17,'#20343ad9',5);ctx.fillStyle='#fff';ctx.fillText('Level '+o.minLevel,x,frontY+16);
 }
 ctx.restore();
}
function drawObject(o){
 let {x,y,r}=o;
 if(['building','apartment','house','tower'].includes(o.type)){drawBuilding(o);return;}
 if(o.type==='tree'){circle(x+sunDX*r*.45,y+3+sunDY*r*.4,r+2,'#42554155');rect(x-2,y-2,4,9,'#75634d',1);circle(x,y-4,r,'#426c4d');circle(x-3,y-7,r*.8,'#628b55');circle(x-5,y-9,r*.48,'#83a76a');circle(x+5,y-3,r*.43,'#527d4c');}
 else if(o.type==='stall'){rect(x-17,y-11,34,22,'#46534b55',2);rect(x-16,y-13,32,22,o.color,3);for(let k=0;k<5;k++)rect(x-15+k*6,y-12,3,20,'#f0e5c9');rect(x-13,y+7,26,4,'#7b6953',1);}
 else if(o.type==='crate'){rect(x-5,y-5,10,10,'#9d7553',1);line(x-4,y-4,x+4,y+4,'#c9a47c',1);line(x+4,y-4,x-4,y+4,'#c9a47c',1);}
 else if(o.type==='person'){
  const stride=Math.sin(clock*8+o.phase)*2.5,skin=o.skin||'#c6a17e';
  circle(x+sunDX*2,y+4,5,'#343c3855');
  line(x-1.8,y+1.5,x-2.4,y+6+stride,'#394754',2.5);line(x+1.8,y+1.5,x+2.4,y+6-stride,'#394754',2.5);
  line(x-3.2,y-3.2,x-5.0,y+1-stride,skin,2.1);line(x+3.2,y-3.2,x+5.0,y+1+stride,skin,2.1);
  rect(x-3.9,y-5,7.8,8.8,o.shirt,2);circle(x,y-7.2,3.4,skin);
  circle(x,y-8.7,2.8,o.hair||'#47372c');
 }
 else if(o.type==='lamp'){if(dayDark>.25){circle(x+2,y-13,14+dayDark*12,`rgba(255,214,130,${.10+.15*dayDark})`);circle(x+4,y-14,4.5,'#ffe9b0')}circle(x+4,y+2,3,'#394c4955');line(x,y,x-2,y-13,'#424f53',2);line(x-2,y-13,x+5,y-13,'#4b5d61',2);rect(x+2,y-15,7,4,'#dfd7a4',1);}
 else if(o.type==='car'){ctx.save();ctx.translate(x,y);if(!o.horizontal)ctx.rotate(Math.PI/2);if(o.dir<0)ctx.rotate(Math.PI);
 rect(-16,-7+3,33,15,'#182b345d',5);for(let a of [-11,10]){rect(a,-9,5,3,'#293137',1);rect(a,6,5,3,'#293137',1);}rect(-16,-7,33,14,o.color,5);rect(-6,-5,13,10,'#5d7882',2);rect(-2,-5,5,10,'#d9e1dc',1);rect(13,-5,3,3,'#f8e8b4',1);rect(13,2,3,3,'#f8e8b4',1);rect(-15,-5,2,3,'#e46657',1);rect(-15,2,2,3,'#e46657',1);rect(-14,-2,30,3,'#ffffff2e',1);if(dayDark>.25){ctx.globalAlpha=.14+.18*dayDark;polygon([[16,-5],[46,-11],[46,11],[16,5]],'#ffe9a8');ctx.globalAlpha=1;circle(16,-3.5,3,'#fff2bc');circle(16,3.5,3,'#fff2bc');circle(-16,0,4,'#ff5544')}ctx.restore();}
 else if(o.type==='fountain'){circle(x+3,y+4,r+2,'#45504640');circle(x,y,r,'#d4d1be');circle(x,y,r-4,'#5f9da6');circle(x,y,7,'#b1d3d1');circle(x,y,3,'#e1eddf');}
 else if(o.type==='bench'){rect(x-8,y-4,16,8,'#464d4e',2);rect(x-8,y-3,16,3,'#a98255',1);rect(x-8,y+1,16,3,'#b38c5c',1);}
 else if(o.type==='hydrant'){circle(x,y,4,'#b8574a');circle(x,y-2,3,'#d77964');}
 else if(o.type==='sign'){line(x,y,x,y-10,'#56645c',2);rect(x-4,y-12,8,5,'#799eaa',1);}
 else {rect(x-4,y-4,8,8,'#4e6860',2);rect(x-5,y-5,10,3,'#789185',1);}
}
function drawHole(p){
 const {x,y,r}=p;circle(x+sunDX*3,y+4,r+5,'#2e433b75');circle(x,y,r+3,p.color);ctx.save();ctx.strokeStyle='#3d3527';ctx.lineWidth=Math.max(1.5,r*.02);for(let k=0;k<8;k++){const a=clock*.07+k*Math.PI/4+Math.sin(p.name.length*k)*.2,len=r*(1.08+hash(k,p.name.length)*.22);ctx.beginPath();ctx.moveTo(x+Math.cos(a)*r*.96,y+Math.sin(a)*r*.96);ctx.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len);ctx.stroke()}for(let k=0;k<9;k++){const a=-clock*.35+k*Math.PI*2/9,rr=r*(1.13+hash(k*3,p.r)*.05);circle(x+Math.cos(a)*rr,y+Math.sin(a)*rr,Math.max(1.6,Math.min(6,r*.045)),hash(k,p.x)>.5?'#6b6252':'#8a8172')}ctx.restore();circle(x,y,r,'#15292e');
 const gr=ctx.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'#02060a');gr.addColorStop(.72,'#060e16');gr.addColorStop(1,'#293e43');circle(x,y,r,gr);
 ctx.save();ctx.globalAlpha=.62;ctx.strokeStyle='#5b777c';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,r*.81,.1,2.1);ctx.stroke();ctx.restore();
 ctx.font='bold '+ Math.max(13,15/zoom)+'px system-ui';ctx.textAlign='center';let title=p.name,tw=ctx.measureText(title).width;rect(x-tw/2-8/zoom,y-r-24/zoom,tw+16/zoom,20/zoom,'#1e3439e6',7/zoom);ctx.fillStyle=p.color;ctx.fillText(title,x,y-r-10/zoom);
}
function render(){
 ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);rect(0,0,w,h,'#78916d');
 ctx.save();ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-camX,-camY);drawGround();
 const onScreen=objects.filter(o=>o.alive&&visible(o.x,o.y,o.type==='tower'?o.height*.9+100:150)).sort((a,b)=>a.y-b.y);
 for(const p of [...holes].sort((a,b)=>a.r-b.r))if(visible(p.x,p.y,p.r+70))drawHole(p);
 for(const o of onScreen)drawObject(o);
 for(const p of particles){if(!visible(p.x,p.y))continue;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.globalAlpha=clamp(p.life/.35,0,1);if(p.debris){rect(-p.size/2,-p.size/2,p.size,p.size*.6,p.c,1);}else circle(0,0,p.size,p.c);ctx.restore();}
 for(const p of rewardPopups){
  ctx.save();ctx.globalAlpha=clamp(p.life/.35,0,1);ctx.font='bold '+(20/zoom)+'px system-ui';ctx.textAlign='center';
  const label='+'+p.points+' pts';ctx.strokeStyle='#182b34';ctx.lineWidth=4/zoom;ctx.lineJoin='round';ctx.strokeText(label,p.x,p.y);ctx.fillStyle='#ffe577';ctx.fillText(label,p.x,p.y);ctx.restore();
 }
 ctx.restore();
 for(let i=0;i<4;i++){ctx.fillStyle='rgba(0,16,32,.07)';ctx.beginPath();ctx.ellipse(((i*421+clock*26)%(w+320))-160,(i*173)%h,120,42,.3,0,Math.PI*2);ctx.fill()}
 for(let i=0;i<5;i++){const bxx=((i*521+clock*75)%(w+200))-100,byy=((i*173)%h)+Math.sin(clock/280+i*1.7)*8,fl=Math.sin(clock/85+i*1.3)*4;ctx.strokeStyle='rgba(34,49,64,.7)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(bxx-8,byy-fl);ctx.quadraticCurveTo(bxx-3,byy+2,bxx,byy);ctx.quadraticCurveTo(bxx+3,byy+2,bxx+8,byy-fl);ctx.stroke()}
 if(dayDark>.03){ctx.fillStyle=`rgba(13,22,58,${dayDark*.34})`;ctx.fillRect(0,0,w,h);}
 const golden=clamp(1-Math.abs(dayDark-.5)*3.2,0,1);if(golden>.05){ctx.fillStyle=`rgba(255,138,54,${golden*.10})`;ctx.fillRect(0,0,w,h);}
 const vg2=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.45,w/2,h/2,Math.max(w,h)*.75);vg2.addColorStop(0,'rgba(0,0,0,0)');vg2.addColorStop(1,cockpit?'rgba(0,0,0,.55)':'rgba(0,0,0,.20)');ctx.fillStyle=vg2;ctx.fillRect(0,0,w,h);
}
function district(x,y){let cx=clamp(Math.round((x-ox-CW/2)/(CW+GAP)),0,2),cy=clamp(Math.round((y-oy-CH/2)/(CH+GAP)),0,1);let lx=x-(ox+cx*(CW+GAP)),ly=y-(oy+cy*(CH+GAP));return cities[cx+cy*3]+(lx>=2*CELL&&lx<3*CELL&&ly>=2*CELL&&ly<3*CELL?' · Market Square':'');}
function updateHud(){if(!player)return;let lvl=levelFor(player.score),start=xpFor(lvl),end=xpFor(lvl+1),pc=clamp(Math.floor((player.score-start)/(end-start)*100),0,100);
 $('level').textContent=lvl;$('score').textContent=player.score;$('bar').style.width=pc+'%';$('next').textContent=(end-player.score)+' points to Level '+(lvl+1);$('percent').textContent=pc+'%';$('location').textContent=district(player.x,player.y);
 $('ranks').innerHTML=[...holes].sort((a,b)=>b.score-a.score).map((p,i)=>'<div class="rank '+(p===player?'current':'')+'"><i>'+(i+1)+'</i><span class="dot" style="background:'+p.color+'"></span><span>'+p.name+'</span><strong>'+p.score+'</strong></div>').join('');
 mc.fillStyle='#607b60';mc.fillRect(0,0,map.width,map.height);for(let j=0;j<2;j++)for(let i=0;i<3;i++){const x=(ox+i*(CW+GAP))/W*map.width,y=(oy+j*(CH+GAP))/H*map.height,ww=CW/W*map.width,hh=CH/H*map.height;mc.fillStyle='#a4a99b';mc.fillRect(x,y,ww,hh);mc.strokeStyle='#75817b';mc.lineWidth=1;for(let k=0;k<=6;k++){mc.beginPath();mc.moveTo(x+k*ww/6,y);mc.lineTo(x+k*ww/6,y+hh);mc.stroke();mc.beginPath();mc.moveTo(x,y+k*hh/6);mc.lineTo(x+ww,y+k*hh/6);mc.stroke();}}
 for(const p of holes){mc.fillStyle=p.color;mc.beginPath();mc.arc(p.x/W*map.width,p.y/H*map.height,p===player?4:2.3,0,6.28);mc.fill();}
}
function loop(t){const dt=Math.min(.045,(t-last)/1000||0);last=t;if(mode==='play')update(dt);render();requestAnimationFrame(loop);}
function start(reset=false){unlockAudio();if(reset)init();mode='play';$('overlay').hidden=true;$('pause').textContent='Pause';canvas.focus();}
function pause(){if(mode!=='play')return;mode='paused';keys={};pointer=null;$('heading').textContent='Paused';$('description').textContent='Your city is waiting for you.';$('play').textContent='Resume game';$('newgame').hidden=false;$('overlay').hidden=false;$('pause').textContent='Resume';}
$('play').onclick=()=>start(mode==='menu');$('newgame').onclick=()=>start(true);$('pause').onclick=()=>mode==='play'?pause():start(mode==='menu');
$('sound').onclick=()=>{sound=!sound;$('sound').textContent='Sound: '+(sound?'On':'Off');if(sound)unlockAudio();};
$('share').onclick=async()=>{try{if(navigator.share){await navigator.share({title:'Sink City',url:location.href});}else{await navigator.clipboard.writeText(location.href);notify('Game link copied');setTimeout(()=>$('toast').classList.remove('show'),2400);}}catch(e){if(e.name!=='AbortError')prompt('Share this link:',location.href);}};
window.addEventListener('keydown',e=>{if((e.key==='Shift'||e.code==='ShiftLeft'||e.code==='ShiftRight')&&!e.repeat&&!shiftFired){cockpit=!cockpit;shiftFired=true}const k=e.key.length===1?e.key.toLowerCase():e.key;if(e.key==='Escape'){if(mode==='play')pause();else if(mode==='paused')start();return;}if(mode==='play'&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(k)){e.preventDefault();keys[k]=true;pointer=null;}});
window.addEventListener('keyup',e=>{keys[e.key.length===1?e.key.toLowerCase():e.key]=false;if(e.key==='Shift'||e.code==='ShiftLeft'||e.code==='ShiftRight'){if(!shiftFired)cockpit=!cockpit;shiftFired=false}});
canvas.addEventListener('pointerdown',e=>{if(mode==='play'){canvas.focus();canvas.setPointerCapture(e.pointerId);pointer={x:e.clientX,y:e.clientY};}});
canvas.addEventListener('pointermove',e=>{if(mode==='play'&&pointer)pointer={x:e.clientX,y:e.clientY};});
canvas.addEventListener('pointerup',()=>pointer=null);canvas.addEventListener('pointercancel',()=>pointer=null);window.addEventListener('blur',()=>{keys={};pointer=null;});
init();requestAnimationFrame(loop);
})();
