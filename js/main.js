"use strict";
// Game loop, camera and drawing.

const STEP_MS = 1000 / 60;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const game = { world: null, player: null, dummies: [], cam: { x: 0, y: 0 }, shake: 0, freeze: 0 };

function loadStage(stage) {
  game.world = new World(stage);
  const [sx, sy] = stage.start;
  game.player = new Player(sx * TILE + 3, (sy + 1) * TILE - 22);
  game.dummies = stage.dummies.map(([x, y]) => new Dummy(x, y));
  updateCamera(true);
}

function update() {
  Input.update();
  if (game.freeze > 0) { game.freeze--; return; } // short pause on hits makes them feel heavier
  game.player.update(game.world, game.dummies);
  for (const d of game.dummies) d.update();
  if (game.player.struck) { game.freeze = 3; game.shake = 6; }
  if (game.shake > 0) game.shake--;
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
}

function render() {
  const { world, cam } = game;
  const colors = world.stage.colors;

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
  for (const d of game.dummies) d.draw(ctx);
  game.player.draw(ctx);
  ctx.restore();

  drawHud();

  const r = game.player.respawn;
  if (r > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${1 - Math.abs(r - RESPAWN_FRAMES / 2) / (RESPAWN_FRAMES / 2)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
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
  const c = w.stage.colors;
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
  ctx.fillStyle = "#8f88a0";
  ctx.font = "8px monospace";
  ctx.textAlign = "right";
  ctx.fillText(game.world.stage.name, VIEW_W - 8, 16);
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

loadStage(STAGES[0]);
requestAnimationFrame(frame);
