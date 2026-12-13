# Napa Loop Drive (first playable)

A simple GTA-style driving sandbox that runs in a phone browser (Android Chrome, iPhone Safari) and on desktop.
Plain files only: no build step, no install. Three.js is included in `lib/` so it also works offline and on GitHub Pages.

## Run it on a computer
```
cd /home/box/shared/gta-game/web
python3 -m http.server 8000
```
Then open http://localhost:8000/ in a browser.
(Opening index.html by double-click does NOT work; browsers block the model files that way. Use the small server above, or host the folder.)

## Controls
- Phone: big thumb buttons. Left / right on the left side, BRAKE (also reverse) and GAS on the right. Several fingers at once work.
- Keyboard: arrow keys or W A S D. R = reset. Space = brake.
- Top-right buttons: reset car and pallets, sound on/off, fullscreen.
- Add `?debug` to the address to see the frame rate.

## What is in the game
- Napa Loop village street (41 houses, palms, lakes, clubhouse).
- Drive the red test car. Houses, pool cages, palms and the clubhouse are solid; crashes shake the camera.
- Wooden pallets lie on the street. Hit one fast enough (about 7 km/h or more) and it bursts into flying planks.
- Drive into a lake and you splash and get put back on the road.

## Where things are
- `index.html`, `css/style.css`: page and on-screen buttons
- `js/config.js`: easy settings: car model path, start spot, pallet spots, driving feel
- `js/main.js` (game loop, camera), `js/car.js` (car and driving physics), `js/world.js` (street + collision boxes),
  `js/pallets.js` (pallets and planks), `js/collision.js`, `js/input.js`, `js/fx.js` (sounds, shake)
- `models/napa_loop.glb`, `models/pallet.glb`: phone-sized copies of the models from `../assets/` (the originals are untouched)
- `data/colliders.json`: simple collision boxes for houses etc. (made from the model bounding boxes)
- `lib/`: Three.js (MIT license, see THREE_LICENSE.txt)
- `screenshots-dev/`: test screenshots

## Adding the Tesla later
1. Make a small copy of the Tesla .glb into `models/tesla.glb` (same way the street was shrunk).
2. In `js/config.js` set `CAR_MODEL: 'models/tesla.glb'`. If it faces the wrong way, change `CAR_MODEL_FORWARD_YAW` (try 3.1416 or 1.5708).

## Needs
A browser with ES modules + import maps: iPhone iOS 16.4 or newer, Android Chrome 89+.
