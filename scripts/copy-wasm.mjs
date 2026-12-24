// Self-host the MediaPipe WASM runtime so hand tracking needs no third-party CDN.
import { cpSync, mkdirSync } from 'node:fs'
import { basename } from 'node:path'

mkdirSync('public/mediapipe', { recursive: true })
cpSync('node_modules/@mediapipe/tasks-vision/wasm', 'public/mediapipe/wasm', {
  recursive: true,
  filter: (source) => !basename(source).startsWith('mask_tracker'),
})
