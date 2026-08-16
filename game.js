(() => {
const canvas=document.getElementById("game"),ctx=canvas.getContext("2d"),$=s=>document.querySelector(s);
const ui={
  menu:$("#menu"),over:$("#over"),hud:$("#hud"),buttons:$("#buttons"),play:$("#play"),again:$("#again"),back:$("#back"),
  sound:$("#sound"),score:$("#score"),best:$("#best"),alert:$("#alert"),anger:$("#anger"),listCount:$("#listCount"),
  appleCount:$("#appleCount"),whack:$("#whack"),apple:$("#apple"),receipt:$("#receipt"),newBest:$("#newBest"),
  toast:$("#toast"),flash:$("#flash"),intro:$("#introText"),tannoy:$("#tannoy"),
  checkoutOverlay:$("#checkoutOverlay"),checkoutItems:$("#checkoutItems"),checkoutStatus:$("#checkoutStatus")
};

let W=innerWidth,H=innerHeight,dpr=Math.min(devicePixelRatio||1,2),running=false,last=0,introMode=false,introT=0,gameT=0;
let checkoutMode=false,checkoutT=0,checkoutBeepIndex=0;
let audio=null,soundOn=localStorage.getItem("granny_sound")!=="off";
const state={score:0,best:+localStorage.getItem("granny_best")||0,damage:0,chaos:0,alert:0,anger:0,collected:0,apples:3,finished:false,maxAlert:0,chain:0,chainTimer:0};
let granny,workers=[],shoppers=[],products=[],debris=[],particles=[],bus={x:-220},checkout={x:0,y:0,w:0,h:0},shelfRects=[];
let shoppingList=[],lastTannoyAlert=-1;

const productNames=["Milk","Bread","Tea Bags","Cat Food","Custard Creams","Bananas","Apples","Digestives","Cornflakes","Cheese","Marmalade","Paracetamol","Sausages","Potatoes","Sherry"];
const productEmoji={"Milk":"🥛","Bread":"🍞","Tea Bags":"🫖","Cat Food":"🐈","Custard Creams":"🍪","Bananas":"🍌","Apples":"🍎","Digestives":"🍪","Cornflakes":"🥣","Cheese":"🧀","Marmalade":"🍊","Paracetamol":"💊","Sausages":"🌭","Potatoes":"🥔","Sherry":"🍷"};

function resize(){
  W=innerWidth;H=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=W*dpr;canvas.height=H*dpr;canvas.style.width=W+"px";canvas.style.height=H+"px";
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
addEventListener("resize",resize);resize();

function initAudio(){if(!soundOn)return;if(!audio)audio=new(AudioContext||webkitAudioContext)();if(audio.state==="suspended")audio.resume()}
function tone(f,d=.08,type="sine",g=.04,delay=0){
  if(!soundOn)return;initAudio();const t=audio.currentTime+delay,o=audio.createOscillator(),v=audio.createGain();
  o.type=type;o.frequency.setValueAtTime(f,t);v.gain.setValueAtTime(g,t);v.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(v).connect(audio.destination);o.start(t);o.stop(t+d)
}
function noise(d=.12,g=.03,cut=1800){
  if(!soundOn)return;initAudio();const r=audio.sampleRate,b=audio.createBuffer(1,r*d,r),data=b.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length);
  const src=audio.createBufferSource(),gain=audio.createGain(),filter=audio.createBiquadFilter();
  src.buffer=b;gain.gain.value=g;filter.type="lowpass";filter.frequency.value=cut;src.connect(filter).connect(gain).connect(audio.destination);src.start()
}
function sfxCrash(big=false,glass=false){
  tone(big?72:115,.16,"square",big?.085:.045);noise(big?.28:.14,big?.09:.045,big?1200:1700);
  tone(330,.055,"sawtooth",.025,.018);
  if(glass){tone(1800,.05,"square",.018,.02);noise(.18,.025,5000)}
}
function sfxGrumble(intense=false){
  // deliberately cartoonish, non-verbal "granny" vocal effect
  tone(intense?165:220,.09,"sawtooth",.03);tone(intense?132:185,.15,"square",.022,.055);
  if(intense) tone(118,.08,"sawtooth",.018,.13)
}
function sfxWhack(){tone(95,.055,"square",.075);noise(.09,.045,1300)}
function sfxApple(){tone(470,.045,"sine",.035);tone(215,.075,"square",.035,.035)}
function sfxCollect(){tone(560,.05,"square",.03);tone(780,.09,"sine",.035,.05)}
function sfxAlarm(){tone(740,.13,"sine",.022);tone(960,.13,"sine",.022,.14)}
function sfxTannoy(){tone(880,.08,"sine",.025);tone(660,.08,"sine",.025,.11);tone(880,.08,"sine",.025,.22)}
function sfxBeep(){tone(990,.055,"square",.028)}
function sfxTrolley(speed){if(speed>150 && Math.random()<.05) tone(130+rnd(-18,18),.035,"square",.012)}

function toast(t){ui.toast.textContent=t;ui.toast.classList.remove("pop");void ui.toast.offsetWidth;ui.toast.classList.add("pop")}
function tannoy(t){
  ui.tannoy.textContent="🔊  "+t;ui.tannoy.classList.remove("show");void ui.tannoy.offsetWidth;ui.tannoy.classList.add("show");sfxTannoy()
}
function rnd(a,b){return a+Math.random()*(b-a)}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function rectContains(r,x,y,pad=0){return x>r.x-pad&&x<r.x+r.w+pad&&y>r.y-pad&&y<r.y+r.h+pad}

function pickList(){
  shoppingList=[...productNames].sort(()=>Math.random()-.5).slice(0,7).map(name=>({name,got:false}));
}

function buildShelves(){
  shelfRects=[];
  const xs=[W*.19,W*.38,W*.62,W*.81];
  xs.forEach(x=>{
    for(let s=0;s<3;s++){
      const y=H*(.32+s*.16);
      shelfRects.push({x:x-24,y:y-39,w:48,h:78,cx:x,cy:y});
    }
  });
}

function setupWorld(){
  pickList();buildShelves();
  granny={x:W*.5,y:H*.75,vx:0,vy:0,targetX:W*.5,targetY:H*.75,dir:-Math.PI/2,stickCD:0,appleCD:0,lastImpact:0};
  workers=[];shoppers=[];products=[];debris=[];particles=[];
  for(let i=0;i<8;i++) shoppers.push(makeNPC(false));
  shelfRects.forEach((r,ri)=>{
    for(let j=0;j<12;j++){
      products.push({
        x:r.cx+rnd(-18,18),y:r.cy+rnd(-31,31),r:5,name:null,loose:false,vx:0,vy:0,
        color:`hsl(${rnd(0,360)},65%,62%)`,aisle:true,shelf:ri,kind:Math.random()<.14?"glass":"goods"
      });
    }
  });
  shoppingList.forEach((item,i)=>{
    const r=shelfRects[(i*5+2)%shelfRects.length];
    products.push({x:r.cx+rnd(-15,15),y:r.cy+rnd(-24,24),r:8,name:item.name,loose:false,vx:0,vy:0,color:"#ffd36a",aisle:true,shelf:shelfRects.indexOf(r),special:true,kind:item.name==="Sherry"?"glass":"goods"});
  });
  checkout={x:W*.5-60,y:H*.18,w:120,h:40};
}
function makeNPC(worker){
  return {x:rnd(30,W-30),y:rnd(H*.24,H*.82),vx:rnd(-20,20),vy:rnd(-20,20),r:11,stun:0,
    color:worker?"#75afe0":`hsl(${rnd(0,360)},35%,65%)`,path:[],pathTimer:0,role:worker?"staff":"shopper"};
}

function updateHUD(){
  ui.score.textContent=Math.floor(state.score).toLocaleString();
  ui.listCount.textContent=`${state.collected} / ${shoppingList.length}`;
  ui.appleCount.textContent=state.apples;
  ui.alert.textContent=["VALUED CUSTOMER","STAFF WATCHING","MANAGER CALLED","SECURITY ALERT","STORE LOCKDOWN"][state.alert];
  ui.anger.textContent=["MILDLY IRRITATED","CROSS","FUMING","ABSOLUTELY LIVID"][state.anger]
}
function resetState(){
  Object.assign(state,{score:0,damage:0,chaos:0,alert:0,anger:0,collected:0,apples:3,finished:false,maxAlert:0,chain:0,chainTimer:0});
  checkoutMode=false;checkoutT=0;checkoutBeepIndex=0;lastTannoyAlert=-1;ui.checkoutOverlay.classList.add("hidden");
  setupWorld();updateHUD()
}
function setAlert(){
  let a=state.chaos>1300?4:state.chaos>760?3:state.chaos>380?2:state.chaos>140?1:0;
  if(a>state.alert){
    state.alert=a;state.maxAlert=Math.max(state.maxAlert,a);
    toast(["","STAFF WATCHING","MANAGER CALLED","SECURITY ALERT","STORE LOCKDOWN"][a]);sfxAlarm();spawnWorkers();
    if(lastTannoyAlert!==a){
      lastTannoyAlert=a;
      setTimeout(()=>{
        const msg=[
          "",
          "Could a colleague please attend aisle four.",
          "Duty manager to the grocery aisle, please.",
          "Security to the shop floor. Security to the shop floor.",
          "All available colleagues to aisle seven. This is not a drill."
        ][a];
        tannoy(msg)
      },300)
    }
  } else state.alert=a;
  state.anger=state.chaos>950?3:state.chaos>520?2:state.chaos>190?1:0;updateHUD()
}
function spawnWorkers(){
  const need=[0,1,2,4,7][state.alert];
  while(workers.length<need){
    const w=makeNPC(true);w.x=Math.random()<.5?20:W-20;w.y=H*.2+rnd(0,H*.12);workers.push(w)
  }
}

function start(){
  initAudio();resetState();running=true;introMode=true;introT=0;gameT=0;bus.x=-220;
  ui.menu.classList.remove("show");ui.over.classList.remove("show");ui.hud.classList.add("hidden");ui.buttons.classList.add("hidden");
  ui.intro.classList.remove("hidden");last=performance.now();requestAnimationFrame(loop)
}
function end(success=false){
  running=false;ui.hud.classList.add("hidden");ui.buttons.classList.add("hidden");ui.checkoutOverlay.classList.add("hidden");ui.over.classList.add("show");
  const final=Math.max(0,Math.floor(state.score + (success?1800:0) - state.damage*.22));
  const nb=final>state.best;if(nb){state.best=final;localStorage.setItem("granny_best",state.best)}
  ui.newBest.classList.toggle("hidden",!nb);ui.best.textContent=state.best.toLocaleString();
  ui.receipt.innerHTML=`
    <div class="row"><span>Groceries collected</span><strong>${state.collected}/${shoppingList.length}</strong></div>
    <div class="row"><span>Property damage</span><strong>£${state.damage.toFixed(2)}</strong></div>
    <div class="row"><span>Staff annoyed</span><strong>${Math.min(99,Math.floor(state.chaos/38))}</strong></div>
    <div class="row"><span>Highest alert</span><strong>${["None","Watching","Manager","Security","Lockdown"][state.maxAlert]}</strong></div>
    <div class="row"><span>Best chain</span><strong>×${Math.max(1,state.chain||1)}</strong></div>
    <div class="row total"><span>FINAL SCORE</span><strong>${final.toLocaleString()}</strong></div>
    <div class="quote">👵 “Quite busy in there today.”</div>`;
}

function spawnParticle(x,y,color="#fff",n=1){
  for(let i=0;i<n;i++)particles.push({x,y,vx:rnd(-140,140),vy:rnd(-170,55),life:rnd(.4,1.1),max:1.1,color,size:rnd(2,5)})
}
function worldBounds(o){o.x=clamp(o.x,14,W-14);o.y=clamp(o.y,H*.18,H*.87)}

function addChain(amount){
  if(state.chainTimer>0) state.chain++; else state.chain=1;
  state.chainTimer=1.8;
  state.score += amount * Math.max(1,state.chain*.35);
  if(state.chain>=3) toast(`CHAOS CHAIN ×${state.chain}`)
}

function scatterShelf(shelfIndex,forceX,forceY,big){
  const r=shelfRects[shelfIndex];
  let scattered=0;
  for(const p of products){
    if(p.dead||p.shelf!==shelfIndex||p.loose)continue;
    if(Math.random()<(big?.92:.48)){
      p.loose=true;p.vx=forceX*rnd(.45,.95)+rnd(-120,120);p.vy=forceY*rnd(.45,.95)+rnd(-120,120);
      scattered++;
    }
  }
  for(let i=0;i<(big?12:5);i++) debris.push({x:r.cx+rnd(-18,18),y:r.cy+rnd(-32,32),vx:forceX*rnd(.2,.75)+rnd(-150,150),vy:forceY*rnd(.2,.75)+rnd(-110,110),life:rnd(4,9),r:rnd(3,7),color:`hsl(${rnd(0,360)},70%,60%)`});
  return scattered;
}

function crashShelf(index,speed){
  const now=performance.now();if(now-granny.lastImpact<220)return;granny.lastImpact=now;
  const big=speed>155, r=shelfRects[index];
  const glass=products.some(p=>p.shelf===index&&!p.loose&&p.kind==="glass");
  sfxCrash(big,glass);sfxGrumble(big);
  const dmg=big?rnd(35,95):rnd(10,34);state.damage+=dmg;state.chaos+=big?120:48;
  const scattered=scatterShelf(index,granny.vx,granny.vy,big);
  spawnParticle(r.cx,r.cy,big?"#ffd36a":"#ddd",big?22:10);
  addChain(big?220:70);
  granny.vx*=-.38;granny.vy*=-.38;
  toast(big?`AISLE SMASH!  +${scattered} ITEMS`:"CLANG!");
  setAlert()
}

function collectProduct(p){
  const item=shoppingList.find(i=>i.name===p.name&&!i.got);if(!item)return;
  item.got=true;p.dead=true;state.collected++;state.score+=320;sfxCollect();toast(`✓ ${item.name.toUpperCase()}`);
  if(item.name==="Apples")state.apples+=3;updateHUD();
  if(state.collected===shoppingList.length){toast("SHOPPING COMPLETE — GET TO CHECKOUT");state.score+=1000;tannoy("Checkout colleague, brace yourself. Margaret is on her way.")}
}

function whack(){
  if(!running||introMode||checkoutMode||granny.stickCD>0)return;
  granny.stickCD=.55;sfxWhack();sfxGrumble(true);
  spawnParticle(granny.x+Math.cos(granny.dir)*24,granny.y+Math.sin(granny.dir)*24,"#ffd36a",7);
  let hit=false;
  for(const n of [...shoppers,...workers]){
    if(n.stun>0)continue;
    const dx=n.x-granny.x,dy=n.y-granny.y,d=Math.hypot(dx,dy),angle=Math.atan2(dy,dx),diff=Math.abs(Math.atan2(Math.sin(angle-granny.dir),Math.cos(angle-granny.dir)));
    if(d<62&&diff<1.25){
      n.stun=1.8;n.vx+=Math.cos(granny.dir)*185;n.vy+=Math.sin(granny.dir)*185;state.chaos+=48;addChain(95);hit=true;toast("THWACK!")
    }
  }
  if(!hit)toast("HMPH!");setAlert()
}

function throwApple(){
  if(!running||introMode||checkoutMode||granny.appleCD>0||state.apples<=0)return;
  granny.appleCD=.35;state.apples--;sfxApple();updateHUD();
  const candidates=[...workers,...shoppers].filter(n=>n.stun<=0);
  const target=candidates.sort((a,b)=>dist(a,granny)-dist(b,granny))[0];
  const ang=target?Math.atan2(target.y-granny.y,target.x-granny.x):granny.dir;
  debris.push({apple:true,x:granny.x,y:granny.y,vx:Math.cos(ang)*330,vy:Math.sin(ang)*330,life:2.4,r:7,color:"#d94c43"});
  toast("APPLE AWAY!")
}

function updateIntro(dt){
  introT+=dt;
  if(introT<2.2) bus.x += (W*.28-bus.x)*dt*2.1;
  if(introT<1.65) ui.intro.innerHTML='<div class="big">MARGARET, 82</div><div class="sub">SATURDAY · 10:14AM</div>';
  else if(introT<3.25) ui.intro.innerHTML='<div class="big">SEVEN ITEMS.</div><div class="sub">ONE MISSION.</div>';
  else if(introT<4.75) ui.intro.innerHTML='<div class="big">NO PATIENCE.</div><div class="sub">ABSOLUTELY NONE.</div>';
  else{
    introMode=false;ui.intro.classList.add("hidden");ui.hud.classList.remove("hidden");ui.buttons.classList.remove("hidden");
    tannoy("Good morning shoppers. Fresh bakery items are available at the front of store.");toast("FIND THE SHOPPING LIST")
  }
}

function blocked(x,y,pad=9){return shelfRects.some(r=>rectContains(r,x,y,pad))}
function gridPath(sx,sy,tx,ty){
  const cell=Math.max(34,Math.min(48,W/9)), cols=Math.ceil(W/cell), rows=Math.ceil(H/cell);
  const toCell=(x,y)=>({c:clamp(Math.floor(x/cell),0,cols-1),r:clamp(Math.floor(y/cell),0,rows-1)});
  const S=toCell(sx,sy),T=toCell(tx,ty),key=(c,r)=>r*cols+c;
  const q=[S],came=new Map(),seen=new Set([key(S.c,S.r)]);
  let found=null;
  while(q.length){
    const cur=q.shift();if(cur.c===T.c&&cur.r===T.r){found=cur;break}
    for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const c=cur.c+dc,r=cur.r+dr;if(c<0||r<0||c>=cols||r>=rows)continue;
      const x=c*cell+cell/2,y=r*cell+cell/2,k=key(c,r);
      if(seen.has(k)||blocked(x,y,15)||y<H*.17||y>H*.88)continue;
      seen.add(k);came.set(k,cur);q.push({c,r})
    }
  }
  if(!found)return [{x:tx,y:ty}];
  const path=[];let cur=found;
  while(!(cur.c===S.c&&cur.r===S.r)){path.push({x:cur.c*cell+cell/2,y:cur.r*cell+cell/2});cur=came.get(key(cur.c,cur.r));if(!cur)break}
  return path.reverse()
}

function collideGrannyShelves(speed){
  for(let i=0;i<shelfRects.length;i++){
    const r=shelfRects[i];
    if(rectContains(r,granny.x,granny.y,12)){
      crashShelf(i,speed);
      // push granny to nearest outside edge
      const dl=Math.abs(granny.x-r.x),dr=Math.abs(granny.x-(r.x+r.w)),dt=Math.abs(granny.y-r.y),db=Math.abs(granny.y-(r.y+r.h));
      const m=Math.min(dl,dr,dt,db);
      if(m===dl)granny.x=r.x-13;else if(m===dr)granny.x=r.x+r.w+13;else if(m===dt)granny.y=r.y-13;else granny.y=r.y+r.h+13;
    }
  }
}

function updateCheckout(dt){
  checkoutT+=dt;
  const step=0.55;
  const wanted=Math.min(shoppingList.length,Math.floor(checkoutT/step));
  while(checkoutBeepIndex<wanted){
    const item=shoppingList[checkoutBeepIndex];
    const div=document.createElement("div");div.className="checkoutItem";div.textContent=productEmoji[item.name]||"▣";div.title=item.name;ui.checkoutItems.appendChild(div);
    sfxBeep();checkoutBeepIndex++;
    ui.checkoutStatus.textContent=checkoutBeepIndex<shoppingList.length?`${item.name} scanned...`:"Payment approved. Margaret remains entirely unapologetic."
  }
  if(checkoutT>shoppingList.length*step+1.8)end(true)
}

function beginCheckout(){
  if(checkoutMode)return;
  checkoutMode=true;checkoutT=0;checkoutBeepIndex=0;ui.checkoutItems.innerHTML="";ui.checkoutOverlay.classList.remove("hidden");
  ui.buttons.classList.add("hidden");ui.checkoutStatus.textContent="Please place your items on the belt.";tannoy("Checkout three is now temporarily closed to everyone except Margaret.")
}

function updateGame(dt){
  gameT+=dt;state.chainTimer=Math.max(0,state.chainTimer-dt);
  granny.stickCD=Math.max(0,granny.stickCD-dt);granny.appleCD=Math.max(0,granny.appleCD-dt);
  if(checkoutMode){updateCheckout(dt);return}

  // trolley movement: acceleration + low friction = momentum and drifty turns
  const dx=granny.targetX-granny.x,dy=granny.targetY-granny.y,dd=Math.hypot(dx,dy)||1;
  const desiredSpeed=state.anger===3?250:state.anger===2?220:195;
  const inputMag=Math.min(1,dd/75);
  const ax=dx/dd*desiredSpeed*3.6*inputMag, ay=dy/dd*desiredSpeed*3.6*inputMag;
  granny.vx+=ax*dt;granny.vy+=ay*dt;
  const friction=Math.pow(state.anger>=2?.32:.24,dt);
  granny.vx*=friction;granny.vy*=friction;
  let sp=Math.hypot(granny.vx,granny.vy);
  const max=state.anger===3?285:230;
  if(sp>max){granny.vx=granny.vx/sp*max;granny.vy=granny.vy/sp*max;sp=max}
  granny.x+=granny.vx*dt;granny.y+=granny.vy*dt;
  if(sp>8)granny.dir=Math.atan2(granny.vy,granny.vx);
  worldBounds(granny);collideGrannyShelves(sp);sfxTrolley(sp);

  for(const p of products){
    if(p.dead)continue;
    if(p.loose){
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.2,dt);p.vy*=Math.pow(.2,dt);worldBounds(p);
      // loose products cause secondary collisions with stocked products
      if(Math.hypot(p.vx,p.vy)>70){
        for(const o of products){
          if(o===p||o.dead||o.loose||!o.aisle)continue;
          if(Math.hypot(o.x-p.x,o.y-p.y)<12){
            o.loose=true;o.vx=p.vx*.65+rnd(-70,70);o.vy=p.vy*.65+rnd(-70,70);state.damage+=rnd(1,5);addChain(18);
          }
        }
      }
    }
    const d=Math.hypot(p.x-granny.x,p.y-granny.y);
    if(p.special&&d<30)collectProduct(p);
    else if(d<27&&sp>90&&!p.loose){
      p.loose=true;p.vx=granny.vx*.9+rnd(-105,105);p.vy=granny.vy*.9+rnd(-105,105);
      state.damage+=rnd(3,12);state.chaos+=22;sfxCrash(sp>150,p.kind==="glass");sfxGrumble(sp>155);addChain(sp>150?75:28);setAlert()
    }
  }

  for(const n of shoppers){
    n.stun=Math.max(0,n.stun-dt);
    if(n.stun<=0){
      if(Math.random()<dt*.45){n.vx=rnd(-35,35);n.vy=rnd(-35,35)}
      const nx=n.x+n.vx*dt,ny=n.y+n.vy*dt;if(!blocked(nx,ny,6)){n.x=nx;n.y=ny}else{n.vx*=-1;n.vy*=-1}
      worldBounds(n)
    }else{n.x+=n.vx*dt;n.y+=n.vy*dt;n.vx*=.94;n.vy*=.94}
    if(Math.hypot(n.x-granny.x,n.y-granny.y)<25&&sp>82){
      n.stun=.85;n.vx=granny.vx*.7;n.vy=granny.vy*.7;state.chaos+=20;addChain(30);toast("OI!");sfxGrumble()
    }
  }

  for(const w of workers){
    w.stun=Math.max(0,w.stun-dt);w.pathTimer-=dt;
    if(w.stun>0){w.x+=w.vx*dt;w.y+=w.vy*dt;w.vx*=.94;w.vy*=.94;continue}
    if(w.pathTimer<=0||!w.path.length){w.path=gridPath(w.x,w.y,granny.x,granny.y);w.pathTimer=.55+rnd(0,.25)}
    const target=w.path[0]||granny,dxw=target.x-w.x,dyw=target.y-w.y,dw=Math.hypot(dxw,dyw)||1;
    if(dw<18&&w.path.length>1)w.path.shift();
    const speed=state.alert<3?42:62+state.alert*14;
    w.vx=dxw/dw*speed;w.vy=dyw/dw*speed;
    const nx=w.x+w.vx*dt,ny=w.y+w.vy*dt;if(!blocked(nx,ny,8)){w.x=nx;w.y=ny}
    worldBounds(w);
    const gd=Math.hypot(w.x-granny.x,w.y-granny.y);
    if(gd<25){
      state.chaos+=20*dt;state.score=Math.max(0,state.score-16*dt);
      granny.vx*=.96;granny.vy*=.96;
      if(Math.random()<dt*.9){toast(state.alert>=4?"STOP, MADAM!":"MADAM!");sfxAlarm()}
    }
  }

  for(const d of debris){
    d.x+=d.vx*dt;d.y+=d.vy*dt;d.vx*=Math.pow(.35,dt);d.vy*=Math.pow(.35,dt);d.life-=dt;
    if(d.apple){
      for(const n of [...workers,...shoppers]){
        if(n.stun>0)continue;
        if(Math.hypot(d.x-n.x,d.y-n.y)<17){
          n.stun=1.65;n.vx=d.vx*.48;n.vy=d.vy*.48;d.life=0;state.chaos+=38;addChain(80);toast("BONK!");sfxWhack();break
        }
      }
    }
  }
  debris=debris.filter(d=>d.life>0);products=products.filter(p=>!p.dead);

  for(const q of particles){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=95*dt;q.life-=dt}
  particles=particles.filter(q=>q.life>0);

  state.chaos=Math.max(0,state.chaos-dt*1.25);setAlert();

  if(state.collected===shoppingList.length && granny.y<checkout.y+checkout.h+34 && Math.abs(granny.x-(checkout.x+checkout.w/2))<85){
    state.finished=true;state.score+=2200;toast("CHECKOUT COMPLETE");setTimeout(beginCheckout,420)
  }
  updateHUD()
}

