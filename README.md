# ✨ AirDraw AI

Draw in the air with your index finger, and watch the drawing come to life as an animated 3D object with sound.

Everything runs in the browser, with no database, API key or paid service. The one optional server part is a small Cloudflare Worker for online multiplayer.

## Quick start

Requires Node.js 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # output in dist/
npm run preview    # serve the production build
```

Cameras need HTTPS or `localhost`. To try it on a phone, deploy it (below) instead of using your computer's LAN address.

The first visit downloads the AI models (hand tracking about 8 MB, sketch classifier about 11 MB, plus the ONNX runtime; the Magic tab adds a gesture model of about 8 MB). The Face Emoji Studio adds a face model of about 4 MB, and the optional Smart AI about 150 MB. They are cached afterwards, and the production build then works offline for whatever has been downloaded.

## How to use

| Gesture or control | Effect |
| --- | --- |
| Index finger raised, others curled | Draw |
| Curl the finger, or raise two fingers | Pen up |
| Hold an open palm for 1.3 s | Finish drawing |
| Mouse or touch | Draw without a camera |

Finish, check the prediction (pick another or type the right name), then press **Bring to Life**. Drag to move, scroll or pinch to resize, twist or use ⟲ ⟳ to rotate, tap to interact.

## Modules

Open the menu next to the app name.

| Module | What it does |
| --- | --- |
| Air Drawing | Draw, confirm the guess, bring it to life |
| Gesture Magic | Hand gestures launch effects (below) |
| Face Emoji Studio | Emojis follow your head and mirror face shapes; size, sensitivity and off switch |
| Multiplayer Battle Arena | Cartoon blasters, shields and ninja balls between avatars; free for all or teams |
| Ninja Magic | Form a ball between your hands, pull back to charge, push toward the camera to throw |
| 3D Object Playground | Open any 3D object without drawing |
| Gesture Gallery | Every gesture and how to make it |
| Settings | Volume, visual quality, Smart AI, clear saved data |

Every game module also has buttons or tap controls, so it works without a camera.

## Online multiplayer (optional, free tier)

Practice against bots needs nothing. Online rooms need the Worker in `server/`, which uses one SQLite-backed Durable Object per room (available on the Workers free plan, within its daily limits).

```sh
npm run server:dev       # local server on http://localhost:8787
npm run server:deploy    # deploy; asks you to sign in to Cloudflare
```

1. Set `ALLOWED_ORIGINS` in `server/wrangler.toml` to your site's address, then deploy the Worker.
2. Set `VITE_MULTIPLAYER_URL` to the Worker's address in the site's build variables (or `.env.local` for local work) and rebuild.
3. One player creates a room and shares the 6-character code.

The server runs the rules: clients only send intentions, and it decides hits, damage, cooldowns, shields and scores. It validates input, limits message rates and room size (8), and only the host can start. Traffic uses `wss`. There are no accounts, so anyone who has a room code can join it, and a determined player could script their own aim.

## Gesture Magic

The **🪄 Magic** tab turns hand gestures into particle effects and sounds: hearts, BOOM celebration, fireworks, portal, energy ball, grabbing 3D objects and more, plus a studio for recording your own gestures. See [docs/GESTURES.md](docs/GESTURES.md).

## What is supported

- **Recognition:** the 345 categories of Google's Quick, Draw! dataset, refined into specific subtypes using the drawing's shape. **Smart AI** (opt-in, about 150 MB, CLIP) adds subjects that dataset lacks, such as Santa, a rocket or a stocking. Neither is open-ended, and rough air drawings are often misread, which is why every prediction is confirmed and can be corrected.
- **Dedicated 3D models:** cat, dog, bird, car, butterfly, lion, fish, human, tree, flower, house, sun, airplane, helicopter, clock, phone, decorated Christmas tree, palm tree, birthday cake, Santa, snowman, stocking, rocket, rainbow, umbrella, ice cream cone, tulip, rose, sunflower, mountain.
- **Every other word** the sketch model knows appears as a thick, animated cut-out of its picture (the device's emoji). A typed name with no picture appears as a name card.
- **Look:** models are stylized and built in code, not photorealistic. Sounds are synthesized (the human uses the browser's speech voice). You can swap in GLB models, see [public/models/README.md](public/models/README.md).

## AR modes

| Mode | Works on | Behavior |
| --- | --- | --- |
| Camera view | Any device with a camera | Object drawn over the live video. It is not anchored to real surfaces. |
| 3D preview | Everywhere | Studio backdrop, no camera |
| Enter AR Mode (WebXR) | Chrome on ARCore Android phones, some headsets | Tap a detected surface to place the object. The button only appears where supported. iPhone Safari has no WebXR AR. |

Real-world lighting estimation is not implemented.

## Deploy to Cloudflare (free)

1. Push this folder to a GitHub repository:

   ```sh
   git init
   git add .
   git commit -m "AirDraw AI"
   git branch -M main
   git remote add origin https://github.com/<you>/airdraw-ai.git
   git push -u origin main
   ```

2. In the Cloudflare dashboard open **Workers & Pages → Create** and pick the repository.
3. Project name `airdraw-ai` (it must match `name` in `wrangler.toml`), build command `npm run build`, deploy command `npx wrangler deploy`, path `/`. Node 22 is read from `.node-version`.
4. Deploy. You get an HTTPS URL (`https://airdraw-ai.<your-subdomain>.workers.dev`), and every push to `main` redeploys.

