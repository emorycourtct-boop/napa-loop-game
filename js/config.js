// All the easy-to-change game settings live here.

// Napa Loop's long straight street runs along this line: ROAD(z, sideways) gives the x position.
const ROAD = (z, side = 0) => 36.99 + 0.2704 * z + side;

export const CONFIG = {
  // ---- Models (paths are relative to index.html) ----
  WORLD_MODEL: 'models/napa_loop.glb',
  PALLET_MODEL: 'models/pallet.glb',
  COLLIDERS: 'data/colliders.json',

  // CAR MODEL: leave as null to use the built-in simple red car.
  // When the Tesla is ready, put an optimized copy in web/models/ and set the path here,
  // for example: 'models/tesla.glb'
  CAR_MODEL: null,
  CAR_MODEL_LENGTH: 4.7,        // meters; the model is scaled to this length
  CAR_MODEL_FORWARD_YAW: 0,     // if the model drives sideways/backwards, try Math.PI or Math.PI / 2

  // CHARACTER MODEL: leave as null to use the built-in simple person.
  // A rigged .glb with animations named like "idle", "walk", "run" can go here later, e.g. 'models/lenny.glb'
  CHARACTER_MODEL: null,
  CHARACTER_HEIGHT: 1.8,          // meters; the model is scaled to this height
  CHARACTER_FORWARD_YAW: 0,       // turn the model if it walks backwards/sideways (try Math.PI)
  START_ON_FOOT: true,            // false = start sitting in the car

  // ---- Walking ----
  WALK_SPEED: 2.3,                // m/s with the joystick pushed a little
  RUN_SPEED: 6.0,                 // m/s with the joystick pushed all the way
  ENTER_CAR_DISTANCE: 3.6,        // how close you must be to get in

  // ---- Damage ----
  CAGE_BREAK_SPEED: 4,            // m/s (about 14 km/h) needed to smash through a pool cage
  HOUSE_MARK_SPEED: 6,            // m/s (about 22 km/h) crash needed to break a house wall/window
  CAR_DAMAGE_PER_HIT: 1.7,        // bigger = the car breaks down sooner

  // ---- Where the car starts (on Napa Loop) ----
  SPAWN: { x: ROAD(105, 0), z: 105, heading: -2.8776 },   // start of the long straight on Napa Loop, facing down the street

  // ---- Wooden pallets on the street: x, z, rotation (radians) ----
  PALLETS: [
    { x: ROAD(82, 0.5), z: 82, yaw: 0.3 },
    { x: ROAD(64, -2.2), z: 64, yaw: 1.2 },
    { x: ROAD(48, 1.8), z: 48, yaw: 0.1 },
    { x: ROAD(30, -0.5), z: 30, yaw: 2.0 },
    { x: ROAD(12, 2.0), z: 12, yaw: 0.7 },
    { x: ROAD(-8, -1.5), z: -8, yaw: 1.6 },
  ],

  // ---- Driving feel ----
  CAR: {
    halfWidth: 0.95,
    halfLength: 2.3,
    wheelBase: 2.8,
    maxSpeed: 27,        // meters/second (about 97 km/h)
    maxReverse: 8,
    engineAccel: 13,
    brakeDecel: 26,
    rollingDrag: 1.6,
    sideGrip: 6.5,       // higher = grippier, lower = more drifty
  },

  PALLET_SCALE: 1.5,        // 1 = real size; a bit bigger so they are easy to see from the chase camera
  PALLET_BREAK_SPEED: 2.0, // car speed (m/s) needed to smash a pallet
  MAX_PIXEL_RATIO: 1.5,
};
