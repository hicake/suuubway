import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const mount = document.querySelector('#game');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x78b9df);
scene.fog = new THREE.Fog(0x9bc9e4, 95, 235);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 240);
camera.position.set(0, 5.2, 10.5);
camera.lookAt(0, 1.15, -8);

const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = false; // Keep frame time stable on large procedural scenes.
renderer.shadowMap.autoUpdate = false;
renderer.physicallyCorrectLights = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.18;
renderer.setClearColor(0x9bc9e4);
renderer.outputColorSpace=THREE.SRGBColorSpace;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdff5ff, 0x53604a, 2.0));
const sun = new THREE.DirectionalLight(0xffffff, 2.3);
sun.position.set(-5, 12, 8); sun.castShadow = false;
scene.add(sun);
const fillLight=new THREE.DirectionalLight(0xb9dcff,.75); fillLight.position.set(8,7,-12); scene.add(fillLight);
const ambientGlow=new THREE.PointLight(0x6bb8ff,18,42,2); ambientGlow.position.set(0,7,-22); scene.add(ambientGlow);

const mat = (color, roughness=.8, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
const mats = {
  ground:mat(0x555d62), sleeper:mat(0x393e42), rail:mat(0xb9c2c8,.35,.8),
  red:mat(0xe34b36), blue:mat(0x1674b8), yellow:mat(0xffc928),
  dark:mat(0x1d2b37), skin:mat(0xf1b58a), pants:mat(0x263e83),
  white:mat(0xe9f0f3), coin:mat(0xffc928,.25,.65), green:mat(0x38b879), glass: new THREE.MeshPhysicalMaterial({color:0x18394b,roughness:.16,metalness:.45,clearcoat:1}), chrome:mat(0xbac7ce,.22,.92), rubber:mat(0x10171c,.95), orange:mat(0xff782e,.45,.12), roof:mat(0x6d7478,.55,.72)
};

// Procedural materials: textures are generated locally, so no extra downloads are needed.
function makeTexture(base, specks, count=1800, size=256) {
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'); ctx.fillStyle=base; ctx.fillRect(0,0,size,size);
  for(let i=0;i<count;i++){
    const c=specks[Math.floor(Math.random()*specks.length)];
    ctx.globalAlpha=.12+Math.random()*.38; ctx.fillStyle=c;
    const w=1+Math.random()*5, h=1+Math.random()*5;
    ctx.fillRect(Math.random()*size,Math.random()*size,w,h);
  }
  ctx.globalAlpha=1;
  const tex=new THREE.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=8;
  return tex;
}
const gravelTex=makeTexture('#555b5e',['#a6a29a','#252b2e','#777d7d','#c2b9a5'],3200);
gravelTex.repeat.set(3,36);
mats.ground.map=gravelTex; mats.ground.color.set(0xffffff); mats.ground.needsUpdate=true;
const woodTex=makeTexture('#514033',['#a9855d','#211b17','#c3a078'],900);
woodTex.repeat.set(1,2);
mats.sleeper.map=woodTex; mats.sleeper.color.set(0xffffff); mats.sleeper.needsUpdate=true;
const steelTex=makeTexture('#9ba8ae',['#e8f0f2','#46545b','#73838b'],700);
steelTex.repeat.set(1,8);
mats.rail.map=steelTex; mats.rail.color.set(0xffffff); mats.rail.needsUpdate=true;
const trainTex=makeTexture('#a92d26',['#ed6250','#591c1b','#f39a70'],500);
trainTex.repeat.set(2,2);
mats.red.map=trainTex; mats.red.color.set(0xffffff); mats.red.needsUpdate=true;

const box = (w,h,d,material,x,y,z,parent=scene) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true; parent.add(mesh); return mesh;
};

// Track bed and three tracks
box(12,.25,180,mats.ground,0,-.35,-65);
const sleepers=[];
for(let z=8;z>-150;z-=3.2){
  const sleeper=box(11,.18,.55,mats.sleeper,0,-.19,z);
  sleepers.push(sleeper);
}
for(const x of [-2.15,0,2.15]){
  for(const side of [-.58,.58]) box(.13,.16,180,mats.rail,x+side,-.04,-65);
}
for(const x of [-5.8,5.8]){
  box(.35,2.2,180,mats.dark,x,-.1,-65);
  for(let z=5;z>-150;z-=9) box(.12,2.1,.5,mats.yellow,x,1,z);
}
// Repeating trackside lights make the forward movement much easier to read.
const roadsideMarkers=[];
for(let z=5;z>-150;z-=12){
  for(const x of [-5.35,5.35]){
    const marker=box(.16,.85,.18,mats.yellow,x,.45,z);
    roadsideMarkers.push(marker);
  }
}

