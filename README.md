# game-1

A 2D action platformer: several stages, each with its own enemies and a boss.
Plain HTML5 canvas and JavaScript. There is no build step and nothing to install.

## Play

Open `index.html` in a browser.

| Action | Keyboard | Gamepad |
|---|---|---|
| Move | ← → / A D | D-pad / left stick |
| Jump (hold for higher) | Space / Z | A |
| Attack | X / J | X or B |
| Attack up / down | hold ↑ / ↓ while attacking | |
| Bounce off things | attack ↓ in the air | |
| Drop through a platform | ↓ + Jump | |

## Code

| File | Contents |
|---|---|
| `js/input.js` | Keyboard and gamepad |
| `js/stages.js` | Stage data only (layout, colours, dummies, later enemies and bosses) |
| `js/world.js` | Tile map, collisions, background scenery |
| `js/entities.js` | Training dummy, later enemies |
| `js/player.js` | Movement, attacks, health, respawning |
| `js/main.js` | Game loop, camera, drawing |

## Roadmap

1. ~~Movement and attacks on a test stage~~
2. Enemies: 2–3 types, taking damage, death screen
3. Rooms and checkpoints
4. First boss with attack patterns and a second phase
5. Stage select, then stage 2 with new enemies and a boss
6. Sprites, sound and effects
