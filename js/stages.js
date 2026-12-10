"use strict";
// Stage data only, no logic. All positions are in tiles (1 tile = 16 px), counted from the top left.
//   solid:   [x, y, width, height]  walls and floors
//   oneWay:  [x, y, width]          thin platforms you can jump up through
//   spikes:  [x, y, width]          hurt the player and send them back to the last safe spot
//   dummies: [x, y]                 training dummies (the tile they stand in)
//   enemies: [type, x, y]           type is grunt, flyer or shield (see entities.js)
//   start:   [x, y]                 the tile the player starts in
// The level edges left, right and top are walls; falling out of the bottom counts as a hazard.

const STAGES = [
  {
    id: "training",
    name: "Training Grounds",
    width: 100,
    height: 22,
    start: [3, 17],
    colors: {
      skyTop: "#15121f",
      skyBottom: "#3b2c48",
      far: "#2a2238",
      near: "#1f1a2b",
      ground: "#3f3449",
      groundTop: "#8b7a99",
      platform: "#7d6650",
      spikes: "#cfc6dd",
    },
    solid: [
      [0, 18, 28, 4],   // starting floor
      [16, 16, 4, 2],   // small step
      [28, 20, 4, 2],   // floor of the spike pit
      [32, 18, 14, 4],
      // 46-49: bottomless gap
      [50, 18, 50, 4],
      [64, 9, 12, 2],   // high ledge
    ],
    oneWay: [
      [52, 15, 5],
      [58, 12, 5],
    ],
    spikes: [
      [28, 19, 4],      // spike pit
      [66, 17, 3],      // spikes under the ledge (try bouncing on them with a down attack)
    ],
    dummies: [
      [10, 17],
      [70, 8],
    ],
    enemies: [
      ["grunt", 23, 17],
      ["grunt", 38, 17],
      ["flyer", 43, 14],
      ["grunt", 59, 17],
      ["flyer", 79, 13],
      ["shield", 90, 17],
    ],
  },
];