// Shared city materials avoid allocating hundreds of duplicate materials.
const cityMats=[0x78909c,0x9aabb1,0x536c7b,0xc0b4a1].map(c=>mat(c));
const windowMat=mat(0xffdf8a,.45,.15);
// Distant city blocks use InstancedMesh instead of thousands of separate meshes.
// This cuts draw calls dramatically and prevents the short-freeze as the scene warms up.
const cityBuildingGeometry=new THREE.BoxGeometry(1,1,1);
const cityWindowGeometry=new THREE.BoxGeometry(1,1,1);
const cityBuildingInstances=cityMats.map(material=>{
  const mesh=new THREE.InstancedMesh(cityBuildingGeometry,material,68);
  mesh.castShadow=false; mesh.receiveShadow=false; scene.add(mesh); return mesh;
});
const cityWindowInstances=new THREE.InstancedMesh(cityWindowGeometry,windowMat,2600);
cityWindowInstances.castShadow=false; cityWindowInstances.receiveShadow=false; scene.add(cityWindowInstances);
const cityDummy=new THREE.Object3D();
let buildingCounts=[0,0,0,0], windowCount=0;
for(let i=0;i<34;i++){
  const z=-i*5-8;
  for(const side of [-1,1]){
    const h=3+Math.random()*12, w=2+Math.random()*4;
    const x=side*(9+Math.random()*4), materialIndex=i%4;
    cityDummy.position.set(x,h/2-.2,z); cityDummy.scale.set(w,h,3); cityDummy.updateMatrix();
    cityBuildingInstances[materialIndex].setMatrixAt(buildingCounts[materialIndex]++,cityDummy.matrix);
    for(let yy=1;yy<h-1;yy+=1.7) for(let xx=-w/2+.5;xx<w/2-.2;xx+=1.1){
      if(windowCount>=cityWindowInstances.count) break;
      cityDummy.position.set(x+xx,yy,z+1.53); cityDummy.scale.set(.35,.5,.04); cityDummy.updateMatrix();
      cityWindowInstances.setMatrixAt(windowCount++,cityDummy.matrix);
    }
  }
}
for(let i=0;i<cityBuildingInstances.length;i++){
  cityBuildingInstances[i].count=buildingCounts[i];
  cityBuildingInstances[i].instanceMatrix.needsUpdate=true;
}
cityWindowInstances.count=windowCount;
cityWindowInstances.instanceMatrix.needsUpdate=true;

// Player: layered low-poly character with clothing details and articulated limbs.
const player = new THREE.Group(); scene.add(player);
const torso=box(.66,.82,.38,mats.blue,0,1.35,0,player);
const chest=box(.52,.28,.405,mat(0x20a0df,.55),0,1.48,-.005,player);
const head=new THREE.Mesh(new THREE.SphereGeometry(.255,24,18),mats.skin);head.position.set(0,2.02,0);head.castShadow=true;player.add(head);
const hair=new THREE.Mesh(new THREE.SphereGeometry(.265,20,14,0,Math.PI*2,0,Math.PI*.56),mats.dark);hair.position.set(0,2.09,-.015);player.add(hair);
const face=box(.12,.035,.018,mat(0x302b2a),0,2.01,.244,player);
const neck= new THREE.Mesh(new THREE.CylinderGeometry(.09,.1,.16,12),mats.skin); neck.position.set(0,1.83,0); player.add(neck);
function limb(w,h,d,material,x,y,z,parent){const pivot=new THREE.Group();pivot.position.set(x,y,z);parent.add(pivot);box(w,h,d,material,0,-h/2,0,pivot);return pivot;}
const armL=limb(.2,.68,.22,mats.blue,-.43,1.72,0,player), armR=limb(.2,.68,.22,mats.blue,.43,1.72,0,player);
const handL=new THREE.Mesh(new THREE.SphereGeometry(.105,12,10),mats.skin);handL.position.set(0,-.69,0);armL.add(handL);
const handR=handL.clone();handR.position.set(0,-.69,0);armR.add(handR);
const legL=limb(.25,.68,.27,mats.pants,-.19,.82,0,player), legR=limb(.25,.68,.27,mats.pants,.19,.82,0,player);
box(.31,.15,.46,mats.white,-.19,.12,.06,player);box(.31,.15,.46,mats.white,.19,.12,.06,player);
// Backpack and reflective shoulder stripes.
box(.48,.53,.2,mat(0x152d42),0,1.38,-.27,player);
box(.68,.055,.405,mats.yellow,0,1.66,.005,player);
player.position.z=3;

