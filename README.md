# Napa Loop – GTA-style phone game (round 7-8)

Open `index.html` through any static web server (example: `python3 -m http.server 8137` in this folder, then visit http://localhost:8137 or http://<box-ip>:8137 on your phone). Needs iOS 16.4+ or a recent Android Chrome. Nothing is published.

## Level 1 Part A (default start)
- `index.html` now opens Level 1 Part A. The old free-roam sandbox is still at `index.html?mode=sandbox` (links on the loading screen).
- Part A: Shelly drives the Tesla down a straight road toward Verdana Village, dodges wooden pallets, hits one she can't avoid, the car starts leaking and sputtering, and it dies just past the Verdana Village entry monument (the real entry has no gate; the model is a monument sign plus a divided boulevard). She gets out on foot.
- Controls: same touch pads as the sandbox (left/right, GAS, BRAKE; joystick on foot).
- Models (Forge web-slim copies, in `models/l1/`): verdana_village_napa_loop_web.glb, tesla_model_y_2024_web.glb, shelly_web.glb, estero_road_segment_web.glb, vv_palm_web.glb, wooden_pallet_web.glb. Loaded with meshopt (house standard) and WebP; Draco also works as a fallback (decoder in lib/addons/libs/draco/, only downloaded if a Draco file is loaded). js/gltf.js hides _LOD1/_LOD2 copies and collider meshes.
- Dialogue: subtitles only for now, in js/lines.js, keyed by the voice file names from story/voice-lines.md. When a recording exists, put it at the listed path and set audio: true.
- Cutscene hooks (no player yet): game.cutscenePlayer = async (id, ctx) => true/false is called at level1_opening and level1_pallet_hit; game.setFreeCam(pos, target, fov) / game.releaseFreeCam(); hiding the scripted pallet; game.handoffs.handoff_to_driving_gameplay() for the cutscene's onEnd.

## Controls
**On foot:** MOVE joystick (left thumb). Big red ATTACK (right thumb). The blue button changes: PICK UP (an item, scuba gear), TAKE PART (a fallen body), DROP (the held item), GEAR OFF (take off scuba gear). ENTER CAR (orange, when near any car). Drag on the screen to look around.
**Swimming:** the ATTACK button turns into UP ▲ and DIVE ▼. Keys: C = dive, X or Space = up.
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

## Scuba diving (round 5)
- Scuba gear (yellow tanks, mask, blue fins) lies around with a faint blue light beam: 1 near the start, 2 on the lake shore, 2 inside backyard pool cages (next to the pool). Walk into it or press PICK UP. It is worn, so it works together with the item in your hand. A scuba icon shows next to the heart bar.
- In water with gear: DIVE ▼ and UP ▲ buttons appear. You can go as deep as the bottom (pools ~2 m, lakes ~3 m), the screen turns blue-green with bubbles, and an AIR bar shows (about 6 minutes; it refills at the surface). Letting go of the buttons keeps your depth.
- Without gear: only a short dip (about 1.2 m, 9 seconds of breath), then you float back up.
- Out of air: you float gently up. There is no damage and nothing hunts you in the water.
- Take it off: press GEAR OFF (shown when your hands are empty). If you hold an item, DROP drops the item first.
- The lake floor has rocks, weeds and two sunken treasure chests; each pool floor has a toy ring and a coin stack.

## Body parts (round 6)
- Anyone you defeat leaves a body for 60 seconds (with a dark red puddle). Stand next to it and press TAKE PART. Each body gives one part.
- Small animals (dogs, raccoons, squirrels) give a PELT: worn armor, each piece cuts the damage you take by about 25%, up to 3 pieces (shown as ◆ next to the heart bar and visible on the character).
- People give a severed arm or leg club (above the bat and golf club). Big animals (deer, bear, the monster) give the top weapons: antler spear, big bone club, monster horn (the bone club has a very wide swing, the spears reach far).
- The red stump marks a body that was already taken. Armor is a worn slot like the scuba gear. Parts use the normal PICK UP / DROP / ATTACK logic.
- New animals: 2 raccoons, 1 squirrel (in yards), 1 deer and 1 bear (near lake edges). Config: `drop` on each entry in `NPC_TYPES`, the part weapons in `WEAPONS`, `BODY_STAY_SECONDS`, `ARMOR_PER_PIECE`, `SCUBA_AIR`, `BREATH_AIR`.

## Mini map (round 7)
- Round mini map in the top-right corner, under the three small buttons (in a car it sits lower, under EXIT CAR). It follows the player and turns with the camera, like GTA. The white arrow is you.
- Shows roads (dark), houses (cream), lakes and pools (blue), cars (yellow dots), scuba gear (cyan diamonds), people (white), hostile dogs, bears and the monster (red), small animals (tan), birds (small light-blue triangles) and bodies you can still take a part from (red X).
- Tap the map to open a bigger zoomed-out view; tap again to go back. It is drawn with a normal 2D canvas (no second 3D view), about 20 times a second.

## Birds (round 8)
- 6 birds fly and circle over the neighborhood: 3 crows, 2 gulls and 1 tougher hawk. Now and then one swoops down to peck you (small damage, the hawk more) and flies back up.
- Hit a bird while it swoops low: attacks reach up to about 3 m high. A killed bird falls and leaves a body for 60 seconds. TAKE PART gives feather armor, which uses the same armor slots as pelts (max 3).
- Birds never bother you while swimming, diving or in a car. They come back like the other animals. Settings: `BIRDS` and `BIRD_RESPAWN_SECONDS` in js/config.js.

## More cars, weaker birds, lots of pickups (round 9)
- 24 parked cars to steal (was 8): 14 in house driveways (every house style: tivoli, princeton, summerville, capri, richmond), 8 parked along the street curbs, 2 by the lake. Types: sedan, SUV, pickup, sports car, van, in many colors. None spawn inside a house or in water.
- 4 slow traffic cars drive up and down the street. Stand in front of one and it stops; then walk up and press ENTER CAR to steal it. Hitting one also makes it stop. If nobody takes it, it drives on after about 25 seconds.
- Birds: peck damage cut to one third (crow/gull 4 -> 1.3, hawk 9 -> 3), and they swoop about half as often.
- 58 pickups spread through yards, driveways, the street and the lake shore. An axe is right next to the start. Taken items come back after 75 seconds if you are not nearby.
- New weapons: crowbar, wrench, frying pan, pool noodle (joke, weak), tiki torch, pitchfork, sledgehammer, broom, machete, axe, cricket bat, hockey stick, garden gnome, beer bottle (breaks after 4 hits that land), chainsaw (strongest).
- Health: soda (+30) and first-aid kit (+60).
- Every item on the ground has a faint glowing circle under it. The big mini map shows weapons as yellow squares and health as green squares; the small map does not.

## Changing things (js/config.js)
- `WEAPONS`: one line per item: name, shape, damage, reach, swing time, knockback. Add a line plus a `PICKUPS` entry to place it.
- `PARKED_CARS`: type (sedan/suv/pickup) and color. `CAR_MODEL`: set to a GLB path to use a real model (for example, a Tesla) later.
- `NPC_TYPES` / `NPCS`: health, speed, damage, and how many of each.
- `SWIM_SPEED`: how fast you swim.
- `EXPLODE_DELAY`, `BLAST_RADIUS`, `PLAYER_HEALTH`, `PROPS` counts.

## Files
index.html, css/style.css, lib/ (Three.js, vendored), models/ (street + pallet GLB), data/colliders.json,
js/: main (game loop and layout), config, world, water (pools, lake bottom, ripples), scuba (gear pickups), minimap, birds, car, damage, vehicles (explosions), character, npcs, combat (weapons, pickups, props), shapes (code-built cars, people, animals, props), breakables, pallets, effects, fx (sound and shake), input, collision.
screenshots-dev/ is for testing only and is not part of the site package.

## Hosting (later, only with the owner's OK)
The folder is plain static files: it works on GitHub Pages or Vercel as is.
