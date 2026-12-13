# Napa Loop – GTA-style phone game (round 4)

Open `index.html` through any static web server (example: `python3 -m http.server 8137` in this folder, then visit http://localhost:8137 or http://<box-ip>:8137 on your phone). Needs iOS 16.4+ or a recent Android Chrome. Nothing is published.

## Controls
**On foot:** MOVE joystick (left thumb). Big red ATTACK (right thumb). PICK UP / DROP (blue). ENTER CAR (orange, when near any car). Drag on the screen to look around.
**Driving:** ◀ ▶ steer, GAS, BRAKE (hold to reverse). EXIT CAR.
**Keyboard:** WASD/arrows move or drive, Space or J attack (Space brakes in a car), G pick up/drop, F or E enter/exit, R reset.

## What's in it
- Your red car and 8 parked cars in driveways (sedan, SUV, pickup). Any car can be stolen, driven, dented, set on fire, and blown up. Cars stay where you leave them.
- When a car's health hits 0 it burns for 4 seconds, then explodes (fireball, flash, flying parts, a burnt wreck, shaking, and a boom). Anyone within 6 m dies, including you, inside or outside the car → WASTED → you come back on foot at the start with a fresh car (the whole street resets).
- Player health (heart bar). It slowly refills after 5 seconds without being hurt.
- Melee: fists, plus rake, shovel, leaf blower, hedge trimmer, hose reel, push mower, baseball bat, golf club, trash can lid lying around the yards.
- People and creatures: 6 neighbors (wander, run away, sometimes fight back), 2 dogs (chase and bite), 1 monster. They can be beaten or run over, fall down, and come back after 15 seconds.
- Breakable stuff: mailboxes, lawn flamingos, trash cans, wooden pallets, pool cage glass, and marks on house walls.

- **Swimming:** walk into any lake or backyard pool to swim (front crawl, slower than walking, splash sound, ripples, lower camera). Walk back out onto land to walk again. You can't fight while swimming, and nobody chases or hurts you in the water (dogs, neighbors and the monster leave you alone, and blasts can't hurt a swimmer). You keep the item you were holding; it is just hidden until you're out.
- **Backyard pools:** every pool cage now has a raised pool (blue water) in the middle. To get in, use the cage door: a gap with white posts in the back wall (the wall farthest from the house). The other walls are solid for walking. Smash a cage with a car or weapon and you can walk in anywhere.
- A car that drives into water sinks and you pop out (swimming if you are in deep water). A sunk car can't be driven again until you reset.

## Changing things (js/config.js)
- `WEAPONS`: one line per item: name, shape, damage, reach, swing time, knockback. Add a line plus a `PICKUPS` entry to place it.
- `PARKED_CARS`: type (sedan/suv/pickup) and color. `CAR_MODEL`: set to a GLB path to use a real model (for example, a Tesla) later.
- `NPC_TYPES` / `NPCS`: health, speed, damage, and how many of each.
- `SWIM_SPEED`: how fast you swim.
- `EXPLODE_DELAY`, `BLAST_RADIUS`, `PLAYER_HEALTH`, `PROPS` counts.

## Files
index.html, css/style.css, lib/ (Three.js, vendored), models/ (street + pallet GLB), data/colliders.json,
js/: main (game loop and layout), config, world, water (pools and ripples), car, damage, vehicles (explosions), character, npcs, combat (weapons, pickups, props), shapes (code-built cars, people, animals, props), breakables, pallets, effects, fx (sound and shake), input, collision.
screenshots-dev/ is for testing only and is not part of the site package.

## Hosting (later, only with the owner's OK)
The folder is plain static files: it works on GitHub Pages or Vercel as is.