let lane=0, jumpY=0, jumpV=0, sliding=0, running=false, over=false;
let ridingTrain=null, rideHeight=0, rampCooldown=0, climbingRamp=null, trainJumping=false, jumpBaseHeight=0, jumpFromTrain=null;
let fallingFromTrain=null, fallingOffTrain=false, fallY=0, fallVelocity=0;
let score=0, coins=0, speed=19, spawnDistance=0;
const obstacles=[], pickups=[];
const scoreEl=document.querySelector('#score'), coinsEl=document.querySelector('#coins'), bestEl=document.querySelector('#best');
const overlay=document.querySelector('#overlay'), title=document.querySelector('#title'), message=document.querySelector('#message'), startBtn=document.querySelector('#start');
const pauseBtn=document.querySelector('#pauseBtn');
let best=Number(localStorage.getItem('subwayRunnerBest')||0); bestEl.textContent=best;

function makeTrain(l,z){
  const g=new THREE.Group(); const x=l*2.15;
  // One long train consists of three connected, detailed cars.
  for(let car=0;car<3;car++){
    const cz=-car*10.4;
    box(1.95,2.85,10,mats.red,x,1.48,cz,g);
    box(2.0,.16,10.05,mats.roof,x,2.96,cz,g);
    box(1.99,.18,10.02,mats.dark,x,.12,cz,g);
    // continuous side panels, windows, doors and yellow safety stripe
    for(const side of [-1,1]){
      box(.035,.13,9.7,mats.yellow,x+side*1.0,1.02,cz,g);
      for(let w=-1;w<=1;w++){
        box(.035,.86,1.72,mats.glass,x+side*1.005,2.05,cz+w*2.65,g);
        box(.045,.07,1.82,mats.chrome,x+side*1.02,2.51,cz+w*2.65,g);
      }
      for(let d=-1;d<=1;d++){
        box(.045,1.85,.075,mats.chrome,x+side*1.02,1.75,cz+d*2.5,g);
      }
      for(let zz=-3.5;zz<=3.5;zz+=7){
        const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.29,.29,.16,18),mats.rubber);
        wheel.rotation.z=Math.PI/2; wheel.position.set(x+side*1.02,.35,cz+zz); wheel.castShadow=true;g.add(wheel);
        const hub=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.17,16),mats.chrome);hub.rotation.z=Math.PI/2;hub.position.copy(wheel.position);g.add(hub);
      }
    }
    // Roof hatches and vents provide readable detail while running on top.
    for(let v=-1;v<=1;v++){
      box(.58,.09,1.05,mats.dark,x,3.09,cz+v*2.7,g);
      box(.42,.12,.72,mats.chrome,x,3.18,cz+v*2.7,g);
    }
    // Coupler gap / car end trim
    box(1.86,.18,.12,mats.dark,x,.22,cz+5.02,g);
  }
  // Front cab face
  box(1.82,.78,.08,mats.dark,x,2.15,5.04,g);
  box(1.38,.42,.045,mats.glass,x,2.53,5.09,g);
  for(const xx of [-.68,.68]){const lamp=new THREE.Mesh(new THREE.SphereGeometry(.11,12,10),new THREE.MeshBasicMaterial({color:0xffe6a1}));lamp.position.set(x+xx,1.55,5.1);g.add(lamp);}
  g.position.z=z;g.userData={lane:l,type:'train',length:31.2,top:3.25};g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});scene.add(g);obstacles.push(g);return g;
}
function makeRamp(l,z,train){
  const g=new THREE.Group(),x=l*2.15;
  // Long diagonal boarding platform: the runner physically travels up its slope.
  const angle=.43, length=7.2, width=1.9, centerY=1.65;
  const deck=box(width,.22,length,mats.yellow,x,centerY,0,g);
  deck.rotation.x=angle;
  // Raised side rails follow the same incline so the platform reads as a walkway.
  for(const side of [-1,1]){
    const rail=box(.12,.34,length,mats.dark,x+side*(width/2-.06),centerY+.12,0,g);
    rail.rotation.x=angle;
    const hand=box(.07,.07,length,mats.chrome,x+side*(width/2-.06),centerY+.32,0,g);
    hand.rotation.x=angle;
  }
  // Anti-slip cross strips are individually aligned to the slope.
  for(let i=0;i<10;i++){
    const localZ=-length/2+.38+i*.7;
    const y=centerY-Math.sin(angle)*localZ+.13;
    const tread=box(width-.28,.045,.09,mats.chrome,x,y,localZ,g);
    tread.rotation.x=angle;
  }
  // Support legs under the low end make it look like a real boarding structure.
  for(const localZ of [2.4,3.15]){
    const surfaceY=centerY-Math.sin(angle)*localZ;
    for(const side of [-1,1]) box(.12,Math.max(.15,surfaceY-.12),.14,mats.dark,x+side*.72,(surfaceY-.12)/2,localZ,g);
  }
  g.position.z=z;
  g.userData={lane:l,type:'ramp',target:train,angle,length,width,centerY};
  g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  scene.add(g);obstacles.push(g);
  train.userData.ramp=g;
}
function makeBarrier(l,z){
  const g=new THREE.Group(), x=l*2.15;
  box(1.65,.9,.65,mats.yellow,x,.45,0,g);
  box(1.8,.13,.72,mats.red,x,.92,0,g);
  for(let i=-1;i<=1;i++) box(.14,.55,.75,mats.dark,x+i*.55,.42,0,g);
  g.position.z=z;g.userData={lane:l,type:'barrier'};g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});scene.add(g);obstacles.push(g);
}
function makeOverhead(l,z){
  const g=new THREE.Group(), x=l*2.15;
  // Высокая перекладина над дорожкой: обычный бег и прыжок задевают её,
  // безопасно пройти можно только в подкате.
  box(1.95,.42,.72,mats.red,x,1.92,0,g);
  box(1.82,.16,.76,mats.yellow,x,1.66,0,g);
  for(const xx of [-.82,.82]){
    box(.18,1.75,.28,mats.red,x+xx,.86,0,g);
    box(.22,.12,.32,mats.yellow,x+xx,1.68,0,g);
  }
  g.position.z=z;
  g.userData={lane:l,type:'overhead'};
  g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  scene.add(g);
  obstacles.push(g);
}
function makeCoins(l,z){
  for(let i=0;i<5;i++){
    const c=new THREE.Mesh(new THREE.TorusGeometry(.34,.12,10,20),mats.coin);
    c.position.set(l*2.15,1.35,z-i*1.35);c.rotation.y=Math.PI/2;c.castShadow=false;scene.add(c);
    pickups.push(c);
  }
}
function nextSpawnDistance(){
  const oldIntervalAtStartSpeed = 19 * (2.15 + Math.random() * .55);
  const frequency = Math.random() < .25 ? 3 : 2; // Иногда в 3 раза чаще, обычно в 2.
  return oldIntervalAtStartSpeed / frequency;
}

