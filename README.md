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

## Spells and charge

The bar under your health holds charge for spells. It fills in two ways:

- **Sword hits on enemies:** +10 %. Hits on training dummies and hits blocked by a shield give nothing.
- **Breaking urns:** +15 %. One sword hit breaks an urn. Broken urns stay broken until you rest at a shrine or die. Fire bolts fly past them.

The two spells:

- **Heal (H):** only on the ground and when hurt. You stand still for 1.5 s, then get 1 health back for 25 % charge. Getting hit or jumping cancels it, and nothing is spent.
- **Fire bolt (V):** flies straight ahead for about 16 tiles, works in the air too, and does 2 damage to the first enemy it hits. A shield blocks it from the front but loses 2 of its 3 points.

The bar flashes red if you do not have enough charge.


## Enemies

| Enemy | Health | Behaviour |
|---|---|---|
| Grunt | 2 hits | Walks and chases you, cannot jump, stops at ledges and spikes |
| Flyer | 1 hit | Hovers and swoops at you, never higher than you can reach with a jump |
| Shield | 2 hits | Blocks hits from the front; the shield breaks after 3 blocks. Turns towards you only after a delay, so jump over it and hit its back. Attacks from above or below go past the shield |

All enemies hurt you on touch. After getting hurt you are briefly immune; during that time your own hits do not push you back.

## Stage 1

Three maps, connected at their edges. Each map starts with a save shrine.

1. **Ruined Gate:** a spike pit, a gap, platforms up to a ledge, grunts and flyers. There is a training dummy by the shrine.
2. **Collapsed Hall:** a climb onto a raised hall with spikes and a gap, and the first shield enemies.
3. **Sanctum:** a shrine, a low tunnel and a gate into the boss arena. Inside, 8 platforms form a ring. The gate shuts behind you and the camera stays inside the arena. The gate opens again once the boss is beaten.

## Boss: Sanctum Warden

A flying eye with 10 health. Each sword hit takes 10 % and a fire bolt takes 20 %. It stays near the middle of the platform ring and drifts towards you a little.

- **Aimed laser:** a thin warning line follows you, then locks and blinks, then a thick beam fires along it.
- **Punch:** an orange glow charges on the side it will punch, locks, then the fist shoots out about 8 tiles. It stops at the floor and walls.
- **At 50 %:** it returns to the middle and shows 4 thin lasers (up, down, left, right). They turn thick and rotate half a turn counterclockwise over 6 s.
- **At 25 %:** the same half turn, then a faster full turn clockwise over 7 s.
- **Urns:** every spin attack spawns 3 urns in the arena (on both sides of the floor and on the top platform), except where one is still standing.
- **Damage:** lasers go through platforms and hurt without knockback. The punch and touching the boss knock you back. The boss can't be hurt while it enters or spins (a blue shimmer shows this).
- **Defeat:** the gate opens and the boss stays beaten. If you die, you go back to the shrine in front of the tunnel, and the fight starts fresh.

**Save shrines:** touching one saves your progress and refills your health. After dying you return to the last shrine you touched. Enemies you kill stay dead until you rest at a shrine or die.

Spike pits are 2 tiles wide and gaps 3 tiles. Only the middle of a spike tile hurts, so brushing its edge as you jump off is forgiven.

## Code

| File | Contents |
|---|---|
| `js/input.js` | Keyboard and gamepad |
| `js/stages.js` | Stage and map data only: layout, enemies, shrines, exits, the boss door |
| `js/world.js` | Tile map, collisions, background scenery |
| `js/entities.js` | Save shrine, training dummy, enemies, fire bolt, particles |
| `js/player.js` | Movement, attacks, spells, health, respawning |
| `js/boss.js` | The stage 1 boss and its attacks |
| `js/main.js` | Game loop, camera, drawing |

## Roadmap

1. ~~Movement and attacks on a test stage~~
2. ~~Enemies: grunt, flyer, shield; taking damage, death screen~~
3. ~~Stage 1: three maps, save shrines, boss arena~~
4. ~~First boss: Sanctum Warden~~
5. Stage select, then stage 2 with new enemies and a boss
6. Sprites, sound and effects
