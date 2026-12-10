"use strict";
// Game loop, camera and drawing.

const STEP_MS = 1000 / 60;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const game = {
  stage: null, mapIndex: 0, world: null, player: null,
  dummies: [], enemies: [], urns: [], projectiles: [], shrine: null, boss: null,
  killed: new Set(),         // enemies killed and urns broken since the last rest; they stay gone until then
  bossesDefeated: new Set(), // maps whose boss is beaten for good
  save: { map: 0 },          // the map whose shrine you return to after dying
  cam: { x: 0, y: 0 }, shake: 0, freeze: 0, deathTimer: 0, fade: 0, message: null,
};

function startStage(stage) {
  game.stage = stage;
  game.killed = new Set();
  game.bossesDefeated = new Set();
  game.save = { map: 0 };
  game.player = new Player(0, 0);
  enterMap(0, "save");
}

// Builds a map and puts the player in it: at its save shrine, or at the left or right edge when walking in.
function enterMap(index, via) {
  const map = game.stage.maps[index];
  game.mapIndex = index;
  game.world = new World(game.stage, map);
  game.dummies = (map.dummies || []).map(([x, y]) => new Dummy(x, y));
  game.enemies = [];
  (map.enemies || []).forEach(([type, x, y], i) => {
    const key = `${index}:${i}`;
    if (game.killed.has(key)) return;
    const e = new ENEMY_TYPES[type](x, y);
    e.key = key;
    game.enemies.push(e);
  });
  game.urns = (map.urns || []).map(([x, y], i) => Object.assign(new Urn(x, y), { key: `urn:${index}:${i}` }))
    .filter(u => !game.killed.has(u.key));
  game.projectiles = [];
  Particles.list = [];
  game.boss = null;
  game.freeze = game.shake = 0;
  game.shrine = map.save ? new SaveShrine(...map.save) : null;
  if (game.shrine) game.shrine.active = game.save.map === index;

  const p = game.player;
  let x, y, facing = 1;
  if (via === "save") {
    x = game.shrine.x + (game.shrine.w - p.w) / 2;
    y = game.shrine.y + game.shrine.h - p.h;
  } else {
    y = (game.world.exits[via].y + 1) * TILE - p.h;
    if (via === "left") x = 4;
    else { x = game.world.pxW - p.w - 4; facing = -1; }
  }
  p.place(x, y);
  p.facing = facing;
  if (game.shrine) game.shrine.touching = overlap(p, game.shrine);
  game.fade = 20;
  updateCamera(true);
}

function respawnAtSave() {
  const p = game.player;
  p.hp = p.maxHp;
  game.killed.clear();
  game.deathTimer = 0;
  enterMap(game.save.map, "save");
}

function checkShrine() {
  const s = game.shrine, p = game.player;
  if (!s) return;
  const touching = overlap(p, s);
  if (touching && !s.touching) {
    game.save = { map: game.mapIndex };
    s.active = true;
    p.hp = p.maxHp;
    game.killed.clear(); // resting brings enemies back (in maps you enter afterwards)
    game.message = { text: "Progress saved", t: 90 };
    Particles.burst(s.x + s.w / 2, s.y + 4, "#7fdbff", 14, 1.5);
  }
  s.touching = touching;
}

function checkExits() {
  const p = game.player, w = game.world;
  if (p.x + p.w < 0 && w.exits.left) enterMap(w.exits.left.to, "right");
  else if (p.x > w.pxW && w.exits.right) enterMap(w.exits.right.to, "left");
}

// Entering the arena shuts the door behind you and wakes the boss. The door opens again when it is beaten.
function checkBossDoor() {
  const map = game.world.map, w = game.world, p = game.player;
  if (!map.bossDoor || game.bossesDefeated.has(game.mapIndex)) return;
  if (!w.doorClosed && !game.boss && p.x > (map.arena.x + 1) * TILE) {
    w.doorClosed = true;
    game.shake = 12;
    Particles.burst((map.bossDoor.x + 0.5) * TILE, (map.bossDoor.y + map.bossDoor.h) * TILE, "#8b7a99", 16, 2);
    game.boss = new Boss(map);
  }
}