function spawn(){
  const z=-112;
  // Теперь безопасная полоса не гарантируется: иногда препятствия занимают все 3 полосы.
  // Но в каждой волне обязательно есть хотя бы один барьер, который можно перепрыгнуть.
  const lanes=[-1,0,1];
  for(let i=lanes.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [lanes[i],lanes[j]]=[lanes[j],lanes[i]];
  }

  const count=Math.random()<.38?3:2; // В 38% волн заняты все три полосы.
  const occupied=lanes.slice(0,count);
  const jumpLane=occupied[0];

  // Обязательное препятствие для перепрыгивания.
  makeBarrier(jumpLane,z);

  for(const l of occupied.slice(1)){
    const roll=Math.random();
    if(roll<.28){
      // Поезд иногда занимает полосу; трамплин появляется не всегда.
      const train=makeTrain(l,z);
      if(Math.random()<.42) makeRamp(l,z+6.5,train);
    } else if(roll<.64){
      makeOverhead(l,z);
    } else {
      makeBarrier(l,z);
    }
  }

  // Монеты появляются на случайной полосе, а не только на гарантированно свободной.
  if(Math.random()<.9){
    const coinLane=lanes[Math.floor(Math.random()*lanes.length)];
    makeCoins(coinLane,z-15);
  }
}

