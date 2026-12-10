"use strict";
// The tile map of a stage, collision helpers and background scenery.

const TILE = 16;
const VIEW_W = 480;
const VIEW_H = 270;

const EMPTY = 0, SOLID = 1, ONE_WAY = 2, SPIKES = 3, DOOR = 4;

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function approach(value, target, step) {
  return value < target ? Math.min(value + step, target) : Math.max(value - step, target);
}

function seededRandom(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// The tiles of one map. Its left and right edges are walls unless the map has an exit there.
class World {
  constructor(stage, map) {
    this.map = map;
    this.colors = stage.colors;
    this.w = map.width;
    this.h = map.height;
    this.pxW = this.w * TILE;
    this.pxH = this.h * TILE;
    this.exits = map.exits || {};
    this.doorClosed = false;
    this.tiles = new Uint8Array(this.w * this.h);
    for (const [x, y, w, h] of map.solid) this.fill(x, y, w, h, SOLID);
    for (const [x, y, w] of map.oneWay || []) this.fill(x, y, w, 1, ONE_WAY);
    for (const [x, y, w] of map.spikes || []) this.fill(x, y, w, 1, SPIKES);
    if (map.bossDoor) this.fill(map.bossDoor.x, map.bossDoor.y, 1, map.bossDoor.h, DOOR);
    this.scenery = this.makeScenery();
  }

  fill(x, y, w, h, type) {
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        if (tx >= 0 && tx < this.w && ty >= 0 && ty < this.h) this.tiles[ty * this.w + tx] = type;
      }
    }
  }

  tile(tx, ty) {
    if (ty < 0) return SOLID;                                      // ceiling
    if (tx < 0) return this.exits.left ? EMPTY : SOLID;            // side walls, open at exits
    if (tx >= this.w) return this.exits.right ? EMPTY : SOLID;
    if (ty >= this.h) return EMPTY;                                // pits
    const t = this.tiles[ty * this.w + tx];
    if (t === DOOR) return this.doorClosed ? SOLID : EMPTY;
    return t;
  }

  // Tile ranges a box covers.
  cols(b) { return [Math.floor(b.x / TILE), Math.floor((b.x + b.w - 0.01) / TILE)]; }
  rows(b) { return [Math.floor(b.y / TILE), Math.floor((b.y + b.h - 0.01) / TILE)]; }

  // Moves a box sideways and stops it at walls. Returns true if it hit one.
  moveX(b, dx) {
    b.x += dx;
    const [y0, y1] = this.rows(b);
    if (dx > 0) {
      const tx = Math.floor((b.x + b.w - 0.01) / TILE);
      for (let ty = y0; ty <= y1; ty++) {
        if (this.tile(tx, ty) === SOLID) { b.x = tx * TILE - b.w; return true; }
      }
    } else if (dx < 0) {
      const tx = Math.floor(b.x / TILE);
      for (let ty = y0; ty <= y1; ty++) {
        if (this.tile(tx, ty) === SOLID) { b.x = (tx + 1) * TILE; return true; }
      }
    }
    return false;
  }

  // Moves a box up or down. One-way platforms only stop it from above, and not while dropping through.
  moveY(b, dy, dropping) {
    const oldBottom = b.y + b.h;
    b.y += dy;
    const [x0, x1] = this.cols(b);
    if (dy > 0) {
      const ty = Math.floor((b.y + b.h - 0.01) / TILE);
      for (let tx = x0; tx <= x1; tx++) {
        const t = this.tile(tx, ty);
        if (t === SOLID || (t === ONE_WAY && !dropping && oldBottom <= ty * TILE + 0.01)) {
          b.y = ty * TILE - b.h;
          return true;
        }
      }
    } else if (dy < 0) {
      const ty = Math.floor(b.y / TILE);
      for (let tx = x0; tx <= x1; tx++) {
        if (this.tile(tx, ty) === SOLID) { b.y = (ty + 1) * TILE; return true; }
      }
    }
    return false;
  }

  // Tile types directly under a box's feet.
  feet(b) {
    const [x0, x1] = this.cols(b);
    const ty = Math.floor((b.y + b.h) / TILE);
    const types = [];
    for (let tx = x0; tx <= x1; tx++) types.push(this.tile(tx, ty));
    return types;
  }

  hitsSpikes(b) {
    const [x0, x1] = this.cols(b);
    const [y0, y1] = this.rows(b);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        // Only the middle of a spike tile hurts, so brushing its edge when jumping off is forgiven.
        if (this.tile(tx, ty) === SPIKES &&
            overlap(b, { x: tx * TILE + 4, y: ty * TILE + 8, w: TILE - 8, h: TILE - 8 })) return true;
      }
    }
    return false;
  }

  // For walking enemies: is there a wall, spikes or a ledge right in front?
  blockedAhead(b, dir) {
    const fx = Math.floor((dir > 0 ? b.x + b.w + 1 : b.x - 1) / TILE);
    const [y0, y1] = this.rows(b);
    for (let ty = y0; ty <= y1; ty++) {
      const t = this.tile(fx, ty);
      if (t === SOLID || t === SPIKES) return true;
    }
    const below = this.tile(fx, Math.floor((b.y + b.h + 1) / TILE));
    return below !== SOLID && below !== ONE_WAY;
  }

  // Top edge (in px) of the first floor below a point, or null over a bottomless pit.
  floorBelow(px, fromY) {
    const tx = Math.floor(px / TILE);
    for (let ty = Math.max(0, Math.floor(fromY / TILE)); ty < this.h; ty++) {
      const t = this.tile(tx, ty);
      if (t === SOLID || t === ONE_WAY) return ty * TILE;
    }
    return null;
  }

  // Two parallax layers of ruined pillars, generated the same way every time.
  makeScenery() {
    const rand = seededRandom(this.map.id.length * 7919 + this.w * 31 + this.h);
    const layers = [];
    for (const [factor, color, gap, maxH] of [[0.2, "far", 60, 110], [0.45, "near", 45, 150]]) {
      const shapes = [];
      const span = this.pxW * factor + VIEW_W;
      for (let x = -20; x < span; x += gap + rand() * gap) {
        shapes.push({ x, w: 12 + rand() * 22, h: 50 + rand() * maxH });
      }
      layers.push({ factor, color: this.colors[color], shapes });
    }
    return layers;
  }
}
