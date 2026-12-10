"use strict";
// Everything in the world besides the player: particles, the training dummy and enemies.

const Particles = {
  list: [],
  burst(x, y, color, count, speed = 2) {
    for (let i = 0; i < count; i++) {
      this.list.push({
        x, y, color,
        vx: (Math.random() - 0.5) * 2 * speed,
        vy: (Math.random() - 0.7) * 2 * speed,
        life: 18 + Math.random() * 14,
      });
    }
  },
  update() {
    for (const p of this.list) { p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.life--; }
    this.list = this.list.filter(p => p.life > 0);
  },
  draw(ctx) {
    for (const p of this.list) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
  },
};

class Dummy {
  constructor(tx, ty) {
    this.w = 14;
    this.h = 24;
    this.x = tx * TILE + (TILE - this.w) / 2;
    this.y = (ty + 1) * TILE - this.h;
    this.flash = 0;
    this.wobble = 0;
  }

  onHit(player) {
    this.flash = 8;
    this.wobble = player.cx < this.x + this.w / 2 ? 0.35 : -0.35;
    return "hit";
  }

  update() {
    if (this.flash > 0) this.flash--;
    this.wobble *= 0.88;
  }

  draw(ctx) {
    const cx = Math.round(this.x + this.w / 2);
    const bottom = Math.round(this.y + this.h);
    ctx.fillStyle = "#5b4332";
    ctx.fillRect(cx - 1, bottom - 10, 2, 10);
    ctx.save();
    ctx.translate(cx, bottom - 8);
    ctx.rotate(this.wobble);
    ctx.fillStyle = this.flash ? "#ffffff" : "#c9a86a";
    ctx.fillRect(-7, -12, 14, 12);
    ctx.fillRect(-4, -16, 8, 4);
    ctx.fillStyle = this.flash ? "#ffffff" : "#8a6d3b";
    ctx.fillRect(-7, -7, 14, 2);
    ctx.restore();
  }
}

// Urn: breaks with one sword hit and gives charge. Stays broken until you rest at a shrine or die.
class Urn {
  constructor(tx, ty) {
    this.w = 10;
    this.h = 14;
    this.x = tx * TILE + (TILE - this.w) / 2;
    this.y = (ty + 1) * TILE - this.h;
    this.dead = false;
  }

  get chargeOnHit() { return SPELLS.urnCharge; }

  onHit() {
    this.dead = true;
    const cx = this.x + this.w / 2, cy = this.y + this.h / 2;
    Particles.burst(cx, cy, "#a0603a", 12, 2);   // clay shards
    Particles.burst(cx, cy - 4, "#e9c46a", 8, 1.2); // charge sparks
    return "hit";
  }

  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    ctx.fillStyle = "#a0603a";
    ctx.fillRect(x + 1, y + 4, this.w - 2, this.h - 5); // body
    ctx.fillRect(x + 2, y + this.h - 1, this.w - 4, 1); // foot
    ctx.fillRect(x + 3, y, this.w - 6, 4);              // neck
    ctx.fillStyle = "#7a4428";
    ctx.fillRect(x + 2, y, this.w - 4, 1);              // rim
    ctx.fillRect(x + 1, y + 8, this.w - 2, 1);          // painted band
    ctx.fillStyle = "#e9c46a";
    ctx.fillRect(x + 4, y + 6, 2, 1);                   // faint glow inside
  }
}

// Save shrine: touching it saves progress and refills health. The current save point burns brighter.
class SaveShrine {
  constructor(tx, ty) {
    this.w = 12;
    this.h = 22;
    this.x = tx * TILE + (TILE - this.w) / 2;
    this.y = (ty + 1) * TILE - this.h;
    this.touching = false;
    this.active = false;
    this.t = 0;
  }

