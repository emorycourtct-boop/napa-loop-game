# Napa Loop Drive

A simple GTA-style sandbox that runs in a phone browser (Android Chrome, iPhone Safari) and on desktop.
Plain files only: no build step, no install. Three.js is included in `lib/` so it also works offline and on GitHub Pages.

## Run it on a computer
```
cd /home/box/shared/gta-game/web
python3 -m http.server 8000
```
Then open http://localhost:8000/ in a browser. (Double-clicking index.html does NOT work; use the server or host the folder.)

## Controls
**On foot** (you start standing next to the red car)
- Phone: put your left thumb anywhere in the lower-left area and slide it: a little = walk, all the way = run.
  Swipe on the open screen with your other thumb to turn the camera.
- ENTER CAR (big orange button) shows up when you are next to the car.
- Keyboard: W A S D / arrow keys to walk (they run), F or E = get in the car.

**Driving**
- Phone: left / right on the left side, BRAKE (also reverse) and GAS on the right. Several fingers at once work.
- EXIT CAR (orange button, top right) gets you out beside the car.
- Keyboard: arrow keys or W A S D, Space = brake, F or E = get out.

**Always:** top-right buttons = reset everything (fixes the car, rebuilds cages/pallets/houses), sound on/off, fullscreen. R = reset.
Add `?debug` to the address to see the frame rate.

## What can happen
- Wooden pallets on the street burst into planks when you hit them (about 7 km/h or more).
- Pool cages behind the houses: hit one at about 14 km/h or more and the screen panels shatter into flying glass and
  metal bars; then you can drive through. Slower than that, they stop you.
- Houses stay solid, but a crash at about 22 km/h or more blasts a hole/crack into the wall that stays, with flying wall
  chunks, window glass and dust.
- The car gets dented where it was hit, gets darker, the health bar (top left) drops, it smokes, then black smoke,
  then catches fire and the engine dies ("WRECKED"). Reset fixes it.
- Drive into a lake and you splash and get put back on the road. You cannot walk into the lakes.

## Easy settings (js/config.js)
- `CAR_MODEL`: path to a car .glb (Tesla later). Dents/smoke/fire work on any model.
- `CHARACTER_MODEL`: path to a person .glb (with idle/walk/run animations if it has them). null = built-in person.
- `START_ON_FOOT`, `WALK_SPEED`, `RUN_SPEED`, `CAGE_BREAK_SPEED`, `HOUSE_MARK_SPEED`, `CAR_DAMAGE_PER_HIT`, pallet spots, start spot.

## Where things are
- `index.html`, `css/style.css`: page, buttons, joystick, health bar
- `js/main.js` game loop, camera, getting in/out; `js/car.js` car + driving; `js/character.js` the person + walking;
  `js/damage.js` car damage; `js/breakables.js` pool cages + house marks; `js/effects.js` flying bits, smoke, fire;
  `js/pallets.js`; `js/world.js` street + collision boxes; `js/collision.js`; `js/input.js`; `js/fx.js` sounds + shake
- `models/`: phone-sized copies of the street and pallet from `../assets/` (originals untouched)
- `data/colliders.json`: simple collision boxes for houses, cages, palms, clubhouse
- `lib/`: Three.js (MIT license, see THREE_LICENSE.txt)
- `screenshots-dev/`: test screenshots (not part of the website)

## Needs
A browser with ES modules + import maps: iPhone iOS 16.4 or newer, Android Chrome 89+.
