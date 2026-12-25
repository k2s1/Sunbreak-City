# Sunbreak City

**[Play Sunbreak City in your browser](https://sunbreakcity.pages.dev/)** on a computer with a keyboard and mouse.

Built by [K2S (@k2sbhai)](https://x.com/k2sbhai).

To play offline, open **Sunbreak City.html** in a current desktop browser with WebGL 2 and `DecompressionStream` support. It contains the game, models, textures, sound generator, and fonts. No web server or network connection is needed.

The title screen shows a **Quick guide**. Open **Full guide** for driving, walking, swimming, weapon and camera controls. **Game settings** lets you choose graphics, camera, time, weather and sound before you play. The world and audio wait for **Play game** or **Enter** on the title screen. Press **P** in game to revisit settings and the guide. The credit under the logo and in these menus opens @k2sbhai on X in a new tab. It is the only link that leaves the game.

You start in a Corsa GT on Ocean Drive beside Palma Beach. A marker on the promenade a short walk away starts **the job**: Harbor Trust, the bank on Sunrise Boulevard, can be robbed with sticky bombs. Everything else is free roaming. The cast consists of fictional adults built in Blender. The outfits and hairstyles draw on the beach references, but no photos are stored in the game.

## Graphics and camera

**Auto** starts from the device's reported CPU threads, available memory information and WebGL texture limit. It steps down a level if the frame rate stays low during play. Select Auto again to restart from the device recommendation. **Low**, **Medium** and **High** stay at the level you choose.

| Level | Rendering | Dynamic shadows |
| --- | --- | --- |
| Low | Up to 0.82 megapixels, shorter detail range, 4 nearby full models | Off |
| Medium | Up to 1.54 megapixels, medium detail range, 8 nearby full models | 1024 × 1024 |
| High | Up to 2.51 megapixels, longer detail range, 12 nearby full models | 2048 × 2048 |

The settings also change foliage, rain density and how far away cars and people are drawn. They do not change the size of the island or the simulation.

The picture is built from several passes. Skylight shading fills corners, under cars and inside doorways. Cars and glass reflect the street around them, and wet streets in the rain mirror the lamps and signs. Sun shafts stream past roofs and palms, bright lights have a soft glow, and the sky, sea, sand, buildings, lamps and vehicles use baked detail shaders so they hold up close. Low, Medium and High scale these passes along with resolution, shadows and viewing distance.

Choose **First person (FPP)** in settings, press **G** or click the eye icon while playing. Look out from the driver's seat, over the handlebars, or from eye level when walking and swimming. Drag to look around. On foot, the direction you look determines where W takes you. In a vehicle the view recenters after you let go. For continuous mouse look, press **L** in first person; **L** or **Escape** releases the pointer. If your browser blocks mouse lock, use drag instead.

The browser remembers your graphics mode, first-person preference and sound setting where local storage is available. The world starts fresh each time you open the game.

## Meet the locals

**Press E at the starting car** or click the mint **Talk** button. There are nine locals on the starting promenade. You can also click a nearby person or use the arrows in the conversation to switch. On foot, walk up to a person. In a vehicle, slow to a stop. People who are swimming, dodging traffic or recovering from a tumble are unavailable.

- Type a message and press **Enter**, or choose a suggested reply. Chat is offline and uses authored responses to common phrases, not a live AI service. Try “What do you do?”, “How’s the weather?” or “Favorite spot?”. Locals can mark their recommendations on your map.
- Pick **Dance** or **Walk together**. Walking parks your vehicle and puts you beside your companion. Talk again and choose **Part ways** to end the walk. Changing rides, traveling or getting far apart also ends it.
- After a conversation, try **Flirt**. If the interest is mutual, **Ask to kiss** opens a separate **Yes, kiss** or **Not now** choice. **Back to chat** stops an animation. **Escape** leaves at any time.
- Police officers on the beat talk too. They stay professional, so there is no dancing, walking together or flirting with them.
- The world waits while you talk. Leaving returns you to your previous vehicle or on-foot position unless you started a walk. Named locals remember your interactions for this play session. Messages are not sent anywhere or saved on disk.

## Weapons

All six weapons are ready from the start. Press a number key or **–** or click a weapon at the bottom of the screen to draw it. Press **Z** to put it away.

| Key | Weapon | Magazine | Works from a ride |
| --- | --- | --- | --- |
| 6 | Coral 9 pistol | 15 | Yes |
| 7 | Riptide SMG | 32 | Yes |
| 8 | Breaker 12 shotgun | 7 | No |
| 9 | Tradewind rifle | 30 | No |
| 0 | Sunburst bazooka | 1 | No |
| – | Barnacle sticky bomb | 5 | Yes |

- Click to fire and hold the button for automatic fire. Right-click to aim, which steadies the shot and zooms in. The crosshair turns coral over a person or a vehicle. Weapons reload on their own when empty, and spare ammunition never runs out.
- **On foot** the game takes the mouse so you can turn freely. **Escape** gives it back and **L** or a click takes it again. If your browser blocks this, the crosshair follows the cursor and the view turns when you move it near the edge of the window.
- **In a ride** you can use the pistol and SMG while you drive. In third person the crosshair follows the cursor. Choosing a bigger weapon at low speed gets you out of the ride first.
- Launch the bazooka with a vehicle in the crosshair and the rocket bends toward it. Explosions throw people and vehicles, smash street furniture and can set off a chain. Walls protect whoever is behind them. Your own ride can blow up too; press **V** for a new one.
- **Sticky bombs** fly in an arc that lands where the crosshair points, as long as it is within reach. A bomb sticks to whatever it hits: walls, the floor, a car, even the vault door. A bomb stuck to a moving car rides along with it. Up to six can be out at once.
- Press **K** to set every bomb off. They go off in a quick ripple, and a blast sets off any other bomb close to it. Bombs blink red faster as the ripple reaches them. Explosions kick up fire, smoke and debris, and their reach goes through open space but not through walls.
- Gunfire sends people running and brings the police. They chase and arrest you but do not shoot back. An arrest takes longer while you keep shooting. There is no blood.
- Weapons stay away while you swim. Put yours away to talk to someone.

## Police

Officers walk the main streets in pairs, and two of them keep watch wherever you arrive by map. They leave you alone until you cause trouble nearby. Collisions, smashed street furniture and gunfire earn stars, and each star brings another patrol car.

- When you are on foot, or stopped in a ride, two officers get out of the patrol car and run after you. Officers on the beat who see you join in.
- An officer who reaches you holds on, and the red bar under the stars fills up. **Hold Shift and run** to break free on foot. In a ride, drive off.
- Get far enough away, or stay out of sight, and they give up. They walk back to their car and drive on. Officers do not swim.
- When the bar is full you are busted. You return to the road with your weapons put away and full magazines.
- Light blue dots on the radar are officers who are after you on foot.

## The job: Harbor Trust

A gold marker stands on the sidewalk by Ocean Drive, a short walk from where you start. Walk into it and press **E** to hear what Marlow wants. The job can be started at any time and does not block free roaming.

1. **Go to the bank.** Drive to Harbor Trust on Sunrise Boulevard, downtown. The radar and the arrow above the screen point the way. Pull over near the columns and walk in.
2. **Crack the vault.** Staff put their hands up as soon as you walk in armed; they never run or get hurt here. Bring out the sticky bombs with **–**, throw one onto the round vault door at the back of the lobby with a click, step back and press **K**.
3. **Fill the bag.** The vault holds cash carts, a pallet of crates and gold bars, $285,500 in all. Stand at a stack and **hold E**. The bar on the prompt and the TAKE counter at the top left show how much is in the bag. The police answer the alarm about twelve seconds after the blast, so keep moving.
4. **Get out and lose the police.** When the bag is full, leave the bank and get into a ride. You get three stars. Sprint to break free if an officer grabs you, and stay out of sight until the stars go grey.
5. **Deliver the money.** Drive to Riptide Pier, leave the car and run out along the pier to the marked spot. Fast travel is turned off while you carry the bag. Stand still on the marker to hand it over.

When it works, **JOB PASSED** shows the take, your time and your best time, and the money is added to your cash. If you are busted on the way, the job fails. For a few seconds after a failure, pressing **E** starts over at the bank with your ride at the curb. After that, the marker by Ocean Drive offers the job again.

## Controls

| Input | Action |
| --- | --- |
| W A S D or arrow keys | Accelerate, brake/reverse, steer, or walk |
| Shift | Boost or sprint |
| Space | Handbrake or jump on foot |
| J | Hop |
| E or click Talk | Talk while on foot or stopped near someone. Starts or retries the job at its markers, and holds down to fill the bag at a vault stack |
| Enter / Escape in chat | Send a message / return to the game |
| F or X | Exit at low speed or enter a nearby stopped vehicle |
| V or click the speedometer | Vehicle picker |
| 1 / 2 / 3 / 4 / 5 | Sports car / SUV / motorcycle / bicycle / scooter |
| 6 / 7 / 8 / 9 / 0 / – | Pistol / SMG / shotgun / rifle / bazooka / sticky bombs |
| K | Set off every sticky bomb in the world |
| Z | Draw the last weapon or put it away |
| Click or Enter with a weapon | Fire |
| Right click with a weapon | Aim |
| Q / E | Previous / next weapon on foot with a weapon drawn, otherwise previous / next ride when there is no Talk prompt |
| G or click the eye | Toggle first person and the last third-person view |
| C / hold B | Cycle chase, wide, close and first person / look back |
| Drag / scroll | Look around / zoom. With a weapon drawn, scroll switches weapons |
| L in first person or with a weapon on foot | Lock or release mouse look |
| H | Horn, bicycle bell or a wave on foot |
| M or click the radar | Map, waypoint, fast travel |
| R | Repair and return to the nearest street. On foot with a weapon drawn, reload |
| T / N | Cycle time of day / automatic, clear, or rainy weather |
| U | Toggle all audio, including crowd calls and dance music |
| P or Escape | Pause, controls, graphics and world settings |

**Try a jump:** press M, choose **Crash Course**, then **Fast travel**. Hold W straight ahead. The first ramp launches the car over the crates toward a breakable barrier. Orange chevrons on the radar mark other ramps.

**Explore on foot:** fast travel to **Laguna Pools**, press F, then walk forward into the water. Vehicles that sink wash back onto a road. Most buildings are exteriors, but Harbor Trust on Sunrise Boulevard is a real place you can walk into: lobby, counters, staff and the vault at the back.

The teal gauge tracks boost and the amber wrench tracks vehicle condition. Chained stunts and collisions earn chaos points. Stars bring police; avoid new collisions and open up distance to lose them. An arrest returns you to the road. The sandbox resets on reload.

## Development

Use Node.js 22 or newer. From this directory:

```sh
npm ci
npm test
npm run build
```

The build produces one standalone HTML file with the Three.js and Barlow licenses included. Physics runs at a fixed 90 Hz independently of display refresh.

### Website

The build also fills `dist/` for the web: the same game file as `index.html`, plus the icon and the "not found" page from `public/`. The live site runs on Cloudflare Pages. To build and publish it, log in with `npx wrangler login` and run:

```sh
npm run deploy
```

### Character assets

The editable scene is `art/Beach Cast.blend`. `src/assets/palma.bin` contains the packed triangulated geometry, colors, normals and skin weights for all 16 characters. Both are generated from `art/build_cast.py`. The normal game build uses the packed asset and does not need Blender. To regenerate both files with Python 3.13 and Blender’s Python module:

```sh
uv venv --python 3.13 .blender-env
uv pip install --python .blender-env/bin/python bpy==5.3.1
.blender-env/bin/python art/build_cast.py
npm run build
```

Save direct edits to the Blender scene under a different name before running the generator. The game uses the full rigs for nearby people and conversations, with lightweight instanced figures at a distance.
