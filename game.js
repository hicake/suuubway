
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const mount = document.querySelector('#game');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87c9e8);
scene.fog = new THREE.Fog(0x87c9e8, 85, 230);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .1, 260);
camera.position.set(0, 5.2, 10.5);
camera.lookAt(0, 1, -9);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe5f7ff, 0x59604b, 2.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.1);
sun.position.set(-5, 15, 8);
sun.castShadow = true;
scene.add(sun);

const mat = (c, r=.8, m=0) => new THREE.MeshStandardMaterial({color:c, roughness:r, metalness:m});

const M = {
  ground:mat(0x555d62), sleeper:mat(0x393e42),
  rail:mat(0xb9c2c8,.35,.8), red:mat(0xe34b36),
  blue:mat(0x1674b8), yellow:mat(0xffc928),
  dark:mat(0x1d2b37), skin:mat(0xf1b58a),
  pants:mat(0x263e83), white:mat(0xe9f0f3),
  coin:mat(0xffc928,.25,.65),
  windows:mat(0xffdf8a)
};

function box(w,h,d,material,x,y,z,parent=scene) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  o.position.set(x,y,z);
  o.castShadow = true;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}

// Бесконечная железная дорога
box(12,.25,340,M.ground,0,-.35,-145);

const sleepers = [];
for(let z=8;z>-330;z-=3.2) {
  sleepers.push(box(11,.18,.55,M.sleeper,0,-.19,z));
}

for(const x of [-2.15,0,2.15]) {
  for(const s of [-.58,.58]) {
    box(.13,.16,340,M.rail,x+s,-.04,-145);
  }
}

// Город
const buildings = [];

for(let i=0;i<24;i++) {
  for(const side of [-1,1]) {
    const h=4+Math.random()*11;
    const w=2.8+Math.random()*3.5;
    const group=new THREE.Group();

    box(w,h,3,mat([0x78909c,0x9aabb1,0x536c7b,0xc0b4a1][i%4]),
      0,h/2-.2,0,group);

    for(let y=1;y<h-1;y+=1.7) {
      for(let x=-w/2+.5;x<w/2-.2;x+=1.1) {
        box(.38,.48,.045,M.windows,x,y,1.53,group);
      }
    }

    group.position.set(side*(9+Math.random()*3),0,-i*13-12);
    scene.add(group);
    buildings.push(group);
  }
}

// Персонаж
const player = new THREE.Group();
scene.add(player);

box(.72,.9,.42,M.blue,0,1.35,0,player);

const head = new THREE.Mesh(
  new THREE.SphereGeometry(.29,18,14),M.skin
);
head.position.set(0,2.02,0);
player.add(head);

const hair = new THREE.Mesh(
  new THREE.SphereGeometry(.3,16,10,0,Math.PI*2,0,Math.PI*.52),
  M.dark
);
hair.position.set(0,2.08,-.02);
player.add(hair);

const armL=box(.22,.72,.24,M.blue,-.49,1.38,0,player);
const armR=box(.22,.72,.24,M.blue,.49,1.38,0,player);
const legL=box(.27,.72,.3,M.pants,-.2,.52,0,player);
const legR=box(.27,.72,.3,M.pants,.2,.52,0,player);

box(.33,.16,.48,M.white,-.2,.13,.05,player);
box(.33,.16,.48,M.white,.2,.13,.05,player);

player.position.z=3;

let lane=0;
let jumpY=0;
let jumpV=0;
let sliding=0;
let running=false;
let score=0;
let coins=0;
let speed=17;
let spawnTimer=2.8;
let firstSpawn=true;

const obstacles=[];
const pickups=[];

const scoreEl=document.querySelector('#score');
const coinsEl=document.querySelector('#coins');
const bestEl=document.querySelector('#best');
const overlay=document.querySelector('#overlay');
const title=document.querySelector('#title');
const message=document.querySelector('#message');
const startBtn=document.querySelector('#start');

let best=Number(localStorage.getItem('subwayRunnerBest')||0);
bestEl.textContent=best;

function makeTrain(l,z) {
  const g=new THREE.Group();
  const x=l*2.15;

  box(1.8,3.15,9,M.red,x,1.55,z,g);
  box(1.5,.9,.08,M.white,x,2.1,z+4.56,g);
  box(1.2,.35,.08,M.dark,x,1.35,z+4.57,g);

  for(let i=-1;i<=1;i++) {
    box(.42,.55,.08,M.blue,x+i*.52,2.65,z+4.57,g);
  }

  g.userData={lane:l,type:'train'};
  scene.add(g);
  obstacles.push(g);
}

function makeBarrier(l,z) {
  const g=new THREE.Group();
  const x=l*2.15;

  box(1.65,.9,.65,M.yellow,x,.45,z,g);
  box(1.8,.13,.72,M.red,x,.92,z,g);

  for(let i=-1;i<=1;i++) {
    box(.14,.55,.75,M.dark,x+i*.55,.42,z,g);
  }

  g.userData={lane:l,type:'barrier'};
  scene.add(g);
  obstacles.push(g);
}

function makeCoins(l,z) {
  for(let i=0;i<5;i++) {
    const c=new THREE.Mesh(
      new THREE.TorusGeometry(.34,.12,10,20),M.coin
    );

    c.position.set(l*2.15,1.35,z-i*1.35);
    c.rotation.y=Math.PI/2;
    scene.add(c);
    pickups.push(c);
  }
}