  draw(ctx) {
    this.t++;
    const x = Math.round(this.x), y = Math.round(this.y);
    ctx.fillStyle = "#6d6178";
    ctx.fillRect(x - 2, y + this.h - 4, this.w + 4, 4); // base
    ctx.fillRect(x + 3, y + 8, this.w - 6, this.h - 12); // pillar
    ctx.fillStyle = "#8b7a99";
    ctx.fillRect(x, y + 6, this.w, 3);                    // bowl
    const flicker = Math.sin(this.t * 0.25) > 0 ? 1 : 0;
    if (this.active) {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = "#7fdbff";
      ctx.beginPath();
      ctx.arc(x + this.w / 2, y + 3, 10 + flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = this.active ? "#7fdbff" : "#4f7d8c";
    ctx.fillRect(x + 3, y + 1 - flicker, this.w - 6, 5 + flicker);
    ctx.fillStyle = this.active ? "#e0fbff" : "#8fb3bd";
    ctx.fillRect(x + 5, y + 3, 2, 3);
  }
}

// ---------------------------------------------------------------------------
// Enemies. Every enemy hurts the player on touch. A sword hit does 1 damage, a fire bolt 2.
// onHit(source, dir) gets the player or a projectile; dir is "side", "up", "down" or "bolt".

class Enemy {
  constructor(tx, ty, w, h, hp, color) {
    this.w = w;
    this.h = h;
    this.x = tx * TILE + (TILE - w) / 2;
    this.y = (ty + 1) * TILE - h;
    this.vx = 0;
    this.vy = 0;
    this.hp = hp;
    this.color = color;
    this.facing = -1;
    this.flash = 0;
    this.knock = 0;     // frames of being knocked back (no own movement)
    this.dead = false;
    this.grounded = false;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  get chargeOnHit() { return SPELLS.chargePerHit; } // charge the player gets for a sword hit

  onHit(source, dir) { return this.takeDamage(source, dir); }

  takeDamage(source, dir) {
    this.hp -= source.damage || 1;
    this.flash = 8;
    const away = source.cx < this.cx ? 1 : -1;
    if (dir === "side" || dir === "bolt") this.vx = away * (dir === "bolt" ? 3 : 2.5);
    if (dir === "up") this.vy = -2.5;
    if (dir === "down") this.vy = 1.5;
    this.knock = 12;
    if (this.hp <= 0) {
      this.dead = true;
      Particles.burst(this.cx, this.cy, this.color, 16, 2.5);
    } else {
      Particles.burst(this.cx, this.cy, "#f1faee", 5);
    }
    return "hit";
  }

  // Can this enemy see the player nearby, at roughly its own height?
  notices(player, range, maxDy) {
    return !player.respawn && !player.dead &&
      Math.abs(player.cx - this.cx) < range && Math.abs(player.y + player.h - (this.y + this.h)) < maxDy;
  }

  // Gravity and collisions for enemies that walk.
  walkPhysics(world) {
    this.vy = Math.min(this.vy + PHYS.gravity, PHYS.maxFall);
    if (world.moveX(this, this.vx)) this.vx = 0;
    const falling = this.vy > 0;
    const hit = world.moveY(this, this.vy, false);
    if (hit) this.vy = 0;
    this.grounded = hit && falling;
    if (this.y > world.pxH + 32) this.dead = true;
  }

  tick() {
    if (this.flash > 0) this.flash--;
    if (this.knock > 0) { this.knock--; this.vx *= 0.85; return true; }
    return false;
  }
}

// Grunt: walks, cannot jump, turns at walls, ledges and spikes. Chases the player when close. 2 hits.
class Grunt extends Enemy {
  constructor(tx, ty) { super(tx, ty, 12, 18, 2, "#a5483f"); }

  update(world, player) {
    if (!this.tick()) {
      const chasing = this.notices(player, 140, 40);
      if (chasing && Math.abs(player.cx - this.cx) > 4) this.facing = Math.sign(player.cx - this.cx);
      if (this.grounded && world.blockedAhead(this, this.facing)) {
        this.vx = 0;
        if (!chasing) this.facing *= -1; // patrolling: turn around
      } else {
        this.vx = this.facing * (chasing ? 1.1 : 0.5);
      }
    }
    this.walkPhysics(world);
  }

  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    ctx.fillStyle = this.flash ? "#ffffff" : this.color;
    ctx.fillRect(x, y + 4, this.w, this.h - 4);
    ctx.fillRect(x + 2, y, this.w - 4, 4);
    ctx.fillStyle = this.flash ? "#ffffff" : "#5e2420";
    ctx.fillRect(x + 1, y + this.h - 2, 4, 2);
    ctx.fillRect(x + this.w - 5, y + this.h - 2, 4, 2);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(this.facing > 0 ? x + 8 : x + 2, y + 5, 2, 2);
  }
}

// Flyer: hovers and swoops at the player. Never flies higher than the player can reach with a jump. 1 hit.
const FLYER_CEILING = 70; // px above the floor below it (player reach: jump ~54 px + attack)

class Flyer extends Enemy {
  constructor(tx, ty) {
    super(tx, ty, 12, 10, 1, "#7b6cd9");
    this.homeX = this.x;
    this.homeY = this.y;
    this.t = Math.floor(Math.random() * 100);
    this.floor = null;
  }

  update(world, player) {
    this.t++;
    // Use the lowest floor nearby, so it starts sinking before it flies past the edge of a platform.
    const floors = [-32, 0, 32].map(o => world.floorBelow(this.cx + o, this.y + this.h)).filter(f => f !== null);
    if (floors.length) this.floor = Math.max(...floors);
    else if (this.floor === null) this.floor = this.y + this.h + 48;

    if (!this.tick()) {
      const dx = player.cx - this.cx, dy = player.cy - this.cy;
      const chasing = !player.respawn && !player.dead && Math.hypot(dx, dy) < 150;
      let tx, ty, speed;
      if (chasing) { tx = player.cx; ty = player.cy; speed = 1.3; }
      else {
        tx = this.homeX + this.w / 2 + Math.sin(this.t * 0.02) * 24;
        ty = this.homeY + this.h / 2 + Math.sin(this.t * 0.07) * 4;
        speed = 0.6;
      }
      const dist = Math.hypot(tx - this.cx, ty - this.cy) || 1;
      this.vx = approach(this.vx, (tx - this.cx) / dist * speed, 0.06);
      this.vy = approach(this.vy, (ty - this.cy) / dist * speed, 0.06);
    } else {
      this.vy *= 0.85;
    }

    if (world.moveX(this, this.vx)) this.vx = 0;
    if (world.moveY(this, this.vy, true)) this.vy = 0;

    // Keep within reach: not higher than FLYER_CEILING above the floor, not inside it.
    const top = this.floor - FLYER_CEILING, bottom = this.floor - this.h - 6;
    if (this.y < top) { this.y = Math.max(approach(this.y, top, 3), top - 8); this.vy = Math.max(this.vy, 0); }
    if (this.y > bottom) { this.y = approach(this.y, bottom, 2); this.vy = Math.min(this.vy, 0); }
    if (Math.abs(this.vx) > 0.1) this.facing = Math.sign(this.vx);
  }

  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    const wing = Math.sin(this.t * 0.5) > 0 ? -4 : 2;
    ctx.fillStyle = this.flash ? "#ffffff" : "#4b3f99";
    ctx.fillRect(x - 5, y + 2 + wing, 6, 3);
    ctx.fillRect(x + this.w - 1, y + 2 + wing, 6, 3);
    ctx.fillStyle = this.flash ? "#ffffff" : this.color;
    ctx.fillRect(x, y, this.w, this.h);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(this.facing > 0 ? x + 7 : x + 3, y + 3, 2, 2);
  }
}

// Shield: blocks side hits from the front (the way it walks). The shield breaks after 3 blocked hits.
// It turns towards the player only after a short delay, which leaves its back open. 2 hits.
const SHIELD_TURN_DELAY = 40; // frames

class Shield extends Enemy {
  constructor(tx, ty) {
    super(tx, ty, 14, 20, 2, "#6f7f8f");
    this.shieldHp = 3;
    this.shieldFlash = 0;
    this.turnTimer = 0;
  }