function drawBus(){
  ctx.fillStyle="#c93f3f";ctx.fillRect(bus.x,H*.64,190,62);ctx.fillStyle="#dfeef4";
  for(let i=0;i<4;i++)ctx.fillRect(bus.x+12+i*39,H*.65,29,22);
  ctx.fillStyle="#111";ctx.beginPath();ctx.arc(bus.x+37,H*.71,12,0,Math.PI*2);ctx.arc(bus.x+151,H*.71,12,0,Math.PI*2);ctx.fill();
  if(introT>1.2){ctx.fillStyle="#222";ctx.fillRect(bus.x+155,H*.65,28,47)}
}
function drawShop(){
  ctx.fillStyle="#d9dfd8";ctx.fillRect(0,0,W,H);ctx.fillStyle="#eef1ed";ctx.fillRect(0,H*.14,W,H*.74);
  // tiled floor
  ctx.strokeStyle="#d8ddd7";ctx.lineWidth=1;
  for(let x=0;x<W;x+=38){ctx.beginPath();ctx.moveTo(x,H*.14);ctx.lineTo(x,H*.87);ctx.stroke()}
  for(let y=H*.14;y<H*.87;y+=38){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
  ctx.fillStyle="#adb8ad";ctx.fillRect(0,H*.16,W,8);
  ctx.fillStyle="#4a6652";ctx.fillRect(checkout.x,checkout.y,checkout.w,checkout.h);ctx.fillStyle="#fff";ctx.font="bold 11px sans-serif";ctx.fillText("CHECKOUT 3",checkout.x+18,checkout.y+25);
  shelfRects.forEach(r=>{
    ctx.fillStyle="#666c65";ctx.fillRect(r.x,r.y,r.w,r.h);
    ctx.fillStyle="#967b62";ctx.fillRect(r.x+5,r.y+7,r.w-10,5);ctx.fillRect(r.x+5,r.y+r.h/2-2,r.w-10,5);ctx.fillRect(r.x+5,r.y+r.h-12,r.w-10,5)
  });
  ctx.fillStyle="#c6cfc5";ctx.fillRect(0,H*.87,W,H*.13)
}
function drawPerson(n){
  ctx.save();ctx.translate(n.x,n.y);ctx.fillStyle=n.color;ctx.beginPath();ctx.arc(0,-8,6,0,Math.PI*2);ctx.fill();ctx.fillRect(-6,-2,12,16);
  if(n.role==="staff"){ctx.fillStyle="#eff7ff";ctx.fillRect(-5,1,10,4)}
  if(n.stun>0){ctx.fillStyle="#e5b93c";ctx.font="bold 13px sans-serif";for(let i=0;i<3;i++){const a=performance.now()/300+i*2.1;ctx.fillText("✦",Math.cos(a)*15,Math.sin(a)*10-18)}}
  ctx.restore()
}
function drawProduct(p){
  ctx.save();ctx.translate(p.x,p.y);ctx.fillStyle=p.color;if(p.special){ctx.shadowBlur=11;ctx.shadowColor="#ffd36a"}
  if(p.kind==="glass"){ctx.fillRect(-p.r*.55,-p.r,p.r*1.1,p.r*2)}else ctx.fillRect(-p.r,-p.r,p.r*2,p.r*2);
  ctx.shadowBlur=0;if(p.special){ctx.fillStyle="#1f2c23";ctx.font="bold 8px sans-serif";ctx.textAlign="center";ctx.fillText("!",0,3)}ctx.restore()
}
function drawGranny(){
  const speed=Math.hypot(granny.vx,granny.vy), drift=Math.atan2(granny.vy,granny.vx)-granny.dir;
  ctx.save();ctx.translate(granny.x,granny.y);ctx.rotate(granny.dir);
  if(speed>150){
    ctx.strokeStyle="#64746b88";ctx.lineWidth=2;
    for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-25-i*7,18+i*2);ctx.lineTo(-45-i*10,22+i*2);ctx.stroke()}
  }
  // trolley with a tiny sideways lean at speed
  ctx.save();ctx.translate(2,0);ctx.rotate(clamp(drift,-.25,.25)*.3);
  ctx.strokeStyle="#49514e";ctx.lineWidth=4;ctx.strokeRect(4,-12,28,23);ctx.beginPath();ctx.arc(10,13,4,0,Math.PI*2);ctx.arc(27,13,4,0,Math.PI*2);ctx.stroke();ctx.restore();
  // Margaret
  ctx.fillStyle="#d7d1c5";ctx.beginPath();ctx.arc(-13,-8,9,0,Math.PI*2);ctx.fill();
  // grey curls
  ctx.fillStyle="#ece8df";for(const [x,y] of [[-18,-14],[-12,-17],[-6,-14]]){ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill()}
  ctx.fillStyle="#c393a6";ctx.fillRect(-23,0,19,22); // cardigan
  ctx.fillStyle="#f0d9ad";ctx.fillRect(-20,7,13,10); // floral-ish dress panel
  ctx.fillStyle="#814b62";for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(-17+i*4,10+(i%2)*4,1.3,0,Math.PI*2);ctx.fill()}
  ctx.fillStyle="#2b312c";ctx.fillRect(-21,20,5,12);ctx.fillRect(-10,20,5,12);
  ctx.strokeStyle="#333";ctx.lineWidth=2;ctx.strokeRect(-21,-12,7,5);ctx.strokeRect(-12,-12,7,5);ctx.beginPath();ctx.moveTo(-14,-10);ctx.lineTo(-12,-10);ctx.stroke();
  ctx.strokeStyle="#795437";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-5,3);ctx.lineTo(-1,29);ctx.stroke();
  ctx.restore()
}
function drawDebris(d){ctx.save();ctx.translate(d.x,d.y);ctx.fillStyle=d.color;ctx.beginPath();ctx.arc(0,0,d.r,0,Math.PI*2);ctx.fill();ctx.restore()}
function draw(){
  if(introMode){
    ctx.fillStyle="#9db3c1";ctx.fillRect(0,0,W,H);ctx.fillStyle="#6f8a76";ctx.fillRect(0,H*.72,W,H*.28);ctx.fillStyle="#444";ctx.fillRect(0,H*.70,W,40);drawBus();
    ctx.fillStyle="#e8e7df";ctx.fillRect(W*.58,H*.27,W*.34,H*.38);ctx.fillStyle="#3b5e49";ctx.fillRect(W*.63,H*.35,W*.24,H*.12);ctx.fillStyle="#fff";ctx.font="bold 18px sans-serif";ctx.fillText("FRESHO",W*.67,H*.43);
    const mx=introT<2.1?bus.x+174:Math.min(W*.54,bus.x+174+(introT-2.1)*42),my=H*.69;
    ctx.fillStyle="#d7d0c3";ctx.beginPath();ctx.arc(mx,my-18,8,0,Math.PI*2);ctx.fill();ctx.fillStyle="#c393a6";ctx.fillRect(mx-8,my-9,16,20);ctx.strokeStyle="#7a5537";ctx.beginPath();ctx.moveTo(mx+7,my);ctx.lineTo(mx+11,my+19);ctx.stroke();
    return
  }
  drawShop();for(const p of products)drawProduct(p);for(const d of debris)drawDebris(d);for(const s of shoppers)drawPerson(s);for(const w of workers)drawPerson(w);
  for(const q of particles){ctx.globalAlpha=Math.max(0,q.life/q.max);ctx.fillStyle=q.color;ctx.fillRect(q.x,q.y,q.size,q.size)}ctx.globalAlpha=1;drawGranny()
}

