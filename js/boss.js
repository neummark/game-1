"use strict";
// Stage 1 boss: a flying eye that stays near the middle of the arena and drifts around a little.
//
// Main attacks (one at a time, with a pause in between):
//   - Aimed laser: a thin warning line follows you, locks, then turns into a thick beam.
//   - Punch: it charges up in your direction, locks, then punches its fist out.
// At 50 % health: four lasers (up, down, left, right), first thin as a warning, then thick.
//   They rotate half a turn counterclockwise, then the attack ends.
// At 25 % health: the same, but after the half turn they rotate a full turn clockwise, faster.
// Every spin attack spawns new urns in the arena. While spinning, the boss can't be hurt.
// Lasers go through platforms and hurt without knockback. A sword hit takes 10 % of its health.

const BOSS = {
  maxHp: 10,                      // sword hit: 1 (10 %), fire bolt: 2
  size: 28,
  driftX: 80, driftY: 45,         // how far it may wander from the middle of the ring (px)
  idleFrames: [70, 45],           // pause between attacks, above / below 50 % health
  aimFrames: 60, aimLockFrames: 20,
  laserFrames: 24, laserWidth: 12,
  windupFrames: 42, windupLockFrames: 14,
  punchReach: 130, punchOut: 9, punchHold: 8, punchBack: 14, recoverFrames: 30,
  spinWarnFrames: 60,
  slowSpin: Math.PI / 360,        // radians per frame: half a turn in 6 s
  fastSpin: (Math.PI * 2) / 420,  // a full turn in 7 s
};

function angleBetween(a, b) {
  return Math.atan2(b.cy - a.cy, b.cx - a.cx);
}

function turnToward(angle, target, step) {
  let d = target - angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return angle + Math.max(-step, Math.min(step, d));
}

class Boss {
  constructor(map) {
    this.name = map.bossName || "Boss";
    this.arena = map.arena;
    this.urnSpots = map.bossUrns || [];
    this.w = this.h = BOSS.size;
    this.homeX = map.boss[0] * TILE;
    this.homeY = map.boss[1] * TILE;
    this.setCenter(this.homeX, -40); // flies in from above
    this.hp = this.maxHp = BOSS.maxHp;
    this.state = "intro";
    this.t = 0;
    this.angle = Math.PI / 2; // where the eye looks / aims (canvas angles: clockwise, 0 = right)
    this.flash = 0;
    this.spinsDone = 0;
    this.spinPlan = [];
    this.spinAngle = 0;
    this.fist = null;
    this.punchExt = 0;
    this.urnsRequested = false;
    this.dead = false;
    this.random = Math.random;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  get chargeOnHit() { return SPELLS.chargePerHit; }
  get invulnerable() { return ["intro", "spinMove", "spinWarn", "spin", "dying"].includes(this.state); }

  setCenter(cx, cy) { this.x = cx - this.w / 2; this.y = cy - this.h / 2; }

  moveToward(tx, ty, speed) {
    const dx = tx - this.cx, dy = ty - this.cy, d = Math.hypot(dx, dy);
    if (d <= speed) this.setCenter(tx, ty);
    else this.setCenter(this.cx + dx / d * speed, this.cy + dy / d * speed);
    return d;
  }

  go(state) { this.state = state; this.t = 0; }

  onHit(source) {
    if (this.invulnerable) {
      Particles.burst(this.cx, this.cy, "#7fdbff", 4, 1);
      return "immune";
    }
    this.hp = Math.max(0, this.hp - (source.damage || 1));
    this.flash = 8;
    Particles.burst(this.cx, this.cy, "#f1faee", 6, 2);
    if (this.hp === 0) { this.fist = null; this.go("dying"); }
    else if (this.spinsDone === 0 && this.hp <= this.maxHp * 0.5) this.startSpin();
    else if (this.spinsDone === 1 && this.hp <= this.maxHp * 0.25) this.startSpin();
    return "hit";
  }

  startSpin() {
    this.spinsDone++;
    this.spinPlan = [{ dir: -1, total: Math.PI, speed: BOSS.slowSpin, done: 0 }]; // -1 = counterclockwise
    if (this.spinsDone === 2) this.spinPlan.push({ dir: 1, total: Math.PI * 2, speed: BOSS.fastSpin, done: 0 });
    this.spinAngle = 0;
    this.fist = null;
    this.urnsRequested = true;
    this.go("spinMove");
  }

  // The four spinning beams: up, down, left and right, turned by spinAngle.
  spinAngles() { return [0, 1, 2, 3].map(k => this.spinAngle + k * Math.PI / 2); }

  // Does a beam from the boss's centre in direction `angle` touch the player? Platforms don't block it.
  beamHits(p, angle, width) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    for (const py of [p.y + 5, p.cy, p.y + p.h - 5]) {
      const dx = p.cx - this.cx, dy = py - this.cy;
      const along = dx * cos + dy * sin;
      const across = Math.abs(-dx * sin + dy * cos);
      if (along > 0 && across < width / 2 + p.w / 2) return true;
    }
    return false;
  }