function updateBoss() {
  const boss = game.boss, p = game.player;
  if (!boss || boss.dead) return;
  boss.update(game);
  if (boss.urnsRequested) {
    // Every spin attack brings fresh urns, except where one is still standing.
    boss.urnsRequested = false;
    for (const [x, y] of boss.urnSpots) {
      const urn = new Urn(x, y);
      if (!game.urns.some(u => u.x === urn.x && u.y === urn.y)) {
        game.urns.push(urn);
        Particles.burst(urn.x + urn.w / 2, urn.y + urn.h / 2, "#e9c46a", 8, 1);
      }
    }
  }
  if (boss.state !== "dying" && !boss.dead && overlap(p, boss)) p.hurt(boss.cx);
  if (boss.dead) {
    game.bossesDefeated.add(game.mapIndex);
    game.world.doorClosed = false;
    game.shake = 20;
    game.message = { text: `${boss.name} defeated`, t: 180 };
  }
}

// Things the player's sword and fire bolts can hit.
function targets(withUrns) {
  const list = [...game.dummies, ...game.enemies];
  if (withUrns) list.push(...game.urns);
  if (game.boss && !game.boss.dead) list.push(game.boss);
  return list;
}

function update() {
  Input.update();
  if (game.fade > 0) game.fade--;
  if (game.message && --game.message.t <= 0) game.message = null;
  if (game.freeze > 0) { game.freeze--; return; } // short pause on hits makes them feel heavier
  const p = game.player;
  if (p.dead) {
    // Death screen: after a moment, attack or jump takes you back to the last save shrine.
    game.deathTimer++;
    if (game.deathTimer > 45 && (Input.pressed("attack") || Input.pressed("jump"))) respawnAtSave();
    Particles.update();
    return;
  }
  const hpBefore = p.hp;
  p.update(game.world, targets(true));
  game.projectiles.push(...p.spawned);
  p.spawned = [];
  for (const b of game.projectiles) {
    b.update(game.world, targets(false));
    if (b.hitSomething) { game.freeze = 3; game.shake = 6; }
  }
  game.projectiles = game.projectiles.filter(b => !b.dead);
  for (const d of game.dummies) d.update();
  for (const e of game.enemies) {
    if (!e.dead) e.update(game.world, p);
    e.x = Math.max(0, Math.min(e.x, game.world.pxW - e.w)); // enemies never leave through exits
    if (!e.dead && overlap(p, e)) p.hurt(e.cx);
  }
  updateBoss();
  if (p.struck) { game.freeze = 3; game.shake = 6; }
  if (game.enemies.some(e => e.dead)) game.shake = 8;
  if (p.hp < hpBefore) { game.freeze = 5; game.shake = 10; }
  for (const e of game.enemies) if (e.dead && e.key) game.killed.add(e.key);
  for (const u of game.urns) if (u.dead && u.key) game.killed.add(u.key);
  game.urns = game.urns.filter(u => !u.dead);
  game.enemies = game.enemies.filter(e => !e.dead);
  Particles.update();
  if (game.shake > 0) game.shake--;
  if (!p.dead && !p.respawn) {
    checkShrine();
    checkBossDoor();
    checkExits();
  }
  updateCamera(false);
}

function updateCamera(snap) {
  const { player: p, world: w, cam } = game;
  const tx = p.x + p.w / 2 + p.facing * 28 - VIEW_W / 2;
  const ty = p.y + p.h / 2 - VIEW_H * 0.55;
  cam.x += (tx - cam.x) * (snap ? 1 : 0.1);
  cam.y += (ty - cam.y) * (snap ? 1 : 0.15);
  cam.x = Math.max(0, Math.min(cam.x, w.pxW - VIEW_W));
  cam.y = Math.max(0, Math.min(cam.y, w.pxH - VIEW_H));
  const arena = w.map.arena;
  if (w.doorClosed && arena) {
    // Keep the camera inside the boss arena while the door is shut.
    const left = arena.x * TILE;
    cam.x = Math.max(left, Math.min(cam.x, left + arena.w * TILE - VIEW_W));
  }
}

