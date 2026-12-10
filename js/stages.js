"use strict";
// Stage data only, no logic. A stage is a row of maps; walking off a map's edge at an exit leads to the next.
// All positions are in tiles (1 tile = 16 px), counted from the top left of the map.
//
// Map fields:
//   width, height                   size in tiles (at least 30 x 17, the size of the screen)
//   solid:    [x, y, width, height]  walls and floors
//   oneWay:   [x, y, width]          thin platforms you can jump up through
//   spikes:   [x, y, width]          hurt the player and send them back to the last safe spot
//   save:     [x, y]                 save shrine: touching it saves and refills health; you return here after dying
//   exits:    { left: { to, y }, right: { to, y } }
//             to = index of the map it leads to, y = the row you stand in at that edge of THIS map
//   dummies:  [x, y]                 training dummies
//   urns:     [x, y]                 breakable urns that give charge
//   enemies:  [type, x, y]           grunt, flyer or shield (see entities.js)
//   bossDoor: { x, y, h }            door that slams shut once the player is inside the arena
//   arena:    { x, w }               the boss arena's columns; the camera stays inside it while the door is shut
//   boss:     [x, y]                 where the boss hovers (tile coordinates, may be fractional); also bossName
//   bossUrns: [x, y]                 urns that appear every time the boss starts a spin attack
// The top edge is a ceiling; falling out of the bottom counts as a hazard.

const STAGES = [
  {
    id: "stage1",
    name: "Stage 1",
    colors: {
      skyTop: "#15121f",
      skyBottom: "#3b2c48",
      far: "#2a2238",
      near: "#1f1a2b",
      ground: "#3f3449",
      groundTop: "#8b7a99",
      platform: "#7d6650",
      spikes: "#cfc6dd",
      door: "#5a4a3a",
    },
    maps: [
      {
        id: "ruined-gate",
        name: "Ruined Gate",
        width: 90,
        height: 22,
        save: [3, 17],
        exits: { right: { to: 1, y: 17 } },
        solid: [
          [0, 18, 20, 4],
          [14, 16, 3, 2],   // small step
          [20, 20, 2, 2],   // floor of the spike pit
          [22, 18, 16, 4],
          // 38-40: bottomless gap (3 wide)
          [41, 18, 49, 4],
          [56, 10, 8, 2],   // high ledge
          [76, 16, 4, 2],   // block
        ],
        oneWay: [
          [44, 15, 4],
          [50, 12, 4],
        ],
        spikes: [
          [20, 19, 2],      // spike pit
          [60, 17, 2],      // spikes under the ledge
        ],
        dummies: [[8, 17]],
        urns: [[12, 17], [35, 17], [59, 9], [78, 15]],
        enemies: [
          ["grunt", 30, 17],
          ["flyer", 52, 9],
          ["grunt", 67, 17],
          ["flyer", 72, 13],
          ["grunt", 84, 17],
        ],
      },
      {
        id: "collapsed-hall",
        name: "Collapsed Hall",
        width: 80,
        height: 26,
        save: [3, 21],
        exits: { left: { to: 0, y: 21 }, right: { to: 2, y: 21 } },
        solid: [
          [0, 22, 18, 4],
          [18, 24, 2, 2],   // floor of the spike pit
          [20, 22, 14, 4],
          [34, 16, 20, 10], // raised hall
          // 54-56: bottomless gap (3 wide)
          [57, 16, 8, 10],
          [65, 22, 15, 4],
        ],
        oneWay: [
          [29, 19, 5],      // step up to the raised hall
          [66, 19, 3],      // step back up when coming from the right
        ],
        spikes: [
          [18, 23, 2],      // spike pit
          [46, 15, 2],      // spikes on the raised hall
        ],
        urns: [[9, 21], [24, 21], [40, 15], [62, 15]],
        enemies: [
          ["shield", 14, 21],
          ["grunt", 27, 21],
          ["flyer", 42, 12],
          ["shield", 60, 15],
          ["flyer", 70, 18],
          ["grunt", 75, 21],
        ],
      },
      {
        id: "sanctum",
        name: "Sanctum",
        width: 65,
        height: 20,
        save: [4, 17],
        exits: { left: { to: 1, y: 17 } },
        solid: [
          [0, 18, 65, 2],   // floor
          [15, 0, 21, 15],  // tunnel ceiling and the wall above the door
        ],
        urns: [[8, 17], [11, 17]], // a last top-up before the boss
        bossDoor: { x: 35, y: 15, h: 3 },
        boss: [51.5, 11],                          // the middle of the platform ring (see boss.js)
        bossName: "Sanctum Warden",
        bossUrns: [[38, 17], [63, 17], [51, 6]],  // urns that appear with every spin attack
        arena: { x: 35, w: 30 }, // includes the door column, so the shut door stays in view
        // Platforms in a ring around the middle of the arena (each step at most 3 tiles up).
        oneWay: [
          [50, 15, 3],      // bottom
          [55, 14, 3],
          [59, 11, 3],      // right
          [55, 8, 3],
          [50, 7, 3],       // top
          [44, 8, 3],
          [41, 11, 3],      // left
          [44, 14, 3],
        ],
      },
    ],
  },
];
