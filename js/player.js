"use strict";
// The player: movement, attacks, health and respawning. Values are per frame at 60 frames per second.

const PHYS = {
  gravity: 0.45,
  maxFall: 8,
  runSpeed: 2.4,
  groundAccel: 0.5,
  airAccel: 0.35,
  friction: 0.45,
  jumpSpeed: 7.2,  // about 3.5 tiles high
  jumpCut: 0.45,   // letting go of jump early makes a shorter jump
  coyote: 6,       // frames you can still jump after walking off a ledge
  buffer: 7,       // frames a jump press is remembered before landing
  pogoSpeed: 6.4,  // bounce from a down attack
  recoil: 2,       // push back from hitting something sideways
  blockRecoil: 3.5, // push back from hitting a shield
};

const ATTACK = { duration: 14, activeFrom: 1, activeTo: 9, cooldown: 6 };
const RESPAWN_FRAMES = 36;

// Spells use the charge bar (0-100), which fills by hitting enemies.
const SPELLS = {
  maxCharge: 100,
  chargePerHit: 10,  // per sword hit on an enemy; 10 hits fill the bar
  urnCharge: 15,     // per broken urn
  healCost: 25,
  healFrames: 90,    // 1.5 seconds standing still, then +1 health
  boltCost: 50,
  boltCooldown: 20,
};