  update(game) {
    const p = game.player, world = game.world;
    this.t++;
    if (this.flash > 0) this.flash--;
    const target = !p.dead && !p.respawn;

    switch (this.state) {
      case "intro":
        if (this.moveToward(this.homeX, this.homeY, 2.5) < 1 && this.t > 30) this.go("idle");
        break;

      case "idle":
        this.drift(p, 0.8);
        if (target) this.angle = turnToward(this.angle, angleBetween(this, p), 0.1);
        if (this.t >= BOSS.idleFrames[this.hp > this.maxHp / 2 ? 0 : 1] && target) this.chooseAttack(p);
        break;

      case "aim": // thin warning line that follows the player, then locks
        if (this.t <= BOSS.aimFrames - BOSS.aimLockFrames) this.angle = turnToward(this.angle, angleBetween(this, p), 0.06);
        if (this.t >= BOSS.aimFrames) this.go("laser");
        break;

      case "laser":
        if (this.beamHits(p, this.angle, BOSS.laserWidth)) p.hurt(this.cx, false);
        if (this.t >= BOSS.laserFrames) this.go("idle");
        break;

      case "windup": // charging the punch: follows the player, then locks
        if (this.t <= BOSS.windupFrames - BOSS.windupLockFrames) this.angle = turnToward(this.angle, angleBetween(this, p), 0.08);
        if (this.t >= BOSS.windupFrames) { this.punchExt = 0; this.go("punch"); }
        break;

      case "punch": this.updatePunch(p, world); break;

      case "recover":
        this.drift(p, 0.5);
        if (this.t >= BOSS.recoverFrames) this.go("idle");
        break;

      case "spinMove": // back to the middle before the spin attack
        if (this.moveToward(this.homeX, this.homeY, 3) < 1 && this.t > 20) this.go("spinWarn");
        break;

      case "spinWarn":
        if (this.t >= BOSS.spinWarnFrames) this.go("spin");
        break;

      case "spin": {
        const seg = this.spinPlan[0];
        const step = Math.min(seg.speed, seg.total - seg.done);
        this.spinAngle += seg.dir * step;
        seg.done += step;
        if (this.spinAngles().some(a => this.beamHits(p, a, BOSS.laserWidth))) p.hurt(this.cx, false);
        if (seg.done >= seg.total - 1e-9) {
          this.spinPlan.shift();
          if (!this.spinPlan.length) this.go("recover");
        }
        break;
      }

      case "dying":
        if (this.t % 5 === 0) Particles.burst(this.cx + (this.random() - 0.5) * 30, this.cy + (this.random() - 0.5) * 30, "#ff5d73", 6, 2);
        if (this.t >= 90) {
          this.dead = true;
          Particles.burst(this.cx, this.cy, "#ff5d73", 40, 3.5);
          Particles.burst(this.cx, this.cy, "#f1e9ff", 20, 2.5);
        }
        break;
    }
  }

  // Hover near the middle, leaning towards the player.
  drift(p, speed) {
    const lean = (v, max) => Math.max(-max, Math.min(max, v));
    const tx = this.homeX + lean((p.cx - this.homeX) * 0.5, BOSS.driftX) + Math.sin(this.t * 0.03) * 10;
    const ty = this.homeY + lean((p.cy - this.homeY) * 0.5, BOSS.driftY) + Math.sin(this.t * 0.05) * 6;
    this.moveToward(tx, ty, speed);
  }

  chooseAttack(p) {
    const dist = Math.hypot(p.cx - this.cx, p.cy - this.cy);
    const punch = this.random() < (dist < BOSS.punchReach + 20 ? 0.6 : 0.2);
    this.angle = angleBetween(this, p);
    this.go(punch ? "windup" : "aim");
  }

