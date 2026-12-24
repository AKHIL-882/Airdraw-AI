# Custom 3D models (optional)

The app ships with procedural models. To replace one with a GLB file:

1. Put a `.glb` here (under 25 MiB, the Cloudflare Pages per-file limit). Meshopt compression is supported.
2. Map the object id to it in `manifest.json`: `{ "cat": "/models/cat.glb" }`
3. Name its animation clips after the action ids in `src/objects/catalog.ts` (`idle`, `walk`, `jump`...). A missing clip falls back to the first one.

Use only models you have the right to redistribute (for example CC0), and record the source here.
