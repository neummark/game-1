"use strict";
// Things in the world besides the player. Enemies will live here too.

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
    this.wobble = player.x + player.w / 2 < this.x + this.w / 2 ? 0.35 : -0.35;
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