function render() {
  const { world, cam } = game;
  const colors = world.colors;

  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, colors.skyTop);
  sky.addColorStop(1, colors.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawScenery();

  const shakeX = game.shake ? Math.round((Math.random() - 0.5) * game.shake) : 0;
  const shakeY = game.shake ? Math.round((Math.random() - 0.5) * game.shake) : 0;
  ctx.save();
  ctx.translate(-Math.round(cam.x) + shakeX, -Math.round(cam.y) + shakeY);
  drawTiles();
  if (game.shrine) game.shrine.draw(ctx);
  for (const u of game.urns) u.draw(ctx);
  for (const d of game.dummies) d.draw(ctx);
  for (const e of game.enemies) e.draw(ctx);
  game.player.draw(ctx);
  if (game.boss && !game.boss.dead) game.boss.draw(ctx, world);
  for (const b of game.projectiles) b.draw(ctx);
  Particles.draw(ctx);
  ctx.restore();

  drawHud();

  const r = game.player.respawn;
  if (r > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${1 - Math.abs(r - RESPAWN_FRAMES / 2) / (RESPAWN_FRAMES / 2)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (game.fade > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${game.fade / 20})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (game.player.dead) drawDeathScreen();
}

function drawDeathScreen() {
  ctx.fillStyle = `rgba(8, 6, 12, ${Math.min(0.85, game.deathTimer / 40)})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (game.deathTimer < 30) return;
  ctx.textAlign = "center";
  ctx.fillStyle = "#d1495b";
  ctx.font = "bold 20px monospace";
  ctx.fillText("DEFEATED", VIEW_W / 2, VIEW_H / 2 - 4);
  if (game.deathTimer > 45) {
    ctx.fillStyle = "#8f88a0";
    ctx.font = "8px monospace";
    ctx.fillText("Press Space to return to the last shrine", VIEW_W / 2, VIEW_H / 2 + 16);
  }
  ctx.textAlign = "left";
}

function drawScenery() {
  const { world, cam } = game;
  const maxCamY = world.pxH - VIEW_H;
  for (const layer of world.scenery) {
    ctx.fillStyle = layer.color;
    const ox = Math.round(cam.x * layer.factor);
    const base = VIEW_H + 20 + Math.round((maxCamY - cam.y) * layer.factor);
    for (const s of layer.shapes) {
      const x = Math.round(s.x - ox);
      if (x + s.w < 0 || x > VIEW_W) continue;
      const top = Math.round(base - s.h);
      const w = Math.round(s.w);
      ctx.fillRect(x, top, w, base - top);
      ctx.beginPath(); // pointed top
      ctx.moveTo(x, top);
      ctx.lineTo(x + w / 2, top - w * 0.6);
      ctx.lineTo(x + w, top);
      ctx.fill();
    }
  }
}

function drawTiles() {
  const { world: w, cam } = game;
  const c = w.colors;
  const x0 = Math.max(0, Math.floor(cam.x / TILE)), x1 = Math.min(w.w - 1, Math.floor((cam.x + VIEW_W) / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE)), y1 = Math.min(w.h - 1, Math.floor((cam.y + VIEW_H) / TILE));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = w.tiles[ty * w.w + tx];
      const px = tx * TILE, py = ty * TILE;
      if (t === SOLID) {
        ctx.fillStyle = c.ground;
        ctx.fillRect(px, py, TILE, TILE);
        if (w.tile(tx, ty - 1) !== SOLID) {
          ctx.fillStyle = c.groundTop;
          ctx.fillRect(px, py, TILE, 3);
        }
      } else if (t === ONE_WAY) {
        ctx.fillStyle = c.platform;
        ctx.fillRect(px, py, TILE, 4);
        ctx.fillRect(px + 7, py + 4, 2, 4);
      } else if (t === SPIKES) {
        ctx.fillStyle = c.spikes;
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          ctx.moveTo(px + i * 8, py + TILE);
          ctx.lineTo(px + i * 8 + 4, py + 5);
          ctx.lineTo(px + i * 8 + 8, py + TILE);
          ctx.fill();
        }
      } else if (t === DOOR && w.doorClosed) {
        // Iron gate: bars with a cross beam.
        ctx.fillStyle = c.door;
        ctx.fillRect(px + 2, py, 3, TILE);
        ctx.fillRect(px + 7, py, 3, TILE);
        ctx.fillRect(px + 12, py, 3, TILE);
        ctx.fillRect(px, py + 6, TILE, 3);
      } else if (t === DOOR) {
        ctx.fillStyle = c.door; // open: only the spiked lower edge shows under the wall
        if (w.tile(tx, ty - 1) === SOLID) for (let i = 0; i < 3; i++) ctx.fillRect(px + 2 + i * 5, py, 3, 4);
      }
    }
  }
}

function drawHud() {
  const p = game.player;
  for (let i = 0; i < p.maxHp; i++) {
    const x = 10 + i * 13, y = 10;
    ctx.fillStyle = "#0d0b14";
    ctx.fillRect(x - 1, y - 1, 11, 11);
    ctx.fillStyle = i < p.hp ? "#e8e1f0" : "#3a3346";
    ctx.fillRect(x, y, 9, 9);
  }

  // Charge bar with marks at 25 % steps (heal costs one step, fire bolt two).
  const bx = 10, by = 24, bw = 64, bh = 6;
  ctx.fillStyle = p.denied && Math.floor(p.denied / 4) % 2 ? "#d1495b" : "#0d0b14";
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = "#2a2338";
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = p.charge >= SPELLS.boltCost ? "#ffb347" : p.charge >= SPELLS.healCost ? "#e9c46a" : "#9c8a5a";
  ctx.fillRect(bx, by, Math.round(bw * p.charge / SPELLS.maxCharge), bh);
  ctx.fillStyle = "#0d0b14";
  for (let i = 1; i < 4; i++) ctx.fillRect(bx + Math.round(bw * i / 4), by, 1, bh);

  ctx.fillStyle = "#8f88a0";
  ctx.font = "8px monospace";
  ctx.textAlign = "right";
  ctx.fillText(`${game.stage.name} - ${game.world.map.name}`, VIEW_W - 8, 16);
  const boss = game.boss;
  if (boss && !boss.dead) {
    // Boss health bar along the bottom, with marks at 50 % and 25 %.
    const bw = 220, bx = (VIEW_W - bw) / 2, by = VIEW_H - 16;
    ctx.textAlign = "center";
    ctx.fillStyle = "#e8e1f0";
    ctx.fillText(boss.name, VIEW_W / 2, by - 4);
    ctx.fillStyle = "#0d0b14";
    ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
    ctx.fillStyle = "#3a3346";
    ctx.fillRect(bx, by, bw, 5);
    ctx.fillStyle = boss.flash ? "#ffffff" : "#ff5d73";
    ctx.fillRect(bx, by, Math.round(bw * boss.hp / boss.maxHp), 5);
    ctx.fillStyle = "#0d0b14";
    ctx.fillRect(bx + bw / 2, by, 1, 5);
    ctx.fillRect(bx + bw / 4, by, 1, 5);
  }
  if (game.message) {
    ctx.globalAlpha = Math.min(1, game.message.t / 20);
    ctx.textAlign = "center";
    ctx.fillStyle = "#7fdbff";
    ctx.fillText(game.message.text, VIEW_W / 2, 40);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = "left";
}

let last = performance.now();
let acc = 0;
function frame(now) {
  acc += Math.min(now - last, 100);
  last = now;
  while (acc >= STEP_MS) { update(); acc -= STEP_MS; }
  render();
  requestAnimationFrame(frame);
}

startStage(STAGES[0]);
requestAnimationFrame(frame);
