import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const mount = document.querySelector('#game');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87c9e8);
scene.fog = new THREE.Fog(0x87c9e8, 70, 190);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 240);
camera.position.set(0, 5.2, 10.5);
camera.lookAt(0, 1, -8);

const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdff5ff, 0x53604a, 2.0));
const sun = new THREE.DirectionalLight(0xffffff, 2.3);
sun.position.set(-5, 12, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024,1024);
scene.add(sun);

const mat = (color, roughness=.8, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
const mats = {
  ground:mat(0x555d62), sleeper:mat(0x393e42), rail:mat(0xb9c2c8,.35,.8),
  red:mat(0xe34b36), blue:mat(0x1674b8), yellow:mat(0xffc928),
  dark:mat(0x1d2b37), skin:mat(0xf1b58a), pants:mat(0x263e83),
  white:mat(0xe9f0f3), coin:mat(0xffc928,.25,.65), green:mat(0x38b879)
};
const box = (w,h,d,material,x,y,z,parent=scene) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true; parent.add(mesh); return mesh;
};

// Track bed and three tracks
box(12,.25,180,mats.ground,0,-.35,-65);
for(let z=8;z>-150;z-=3.2){
  box(11,.18,.55,mats.sleeper,0,-.19,z);
}
for(const x of [-2.15,0,2.15]){
  for(const side of [-.58,.58]) box(.13,.16,180,mats.rail,x+side,-.04,-65);
}
for(const x of [-5.8,5.8]){
  box(.35,2.2,180,mats.dark,x,-.1,-65);
  for(let z=5;z>-150;z-=9) box(.12,2.1,.5,mats.yellow,x,1,z);
}

// Distant city blocks
for(let i=0;i<34;i++){
  const z=-i*5-8;
  for(const side of [-1,1]){
    const h=3+Math.random()*12, w=2+Math.random()*4;
    const b=box(w,h,3,mat([0x78909c,0x9aabb1,0x536c7b,0xc0b4a1][i%4]),side*(9+Math.random()*4),h/2-.2,z);
    b.castShadow=false;
    for(let yy=1;yy<h-1;yy+=1.7) for(let xx=-w/2+.5;xx<w/2-.2;xx+=1.1)
      box(.35,.5,.04,mat(0xffdf8a),b.position.x+xx,yy,z+1.53);
  }
}

// Player group
const player = new THREE.Group(); scene.add(player);
const torso=box(.72,.9,.42,mats.blue,0,1.35,0,player);
const head=new THREE.Mesh(new THREE.SphereGeometry(.29,18,14),mats.skin);head.position.set(0,2.02,0);head.castShadow=true;player.add(head);
const hair=new THREE.Mesh(new THREE.SphereGeometry(.3,16,10,0,Math.PI*2,0,Math.PI*.52),mats.dark);hair.position.set(0,2.08,-.02);player.add(hair);
const armL=box(.22,.72,.24,mats.blue,-.49,1.38,0,player), armR=box(.22,.72,.24,mats.blue,.49,1.38,0,player);
const legL=box(.27,.72,.3,mats.pants,-.2,.52,0,player), legR=box(.27,.72,.3,mats.pants,.2,.52,0,player);
box(.33,.16,.48,mats.white,-.2,.13,.05,player);box(.33,.16,.48,mats.white,.2,.13,.05,player);
player.position.z=3;

let lane=0, jumpY=0, jumpV=0, sliding=0, running=false, over=false;
let score=0, coins=0, speed=19, spawnTimer=0, coinTimer=0;
const obstacles=[], pickups=[];
const scoreEl=document.querySelector('#score'), coinsEl=document.querySelector('#coins'), bestEl=document.querySelector('#best');
const overlay=document.querySelector('#overlay'), title=document.querySelector('#title'), message=document.querySelector('#message'), startBtn=document.querySelector('#start');
let best=Number(localStorage.getItem('subwayRunnerBest')||0); bestEl.textContent=best;