  // The fist shoots out (stopping at walls and floor), stays a moment, then comes back.
  updatePunch(p, world) {
    const out = BOSS.punchOut, hold = BOSS.punchHold, back = BOSS.punchBack;
    const cos = Math.cos(this.angle), sin = Math.sin(this.angle);
    if (this.t <= out) {
      const next = Math.min(BOSS.punchReach, this.punchExt + BOSS.punchReach / out);
      const fx = this.cx + cos * next, fy = this.cy + sin * next;
      if (world.tile(Math.floor(fx / TILE), Math.floor(fy / TILE)) === SOLID) {
        if (this.t === out || this.punchExt < next) Particles.burst(fx, fy, "#8b7a99", 4, 1.5);
      } else {
        this.punchExt = next;
      }
      if (this.t === out) this.punchMax = this.punchExt;
    } else if (this.t > out + hold) {
      this.punchExt = Math.max(0, this.punchExt - this.punchMax / back);
    }
    this.fist = { x: this.cx + cos * this.punchExt, y: this.cy + sin * this.punchExt, r: 9 };
    const f = this.fist;
    if (overlap(p, { x: f.x - f.r, y: f.y - f.r, w: f.r * 2, h: f.r * 2 })) p.hurt(f.x);
    if (this.t >= out + hold + back) { this.fist = null; this.go("recover"); }
  }

  draw(ctx, world) {
    const cx = this.cx, cy = this.cy;
    // Lasers, kept inside the arena: they pass through platforms but stop at the walls and the floor.
    if (this.floorY === undefined) {
      let ty = Math.floor(this.homeY / TILE);
      while (ty < world.h && world.tile(Math.floor(this.homeX / TILE), ty) !== SOLID) ty++;
      this.floorY = ty * TILE;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.arena.x * TILE, 0, this.arena.w * TILE, this.floorY);
    ctx.clip();
    const beam = (angle, thick) => {
      const ex = cx + Math.cos(angle) * 900, ey = cy + Math.sin(angle) * 900;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      if (thick) {
        ctx.strokeStyle = "#ff5d73";
        ctx.lineWidth = BOSS.laserWidth;
        ctx.stroke();
        ctx.strokeStyle = "#fff0f3";
        ctx.lineWidth = 4;
        ctx.stroke();
      } else {
        ctx.strokeStyle = "#ff9fb0";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };
    if (this.state === "aim") {
      const locked = this.t > BOSS.aimFrames - BOSS.aimLockFrames;
      if (!locked || this.t % 6 < 3) beam(this.angle, false); // blinks once locked
    }
    if (this.state === "laser") beam(this.angle, true);
    if (this.state === "spinWarn" && this.t % 10 < 7) this.spinAngles().forEach(a => beam(a, false));
    if (this.state === "spin") this.spinAngles().forEach(a => beam(a, true));
    ctx.restore();

    const shake = this.state === "dying" ? (this.random() - 0.5) * 4 : 0;
    const x = cx + shake, y = cy + shake;
    const cos = Math.cos(this.angle), sin = Math.sin(this.angle);

    // Arm and fist while punching.
    if (this.fist) {
      ctx.strokeStyle = "#4a4060";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(this.fist.x, this.fist.y);
      ctx.stroke();
      ctx.fillStyle = "#8b7a99";
      ctx.beginPath();
      ctx.arc(this.fist.x, this.fist.y, this.fist.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffb347";
      ctx.fillRect(this.fist.x - 2, this.fist.y - 2, 4, 4);
    }

    // Body: stone shell with rotating plates.
    ctx.fillStyle = this.flash ? "#ffffff" : "#2e2940";
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = this.flash ? "#ffffff" : "#8b7a99";
    for (let k = 0; k < 4; k++) {
      const a = this.t * 0.02 + k * Math.PI / 2 + Math.PI / 4;
      ctx.fillRect(Math.round(x + Math.cos(a) * 15) - 3, Math.round(y + Math.sin(a) * 15) - 3, 6, 6);
    }
    // Eye, looking where it aims.
    ctx.fillStyle = "#f1e9ff";
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff5d73";
    ctx.beginPath();
    ctx.arc(x + cos * 3, y + sin * 3, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Charging the punch: a growing glow on the side it will punch.
    if (this.state === "windup") {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.t * 0.6);
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.arc(x + cos * 20, y + sin * 20, 3 + this.t / 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Shimmering shell while it can't be hurt.
    if (this.invulnerable && this.state !== "dying") {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = "#7fdbff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}