function setLane(n){
  const nextLane=Math.max(-1,Math.min(1,n));
  if(nextLane===lane)return;

  // Если игрок стоит на крыше, разрешаем боковой переход на соседний поезд,
  // но только когда его крыша действительно находится под игроком.
  if(ridingTrain && !trainJumping && Math.abs(nextLane-lane)===1){
    const targetTrain=obstacles.find(o=>{
      if(o.userData.type!=='train' || o.userData.lane!==nextLane)return false;
      const front=o.position.z+5.12;
      const back=o.position.z-25.92;
      return player.position.z+.28>back && player.position.z-.28<front;
    });
    if(targetTrain){
      lane=nextLane;
      ridingTrain=targetTrain;
      rideHeight=targetTrain.userData.top||3.25;
      climbingRamp=null;
      fallingOffTrain=false;
      fallingFromTrain=null;
      fallY=0;
      fallVelocity=0;
      jumpY=0;
      jumpV=0;
      return;
    }
  }
  lane=nextLane;
}
function jump(){
  if(!running||over||fallingOffTrain||jumpY>.01||sliding>0||jumpV>0) return;
  jumpY=0;
  if(ridingTrain){
    // Lock the launch height for the entire airborne arc. The train may leave
    // the scene before the player lands; that must not alter the jump trajectory.
    jumpBaseHeight=rideHeight;
    jumpFromTrain=ridingTrain;
    trainJumping=true;
    jumpV=10.5;
  } else {
    jumpV=10.5;
  }
}
function slide(){if(running&&!over&&jumpY<.3)sliding=.75;}
function action(a){if(a==='left')setLane(lane-1);if(a==='right')setLane(lane+1);if(a==='jump')jump();if(a==='slide')slide();}
addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))e.preventDefault();
  if(e.key==='ArrowLeft'||e.key==='a')action('left');
  if(e.key==='ArrowRight'||e.key==='d')action('right');
  if(e.key==='ArrowUp'||e.key==='w'||e.key===' ')action('jump');
  if(e.key==='ArrowDown'||e.key==='s')action('slide');
});
document.querySelectorAll('.mobile-controls button').forEach(b=>b.addEventListener('pointerdown',()=>action(b.dataset.action)));
let touchX=0,touchY=0;
renderer.domElement.addEventListener('touchstart',e=>{touchX=e.changedTouches[0].clientX;touchY=e.changedTouches[0].clientY;},{passive:true});
renderer.domElement.addEventListener('touchend',e=>{
  const dx=e.changedTouches[0].clientX-touchX,dy=e.changedTouches[0].clientY-touchY;
  if(Math.max(Math.abs(dx),Math.abs(dy))>25){if(Math.abs(dx)>Math.abs(dy))action(dx>0?'right':'left');else action(dy<0?'jump':'slide');}
},{passive:true});

// Remove temporary meshes and release their geometries. Materials are shared globally.
function disposeObject(object){
  if(!object) return;
  scene.remove(object);
  object.traverse(child=>{
    if(child.geometry) child.geometry.dispose();
  });
}