  onHit(source, dir) {
    const fromFront = dir === "bolt" ? source.dir === -this.facing
      : dir === "side" && Math.sign(source.cx - this.cx) === this.facing;
    if (!fromFront || this.shieldHp <= 0) return this.takeDamage(source, dir);
    // A fire bolt is blocked too, but costs the shield 2 points instead of 1.
    this.shieldHp = Math.max(0, this.shieldHp - (dir === "bolt" ? 2 : 1));
    this.shieldFlash = 8;
    this.vx = -this.facing * 1;
    this.knock = 6;
    const sx = this.facing > 0 ? this.x + this.w + 2 : this.x - 2;
    if (this.shieldHp === 0) Particles.burst(sx, this.cy, "#b8c4d0", 14, 2.5); // shield breaks
    else Particles.burst(sx, this.cy, "#ffe9a8", 6, 1.5);                      // sparks
    return "blocked";
  }

  update(world, player) {
    if (this.shieldFlash > 0) this.shieldFlash--;
    if (!this.tick()) {
      const chasing = this.notices(player, 160, 40);
      const want = Math.sign(player.cx - this.cx) || this.facing;
      if (chasing && want !== this.facing) {
        // Player is behind it: stop and turn around only after a delay.
        this.vx = approach(this.vx, 0, 0.1);
        if (++this.turnTimer >= SHIELD_TURN_DELAY) { this.facing = want; this.turnTimer = 0; }
      } else {
        this.turnTimer = 0;
        if (this.grounded && world.blockedAhead(this, this.facing)) {
          this.vx = 0;
          if (!chasing) this.facing *= -1;
        } else {
          this.vx = this.facing * (chasing ? 0.7 : 0.4);
        }
      }
    }
    this.walkPhysics(world);
  }

  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    ctx.fillStyle = this.flash ? "#ffffff" : this.color;
    ctx.fillRect(x, y + 5, this.w, this.h - 5);
    ctx.fillStyle = this.flash ? "#ffffff" : "#4a5662";
    ctx.fillRect(x + 2, y, this.w - 4, 6);
    // The eye looks at the player while it is still turning, as a warning.
    const look = this.turnTimer > 0 ? -this.facing : this.facing;
    ctx.fillStyle = "#ff8c42";
    ctx.fillRect(look > 0 ? x + 9 : x + 3, y + 2, 2, 2);
    if (this.shieldHp > 0) {
      const sx = this.facing > 0 ? x + this.w - 1 : x - 4;
      ctx.fillStyle = this.shieldFlash ? "#ffffff" : "#b8c4d0";
      ctx.fillRect(sx, y + 3, 5, this.h - 5);
      ctx.fillStyle = "#4a5662"; // cracks show how much the shield can still take
      if (this.shieldHp <= 2) ctx.fillRect(sx + 1, y + 7, 3, 1);
      if (this.shieldHp <= 1) ctx.fillRect(sx + 2, y + 12, 2, 1);
    }
  }
}

