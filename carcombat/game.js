(()=>{
'use strict';
const root=document.getElementById('ultimate-city'),$=id=>root.querySelector('#uc-'+id),canvas=$('canvas'),ctx=canvas.getContext('2d');
const VW=900,VH=535,WORLD=2230,SP=310,START=180,COUNT=7,RW=100,ZOOM=1.18;
const road=i=>START+i*SP,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),rand=(a,b)=>a+Math.random()*(b-a),dist=(a,b,c,d)=>Math.hypot(a-c,b-d);
const hash=n=>{let x=Math.sin(n*127.1+25.1)*43758.5453;return x-Math.floor(x)};
const models=[{name:'City Sedan',color:'#416c99',max:145,accel:90,price:0},{name:'Sport Coupe',color:'#b84438',max:190,accel:124,price:300},{name:'Luxury GT',color:'#725a97',max:225,accel:151,price:650}];
const landmarks=[
{name:'Market',c:0,r:1,type:'market',roof:'#c9a877'},
{name:'Grand Hotel',c:4,r:1,type:'hotel',roof:'#aebcc4'},
{name:'Bakery',c:3,r:2,type:'bakery',roof:'#bd8e72'},
{name:'Downtown Offices',c:3,r:3,type:'office',roof:'#839fac'},
{name:'Delivery Depot',c:0,r:4,type:'depot',roof:'#aaa8a0'},
{name:'City Hospital',c:5,r:3,type:'hospital',roof:'#d4d3c8'},
{name:'Central Station',c:5,r:5,type:'station',roof:'#909caa'},
{name:'Marina Shops',c:3,r:5,type:'marina',roof:'#c3b7a1'},
{name:'Riverside Apartments',c:1,r:5,type:'apartments',roof:'#c5aa91'},
{name:'City Garage',c:1,r:4,type:'garage',roof:'#89959c'},
{name:'Post Office',c:2,r:0,type:'post',roof:'#b2b7b0'}
].map(l=>({...l,x:road(l.c)+SP/2,y:road(l.r)+25}));
const named=n=>landmarks.find(p=>p.name===n);
const jobs=[
{title:'Taxi ride',from:'Grand Hotel',to:'Central Station',pay:160,type:'passenger'},
{title:'Bakery delivery',from:'Bakery',to:'Downtown Offices',pay:90,type:'package'},
{title:'Hospital supplies',from:'Delivery Depot',to:'City Hospital',pay:200,type:'supplies'},
{title:'Grocery delivery',from:'Market',to:'Riverside Apartments',pay:130,type:'groceries'},
{title:'Parcel service',from:'Post Office',to:'Marina Shops',pay:180,type:'parcel'},
{title:'Station shuttle',from:'Central Station',to:'Grand Hotel',pay:150,type:'passenger'}
];
let money=0,completed=0,won=0,selected=0,owned=[true,false,false],mode='ready',active=null,phase=0,stopTime=0,clock=600,elapsed=0;
let px=road(2)+122,py=road(4)+25,angle=0,speed=0,cx=0,cy=0,lastTime=0,notice='',noticeT=0,collideT=0;
let stuckT=0;
let keys={left:false,right:false,gas:false,brake:false,stop:false,fire:false};
let buildings=[],traffic=[],particles=[],police=[],disabled=[],shots=[],enemyShots=[];
let chasing=false,wave=0,chaseCooldown=0,fireCooldown=0,volleyTimer=5,playerHits=0,hitGrace=0,flash=0;
const waveSizes=[0,3,5,3],waveNames=['','POLICE SQUAD','POLICE REINFORCEMENTS','MILITARY SQUAD'];
const map=document.createElement('canvas');map.width=WORLD;map.height=WORLD;const m=map.getContext('2d');
function rect(g,x,y,w,h,r,fill){g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();}
function poly(g,pts,fill){g.fillStyle=fill;g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fill();}
function line(g,x1,y1,x2,y2,color,w=1){g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();}
function tree(g,x,y,r){
g.fillStyle='#263d3032';g.beginPath();g.ellipse(x+r*.45,y+r*.48,r*1.1,r*.8,0,0,Math.PI*2);g.fill();g.fillStyle='#37543b';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();g.fillStyle='#68885b';g.beginPath();g.arc(x-r*.23,y-r*.2,r*.72,0,Math.PI*2);g.fill();g.fillStyle='#8ca36c';g.beginPath();g.arc(x-r*.29,y-r*.26,r*.42,0,Math.PI*2);g.fill();
}
function building(x,y,w,h,roof,height,label){
buildings.push({x,y,w,h});let sx=height*.35,sy=height*.47;
poly(m,[[x,y],[x+w,y],[x+w+height*.6,y+height*.64],[x+w+height*.6,y+h+height*.64],[x+height*.6,y+h+height*.64],[x,y+h]],'#25323a29');
m.fillStyle='#8c918d';m.fillRect(x,y,w,h);poly(m,[[x,y+h],[x+w,y+h],[x+w-sx,y+h-sy],[x-sx,y+h-sy]],'#858f90');poly(m,[[x+w,y],[x+w,y+h],[x+w-sx,y+h-sy],[x+w-sx,y-sy]],'#6e7a82');
for(let i=8;i<w-5;i+=15)line(m,x+i,y+h-2,x+i-sx,y+h-sy+3,'#b8d3d633',4);
m.fillStyle=roof;m.fillRect(x-sx,y-sy,w,h);m.strokeStyle='#ffffff66';m.lineWidth=3;m.strokeRect(x-sx+1.5,y-sy+1.5,w-3,h-3);m.fillStyle='#26374331';m.fillRect(x-sx+5,y-sy+5,w-10,3);
if(w>50&&h>45){m.fillStyle='#7e898b';m.fillRect(x-sx+w-22,y-sy+8,13,10);m.fillStyle='#b8c3c0';m.fillRect(x-sx+w-22,y-sy+8,13,3);line(m,x-sx+w-20,y-sy+14,x-sx+w-11,y-sy+14,'#5c686d');}
if(label){m.textAlign='center';m.fillStyle='#263741';m.font='bold 10px system-ui';m.fillText(label,x-sx+w/2,y-sy+h/2+3,w-10);}
}
function park(x,y,seed,label){
m.fillStyle='#8da47b';m.fillRect(x,y,190,190);m.fillStyle='#d1c9b1';m.fillRect(x+85,y,17,190);m.fillRect(x,y+85,190,17);
for(let j=0;j<13;j++){let xx=x+12+hash(seed+j*9)*164,yy=y+12+hash(seed+j*7+34)*164;if(Math.abs(xx-(x+94))>19&&Math.abs(yy-(y+94))>19)tree(m,xx,yy,9+hash(j)*6);}
for(let [r,color] of [[26,'#bfc5b7'],[20,'#78b8c5'],[5,'#c9e9de']]){m.fillStyle=color;m.beginPath();m.arc(x+94,y+94,r,0,Math.PI*2);m.fill();}
m.font='bold 11px system-ui';m.fillStyle='#34523b';m.textAlign='center';m.fillText(label,x+95,y+177);
}
function parking(x,y,w,h){m.fillStyle='#747c80';m.fillRect(x,y,w,h);for(let a=7;a<w-7;a+=20){line(m,x+a,y+3,x+a,y+18,'#c3c6c1',1.4);line(m,x+a,y+h-18,x+a,y+h-3,'#c3c6c1',1.4);}}
function buildCity(){
m.fillStyle='#8e9f80';m.fillRect(0,0,WORLD,WORLD);m.fillStyle='#bfc3b5';
for(let i=0;i<COUNT;i++){m.fillRect(road(i)-RW/2-8,0,RW+16,WORLD);m.fillRect(0,road(i)-RW/2-8,WORLD,RW+16);}
m.fillStyle='#555d61';for(let i=0;i<COUNT;i++){m.fillRect(road(i)-RW/2,0,RW,WORLD);m.fillRect(0,road(i)-RW/2,WORLD,RW);}
for(let i=0;i<COUNT;i++)for(let j=0;j<COUNT-1;j++){
let a=road(j)+RW/2+6,b=road(j+1)-RW/2-6;
for(let t=a;t<b;t+=25){line(m,road(i),t,road(i),Math.min(t+13,b),'#d6c882',1.6);line(m,t,road(i),Math.min(t+13,b),road(i),'#d6c882',1.6);}
line(m,road(i)-RW/2+3,a,road(i)-RW/2+3,b,'#d2d5ce',1.2);line(m,road(i)+RW/2-3,a,road(i)+RW/2-3,b,'#d2d5ce',1.2);line(m,a,road(i)-RW/2+3,b,road(i)-RW/2+3,'#d2d5ce',1.2);line(m,a,road(i)+RW/2-3,b,road(i)+RW/2-3,'#d2d5ce',1.2);
}
for(let i=0;i<COUNT;i++)for(let j=0;j<COUNT;j++){
let xx=road(i),yy=road(j);
for(let k=0;k<9;k++){let v=-40+k*10;m.fillStyle='#d8dfdadd';m.fillRect(xx+v,yy-45,5,9);m.fillRect(xx+v,yy+36,5,9);m.fillRect(xx-45,yy+v,9,5);m.fillRect(xx+36,yy+v,9,5);}
for(let sx of [-1,1])for(let sy of [-1,1]){m.fillStyle='#404a4c';m.fillRect(xx+sx*55-2,yy+sy*55-2,5,8);m.fillStyle='#d8d4b9';m.fillRect(xx+sx*55-1,yy+sy*55-1,3,3);}
}
let roofs=['#bfbaa8','#9aa9aa','#b99f8c','#a0aaa0','#ae9c91','#8d9da6','#d0c4ae'];
for(let i=0;i<COUNT-1;i++)for(let j=0;j<COUNT-1;j++){
let x=road(i)+60,y=road(j)+60,seed=i*71+j*17;m.fillStyle='#d4d2c4';m.fillRect(x-4,y-4,198,198);let l=landmarks.find(a=>a.c===i&&a.r===j);
if((i===2&&j===2)||(i===0&&j===3)||(i===4&&j===4)){park(x,y,seed,i===2?'CENTRAL PARK':i===0?'WEST PARK':'RIVERSIDE PARK');continue;}
if(l){m.fillStyle='#a3ad91';m.fillRect(x,y,190,190);parking(x+12,y+139,166,45);building(x+26,y+20,141,110,l.roof,l.type==='office'||l.type==='hotel'?30:14,l.name.toUpperCase());for(let n=0;n<3;n++)tree(m,x+9,y+25+n*43,8);if(l.type==='hospital'){m.fillStyle='#c94c4b';m.fillRect(x+78,y+43,24,7);m.fillRect(x+87,y+34,7,24);}continue;}
m.fillStyle='#a0ad8b';m.fillRect(x,y,190,190);
for(let a=0;a<2;a++)for(let b=0;b<2;b++){let v=seed+a*19+b*31,bx=x+9+a*94,by=y+9+b*94,w=64+hash(v)*12,h=59+hash(v+6)*15;m.fillStyle='#c8c8b9';m.fillRect(bx-3,by-3,84,82);building(bx+5,by+5,w,h,roofs[Math.floor(hash(v+15)*roofs.length)],(i>=2&&i<=4&&j>=1&&j<=3)?18+hash(v)*15:6+hash(v)*9,'');if(hash(v+67)>.4)tree(m,bx+78,by+76,8);}
}
for(let i=0;i<COUNT;i++)for(let j=0;j<COUNT-1;j++){let pt=road(j)+SP/2;for(let side of [-1,1]){tree(m,road(i)+side*60,pt,8);tree(m,pt,road(i)+side*60,8);}}
}
const TRAFFIC_START=-30,TRAFFIC_END=WORLD+30,TRAFFIC_LENGTH=TRAFFIC_END-TRAFFIC_START,TRAFFIC_GAP=145;
const wrapTraffic=p=>TRAFFIC_START+((p-TRAFFIC_START)%TRAFFIC_LENGTH+TRAFFIC_LENGTH)%TRAFFIC_LENGTH;
const colors=['#d5d8d5','#738c9e','#9a4342','#c3b58b','#4c555c','#586f5e','#bab7c2'];
function tpos(t){return t.axis===0?{x:t.pos,y:road(t.idx)+t.dir*24,a:t.dir===1?0:Math.PI}:{x:road(t.idx)-t.dir*24,y:t.pos,a:t.dir===1?Math.PI/2:-Math.PI/2};}
function trafficCar(axis,idx,dir,pos,max,color){return {axis,idx,dir,pos,color,v:max,max,truck:Math.random()<.12};}
// Spread 42 cars over every lane: at most two per lane, half a city apart.
let laneNumber=0;
for(let axis=0;axis<2;axis++)for(let idx=0;idx<COUNT;idx++)for(let dir of [-1,1]){
let count=laneNumber%2===0?2:1,max=rand(50,65),best=[],bestClear=-1;
for(let attempt=0;attempt<28;attempt++){
let offset=rand(35,WORLD-35),positions=Array.from({length:count},(_,i)=>wrapTraffic(offset+i*TRAFFIC_LENGTH/count));
let candidate=positions.map((pos,i)=>trafficCar(axis,idx,dir,pos,max,colors[(laneNumber+i)%colors.length]));
let clear=Infinity;
for(let t of candidate){let a=tpos(t);clear=Math.min(clear,dist(a.x,a.y,px,py));for(let q of traffic){let b=tpos(q);clear=Math.min(clear,dist(a.x,a.y,b.x,b.y));}}
if(clear>bestClear){best=candidate;bestClear=clear;}
}
traffic.push(...best);laneNumber++;
}
function carDraw(g,x,y,a,col,truck=false,player=false,braking=false,cop=false,dead=false){
g.save();g.translate(x,y);g.rotate(a+Math.PI/2);let w=truck?20:15,h=truck?47:32;
rect(g,-w/2+3,-h/2+4,w,h,4,'#15212b55');
for(let side of [-1,1]){rect(g,side*w/2-2,-h/2+5,4,7,1.5,'#171e25');rect(g,side*w/2-2,h/2-11,4,7,1.5,'#171e25');}
let grad=g.createLinearGradient(-w/2,0,w/2,0);grad.addColorStop(0,'#1c2632');grad.addColorStop(.15,col);grad.addColorStop(.82,col);grad.addColorStop(1,'#424a50');rect(g,-w/2,-h/2,w,h,4,grad);
if(truck){rect(g,-w/2+1,-h/2+3,w-2,10,2,'#718b9a');rect(g,-w/2+1,-h/2+13,w-2,h-17,1,'#b5bbb9');}
else{poly(g,[[-w/2+2,-h/2+8],[w/2-2,-h/2+8],[w/2-3,-h/2+13],[-w/2+3,-h/2+13]],'#395260');rect(g,-w/2+3,-h/2+14,w-6,9,1.5,col);poly(g,[[-w/2+3,h/2-9],[w/2-3,h/2-9],[w/2-2,h/2-5],[-w/2+2,h/2-5]],'#405965');line(g,-w/2+1.5,-h/2+8,-w/2+1.5,h/2-6,'#b5c4cb88',.7);line(g,w/2-1.5,-h/2+8,w/2-1.5,h/2-6,'#151e2488',.7);}
rect(g,-w/2+1,-h/2+1,4,2,1,'#f7f4d5');rect(g,w/2-5,-h/2+1,4,2,1,'#f7f4d5');
if(braking){g.shadowBlur=8;g.shadowColor='#ff2929';}rect(g,-w/2+1,h/2-3,4,2,1,'#f15b52');rect(g,w/2-5,h/2-3,4,2,1,'#f15b52');g.shadowBlur=0;
if(player){g.strokeStyle='#e6f0f6';g.lineWidth=.7;g.strokeRect(-w/2+2,-h/2+2,w-4,h-4);rect(g,-3,h/2-7,6,7,2,'#272d33');rect(g,-1.5,h/2-2,3,8,1,'#5e6972');}
if(cop){rect(g,-w/2+1,-3,w-2,7,1,'#293748');if(!dead){let blink=Math.floor(elapsed*8)%2===0;g.shadowBlur=blink?8:2;g.shadowColor='#ff3d46';rect(g,-w/2+1,-3,w/2-1,3,1,blink?'#ff7377':'#902f3b');g.shadowBlur=blink?2:8;g.shadowColor='#2b9aff';rect(g,0,-3,w/2-1,3,1,blink?'#244b99':'#57b9ff');g.shadowBlur=0;}else rect(g,-w/2+2,-3,w-4,3,1,'#737f86');}
g.restore();
}
function armorDraw(p,dead=false){
ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.a+Math.PI/2);
rect(ctx,-13,-19,26,42,5,'#23322b66');rect(ctx,-13,-18,6,37,2,'#252d2b');rect(ctx,7,-18,6,37,2,'#252d2b');
rect(ctx,-10,-20,20,40,4,dead?'#6c716a':'#65794d');rect(ctx,-8,-17,16,9,2,'#35453e');rect(ctx,-8,-6,16,17,3,dead?'#777d72':'#859168');rect(ctx,-4,-8,8,14,2,'#354238');rect(ctx,-2,-20,4,14,1,'#46584a');rect(ctx,-10,-18,4,3,1,'#e8e1a0');rect(ctx,6,-18,4,3,1,'#e8e1a0');ctx.restore();
}
const nearestRoad=p=>clamp(Math.round((p-START)/SP),0,COUNT-1);
function target(){return active?named(phase===0?active.from:active.to):null;}
function route(){
let t=target();if(!t)return [];
let rx=road(nearestRoad(px)),ry=road(nearestRoad(py)),ty=road(t.r),pts=[[px,py]];
if(Math.abs(px-rx)<Math.abs(py-ry))pts.push([rx,py],[rx,ty],[t.x,ty]);
else{let tx=road(nearestRoad((px+t.x)/2));pts.push([px,ry],[tx,ry],[tx,ty],[t.x,ty]);}
pts.push([t.x,t.y]);return pts;
}
function gps(g,pts,colour,width){if(!pts.length)return;g.strokeStyle=colour;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke();}
function minimap(){
let size=140,xx=VW-size-15,yy=15,sc=size/WORLD;rect(ctx,xx-4,yy-4,size+8,size+8,9,'#12202de8');ctx.save();ctx.translate(xx,yy);ctx.scale(sc,sc);ctx.fillStyle='#7f9575';ctx.fillRect(0,0,WORLD,WORLD);
for(let i=0;i<COUNT;i++){ctx.fillStyle='#c9ced1';ctx.fillRect(road(i)-40,0,80,WORLD);ctx.fillRect(0,road(i)-40,WORLD,80);}
for(let b of buildings){ctx.fillStyle='#52626b';ctx.fillRect(b.x,b.y,b.w,b.h);}
let t=target();if(t){gps(ctx,route(),'#37d3ee',30);ctx.fillStyle='#f5c34c';ctx.beginPath();ctx.arc(t.x,t.y,40,0,Math.PI*2);ctx.fill();}
for(let p of police){ctx.fillStyle=p.military?'#ffc34b':'#ff424c';ctx.beginPath();ctx.arc(p.x,p.y,35,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.stroke();}
ctx.save();ctx.translate(px,py);ctx.rotate(angle);poly(ctx,[[48,0],[-28,-28],[-15,0],[-28,28]],'#116bd0');ctx.restore();ctx.restore();ctx.fillStyle='#f9fbff';ctx.font='bold 9px system-ui';ctx.textAlign='left';ctx.fillText('N',xx+5,yy+11);
}
function draw(){
cx=clamp(px-VW/(2*ZOOM),0,WORLD-VW/ZOOM);cy=clamp(py-VH/(2*ZOOM),0,WORLD-VH/ZOOM);ctx.save();ctx.scale(ZOOM,ZOOM);ctx.translate(-cx,-cy);ctx.drawImage(map,0,0);
if(active){let t=target(),pts=route();gps(ctx,pts,'#163c6333',10);gps(ctx,pts,'#3bd3efb5',4);let rr=28+Math.sin(elapsed*3)*4;ctx.fillStyle='#f7cc5b35';ctx.beginPath();ctx.arc(t.x,t.y,rr,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff0a4';ctx.lineWidth=3;ctx.stroke();let label=phase===0?'PICK UP':'DROP OFF';rect(ctx,t.x-37,t.y-49,74,22,5,'#192733');ctx.fillStyle='#ffdc79';ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillText(label,t.x,t.y-34);}
for(let t of traffic){let p=tpos(t);if(p.x>cx-50&&p.x<cx+VW/ZOOM+50&&p.y>cy-50&&p.y<cy+VH/ZOOM+50)carDraw(ctx,p.x,p.y,p.a,t.color,t.truck);}
for(let p of disabled){ctx.globalAlpha=clamp(p.life,0,1);if(p.military)armorDraw(p,true);else carDraw(ctx,p.x,p.y,p.a,'#8c969b',false,false,false,true,true);}ctx.globalAlpha=1;
for(let p of police){if(p.military)armorDraw(p);else carDraw(ctx,p.x,p.y,p.a,'#e4e6e6',false,false,false,true);rect(ctx,p.x-12,p.y-27,24,4,1,'#253443');rect(ctx,p.x-12,p.y-27,24*p.hp/p.maxHp,4,1,p.military?'#f8c95e':'#ef7377');}
for(let s of shots){ctx.shadowBlur=7;ctx.shadowColor='#ffd173';line(ctx,s.x,s.y,s.x-s.vx*.014,s.y-s.vy*.014,'#ffdd8c',2);ctx.shadowBlur=0;}
for(let s of enemyShots){ctx.shadowBlur=9;ctx.shadowColor='#ff5155';ctx.fillStyle='#ff665b';ctx.beginPath();ctx.arc(s.x,s.y,4,0,Math.PI*2);ctx.fill();line(ctx,s.x,s.y,s.x-s.vx*.025,s.y-s.vy*.025,'#ffa38b',2);ctx.shadowBlur=0;}
for(let a of particles){ctx.globalAlpha=clamp(a.life*3,0,1);ctx.fillStyle=a.color;ctx.beginPath();ctx.arc(a.x,a.y,a.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
if(hitGrace<=0||Math.floor(elapsed*12)%2===0)carDraw(ctx,px,py,angle,models[selected].color,false,true,keys.brake||keys.stop);ctx.restore();
if(clock<360||clock>1140){ctx.fillStyle='#14234536';ctx.fillRect(0,0,VW,VH);}
if(flash>0){ctx.fillStyle='rgba(255,75,60,'+flash*.22+')';ctx.fillRect(0,0,VW,VH);}
minimap();
if(chasing){rect(ctx,15,15,276,47,6,'#512b35eb');ctx.fillStyle='#ffcebc';ctx.font='bold 12px system-ui';ctx.textAlign='left';ctx.fillText('LEVEL '+wave+'/3: '+waveNames[wave],25,32);ctx.fillStyle='#fff';ctx.font='11px system-ui';ctx.fillText(police.length+' vehicles left'+(wave===3?' · Hits: '+playerHits+'/2':''),25,49);}
if(noticeT>0){ctx.font='bold 14px system-ui';let tw=ctx.measureText(notice).width,y=chasing?70:15;rect(ctx,15,y,tw+24,32,7,'#142331e8');ctx.fillStyle='#fff';ctx.textAlign='left';ctx.fillText(notice,27,y+21);}
}
function district(){if(py>road(4))return 'South District';if(px<road(2))return 'Westside';if(px>road(4))return 'East End';if(py<road(2))return 'Northside';return 'Downtown';}
function updateHUD(){
$('money').textContent=money;$('speed').textContent=Math.round(Math.abs(speed)*.65);$('area').textContent=district();$('completed').textContent=completed;$('won').textContent=won;
let v=Math.floor(clock)%1440;$('time').textContent=String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0');
$('chasebar').classList.toggle('hidden',!chasing);$('cops').textContent=police.length;$('wave').textContent=waveNames[wave];$('chasedetail').textContent=wave===3?'Hits: '+playerHits+'/2 · Next volley: '+Math.ceil(volleyTimer)+'s':'Level '+wave+' of 3';
if(active){let t=target(),d=Math.round(dist(px,py,t.x,t.y)*.7);$('objective').textContent=(phase===0?'Pick up at ':'Deliver to ')+t.name;$('detail').textContent=d<28?'Stop inside the yellow circle.':active.title+' · Follow the blue GPS route · '+d+' m away';$('reward').textContent='$'+active.pay;}
else{$('objective').textContent='Free drive';$('detail').textContent='Choose a mission or explore the city.';$('reward').textContent='NO ACTIVE JOB';}
}
function message(t){notice=t;noticeT=3;$('live').textContent=t;}
function renderJobs(){
$('jobs').innerHTML=jobs.map((j,i)=>'<button class="job" data-idx="'+i+'" '+(active?'disabled':'')+'><strong>'+j.title+'</strong><small>'+j.from+' to '+j.to+'</small><span class="pay">Earn $'+j.pay+'</span></button>').join('');
$('cancel').classList.toggle('hidden',!active);
$('jobs').querySelectorAll('button').forEach(b=>b.onclick=()=>{if(active)return;active=jobs[+b.dataset.idx];phase=0;stopTime=0;renderJobs();updateHUD();if(mode==='ready'||mode==='paused')start();message('Mission accepted: '+active.title);canvas.focus();});
}
$('cancel').onclick=()=>{active=null;phase=0;stopTime=0;renderJobs();updateHUD();message('Mission cancelled.');};
function carIcon(col){return '<svg viewBox="0 0 100 54" aria-hidden="true"><ellipse cx="50" cy="44" rx="43" ry="6" fill="#111b25"/><rect x="11" y="31" width="18" height="15" rx="5" fill="#101820"/><rect x="71" y="31" width="18" height="15" rx="5" fill="#101820"/><path d="M10 37L8 27L25 15L34 6H66L75 15L92 27L90 37Z" fill="'+col+'"/><path d="M34 10H66L75 21H25Z" fill="#17303e"/><path d="M12 29H88L85 39H15Z" fill="'+col+'"/><rect x="16" y="30" width="22" height="5" rx="2" fill="#f76454"/><rect x="62" y="30" width="22" height="5" rx="2" fill="#f76454"/><rect x="41" y="30" width="18" height="6" rx="1" fill="#cfd4cb"/></svg>';}
function garage(){
$('garage').innerHTML=models.map((m,i)=>'<button class="car '+(selected===i?'active':'')+'" data-idx="'+i+'">'+carIcon(m.color)+'<strong>'+m.name+'</strong><small>'+Math.round(m.max*.65)+' km/h</small><em>'+(selected===i?'SELECTED':owned[i]?'SELECT':'$'+m.price)+'</em></button>').join('');
$('garage').querySelectorAll('button').forEach(b=>b.onclick=()=>{let i=+b.dataset.idx;if(Math.abs(speed)>5){message('Stop the car before switching.');return;}if(!owned[i]){if(money<models[i].price){message('Earn $'+(models[i].price-money)+' more.');return;}money-=models[i].price;owned[i]=true;}selected=i;garage();updateHUD();draw();canvas.focus();});
}
function trafficUpdate(dt){
let positions=traffic.map(t=>({...t}));
for(let i=0;i<traffic.length;i++){
let t=traffic[i],desired=t.max,headway=Infinity;
for(let j=0;j<positions.length;j++){
if(i===j)continue;
let q=positions[j];
if(q.axis===t.axis&&q.idx===t.idx&&q.dir===t.dir){
let gap=((q.pos-t.pos)*t.dir+TRAFFIC_LENGTH)%TRAFFIC_LENGTH;
headway=Math.min(headway,gap);
if(gap<TRAFFIC_GAP+120)desired=Math.min(desired,Math.max(0,q.v+(gap-TRAFFIC_GAP-70)*.55));
}
// Yield to crossing traffic only when needed, rather than stopping whole streets.
if(t.axis===1&&q.axis===0){
let crossY=road(q.idx)+q.dir*24, crossX=road(t.idx)-t.dir*24;
let ahead=(crossY-t.pos)*t.dir, crossing=(crossX-q.pos)*q.dir;
if(ahead>15&&ahead<105&&crossing>-35&&crossing<100){
let arrival=ahead/Math.max(t.v,22),other=crossing/Math.max(q.v,20);
if(Math.abs(arrival-other)<1.6||crossing<24)desired=Math.min(desired,Math.max(0,(ahead-34)*1.7));
}
}
}
t.v+=clamp(desired-t.v,-100*dt,32*dt);
let travel=Math.min(t.v*dt,Math.max(0,headway-TRAFFIC_GAP));
t.pos=wrapTraffic(t.pos+travel*t.dir);
}
}
function blocked(x,y,a){
if(x<20||y<20||x>WORLD-20||y>WORLD-20)return true;
let points=[[x,y],[x+Math.cos(a)*11,y+Math.sin(a)*11],[x-Math.cos(a)*11,y-Math.sin(a)*11]];
return buildings.some(b=>points.some(p=>p[0]>b.x-6&&p[0]<b.x+b.w+6&&p[1]>b.y-6&&p[1]<b.y+b.h+6));
}
// Recover to the closest clear street without resetting the mission, cash or chase.
function recoverCar(){
let candidates=[];
for(let i=0;i<COUNT;i++)for(let offset of [0,48,-48,96,-96,144,-144]){
let r=road(i),x=clamp(px+offset,START,road(COUNT-1)),y=clamp(py+offset,START,road(COUNT-1));
for(let p of [[x,r,0],[x,r,Math.PI],[r,y,Math.PI/2],[r,y,-Math.PI/2]]){
let [xx,yy,a]=p;
if(blocked(xx,yy,a)||blocked(xx+Math.cos(a)*32,yy+Math.sin(a)*32,a))continue;
let clear=traffic.every(t=>{let q=tpos(t);return dist(xx,yy,q.x,q.y)>48;})&&police.every(q=>dist(xx,yy,q.x,q.y)>55);
let heading=Math.abs(Math.atan2(Math.sin(a-angle),Math.cos(a-angle)));
candidates.push({x:xx,y:yy,a,score:dist(px,py,xx,yy)+heading*7+(clear?0:1500)});
}
}
candidates.sort((a,b)=>a.score-b.score);
let p=candidates[0];if(!p)return;
px=p.x;py=p.y;angle=p.a;speed=0;stuckT=0;collideT=1.2;
message('Back on the road!');
}
function directClear(x,y,tx,ty){let a=Math.atan2(ty-y,tx-x),n=Math.ceil(dist(x,y,tx,ty)/16);for(let i=1;i<=n;i++){let r=i/n;if(blocked(x+(tx-x)*r,y+(ty-y)*r,a))return false;}return true;}
function snap(x,y){let rx=road(nearestRoad(x)),ry=road(nearestRoad(y));return Math.abs(x-rx)<Math.abs(y-ry)?{x:rx,y:clamp(y,START,road(COUNT-1)),v:true}:{x:clamp(x,START,road(COUNT-1)),y:ry,v:false};}
function copPath(p,tx,ty){
let a=snap(p.x,p.y),b=snap(tx,ty),path=[[a.x,a.y]];
if(a.v&&b.v){let r=road(nearestRoad(b.y));path.push([a.x,r],[b.x,r]);}
else if(!a.v&&!b.v){let r=road(nearestRoad(b.x));path.push([r,a.y],[r,b.y]);}
else if(a.v&&!b.v)path.push([a.x,b.y]);else path.push([b.x,a.y]);
path.push([b.x,b.y]);if(directClear(b.x,b.y,tx,ty))path.push([tx,ty]);return path;
}
function spawnWave(level){
chasing=true;wave=level;police=[];enemyShots=[];shots=[];volleyTimer=5;let spots=[];
for(let i=0;i<COUNT;i++)for(let j=0;j<COUNT;j++){let x=road(i),y=road(j),dd=dist(px,py,x,y);if(dd>140){let dot=(x-px)*Math.cos(angle)+(y-py)*Math.sin(angle);spots.push({x,y,rank:dd+Math.max(0,dot)*.85});}}
spots.sort((a,b)=>a.rank-b.rank);
for(let i=0;i<waveSizes[level];i++){let p=spots[i]||{x:road(i),y:road(1)},hp=level===3?3:2;police.push({x:p.x,y:p.y,a:Math.atan2(py-p.y,px-p.x),hp,maxHp:hp,path:[],timer:0,v:0,military:level===3});}
if(level===1)message('Level 1: Police chase started!');
if(level===2)message('Level 2: Five more police cars dispatched!');
if(level===3){playerHits=0;message('FINAL LEVEL: Military squad approaching!');}
}
function spawnChase(){if(chasing||chaseCooldown>0)return;playerHits=0;spawnWave(1);}
function burst(x,y,color,n){for(let i=0;i<n;i++)particles.push({x:x+rand(-5,5),y:y+rand(-5,5),vx:rand(-32,32),vy:rand(-32,32),life:rand(.2,.7),r:rand(1,3),color});}
function endChase(win){
if(!chasing)return;
let result;
if(win){money+=500;won++;result='ALL THREE LEVELS COMPLETE! +$500';}
else{let p=Math.min(money,25);money-=p;result='CAUGHT! −$'+p+'. Chase ended.';}
police=[];disabled=[];shots=[];enemyShots=[];chasing=false;wave=0;chaseCooldown=4;fireCooldown=0;keys.fire=false;collideT=1.2;playerHits=0;hitGrace=0;message(result);garage();updateHUD();
}
function segmentHit(x,y,ox,oy,sx,sy,r){let dx=sx-ox,dy=sy-oy,den=dx*dx+dy*dy,u=den?clamp(((x-ox)*dx+(y-oy)*dy)/den,0,1):0;return dist(x,y,ox+u*dx,oy+u*dy)<r;}
function shotBlocked(s){return buildings.some(b=>s.x>b.x&&s.x<b.x+b.w&&s.y>b.y&&s.y<b.y+b.h);}
function policeUpdate(dt){
hitGrace=Math.max(0,hitGrace-dt);
for(let p of police){
let tx=px,ty=py,dd=dist(p.x,p.y,tx,ty);p.timer-=dt;
if(p.military&&dd<105&&directClear(p.x,p.y,tx,ty)){p.v=0;p.a=Math.atan2(py-p.y,px-p.x);}
else{
if(dd<220&&directClear(p.x,p.y,tx,ty)){p.path=[[tx,ty]];p.timer=.12;}
else if(p.timer<=0||!p.path.length){p.path=copPath(p,tx,ty);p.timer=.9;}
while(p.path.length&&dist(p.x,p.y,...p.path[0])<9)p.path.shift();
if(p.path.length){let [wx,wy]=p.path[0],dx=wx-p.x,dy=wy-p.y,l=Math.hypot(dx,dy),a=Math.atan2(dy,dx);let turn=Math.atan2(Math.sin(a-p.a),Math.cos(a-p.a));p.a+=clamp(turn,-dt*5,dt*5);let desired=clamp(dd*2,18,p.military?104:124);p.v+=clamp(desired-p.v,-150*dt,105*dt);let step=Math.min(l,p.v*dt),nx=p.x+dx/l*step,ny=p.y+dy/l*step;if(!blocked(nx,ny,a)){p.x=nx;p.y=ny;}else{p.timer=0;p.v=0;}}
else p.v=0;
}
if(!p.military&&dist(px,py,p.x,p.y)<26){endChase(false);return;}
if(p.military&&dist(px,py,p.x,p.y)<28&&collideT<=0){speed*=-.25;collideT=1;}
}
if(wave===3&&chasing){
volleyTimer-=dt;
if(volleyTimer<=0){volleyTimer+=5;for(let p of police){let a=Math.atan2(py-p.y,px-p.x),ox=p.x+Math.cos(a)*22,oy=p.y+Math.sin(a)*22;enemyShots.push({x:ox,y:oy,vx:Math.cos(a)*240,vy:Math.sin(a)*240,life:3.5});burst(ox,oy,'#ff8e69',5);}message('Military volley!');}
}
fireCooldown=Math.max(0,fireCooldown-dt);
if(keys.fire&&fireCooldown<=0){
fireCooldown=.22;let a=angle+Math.PI,ox=px+Math.cos(a)*21,oy=py+Math.sin(a)*21;
let candidate=police.filter(p=>{let dx=p.x-ox,dy=p.y-oy,dd=Math.hypot(dx,dy);return dd<350&&dd>0&&(dx*Math.cos(a)+dy*Math.sin(a))/dd>.48;}).sort((a,b)=>dist(ox,oy,a.x,a.y)-dist(ox,oy,b.x,b.y))[0];
if(candidate)a=Math.atan2(candidate.y-oy,candidate.x-ox);
shots.push({x:ox,y:oy,vx:Math.cos(a)*510,vy:Math.sin(a)*510,life:.85});burst(ox,oy,'#ffe3a0',3);
}
for(let s of shots){let ox=s.x,oy=s.y;s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;if(shotBlocked(s)){s.life=0;continue;}
let hit=police.find(p=>segmentHit(p.x,p.y,ox,oy,s.x,s.y,p.military?18:13));
if(hit&&s.life>0){s.life=0;hit.hp--;burst(hit.x,hit.y,'#ffd083',9);if(hit.hp<=0){disabled.push({...hit,life:5});police=police.filter(p=>p!==hit);burst(hit.x,hit.y,'#adb7bc',16);message(hit.military?'Armored vehicle disabled!':'Police car disabled!');}}
}
shots=shots.filter(s=>s.life>0);
for(let s of enemyShots){
let ox=s.x,oy=s.y;s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
if(shotBlocked(s)){s.life=0;continue;}
if(s.life>0&&segmentHit(px,py,ox,oy,s.x,s.y,12)){s.life=0;if(hitGrace<=0){playerHits++;hitGrace=.85;flash=1;burst(px,py,'#ff8b7a',15);if(playerHits>=2){endChase(false);return;}message('HIT! One more hit ends the chase.');}}
}
enemyShots=enemyShots.filter(s=>s.life>0);
for(let p of disabled)p.life-=dt;disabled=disabled.filter(p=>p.life>0);
if(chasing&&!police.length){if(wave<3)spawnWave(wave+1);else endChase(true);}
}
function update(dt){
elapsed+=dt;clock=(clock+dt*.45)%1440;noticeT=Math.max(0,noticeT-dt);collideT=Math.max(0,collideT-dt);chaseCooldown=Math.max(0,chaseCooldown-dt);flash=Math.max(0,flash-dt*2);let model=models[selected];
if(keys.stop)speed+=clamp(-speed,-230*dt,230*dt);else if(keys.gas)speed=Math.min(model.max,speed+model.accel*dt);else if(keys.brake)speed=Math.max(-model.max*.36,speed-(speed>0?180:55)*dt);else speed+=clamp(-speed,-35*dt,35*dt);
let steer=(keys.left?-1:0)+(keys.right?1:0);
let reverse=speed<-.1||(Math.abs(speed)<=.1&&keys.brake&&!keys.gas);
let nextAngle=angle+steer*Math.max(.55,Math.min(Math.abs(speed)/28,1))*(reverse?-1:1)*2.05*dt;
// Steering still works when stopped. Never rotate the body into a building.
if(!blocked(px,py,nextAngle))angle=nextAngle;
let beforeX=px,beforeY=py,dx=Math.cos(angle)*speed*dt,dy=Math.sin(angle)*speed*dt;
let nx=px+dx,ny=py+dy;
if(blocked(nx,ny,angle)){
if(Math.abs(speed)>20&&collideT<=0){message('Careful! Watch the buildings.');collideT=1.1;}
// Slide alongside a wall if there is space, otherwise stop instead of bouncing.
let slideX=!blocked(nx,py,angle)&&Math.abs(dx)>.001,slideY=!blocked(px,ny,angle)&&Math.abs(dy)>.001;
if(slideX&&(!slideY||Math.abs(dx)>=Math.abs(dy))){px=nx;speed*=.65;}
else if(slideY){py=ny;speed*=.65;}
else speed=0;
}else{px=nx;py=ny;}
let trying=(keys.gas||keys.brake)&&!keys.stop;
if(trying&&dist(beforeX,beforeY,px,py)<5*dt)stuckT+=dt;else stuckT=0;
if(blocked(px,py,angle)||stuckT>1.05)recoverCar();
trafficUpdate(dt);
for(let t of traffic){let p=tpos(t),dd=dist(px,py,p.x,p.y),contact=t.truck?26:21;if(dd<contact&&collideT<=0){
speed=0;collideT=1.2;
let a=dd>.001?Math.atan2(py-p.y,px-p.x):angle+Math.PI,space=contact-dd+6,xx=px+Math.cos(a)*space,yy=py+Math.sin(a)*space;
if(!blocked(xx,yy,angle)){px=xx;py=yy;}
if(!chasing&&chaseCooldown<=0)spawnChase();else message('Watch the traffic!');
}}
policeUpdate(dt);
if(keys.stop&&Math.abs(speed)>18&&Math.random()<.45)particles.push({x:px-Math.cos(angle)*10,y:py-Math.sin(angle)*10,vx:0,vy:0,life:.5,r:2.5,color:'#687277'});
for(let p of particles){p.life-=dt;p.r+=dt*3;p.x+=p.vx*dt;p.y+=p.vy*dt;}particles=particles.filter(p=>p.life>0);
if(active){let t=target(),near=dist(px,py,t.x,t.y)<36&&Math.abs(speed)<12;stopTime=near?stopTime+dt:0;if(stopTime>.65){stopTime=0;if(phase===0){phase=1;message(active.type==='passenger'?'Passenger picked up!':'Items loaded. Deliver them now!');}else{money+=active.pay;completed++;message('Mission complete! +$'+active.pay);active=null;phase=0;renderJobs();garage();}}}
updateHUD();
}
function clear(){Object.keys(keys).forEach(k=>{keys[k]=false;$(k).classList.remove('pressed');});}
function start(){mode='running';$('overlay').classList.add('hidden');$('pause').textContent='PAUSE';lastTime=performance.now();canvas.focus({preventScroll:true});}
function pause(){if(mode==='running'){mode='paused';clear();$('title').textContent='CITY PAUSED';$('description').textContent='Your car and mission will be here when you return.';$('start').textContent='CONTINUE DRIVING';$('overlay').classList.remove('hidden');$('pause').textContent='RESUME';}else if(mode==='paused')start();}
function loop(ts){let dt=clamp((ts-lastTime)/1000,0,.045);lastTime=ts;if(mode==='running')update(dt);draw();requestAnimationFrame(loop);}
const mapping={arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'gas',w:'gas',arrowdown:'brake',s:'brake',' ':'stop',f:'fire'};
window.addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(k==='r'&&!e.repeat&&mode==='running'){e.preventDefault();recoverCar();return;}if(k==='p'&&!e.repeat){if(mode==='running'||mode==='paused'){e.preventDefault();pause();}return;}if(mapping[k]&&mode==='running'){e.preventDefault();keys[mapping[k]]=true;$(mapping[k]).classList.add('pressed');}});
window.addEventListener('keyup',e=>{let k=mapping[e.key.toLowerCase()];if(k){keys[k]=false;$(k).classList.remove('pressed');}});window.addEventListener('blur',clear);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='running')pause();});
for(let id of ['left','right','gas','brake','stop','fire']){
let btn=$(id);
btn.addEventListener('pointerdown',e=>{if(mode==='running'){e.preventDefault();keys[id]=true;btn.classList.add('pressed');try{btn.setPointerCapture(e.pointerId);}catch(_){}}});
for(let ev of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(ev,()=>{keys[id]=false;btn.classList.remove('pressed');});
}
$('start').onclick=start;$('pause').onclick=pause;
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+location.pathname);$('share').textContent='Link copied!';setTimeout(()=>$('share').textContent='Copy game link',2000);}catch(_){window.prompt('Copy this game link:',location.origin+location.pathname);}};
buildCity();renderJobs();garage();updateHUD();draw();lastTime=performance.now();requestAnimationFrame(loop);
})();
