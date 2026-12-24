# API

The app has no server of its own. These are its two extension points.

## Remote recognition service (optional)

Set `VITE_VISION_ENDPOINT` to a URL you control, for example a Cloudflare Pages Function that holds a vision-model API key as a secret.

**Request:** `POST <endpoint>`

```json
{ "image": "data:image/png;base64,..." }
```

The image is 280×280: white strokes on black.

**Response:** `200 OK`, best guess first. Up to five are shown.

```json
{ "predictions": [{ "label": "cat", "confidence": 0.93 }] }
```

`confidence` is between 0 and 1. Labels may be any text. Unknown ones bring the user's own drawing to life.

On an error, a timeout (10 s) or an empty list, the app uses the on-device model. The service must allow your site's origin (CORS), and should rate-limit requests so nobody can spend your API credit.

## Recognizer interface (in code)

Implement `Recognizer` from `src/recognition/types.ts` and export it in `src/recognition/index.ts`.

```ts
interface Recognizer {
  readonly name: string
  readonly labels: string[]
  load(onProgress?: (percent: number) => void): Promise<void>
  recognize(strokes: Stroke[]): Promise<{ label: string; confidence: number }[]>
}
```
