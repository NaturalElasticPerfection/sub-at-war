# Sub at War: HMS Venturer vs. U-864

A periscope submarine game for phones (Android and iPhone), set off the Norwegian coast in February 1945.
You command HMS Venturer and must sink U-864 before she escapes into the North Sea.

This is a **playable mock-up**: all the systems work, the art is drawn by code in a 90s cel-anime style,
and every sound is a **placeholder** that you can swap for your own.

---

## 1. Play it on your PC (2 minutes)

You already have Node.js installed, so nothing else is needed.

1. Download the project (in VS Code: *Source Control → Clone Repository*, or `git clone` the repo).
2. Open the `sub-at-war` folder and **double-click `start-game.bat`**.
   (Or in a VS Code terminal type `npm start`.)
3. Your browser opens `http://localhost:8080`. Tap **TAP TO BEGIN**.

Desktop keys: arrows move the periscope, **F** fire, **L** listen, **S** sonar, **Z** zoom, **Esc** pause.

## 2. Play it on your phone

**Quick test on the same Wi-Fi:** when `start-game.bat` runs, the black window prints a line like
`On your phone (same Wi-Fi): http://192.168.1.23:8080`. Type that address into your phone's browser.
The joystick works this way. The **gyroscope needs a secure `https://` address**, so use Netlify (below) for that.

**Proper way (free, works everywhere, gyroscope included): put it on Netlify**

1. Go to <https://app.netlify.com/drop> and sign up (free).
2. Drag the **`www`** folder from this project onto the page.
3. Netlify gives you an address like `https://something.netlify.app`. Open it on your phone.
4. To install it like an app: on iPhone press *Share → Add to Home Screen*; on Android press *⋮ → Add to Home screen / Install app*.
   It then opens full-screen and works offline.

Later you can connect Netlify to this GitHub repository (publish directory: `www`) so every change you merge goes online automatically.

## 3. Replacing the sounds

All sounds live in **`www/audio/`**. The file names say what each one is, for example:

| File | When it plays |
|---|---|
| `menu_submarine_surfacing.mp3` | opening the main menu |
| `game_start_submarine_diving.mp3` | starting or loading a game |
| `crew_chatter_background_loop.mp3` | crew noise (silenced by **Quiet**) |
| `crew_drunk_throwing_up.mp3`, `crew_drunk_cheering.mp3`, … | drunk outbursts after rum |
| `hydrophone_*_loop.mp3` | what you hear when you press **LISTEN** |
| `ambient_*_loop.mp3` | background sound design (no music anywhere) |

To replace one, save your file **with exactly the same name** into `www/audio/`, then reload.
The full list, with a comment for each, is at the top of **`www/js/audio.js`**. If you want a different file name or format,
change the name there. MP3 works on both Android and iPhone. Files ending in `_loop` repeat forever, so cut them to loop smoothly.

## 4. Changing how the game plays

Open **`www/js/config.js`**. Every number has a comment, for example:

- `MISSION_TIME_LIMIT_MIN: 30`: maximum patrol length
- `DECOY_BELIEVE_CHANCE: 0.7`: chance the enemy falls for the oxygen & oil trick
- `RUM_MORALE_GAIN`, `DRUNK_SOUND_EVERY_S`: how rum works
- `SNOW_CHANCE`, `SEA_STATES`: weather
- `MINE_SPACING_M`: how dense the minefield is
- `SHIP_VISUAL_SCALE`: how big ships look in the periscope

Other files, all commented:

| File | What's in it |
|---|---|
| `www/js/world.js` | the map: coast, islands, harbour, secret mine channel, routes |
| `www/js/game.js` | rules, orders, enemy behaviour, endings, crew lines (subtitles) |
| `www/js/render.js` | drawing of the periscope view, ships, sonar and chart. Colours in `PALETTE` |
| `www/js/ui.js` | the ORDERS and ACTIONS menus (`MENUS`), joystick, gyroscope |
| `www/js/main.js` | screens, save/load, background sound mix |
| `www/css/style.css` | look of buttons and menus |

## 5. How the mission works

- You start west of the coast, **surfaced**. U-864 is leaving the harbour **on the surface** through a secret channel in the minefield.
  Be quick and you can see her through the periscope before she dives.
- If nobody spots you, U-864 heads north-west to the open sea. If she gets away the objective is lost,
  but you can keep playing until you choose **Return from deployment** (pause menu, only when no enemy is near and you are away from the harbour).
- U-864 or the destroyers notice you if you are **surfaced**, **loud** (diesels, high speed, chatty or drunk crew, active ping),
  show your **periscope** close to them, or come **too close to the harbour** (automatic detection).
  Then two destroyers hunt you: guns if you are on the surface, depth charges if you are below.
- **Hide**: dive deep, order **Quiet**, slow down or stop the engines. If they lose you they search, then give up.
- **Release oxygen & oil**: about 70% chance they believe you sank. The destroyers go home and U-864 carries on to sea,
  or limps back to the harbour for repairs if you damaged her. Then you can sneak in along her route and finish her, but you will be detected near the harbour.
- **Endings**: sink U-864 = *Objective achieved*. Sink U-864 and both destroyers = *Great victory*. Sinking fishing boats is noted against you.
  Venturer sunk = *loss*. White flag (only when surfaced) = *captured, crew saved*.
- Weather is random each patrol: clear winter sun or snow, sea from mirror calm to storm.

## 6. Later: real app-store apps

The game is plain HTML/JavaScript in `www/`, which is the layout [Capacitor](https://capacitorjs.com/) expects.
When you want Google Play / App Store versions, Capacitor wraps the `www` folder into an Android project (works on Windows)
and an iOS project (needs a Mac or a cloud Mac build service).

## History notes

See [`docs/HISTORY.md`](docs/HISTORY.md) for the real story of 9 February 1945 and what the game changes for gameplay.
