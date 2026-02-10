// UGO vs FRAYAS — Paw3r Arcade (Canvas)
// Assets expected:
//  - ./assets/ugo.png   (can be a sprite sheet; default config assumes 1 frame image)
//  - ./assets/fraya.png (image for the fraya/barrel)
//  - ./assets/bg.png    (optional background)

const c = document.getElementById("c");
const ctx = c.getContext("2d");
const W = c.width;
const H = c.height;

const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const overlay = document.getElementById("overlay");
const playBtn = document.getElementById("play");
const howBtn = document.getElementById("how");
const muteBtn = document.getElementById("mute");

const leftBtn = document.getElementById("left");
const rightBtn = document.getElementById("right");
const jumpBtn = document.getElementById("jump");

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const now = () => performance.now();

// ====== Audio (procedural chiptune) ======
let audioOn = true;
let actx = null;
let musicNode = null;

function ensureAudio(){
  if (!actx){
    actx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

function beep(freq=440, dur=0.08, type="square", gain=0.05){
  if (!audioOn) return;
  ensureAudio();
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = gain;
  o.connect(g); g.connect(actx.destination);
  o.start();
  o.stop(actx.currentTime + dur);
}

function startMusic(){
  if (!audioOn) return;
  ensureAudio();
  stopMusic();

  const tempo = 140;
  const step = 60/tempo/2;
  const notes = [0, 7, 12, 7, 0, 10, 12, 10];
  const base = 130.81;

  let i = 0;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = "square";
  g.gain.value = 0.03;
  o.connect(g); g.connect(actx.destination);
  o.start();

  musicNode = {o, g, timer: null};
  musicNode.timer = setInterval(()=>{
    const n = notes[i % notes.length];
    o.frequency.setValueAtTime(base * Math.pow(2, n/12), actx.currentTime);
    g.gain.setValueAtTime(0.0, actx.currentTime);
    g.gain.linearRampToValueAtTime(0.03, actx.currentTime + 0.01);
    g.gain.linearRampToValueAtTime(0.0, actx.currentTime + step*0.9);
    i++;
  }, step*1000);
}

function stopMusic(){
  if (musicNode){
    try{ musicNode.o.stop(); }catch(e){}
    if (musicNode.timer) clearInterval(musicNode.timer);
    musicNode = null;
  }
}

muteBtn.addEventListener("click", ()=>{
  audioOn = !audioOn;
  muteBtn.textContent = audioOn ? "🔊" : "🔇";
  if (!audioOn) stopMusic();
  else startMusic();
});

// ====== Input ======
const keys = new Set();
addEventListener("keydown", (e)=>{
  if (["ArrowLeft","ArrowRight","ArrowUp"," "].includes(e.key)) e.preventDefault();
  keys.add(e.key);
});
addEventListener("keyup", (e)=> keys.delete(e.key));

const touchState = {left:false, right:false, jump:false};

function bindHold(btn, onDown, onUp){
  const down = (e)=>{ e.preventDefault(); onDown(); };
  const up = (e)=>{ e.preventDefault(); onUp(); };
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointercancel", up);
  btn.addEventListener("pointerleave", up);
}

bindHold(leftBtn, ()=>touchState.left=true, ()=>touchState.left=false);
bindHold(rightBtn, ()=>touchState.right=true, ()=>touchState.right=false);
jumpBtn.addEventListener("pointerdown",(e)=>{ e.preventDefault(); touchState.jump=true; });
jumpBtn.addEventListener("pointerup",(e)=>{ e.preventDefault(); touchState.jump=false; });

// ====== Assets ======
function loadImage(src){
  return new Promise((res, rej)=>{
    const img = new Image();
    img.onload = ()=>res(img);
    img.onerror = rej;
    img.src = src;
  });
}

let IMG_UGO = null;
let IMG_FRAYA = null;
let IMG_BG = null;

// Sprite config. Your uploaded Ugo is a single image, so 1 frame.
const UGO_SPR = {
  frameW: 256,
  frameH: 256,
  frames: 1,
  rowWalk: 0,
};

// ====== Game state ======
const G = {
  running:false,
  score:0,
  lives:3,
  levelY: 80,
  gravity: 1700,
  tPrev: 0,
  shake:0,
};

const player = {
  x: 60, y: H-110,
  w: 54, h: 54,
  vx: 0, vy: 0,
  speed: 360,
  jumpV: 720,
  onGround:false,
  facing: 1,
  animT: 0,
  animF: 0,
};

const platforms = [
  {x: 0, y: H-40, w: W, h: 40},
  {x: 70, y: H-160, w: 250, h: 16},
  {x: 220, y: H-280, w: 250, h: 16},
  {x: 60, y: H-400, w: 250, h: 16},
  {x: 230, y: H-520, w: 250, h: 16},
  {x: 60, y: H-640, w: 250, h: 16},
  {x: 220, y: H-760, w: 250, h: 16},
];

let frayas = [];
let spawnTimer = 0;

function resetGame(){
  G.score = 0;
  G.lives = 3;
  G.shake = 0;
  frayas = [];
  spawnTimer = 0;

  player.x = 60;
  player.y = H-110;
  player.vx = 0;
  player.vy = 0;
  player.onGround = false;
  player.facing = 1;
  player.animT = 0;
  player.animF = 0;

  scoreEl.textContent = G.score;
  livesEl.textContent = G.lives;
}

function start(){
  resetGame();
  overlay.style.display = "none";
  G.running = true;
  G.tPrev = now();
  startMusic();
  requestAnimationFrame(loop);
}

function gameOver(msg){
  G.running = false;
  stopMusic();
  overlay.style.display = "flex";
  overlay.querySelector("h1").textContent = msg;
  overlay.querySelector("p").textContent = "Dale otra. Esta fraya es tuya. 😈";
}

function win(){
  G.running = false;
  beep(880,0.12,"square",0.06);
  stopMusic();
  overlay.style.display = "flex";
  overlay.querySelector("h1").textContent = "GANASTE LA FRAYA 🧢🦍";
  overlay.querySelector("p").textContent = "Paw3r approved. El NO no sobrevivió.";
}

function spawnFraya(){
  const r = 18;
  frayas.push({
    x: 80 + Math.random()*(W-160),
    y: 40,
    r,
    vx: (-90 + Math.random()*180),
    vy: 0,
    rot: Math.random()*Math.PI*2,
  });
}

function rectCircleCollide(rx,ry,rw,rh, cx,cy, cr){
  const px = clamp(cx, rx, rx+rw);
  const py = clamp(cy, ry, ry+rh);
  const dx = cx - px;
  const dy = cy - py;
  return (dx*dx + dy*dy) <= cr*cr;
}

function loop(){
  const t = now();
  const dt = Math.min(0.033, (t - G.tPrev)/1000);
  G.tPrev = t;

  update(dt);
  draw();

  if (G.running) requestAnimationFrame(loop);
}

function update(dt){
  const left = keys.has("ArrowLeft") || touchState.left;
  const right = keys.has("ArrowRight") || touchState.right;
  const jump = keys.has("ArrowUp") || keys.has(" ") || touchState.jump;

  player.vx = 0;
  if (left) { player.vx = -player.speed; player.facing = -1; }
  if (right){ player.vx = player.speed; player.facing = 1; }

  if (jump && player.onGround){
    player.vy = -player.jumpV;
    player.onGround = false;
    beep(560,0.07,"square",0.05);
  }

  player.vy += G.gravity * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  player.x = clamp(player.x, 0, W - player.w);

  player.onGround = false;
  for (const p of platforms){
    const wasAbove = (player.y + player.h - player.vy*dt) <= p.y;
    const withinX = (player.x + player.w) > p.x && player.x < (p.x + p.w);
    const hitY = (player.y + player.h) >= p.y && (player.y + player.h) <= (p.y + p.h + 12);
    if (withinX && wasAbove && hitY && player.vy >= 0){
      player.y = p.y - player.h;
      player.vy = 0;
      player.onGround = true;
    }
  }

  spawnTimer += dt;
  const spawnEvery = Math.max(0.55, 1.25 - G.score/900);
  if (spawnTimer >= spawnEvery){
    spawnTimer = 0;
    spawnFraya();
  }

  for (const f of frayas){
    f.vy += (G.gravity * 0.8) * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.rot += (f.vx*0.01) * dt;

    if (f.x < f.r){ f.x = f.r; f.vx *= -1; }
    if (f.x > W - f.r){ f.x = W - f.r; f.vx *= -1; }

    for (const p of platforms){
      const over = f.x > p.x && f.x < p.x + p.w;
      const touching = (f.y + f.r) >= p.y && (f.y + f.r) <= p.y + 18 && f.vy > 0;
      if (over && touching){
        f.y = p.y - f.r;
        f.vy *= -0.35;
        f.vx += (-40 + Math.random()*80);
        beep(220,0.04,"square",0.03);
      }
    }
  }

  frayas = frayas.filter(f=>{
    if (f.y > H + 80){
      G.score += 10;
      scoreEl.textContent = G.score;
      return false;
    }
    return true;
  });

  for (const f of frayas){
    if (rectCircleCollide(player.x, player.y, player.w, player.h, f.x, f.y, f.r)){
      frayas = frayas.filter(x=>x!==f);
      G.lives -= 1;
      livesEl.textContent = G.lives;
      G.shake = 0.25;
      beep(120,0.12,"square",0.06);

      if (G.lives <= 0){
        gameOver("GAME OVER 💀");
        return;
      } else {
        player.x = 60;
        player.y = H-110;
        player.vx = 0; player.vy = 0;
      }
      break;
    }
  }

  if (player.y <= G.levelY){
    win();
    return;
  }

  player.animT += dt;
  const moving = Math.abs(player.vx) > 10;
  if (moving){
    if (player.animT > 0.10){
      player.animT = 0;
      player.animF = (player.animF + 1) % UGO_SPR.frames;
    }
  } else {
    player.animF = 0;
  }

  G.shake = Math.max(0, G.shake - dt);
}

function draw(){
  const sx = (G.shake>0) ? (-6 + Math.random()*12) * (G.shake/0.25) : 0;
  const sy = (G.shake>0) ? (-6 + Math.random()*12) * (G.shake/0.25) : 0;

  ctx.save();
  ctx.clearRect(0,0,W,H);
  ctx.translate(sx, sy);

  if (IMG_BG){
    ctx.globalAlpha = 0.55;
    ctx.drawImage(IMG_BG, 0, 0, W, H);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = "#07070a";
    ctx.fillRect(0,0,W,H);
    ctx.strokeStyle = "rgba(0,255,156,.08)";
    for (let y=0; y<H; y+=36){
      ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke();
    }
  }

  ctx.strokeStyle = "rgba(0,255,156,.35)";
  ctx.setLineDash([10,10]);
  ctx.beginPath();
  ctx.moveTo(0, G.levelY);
  ctx.lineTo(W, G.levelY);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const p of platforms){
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = "rgba(0,255,156,.20)";
    ctx.fillRect(p.x, p.y, p.w, 3);
  }

  for (const f of frayas){
    if (IMG_FRAYA){
      const size = f.r*2.6;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.drawImage(IMG_FRAYA, -size/2, -size/2, size, size);
      ctx.restore();
    } else {
      ctx.fillStyle = "rgba(255,45,85,.95)";
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI*2);
      ctx.fill();
    }
  }

  if (IMG_UGO){
    const fw = UGO_SPR.frameW;
    const fh = UGO_SPR.frameH;

    const srcX = (player.animF % UGO_SPR.frames) * fw;
    const srcY = 0;

    ctx.save();
    const px = player.x + player.w/2;
    const py = player.y + player.h/2;
    ctx.translate(px, py);
    ctx.scale(player.facing, 1);
    ctx.drawImage(
      IMG_UGO,
      srcX, srcY, fw, fh,
      -player.w/2 - 6, -player.h/2 - 6,
      player.w + 12, player.h + 12
    );
    ctx.restore();
  } else {
    ctx.fillStyle = "rgba(0,255,156,.95)";
    ctx.fillRect(player.x, player.y, player.w, player.h);
  }

  ctx.fillStyle = "rgba(255,255,255,.75)";
  ctx.font = "700 14px Space Grotesk, Arial";
  ctx.fillText("UGO RUNS THIS", 16, 28);

  ctx.restore();
}

howBtn.addEventListener("click", ()=>{
  const t = document.getElementById("tips");
  t.textContent = "Objetivo: llega a la línea verde de arriba sin que una fraya te toque. Mientras sobrevives, caen más frayas. 😈";
});

playBtn.addEventListener("click", ()=>{
  ensureAudio();
  start();
});

// ====== Boot ======
(async function boot(){
  try{
    [IMG_UGO, IMG_FRAYA] = await Promise.all([
      loadImage("./assets/ugo.png"),
      loadImage("./assets/fraya.png"),
    ]);
  } catch(e){
    console.warn("Assets not found. Running with placeholders.", e);
  }

  try{
    IMG_BG = await loadImage("./assets/bg.png");
  } catch(e){ /* optional */ }

  draw();
})();