function reset(){
  pauseBtn.textContent='Ⅱ';pauseBtn.setAttribute('aria-label','Пауза');pauseBtn.title='Пауза';
  obstacles.forEach(disposeObject);pickups.forEach(disposeObject);
  obstacles.length=0;pickups.length=0;lane=0;jumpY=0;jumpV=0;sliding=0;ridingTrain=null;rideHeight=0;rampCooldown=0;climbingRamp=null;trainJumping=false;jumpBaseHeight=0;jumpFromTrain=null;fallingFromTrain=null;fallingOffTrain=false;fallY=0;fallVelocity=0;score=0;coins=0;speed=19;spawnDistance=8;
  player.position.set(0,0,3);running=true;over=false;overlay.classList.add('hidden');
}
function endGame(){
  running=false;over=true;
  best=Math.max(best,Math.floor(score));localStorage.setItem('subwayRunnerBest',best);bestEl.textContent=best;
  title.innerHTML='ЗАБЕГ<br><em>ОКОНЧЕН</em>';message.textContent=`Счёт: ${Math.floor(score)} · Монеты: ${coins}. Попробуешь ещё раз?`;
  startBtn.textContent='ИГРАТЬ СНОВА';overlay.classList.remove('hidden');
}
startBtn.addEventListener('click',reset);
pauseBtn.addEventListener('click',()=>{
  if(over) return;
  if(running){running=false;pauseBtn.textContent='▶';pauseBtn.setAttribute('aria-label','Продолжить');pauseBtn.title='Продолжить';}
  else if(!overlay.classList.contains('hidden')) return;
  else {running=true;pauseBtn.textContent='Ⅱ';pauseBtn.setAttribute('aria-label','Пауза');pauseBtn.title='Пауза';}
});