Without Git: `npm run deploy` (builds, then uploads with Wrangler, which asks you to sign in).

Security and cache headers are in `public/_headers`. All build files are under the 25 MiB per-file limit.

## Configuration

All variables are optional, see [.env.example](.env.example). On Cloudflare add them under **Settings → Environment variables**. Anything starting with `VITE_` is visible to visitors, so never put a secret there.

To plug in a cloud vision model, see [docs/API.md](docs/API.md).

## Privacy

Camera frames, including faces, are processed on the device and are never uploaded or stored. Emojis mirror face shapes; they are not a reading of anyone's emotions. Online multiplayer sends your chosen name, avatar and game actions to your Worker, never video. Drawing history stays in the browser's local storage. The only network requests fetch the app and its model files (from Google Storage, Hugging Face and jsDelivr). If you set `VITE_VISION_ENDPOINT`, the drawing image (not the video) is sent to that service.

## Project layout

```
src/camera        webcam lifecycle
src/hand          MediaPipe tracking, gestures, smoothing
src/drawing       strokes, undo/redo, rendering
src/recognition   on-device classifier (web worker) and optional remote API
src/objects       catalog: which object has which animations and sounds
src/three         3D models, animations, GLB loading
src/audio         Web Audio sound synthesis
src/history       local drawing history
src/magic         gesture recognition, particle effects, dashboard, gesture studio
src/components    3D stage, WebXR, result panel
src/face          face tracking and emoji overlays
src/ninja         energy balls and throw detection
src/arena         battle rules (shared with the server), gestures, connections
src/dashboard     module list, playground, gallery, settings
server/           multiplayer Worker and Durable Object
```

To add an object: write a builder in `src/three/models`, register it in `index.ts`, and add a catalog entry in `src/objects/catalog.ts`. The tests check the three stay consistent.

## Third-party components

- [Xenova/clip-vit-base-patch32](https://huggingface.co/Xenova/clip-vit-base-patch32), the optional Smart AI model (OpenAI CLIP, converted)
- MediaPipe Face Landmarker and Gesture Recognizer (Apache 2.0)
- [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (Apache 2.0)
- [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0)
- [Xenova/quickdraw-mobilevit-small](https://huggingface.co/Xenova/quickdraw-mobilevit-small), the sketch classifier. Its model page states no license: check this before commercial use.
- Three.js, React Three Fiber, React, Vite, Tailwind CSS (MIT)
