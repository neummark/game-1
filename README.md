# game-1

A 2D action platformer: several stages, each with its own enemies and a boss.
Plain HTML5 canvas and JavaScript. There is no build step and nothing to install.

## Play

Open `index.html` in a browser.

| Action | Keyboard | Gamepad |
|---|---|---|
| Move | A D | D-pad / left stick |
| Jump (hold for higher) | W | A |
| Attack | Space | X or B |
| Attack up | W + Space (also jumps) | |
| Attack down | S + Space in the air | |
| Bounce off things | attack down onto them | |
| Drop through a platform | S | |
| Heal (+1 health after 1.5 s standing still, 25 % charge) | H | Y |
| Fire bolt (2 damage, straight ahead, 50 % charge) | V | RB |


## Enemies

| Enemy | Health | Behaviour |
|---|---|---|
| Grunt | 2 hits | Walks and chases you, cannot jump, stops at ledges and spikes |
| Flyer | 1 hit | Hovers and swoops at you, never higher than you can reach with a jump |
| Shield | 2 hits | Blocks hits from the front; the shield breaks after 3 blocks. Turns towards you only after a delay, so jump over it and hit its back. Attacks from above or below go past the shield |

All enemies hurt you on touch. At 0 health you get a death screen and the stage restarts.

## Code

| File | Contents |
|---|---|
| `js/input.js` | Keyboard and gamepad |
| `js/stages.js` | Stage data only (layout, colours, dummies, later enemies and bosses) |
| `js/world.js` | Tile map, collisions, background scenery |
| `js/entities.js` | Training dummy, enemies, particles |
| `js/player.js` | Movement, attacks, health, respawning |
| `js/main.js` | Game loop, camera, drawing |

## Roadmap

1. ~~Movement and attacks on a test stage~~
2. ~~Enemies: grunt, flyer, shield; taking damage, death screen~~
3. Rooms and checkpoints
4. First boss with attack patterns and a second phase
5. Stage select, then stage 2 with new enemies and a boss
6. Sprites, sound and effects