function spawn() {
  let l;

  if(firstSpawn) {
    l=Math.random()<.5?-1:1;
    firstSpawn=false;
  } else {
    l=Math.floor(Math.random()*3)-1;
  }

  const z=-105;

  if(Math.random()<.48) makeTrain(l,z);
  else makeBarrier(l,z);

  if(Math.random()<.9) {
    makeCoins(Math.floor(Math.random()*3)-1,z-14);
  }
}

function setLane(n) {
  lane=Math.max(-1,Math.min(1,n));
}

function jump() {
  if(running && jumpY<=.01 && sliding<=0) {
    jumpV=10.8;
  }
}

function slide() {
  if(running && jumpY<.3) sliding=.85;
}

function action(a) {
  if(a==='left') setLane(lane-1);
  if(a==='right') setLane(lane+1);
  if(a==='jump') jump();
  if(a==='slide') slide();
}

addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key)) {
    e.preventDefault();
  }

  if(e.key==='ArrowLeft'||e.key==='a') action('left');
  if(e.key==='ArrowRight'||e.key==='d') action('right');
  if(e.key==='ArrowUp'||e.key==='w'||e.key===' ') action('jump');
  if(e.key==='ArrowDown'||e.key==='s') action('slide');
});

document.querySelectorAll('.mobile-controls button').forEach(b=>{
  b.addEventListener('pointerdown',()=>action(b.dataset.action));
});

let tx=0,ty=0;

renderer.domElement.addEventListener('touchstart',e=>{
  tx=e.changedTouches[0].clientX;
  ty=e.changedTouches[0].clientY;
},{passive:true});

renderer.domElement.addEventListener('touchend',e=>{
  const dx=e.changedTouches[0].clientX-tx;
  const dy=e.changedTouches[0].clientY-ty;

  if(Math.max(Math.abs(dx),Math.abs(dy))>25) {
    if(Math.abs(dx)>Math.abs(dy)) action(dx>0?'right':'left');
    else action(dy<0?'jump':'slide');
  }
},{passive:true});

function reset() {
  obstacles.forEach(o=>scene.remove(o));
  pickups.forEach(c=>scene.remove(c));

  obstacles.length=0;
  pickups.length=0;

  lane=0;
  jumpY=0;
  jumpV=0;
  sliding=0;
  score=0;
  coins=0;
  speed=17;
  spawnTimer=2.8;
  firstSpawn=true;

  player.position.set(0,0,3);
  running=true;

  scoreEl.textContent='0';
  coinsEl.textContent='0';
  overlay.classList.add('hidden');
}

function endGame() {
  running=false;

  best=Math.max(best,Math.floor(score));
  localStorage.setItem('subwayRunnerBest',best);
  bestEl.textContent=best;

  title.innerHTML='ЗАБЕГ<br><em>ОКОНЧЕН</em>';
  message.textContent=`Счёт: ${Math.floor(score)} · Монеты: ${coins}`;
  startBtn.textContent='ИГРАТЬ СНОВА';

  overlay.classList.remove('hidden');
}

startBtn.addEventListener('click',reset);

const clock=new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt=Math.min(clock.getDelta(),.04);

  if(running) {
    score+=dt*speed*.8;
    speed=Math.min(31,17+score/650);

    spawnTimer-=dt;

    if(spawnTimer<=0) {
      spawn();
      spawnTimer=Math.max(1.8,2.35-(speed-17)*.025)+Math.random()*.45;
    }

    // Движение шпал
    for(const s of sleepers) {
      s.position.z+=speed*dt;
      if(s.position.z>9) s.position.z-=340;
    }

    // Бесконечное обновление зданий
    for(const b of buildings) {
      b.position.z+=speed*.72*dt;
      if(b.position.z>18) b.position.z-=312;
    }

    player.position.x=THREE.MathUtils.damp(
      player.position.x,lane*2.15,13,dt
    );

    if(jumpV!==0||jumpY>0) {
      jumpY+=jumpV*dt;
      jumpV-=24*dt;

      if(jumpY<0) {
        jumpY=0;
        jumpV=0;
      }
    }

    if(sliding>0) sliding-=dt;

    player.position.y=jumpY+(sliding>0?-.2:0);
    player.scale.y=sliding>0?.55:1;

    const t=performance.now()*.012;

    if(jumpY<.1&&sliding<=0) {
      legL.rotation.x=Math.sin(t)*.65;
      legR.rotation.x=-Math.sin(t)*.65;
      armL.rotation.x=-Math.sin(t)*.55;
      armR.rotation.x=Math.sin(t)*.55;
    }

    for(let i=obstacles.length-1;i>=0;i--) {
      const o=obstacles[i];
      o.position.z+=speed*dt;

      if(o.position.z>12) {
        scene.remove(o);
        obstacles.splice(i,1);
        continue;
      }

      if(Math.abs(o.position.z-3)<1.25 && o.userData.lane===lane) {
        const safe=o.userData.type==='barrier'&&jumpY>.95;

        if(!safe) {
          endGame();
          break;
        }
      }
    }

    for(let i=pickups.length-1;i>=0;i--) {
      const c=pickups[i];
      c.position.z+=speed*dt;
      c.rotation.z+=dt*3;

      if(Math.abs(c.position.z-3)<1.15 &&
         Math.abs(c.position.x-player.position.x)<.95) {
        coins++;
        coinsEl.textContent=coins;
        scene.remove(c);
        pickups.splice(i,1);
        continue;
      }

      if(c.position.z>12) {
        scene.remove(c);
        pickups.splice(i,1);
      }
    }

    scoreEl.textContent=Math.floor(score);
  }

  renderer.render(scene,camera);
}

animate();

addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});