const ENEMY_TYPES = { grunt: Grunt, flyer: Flyer, shield: Shield };

// ---------------------------------------------------------------------------
// Fire bolt: flies straight ahead, hits the first enemy or dummy for 2 damage, stops at walls.
const BOLT = { speed: 5, range: 260, damage: 2 };

class FireBolt {
  constructor(frontX, y, dir) {
    this.w = 12;
    this.h = 6;
    this.dir = dir;
    this.x = dir > 0 ? frontX : frontX - this.w;
    this.y = y - this.h / 2;
    this.damage = BOLT.damage;
    this.travelled = 0;
    this.dead = false;
    this.hitSomething = false;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(world, targets) {
    this.x += this.dir * BOLT.speed;
    this.travelled += BOLT.speed;
    Particles.list.push({ x: this.cx - this.dir * 6, y: this.cy + (Math.random() - 0.5) * 4,
      vx: -this.dir * 0.5, vy: (Math.random() - 0.5) * 0.6, life: 10, color: "#ff9f1c" });

    for (const t of targets) {
      if (!t.dead && overlap(this, t)) {
        t.onHit(this, "bolt");
        this.hitSomething = true;
        return this.explode();
      }
    }
    const frontX = this.dir > 0 ? this.x + this.w : this.x;
    if (world.tile(Math.floor(frontX / TILE), Math.floor(this.cy / TILE)) === SOLID) return this.explode();
    if (this.travelled >= BOLT.range) this.explode(3);
  }

  explode(size = 12) {
    this.dead = true;
    Particles.burst(this.cx, this.cy, "#ff9f1c", size, 2);
    Particles.burst(this.cx, this.cy, "#ffe066", size / 2, 1.5);
  }

  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    ctx.fillStyle = "#e85d04";
    ctx.fillRect(x, y, this.w, this.h);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(this.dir > 0 ? x + 5 : x + 1, y + 1, 6, this.h - 2);
  }
}