function loop(now){
  if(!running)return;const dt=Math.min(.033,(now-last)/1000||.016);last=now;
  if(introMode)updateIntro(dt);else updateGame(dt);draw();requestAnimationFrame(loop)
}

let dragging=false;
canvas.addEventListener("pointerdown",e=>{if(!running||introMode||checkoutMode)return;dragging=true;granny.targetX=e.clientX;granny.targetY=e.clientY});
canvas.addEventListener("pointermove",e=>{if(!running||introMode||checkoutMode||!dragging)return;granny.targetX=e.clientX;granny.targetY=e.clientY});
canvas.addEventListener("pointerup",()=>dragging=false);canvas.addEventListener("pointercancel",()=>dragging=false);

ui.whack.onclick=whack;ui.apple.onclick=throwApple;ui.play.onclick=start;ui.again.onclick=start;
ui.back.onclick=()=>{ui.over.classList.remove("show");ui.menu.classList.add("show");ui.best.textContent=state.best.toLocaleString()};
ui.sound.onclick=()=>{soundOn=!soundOn;localStorage.setItem("granny_sound",soundOn?"on":"off");ui.sound.textContent=soundOn?"🔊":"🔇";if(soundOn){initAudio();tone(520,.05)}};

ui.sound.textContent=soundOn?"🔊":"🔇";ui.best.textContent=state.best.toLocaleString();setupWorld();drawShop();
})();