const clock=new THREE.Clock();
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.04);
  if(running){
    score+=dt*speed*.8;speed=Math.min(34,19+score/450);rampCooldown=Math.max(0,rampCooldown-dt);
    // Препятствия появляются после прохождения заданной дистанции, а не по таймеру.
    spawnDistance-=speed*dt;
    if(spawnDistance<=0){
      spawn();
      spawnDistance=nextSpawnDistance();
    }
    player.position.x=THREE.MathUtils.damp(player.position.x,lane*2.15,13,dt);
    const previousPlayerY=player.position.y;

    // Leaving the roof sideways starts a real fall. A return swipe is allowed;
    // the train collision check below decides whether the player hits the train.
    if(ridingTrain && !trainJumping && Math.abs(player.position.x-ridingTrain.userData.lane*2.15)>1.44){
      fallingFromTrain=ridingTrain;
      fallingOffTrain=true;
      fallY=player.position.y;
      fallVelocity=0;
      ridingTrain=null;
      climbingRamp=null;
      rideHeight=0;
      jumpY=0;
      jumpV=0;
    }

    if(fallingOffTrain){
      fallVelocity-=22*dt;
      fallY+=fallVelocity*dt;
      if(fallY<=0){fallY=0;fallVelocity=0;fallingOffTrain=false;}
    } else if(jumpV!==0||jumpY>0){
      jumpY+=jumpV*dt;
      jumpV-=25*dt;
      // A roof jump uses jumpY as height above the train roof. Do not clamp
      // at zero here: the obstacle pass below first gets a chance to catch a landing.
      if(jumpY<0 && !trainJumping){jumpY=0;jumpV=0;}
    }
    if(sliding>0)sliding-=dt;
    player.scale.y=sliding>0?.55:1;
    const baseHeight = trainJumping ? jumpBaseHeight : (ridingTrain ? rideHeight : (climbingRamp ? rideHeight : 0));
    const airborneHeight = trainJumping ? jumpY : (ridingTrain ? 0 : jumpY);
    player.position.y = fallingOffTrain ? fallY : baseHeight + airborneHeight + (sliding>0?-.2:0);
    // Scroll the ground texture and recycle nearby geometry to create an endless moving track.
    gravelTex.offset.y-=speed*dt/180;
    for(const sleeper of sleepers){
      sleeper.position.z+=speed*dt;
      if(sleeper.position.z>11) sleeper.position.z-=160;
    }
    for(const marker of roadsideMarkers){
      marker.position.z+=speed*dt;
      if(marker.position.z>10) marker.position.z-=156;
    }
    const t=performance.now()*.012;
    if(jumpY<.1&&sliding<=0){legL.rotation.x=Math.sin(t)*.72;legR.rotation.x=-Math.sin(t)*.72;armL.rotation.x=-Math.sin(t)*.58;armR.rotation.x=Math.sin(t)*.58;}
    for(let i=obstacles.length-1;i>=0;i--){
      const o=obstacles[i];o.position.z+=speed*dt;
      if(o.position.z>(o.userData.type==='train'?31:12)){
        // Only a runner who is standing on the roof (not already airborne)
        // starts falling when the train leaves. An active roof jump keeps its
        // launch height, vertical speed and full ballistic trajectory.
        if(ridingTrain===o){
          ridingTrain=null;
          if(!trainJumping){
            fallY=player.position.y;
            fallVelocity=0;
            fallingFromTrain=o;
            fallingOffTrain=true;
            rideHeight=0;
            jumpY=0;
            jumpV=0;
          }
        }
        if(climbingRamp===o){climbingRamp=null;rideHeight=0;}
        if(fallingFromTrain===o)fallingFromTrain=null;
        disposeObject(o);obstacles.splice(i,1);continue;
      }
      const laneX=o.userData.lane*2.15;
      const inLane=Math.abs(player.position.x-laneX)<0.95;
      const zDistance=Math.abs(o.position.z-3);
      if(o.userData.type==='ramp' && inLane && zDistance<3.9 && rampCooldown<=0 && !ridingTrain && !climbingRamp){
        // Step onto the low end; the moving platform carries the runner progressively uphill.
        const localZ=player.position.z-o.position.z;
        if(localZ<=o.userData.length/2+.25 && localZ>=-o.userData.length/2-.25){
          climbingRamp=o;
          jumpY=0; jumpV=0; sliding=0;
        }
      }
      if(climbingRamp===o){
        const localZ=player.position.z-o.position.z;
        const half= o.userData.length/2;
        if(Math.abs(player.position.x-o.userData.lane*2.15)>.95 || localZ>half+.6){
          climbingRamp=null; rideHeight=0;
        } else if(localZ>=-half-.25){
          // The deck rises from ground level to the train roof without a jump or teleport.
          rideHeight=o.userData.centerY-Math.sin(o.userData.angle)*localZ+.18;
          player.position.y=rideHeight;
        } else {
          ridingTrain=o.userData.target;
          rideHeight=3.25;
          climbingRamp=null;
          rampCooldown=1.2;
        }
      }
      // Catch a descending roof-jump on ANY train, including the train
      // the player jumped from. Test the crossing of the actual roof plane.
      if(o.userData.type==='train' && trainJumping && jumpV<0 &&
         previousPlayerY>=o.userData.top && player.position.y<=o.userData.top){
        const roofY=o.userData.top;
        const trainX=o.userData.lane*2.15;
        const trainLeft=trainX-1.04, trainRight=trainX+1.04;
        const playerLeft=player.position.x-.42, playerRight=player.position.x+.42;
        const trainFront=o.position.z+5.12, trainBack=o.position.z-25.92;
        const playerFront=player.position.z+.28, playerBack=player.position.z-.28;
        const overRoof=playerRight>trainLeft && playerLeft<trainRight &&
          playerFront>trainBack && playerBack<trainFront;
        if(overRoof){
          // Stop the fall only on real roof contact. If no roof is underneath,
          // keep the same ballistic arc all the way down to the track.
          ridingTrain=o;
          rideHeight=roofY;
          player.position.y=roofY;
          jumpY=0;
          jumpV=0;
          trainJumping=false;
          jumpBaseHeight=0;
          jumpFromTrain=null;
          fallingOffTrain=false;
          fallY=0;
          fallVelocity=0;
        }
      }

      if(o.userData.type==='train' && ridingTrain!==o && !trainJumping && !(climbingRamp && climbingRamp.userData.target===o)){
        // Check the actual player/train volumes, not just lane numbers.
        // This catches a player who swipes back into the train while falling.
        const trainX=o.userData.lane*2.15;
        const trainLeft=trainX-1.04, trainRight=trainX+1.04;
        const playerLeft=player.position.x-.42, playerRight=player.position.x+.42;
        const trainFront=o.position.z+5.12, trainBack=o.position.z-25.92;
        const playerFront=player.position.z+.28, playerBack=player.position.z-.28;
        const trainTop=3.24, trainBottom=.04;
        const playerBottom=player.position.y;
        const playerTop=playerBottom+(sliding>0?1.18:2.08);
        const overlapsTrain=(playerRight>trainLeft && playerLeft<trainRight &&
          playerFront>trainBack && playerBack<trainFront &&
          playerTop>trainBottom && playerBottom<trainTop);
        if(overlapsTrain){endGame();break;}
      }
      if(o.userData.type==='barrier'){
        // Точный AABB-хитбокс барьера по габаритам его конструкции:
        // крайние размеры: ширина 1.8, высота 0.985, глубина 0.75.
        // Учитываем и габариты персонажа, поэтому столкновение срабатывает
        // только при фактическом пересечении модели и барьера.
        const barrierHalfWidth=.9;
        const barrierHalfDepth=.375;
        const barrierHeight=.985;
        const playerHalfWidth=.535;
        const playerHalfDepth=.37;
        const playerHeight=2.2*player.scale.y;
        const overlapsX=Math.abs(player.position.x-laneX)<barrierHalfWidth+playerHalfWidth;
        const overlapsZ=zDistance<barrierHalfDepth+playerHalfDepth;
        const playerBottom=player.position.y;
        const playerTop=playerBottom+playerHeight;
        const overlapsY=playerBottom<barrierHeight && playerTop>0;
        if(overlapsX && overlapsZ && overlapsY){endGame();break;}
      } else if(o.userData.type==='overhead'){
        // Хитбоксы перекладины и двух стоек проверяются отдельно,
        // по реальным размерам деталей конструкции.
        const playerHalfWidth=.535;
        const playerHalfDepth=.37;
        const playerHeight=2.2*player.scale.y;
        const playerBottom=player.position.y;
        const playerTop=playerBottom+playerHeight;
        const parts=[
          // Верхняя перекладина: box(1.95,.42,.72) на y=1.92.
          {x:laneX, y:1.92, z:o.position.z, halfW:.975, halfH:.21, halfD:.36},
          // Боковые стойки: box(.18,1.75,.28) на x=±.82, y=.86.
          {x:laneX-.82, y:.86, z:o.position.z, halfW:.09, halfH:.875, halfD:.14},
          {x:laneX+.82, y:.86, z:o.position.z, halfW:.09, halfH:.875, halfD:.14}
        ];
        let hit=false;
        for(const part of parts){
          const overlapsX=Math.abs(player.position.x-part.x)<playerHalfWidth+part.halfW;
          const overlapsZ=Math.abs(player.position.z-part.z)<playerHalfDepth+part.halfD;
          const overlapsY=playerBottom<part.y+part.halfH && playerTop>part.y-part.halfH;
          if(overlapsX && overlapsZ && overlapsY){hit=true;break;}
        }
        // При подкате рост персонажа уменьшается, поэтому он проходит под перекладиной.
        // На крыше по-прежнему можно перепрыгнуть низкое оборудование.
        if(hit){
          const roofClear=ridingTrain && o.position.y>2.8 && jumpY>.65;
          if(!roofClear){endGame();break;}
        }
      }
    }
    if(trainJumping && jumpBaseHeight+jumpY<=0 && jumpV<0){
      // Keep the exact downward velocity when the arc reaches ground level.
      // No roof-level landing/fall state transition: the player follows one
      // uninterrupted ballistic curve from take-off to the track.
      player.position.y=0;
      trainJumping=false;
      jumpY=0;
      jumpV=0;
      ridingTrain=null;
      rideHeight=0;
      jumpBaseHeight=0;
      jumpFromTrain=null;
    }

    for(let i=pickups.length-1;i>=0;i--){
      const c=pickups[i];c.position.z+=speed*dt;c.rotation.z+=dt*3;
      if(Math.abs(c.position.z-3)<1.0&&Math.abs(c.position.x-player.position.x)<.9){
        coins++;coinsEl.textContent=coins;disposeObject(c);pickups.splice(i,1);continue;
      }
      if(c.position.z>12){disposeObject(c);pickups.splice(i,1);}
    }
    scoreEl.textContent=Math.floor(score);
  }
  // Chase camera follows lane changes and vertical movement smoothly.
  const cameraTargetX=player.position.x*.48;
  camera.position.x=THREE.MathUtils.damp(camera.position.x,cameraTargetX,5.5,dt);
  camera.position.y=THREE.MathUtils.damp(camera.position.y,5.2+Math.max(0,player.position.y)*.22,4.0,dt);
  camera.position.z=player.position.z+7.5;
  camera.lookAt(
    THREE.MathUtils.damp(camera.position.x,player.position.x*.28,3.5,dt),
    1.15+Math.max(0,player.position.y)*.42,
    player.position.z-11
  );
  renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