function makeTrain(l,z){
  const g=new THREE.Group(); const x=l*2.15;
  box(1.8,3.15,9,mats.red,x,1.55,0,g);
  box(1.5,.9,.08,mats.white,x,2.1,4.56,g);
  box(1.2,.35,.08,mats.dark,x,1.35,4.57,g);
  for(let i=-1;i<=1;i++) box(.42,.55,.08,mats.blue,x+i*.52,2.65,4.57,g);
  for(let zz=-3;zz<=3;zz+=2) for(const xx of [-.65,.65]) {
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.12,12),mats.dark);
    wheel.rotation.z=Math.PI/2;wheel.position.set(x+xx,.35,zz);g.add(wheel);
  }
  g.position.z=z;g.userData={lane:l,type:'train'};scene.add(g);obstacles.push(g);
}
function makeBarrier(l,z){
  const g=new THREE.Group(), x=l*2.15;
  box(1.65,.9,.65,mats.yellow,x,.45,0,g);
  box(1.8,.13,.72,mats.red,x,.92,0,g);
  for(let i=-1;i<=1;i++) box(.14,.55,.75,mats.dark,x+i*.55,.42,0,g);
  g.position.z=z;g.userData={lane:l,type:'barrier'};scene.add(g);obstacles.push(g);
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
  scene.add(g);
  obstacles.push(g);
}
function makeCoins(l,z){
  for(let i=0;i<5;i++){
    const c=new THREE.Mesh(new THREE.TorusGeometry(.34,.12,10,20),mats.coin);
    c.position.set(l*2.15,1.35,z-i*1.35);c.rotation.y=Math.PI/2;c.castShadow=true;scene.add(c);
    pickups.push(c);
  }
}
function spawn(){
  const l=Math.floor(Math.random()*3)-1, z=-92;
  const r=Math.random();
  if(r<.34) makeTrain(l,z);
  else if(r<.67) makeBarrier(l,z);
  else makeOverhead(l,z);
  if(Math.random()<.85) makeCoins(Math.floor(Math.random()*3)-1,z-12);
}
function setLane(n){lane=Math.max(-1,Math.min(1,n));}
function jump(){if(running&&!over&&jumpY<=.01&&sliding<=0)jumpV=10.5;}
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

function reset(){
  obstacles.forEach(o=>scene.remove(o));pickups.forEach(c=>scene.remove(c));
  obstacles.length=0;pickups.length=0;lane=0;jumpY=0;jumpV=0;sliding=0;score=0;coins=0;speed=19;spawnTimer=.5;coinTimer=1;
  player.position.set(0,0,3);running=true;over=false;overlay.classList.add('hidden');
}
function endGame(){
  running=false;over=true;
  best=Math.max(best,Math.floor(score));localStorage.setItem('subwayRunnerBest',best);bestEl.textContent=best;
  title.innerHTML='ЗАБЕГ<br><em>ОКОНЧЕН</em>';message.textContent=`Счёт: ${Math.floor(score)} · Монеты: ${coins}. Попробуешь ещё раз?`;
  startBtn.textContent='ИГРАТЬ СНОВА';overlay.classList.remove('hidden');
}
startBtn.addEventListener('click',reset);

const clock=new THREE.Clock();
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.04);
  if(running){
    score+=dt*speed*.8;speed=Math.min(34,19+score/450);
    spawnTimer-=dt;if(spawnTimer<=0){spawn();spawnTimer=Math.max(.65,1.35-(speed-19)*.035)+Math.random()*.25;}
    player.position.x=THREE.MathUtils.damp(player.position.x,lane*2.15,13,dt);
    if(jumpV!==0||jumpY>0){jumpY+=jumpV*dt;jumpV-=25*dt;if(jumpY<0){jumpY=0;jumpV=0;}}
    if(sliding>0)sliding-=dt;
    player.position.y=jumpY;
    player.scale.y=sliding>0?.55:1;
    player.position.y=jumpY+(sliding>0?-.2:0);
    const t=performance.now()*.012;
    if(jumpY<.1&&sliding<=0){legL.rotation.x=Math.sin(t)*.65;legR.rotation.x=-Math.sin(t)*.65;armL.rotation.x=-Math.sin(t)*.55;armR.rotation.x=Math.sin(t)*.55;}
    for(let i=obstacles.length-1;i>=0;i--){
      const o=obstacles[i];o.position.z+=speed*dt;
      if(o.position.z>12){scene.remove(o);obstacles.splice(i,1);continue;}
      const laneX=o.userData.lane*2.15;
      const inLane=Math.abs(player.position.x-laneX)<0.95;
      const zDistance=Math.abs(o.position.z-3);
      const inCollisionZone=o.userData.type==='train'?zDistance<5.0:zDistance<0.8;
      if(inLane && inCollisionZone){
        let safe=false;
        if(o.userData.type==='barrier'){
          // Низкую преграду можно преодолеть только прыжком.
          safe=jumpY>1.05 && sliding<=0;
        } else if(o.userData.type==='overhead'){
          // Высокую перекладину можно преодолеть только подкатом.
          safe=sliding>0.15 && jumpY<0.35;
        } else {
          // Поезд можно перепрыгнуть только очень высоким прыжком.
          safe=jumpY>2.35;
        }
        if(!safe){endGame();break;}
      }
    }
    for(let i=pickups.length-1;i>=0;i--){
      const c=pickups[i];c.position.z+=speed*dt;c.rotation.z+=dt*3;
      if(Math.abs(c.position.z-3)<1.0&&Math.abs(c.position.x-player.position.x)<.9){
        coins++;coinsEl.textContent=coins;scene.remove(c);pickups.splice(i,1);continue;
      }
      if(c.position.z>12){scene.remove(c);pickups.splice(i,1);}
    }
    scoreEl.textContent=Math.floor(score);
  }
  renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