class Player {
  constructor(x, y) {
    this.w = 10;
    this.h = 22;
    this.maxHp = 5;
    this.hp = this.maxHp;
    this.charge = 0;
    this.spawned = []; // projectiles created this frame, picked up by the game loop
    this.place(x, y);
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  place(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, facing: 1,
      grounded: false, onOneWay: false,
      coyote: 0, buffer: 0, jumpHeld: false, drop: 0,
      attack: null, attackCool: 0, recoil: 0,
      invuln: 0, respawn: 0, struck: false, dead: false,
      healing: 0, boltCool: 0, denied: 0,
    });
    this.safe = { x, y };
  }

  update(world, targets) {
    this.struck = false;
    if (this.dead) return;
    if (this.invuln > 0) this.invuln--;

    if (this.respawn > 0) {
      this.respawn--;
      if (this.respawn === RESPAWN_FRAMES / 2) {
        const { x, y } = this.safe;
        Object.assign(this, { x, y, vx: 0, vy: 0, attack: null, healing: 0, invuln: 60 });
      }
      return;
    }

    this.updateSpells();
    this.move(world);
    this.updateAttack(world, targets);
    this.checkHazards(world);
  }

  gainCharge(amount) {
    this.charge = Math.min(SPELLS.maxCharge, this.charge + amount);
  }

  // H: heal (stand still for 1.5 s, then +1 health for 25 % charge). V: fire bolt (50 % charge).
  updateSpells() {
    if (this.boltCool > 0) this.boltCool--;
    if (this.denied > 0) this.denied--;

    if (this.healing) {
      if (Input.pressed("jump")) { this.healing = 0; return; } // jumping cancels the heal
      if (++this.healing >= SPELLS.healFrames) {
        this.healing = 0;
        this.hp = Math.min(this.maxHp, this.hp + 1);
        this.charge -= SPELLS.healCost;
        Particles.burst(this.cx, this.cy, "#a7f3d0", 14, 1.8);
      } else if (this.healing % 4 === 0) {
        Particles.list.push({ x: this.x + Math.random() * this.w, y: this.y + this.h, vx: 0, vy: -1.2, life: 16, color: "#a7f3d0" });
      }
      return;
    }

    const busy = this.attack || this.respawn;
    if (Input.pressed("heal") && !busy && this.grounded && this.hp < this.maxHp) {
      if (this.charge >= SPELLS.healCost) this.healing = 1;
      else this.denied = 20;
    }
    if (Input.pressed("bolt") && !busy && this.boltCool === 0) {
      if (this.charge >= SPELLS.boltCost) {
        this.charge -= SPELLS.boltCost;
        this.boltCool = SPELLS.boltCooldown;
        const frontX = this.facing > 0 ? this.x + this.w : this.x;
        this.spawned.push(new FireBolt(frontX, this.y + 9, this.facing));
        if (this.invuln === 0) { // small kick back, but not while immune
          this.vx = -this.facing * 1.5;
          this.recoil = 6;
        }
      } else {
        this.denied = 20;
      }
    }
  }

  move(world) {
    // While healing you stand still.
    const dir = this.healing ? 0 : (Input.down("right") ? 1 : 0) - (Input.down("left") ? 1 : 0);
    if (dir && !this.attack) this.facing = dir;

    if (this.recoil > 0) this.recoil--;
    else {
      const accel = dir ? (this.grounded ? PHYS.groundAccel : PHYS.airAccel)
                        : (this.grounded ? PHYS.friction : PHYS.airAccel);
      this.vx = approach(this.vx, dir * PHYS.runSpeed, accel);
    }

    if (Input.pressed("jump")) this.buffer = PHYS.buffer;
    else if (this.buffer > 0) this.buffer--;
    if (this.healing) this.buffer = 0;
    if (this.coyote > 0) this.coyote--;
    if (this.drop > 0) this.drop--;

    // Pressing down while standing on a thin platform drops through it.
    if (Input.pressed("down") && this.grounded && this.onOneWay) this.drop = 12;

    if (this.buffer > 0 && this.coyote > 0) {
      this.vy = -PHYS.jumpSpeed;
      this.jumpHeld = true;
      this.buffer = 0;
      this.coyote = 0;
    }
    if (this.jumpHeld && !Input.down("jump")) {
      if (this.vy < 0) this.vy *= PHYS.jumpCut;
      this.jumpHeld = false;
    }
    if (this.vy >= 0) this.jumpHeld = false;

    this.vy = Math.min(this.vy + PHYS.gravity, PHYS.maxFall);

    if (world.moveX(this, this.vx)) this.vx = 0;
    const falling = this.vy > 0;
    const hit = world.moveY(this, this.vy, this.drop > 0);
    if (hit) this.vy = 0;
    this.grounded = hit && falling;

    if (this.grounded) {
      const feet = world.feet(this);
      this.coyote = PHYS.coyote;
      this.onOneWay = !feet.includes(SOLID);
      // Remember where we last stood on firm ground, to come back after a hazard.
      if (feet.every(t => t === SOLID) && !world.hitsSpikes(this)) this.safe = { x: this.x, y: this.y };
    } else {
      this.onOneWay = false;
    }
  }

  updateAttack(world, targets) {
    if (this.attackCool > 0) this.attackCool--;
    if (Input.pressed("attack") && !this.attack && !this.healing && this.attackCool === 0) {
      const dir = Input.down("up") ? "up" : Input.down("down") && !this.grounded ? "down" : "side";
      this.attack = { dir, t: 0, hit: new Set(), reacted: false };
    }
    if (!this.attack) return;

    const a = this.attack;
    a.t++;
    if (a.t >= ATTACK.activeFrom && a.t <= ATTACK.activeTo) {
      const box = this.attackBox();
      let struck = false, blocked = false;
      for (const target of targets) {
        if (!a.hit.has(target) && overlap(box, target)) {
          a.hit.add(target);
          const result = target.onHit(this, a.dir);
          if (result === "blocked") blocked = true;
          if (result === "hit" && target.chargeOnHit) this.gainCharge(target.chargeOnHit);
          struck = true;
        }
      }
      const pogo = a.dir === "down" && (struck || world.hitsSpikes(box));
      if (!a.reacted && (struck || pogo)) {
        a.reacted = true;
        this.struck = true;
        if (a.dir === "down") { this.vy = -PHYS.pogoSpeed; this.jumpHeld = false; }
        // No push back while immune after getting hurt, so you can't knock yourself away.
        if (a.dir === "side" && this.invuln === 0) {
          // A blocked hit pushes you back further.
          this.vx = -this.facing * (blocked ? PHYS.blockRecoil : PHYS.recoil);
          this.recoil = blocked ? 10 : 6;
        }
      }
    }
    if (a.t >= ATTACK.duration) {
      this.attack = null;
      this.attackCool = ATTACK.cooldown;
    }
  }

  attackBox() {
    const cx = this.x + this.w / 2;
    switch (this.attack.dir) {
      case "up": return { x: cx - 19, y: this.y - 34, w: 38, h: 36 };
      case "down": return { x: cx - 19, y: this.y + this.h - 2, w: 38, h: 34 };
      default: return { x: this.facing > 0 ? this.x + this.w : this.x - 40, y: this.y - 4, w: 40, h: 30 };
    }
  }

  checkHazards(world) {
    const fell = this.y > world.pxH + 32;
    // A successful hit this frame (e.g. a pogo off spikes) saves you from them.
    if (!fell && (this.struck || !world.hitsSpikes(this))) return;
    this.hp--;
    this.healing = 0;
    if (this.hp <= 0) this.dead = true;
    else this.respawn = RESPAWN_FRAMES;
  }

  // Touched by an enemy: lose health and (unless knockback is false, e.g. lasers) get knocked away from it.
  hurt(fromX, knockback = true) {
    if (this.invuln > 0 || this.respawn > 0 || this.dead) return;
    this.hp--;
    this.invuln = 60;
    if (knockback) {
      this.vx = (this.x + this.w / 2 < fromX ? -1 : 1) * 3;
      this.vy = -3.5;
      this.recoil = 12;
      this.jumpHeld = false;
      this.attack = null;
    }
    this.healing = 0; // getting hit interrupts a heal
    if (this.hp <= 0) this.dead = true;
  }

  draw(ctx) {
    if (this.respawn > RESPAWN_FRAMES / 2) return;
    if (this.invuln > 0 && Math.floor(this.invuln / 4) % 2) return;
    const x = Math.round(this.x), y = Math.round(this.y);
    const back = this.facing > 0 ? x - 5 : x + this.w - 1;
    // scarf
    ctx.fillStyle = "#d1495b";
    ctx.fillRect(back, y + 9, 6, 2);
    // body and hood
    ctx.fillStyle = "#3d5a80";
    ctx.fillRect(x, y + 8, this.w, this.h - 8);
    ctx.fillStyle = "#24324a";
    ctx.fillRect(x, y, this.w, 9);
    ctx.fillRect(x + 1, y + this.h - 3, 3, 3);
    ctx.fillRect(x + this.w - 4, y + this.h - 3, 3, 3);
    // eye
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(this.facing > 0 ? x + 6 : x + 2, y + 4, 2, 2);
    if (this.attack) this.drawSlash(ctx);
    if (this.healing) {
      // Ring that fills up while the heal charges.
      ctx.strokeStyle = "#a7f3d0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.healing / SPELLS.healFrames);
      ctx.stroke();
    }
  }

  drawSlash(ctx) {
    const a = this.attack;
    if (a.t > ATTACK.activeTo + 2) return;
    const dir = a.dir;
    const angle = dir === "up" ? -Math.PI / 2 : dir === "down" ? Math.PI / 2 : this.facing > 0 ? 0 : Math.PI;
    // Two arcs, sized to match the hit area from attackBox().
    const cx = this.cx + (dir === "side" ? this.facing * 4 : 0);
    const cy = dir === "up" ? this.y - 2 : dir === "down" ? this.y + this.h + 2 : this.cy;
    const r = dir === "side" ? 42 : 30;
    const span = dir === "side" ? 0.7 : 1.0;
    const fade = 1 - (a.t / (ATTACK.activeTo + 2)) * 0.7;
    // Faint filled sweep showing the whole hit area, with a bright outer edge.
    ctx.globalAlpha = fade * 0.3;
    ctx.fillStyle = "#f1faee";
    ctx.beginPath();
    ctx.arc(cx, cy, r, angle - span, angle + span);
    ctx.arc(cx, cy, 10, angle + span, angle - span, true);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = "#f1faee";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, angle - span, angle + span);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
