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
  SWIM_SPEED: 6.0,                // m/s while swimming: as fast as he runs (Lenny, Dec 15)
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

  // ---- Explosions ----
  EXPLODE_DELAY: 5,               // Dec 19: 5 s to get away from a burning car (was 4)               // seconds a wrecked (burning) car burns before it blows up
  BLAST_RADIUS: 6,                // meters: the player dies inside this; things nearby get hurt/broken
  PLAYER_HEALTH: 100,

  // ---- Parked cars to steal (put in house driveways near the start). type: sedan / suv / pickup.
  // add model: 'models/xyz.glb' to use a 3D model instead of the built-in shape
  PLAYER_CAR: { type: 'sedan', color: 0xd8262b },
  // parked cars to steal. They fill the driveways of the houses nearest the start first, then street curbs, then the lake shore.
  PARKED_CARS: [
    { type: 'suv', color: 0x2c3e50 }, { type: 'pickup', color: 0xf0f0f0 }, { type: 'sedan', color: 0x2980b9 }, { type: 'sports', color: 0xf39c12 },
    { type: 'suv', color: 0xc0392b }, { type: 'van', color: 0xe8e8e8 }, { type: 'sedan', color: 0xf1c40f }, { type: 'pickup', color: 0x1e5631 },
    { type: 'sports', color: 0xd8262b }, { type: 'suv', color: 0xbdc3c7 }, { type: 'sedan', color: 0x111111 }, { type: 'van', color: 0x3d6cb3 },
    { type: 'pickup', color: 0x8e5a2b }, { type: 'sedan', color: 0x7fbf7f }, { type: 'suv', color: 0x6c3483 }, { type: 'sports', color: 0xf5f5f5 },
    { type: 'sedan', color: 0xe67e22 }, { type: 'pickup', color: 0x34495e }, { type: 'van', color: 0xc9b458 }, { type: 'suv', color: 0x16a085 },
    { type: 'sports', color: 0x2c3e90 }, { type: 'sedan', color: 0xd0d0d0 }, { type: 'pickup', color: 0xa93226 }, { type: 'suv', color: 0x273746 },
  ],
  TRAFFIC_CARS: [   // slow cars that drive around the loop; stand in front of one or hit it and it stops, then you can steal it
    { type: 'sedan', color: 0x95a5a6 }, { type: 'suv', color: 0x7d6608 }, { type: 'van', color: 0xeeeeee }, { type: 'pickup', color: 0x5d6d7e },
  ],
  TRAFFIC_SPEED: 7,
  DRIVEWAY_CARS: 14,             // the rest of the parked cars go along the curbs and by the lake

  // ---- Things to hold and hit with. Add a new one with ONE line:
  // id: { name, shape (built-in: rake shovel blower trimmer hose mower bat golf lid) or model: 'models/x.glb',
  //       damage, reach (m), swing (seconds per swing), knock (push) }
  WEAPONS: {
    fists:   { name: 'Fists', shape: 'fists', damage: 8, reach: 1.1, swing: 0.32, knock: 2 },
    rake:    { name: 'Rake', shape: 'rake', damage: 22, reach: 2.0, swing: 0.6, knock: 3 },
    shovel:  { name: 'Shovel', shape: 'shovel', damage: 30, reach: 1.8, swing: 0.6, knock: 4 },
    blower:  { name: 'Leaf blower', shape: 'blower', damage: 14, reach: 1.6, swing: 0.45, knock: 9 },
    trimmer: { name: 'Hedge trimmer', shape: 'trimmer', damage: 26, reach: 1.6, swing: 0.4, knock: 2 },
    hose:    { name: 'Hose reel', shape: 'hose', damage: 28, reach: 1.4, swing: 0.75, knock: 6 },
    mower:   { name: 'Lawnmower', shape: 'mower', damage: 45, reach: 1.7, swing: 1.0, knock: 8 },
    bat:     { name: 'Baseball bat', shape: 'bat', damage: 34, reach: 1.6, swing: 0.45, knock: 5 },
    golf:    { name: 'Golf club', shape: 'golf', damage: 26, reach: 1.9, swing: 0.4, knock: 4 },
    lid:     { name: 'Trash can lid', shape: 'lid', damage: 12, reach: 1.3, swing: 0.35, knock: 7 },
    crowbar: { name: 'Crowbar', shape: 'crowbar', damage: 30, reach: 1.5, swing: 0.4, knock: 4 },
    wrench:  { name: 'Wrench', shape: 'wrench', damage: 26, reach: 1.4, swing: 0.38, knock: 4 },
    pan:     { name: 'Frying pan', shape: 'pan', damage: 24, reach: 1.4, swing: 0.4, knock: 7 },
    noodle:  { name: 'Pool noodle', shape: 'noodle', damage: 6, reach: 1.9, swing: 0.35, knock: 9 },
    torch:   { name: 'Tiki torch', shape: 'torch', damage: 28, reach: 2.0, swing: 0.55, knock: 4 },
    pitchfork: { name: 'Pitchfork', shape: 'pitchfork', damage: 36, reach: 2.3, swing: 0.55, knock: 5 },
    sledge:  { name: 'Sledgehammer', shape: 'sledge', damage: 50, reach: 1.9, swing: 0.8, knock: 11 },
    broom:   { name: 'Broom', shape: 'broom', damage: 12, reach: 2.0, swing: 0.45, knock: 5 },
    machete: { name: 'Machete', shape: 'machete', damage: 42, reach: 1.7, swing: 0.4, knock: 4 },
    axe:     { name: 'Axe', shape: 'axe', damage: 46, reach: 1.7, swing: 0.6, knock: 6 },
    cricket: { name: 'Cricket bat', shape: 'cricket', damage: 36, reach: 1.7, swing: 0.45, knock: 6 },
    hockey:  { name: 'Hockey stick', shape: 'hockey', damage: 32, reach: 2.0, swing: 0.45, knock: 6 },
    gnome:   { name: 'Garden gnome', shape: 'gnome', damage: 30, reach: 1.3, swing: 0.5, knock: 8 },
    bottle:  { name: 'Beer bottle', shape: 'bottle', damage: 22, reach: 1.3, swing: 0.35, knock: 3, uses: 4 },
    chainsaw: { name: 'Chainsaw', shape: 'chainsaw', damage: 75, reach: 1.8, swing: 0.3, knock: 3 },
    frond:   { name: 'Palm frond', shape: 'frond', damage: 18, reach: 2.0, swing: 0.5, knock: 6 },
    lamppiece: { name: 'Lamp post piece', shape: 'lamppiece', damage: 32, reach: 1.9, swing: 0.6, knock: 7 },
    // body parts you can take from the fallen (arc: lower = wider swing; default 0.25)
    arm:     { name: 'Severed arm', shape: 'arm', damage: 40, reach: 1.9, swing: 0.45, knock: 6 },
    leg:     { name: 'Severed leg', shape: 'leg', damage: 44, reach: 2.1, swing: 0.5, knock: 7 },
    antler:  { name: 'Antler spear', shape: 'antler', damage: 58, reach: 3.0, swing: 0.45, knock: 9, arc: 0.6 },
    bone:    { name: 'Big bone club', shape: 'bone', damage: 62, reach: 2.3, swing: 0.6, knock: 12, arc: -0.25 },
    horn:    { name: 'Monster horn', shape: 'horn', damage: 72, reach: 2.8, swing: 0.55, knock: 13, arc: 0.1 },
  },
  // what lies around in the front yards (each id from WEAPONS, placed near the start)
  // items lying around. Weapon ids come from WEAPONS; 'soda' and 'medkit' are health pickups (heal = hearts restored).
  PICKUPS: [
    'rake', 'crowbar', 'bat', 'soda', 'shovel', 'wrench', 'pan', 'golf', 'noodle', 'medkit', 'blower', 'torch', 'pitchfork', 'sledge', 'broom',
    'machete', 'axe', 'cricket', 'hockey', 'gnome', 'bottle', 'chainsaw', 'trimmer', 'hose', 'lid', 'mower', 'crowbar', 'pan', 'soda', 'wrench',
    'axe', 'sledge', 'pitchfork', 'machete', 'cricket', 'hockey', 'torch', 'gnome', 'bottle', 'broom', 'noodle', 'medkit', 'chainsaw', 'rake',
    'bat', 'shovel', 'golf', 'crowbar', 'soda', 'pan', 'axe', 'wrench', 'sledge', 'medkit', 'machete', 'hockey', 'cricket', 'pitchfork',
  ],
  HEALTH_PICKUPS: { soda: { name: 'Soda', heal: 30 }, medkit: { name: 'First-aid kit', heal: 60 } },
  PICKUP_RESPAWN_SECONDS: 75,     // a taken item comes back after this long
  // breakable yard props: one mailbox per house near the start, plus some flamingos and trash cans
  PROPS: { mailbox: 16, flamingo: 10, trashcan: 10 },

  // ---- People, animals, monsters (kept low for phones) ----
  // ai: neighbor = walks around, runs away or fights back when hit; hunter = chases you when close
  NPC_TYPES: {
    neighbor: { drop: { weapons: ['arm', 'leg'] }, build: 'person', ai: 'neighbor', health: 50, radius: 0.35, walk: 1.3, run: 5.2, reach: 1.2, damage: 7, attackEvery: 1.0, fightBack: 0.35, roam: 14, chase: 0, leash: 99 },
    dog:      { drop: { armor: 0x8b5a2b }, build: 'dog', ai: 'hunter', health: 35, radius: 0.35, walk: 1.6, run: 6.8, reach: 1.1, damage: 6, attackEvery: 0.8, roam: 8, chase: 16, leash: 40 },
    raccoon:  { drop: { armor: 0x7c7c80 }, build: 'raccoon', ai: 'neighbor', health: 14, radius: 0.28, walk: 1.0, run: 5.5, reach: 0.8, damage: 0, attackEvery: 9, fightBack: 0, roam: 6, chase: 0, leash: 99 },
    squirrel: { drop: { armor: 0xa8662c }, build: 'squirrel', ai: 'neighbor', health: 8, radius: 0.22, walk: 1.2, run: 6.5, reach: 0.6, damage: 0, attackEvery: 9, fightBack: 0, roam: 5, chase: 0, leash: 99 },
    deer:     { drop: { weapons: ['antler'] }, build: 'deer', ai: 'neighbor', health: 70, radius: 0.5, walk: 1.2, run: 8, reach: 1.0, damage: 0, attackEvery: 9, fightBack: 0, roam: 14, chase: 0, leash: 99 },
    bear:     { drop: { weapons: ['bone'] }, build: 'bear', ai: 'neighbor', health: 160, radius: 0.6, walk: 1.1, run: 4.6, reach: 1.7, damage: 16, attackEvery: 1.3, push: 6, fightBack: 1, roam: 10, chase: 0, leash: 99 },
    monster:  { drop: { weapons: ['horn'] }, build: 'monster', ai: 'hunter', health: 220, radius: 0.6, walk: 1.0, run: 2.6, reach: 2.0, damage: 24, attackEvery: 1.6, push: 9, roam: 10, chase: 22, leash: 45 },
  },
  NPCS: [ { type: 'neighbor', count: 6 }, { type: 'dog', count: 2 }, { type: 'monster', count: 1 }, { type: 'raccoon', count: 2 }, { type: 'squirrel', count: 1 }, { type: 'deer', count: 1 }, { type: 'bear', count: 1 } ],
  // ---- Birds (fly overhead, swoop to peck) ----
  BIRDS: [ { kind: 'crow' }, { kind: 'gull' }, { kind: 'hawk' } ],
  BIRD_RESPAWN_SECONDS: 15,

  NPC_RESPAWN_SECONDS: 2,        // after the body is gone
  BODY_STAY_SECONDS: 60,          // a fallen body stays this long (you can take a part from it)
  ARMOR_PER_PIECE: 0.25, ARMOR_MAX: 3,   // each pelt cuts the damage you take by this much (stacks)

  // ---- Scuba / diving ----
  SCUBA_AIR: 360,                 // seconds of air with the gear (several minutes)
  BREATH_AIR: 9,                  // seconds you can hold your breath without gear
  BREATH_MAX_DEPTH: 1.2,          // meters you can dip without gear
  DIVE_SPEED: 1.6,                // m/s up or down
  MONSTER_SPOTS: [ { x: ROAD(-75, -30), z: -75 }, { x: ROAD(150, 25), z: 150 } ],

  PALLET_SCALE: 1.5,        // 1 = real size; a bit bigger so they are easy to see from the chase camera
  PALLET_BREAK_SPEED: 2.0, // car speed (m/s) needed to smash a pallet
  MAX_PIXEL_RATIO: 1.5,
};
