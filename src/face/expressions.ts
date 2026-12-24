/** Reads face shapes from MediaPipe blendshapes. A shape is not evidence of how someone feels. */
export type Blendshapes = Record<string, number>

export interface ExpressionDef {
  id: string
  name: string
  emoji: string
  /** Time the face must hold the shape before it counts. */
  holdMs: number
}

export const EXPRESSIONS: ExpressionDef[] = [
  { id: 'smile', name: 'Smile', emoji: '😊', holdMs: 250 },
  { id: 'laugh', name: 'Laugh', emoji: '😂', holdMs: 250 },
  { id: 'happy', name: 'Beaming smile', emoji: '😍', holdMs: 350 },
  { id: 'surprise', name: 'Surprise', emoji: '😮', holdMs: 200 },
  { id: 'sad', name: 'Sad face', emoji: '😢', holdMs: 400 },
  { id: 'angry', name: 'Angry face', emoji: '😠', holdMs: 350 },
  { id: 'wink', name: 'Wink', emoji: '😉', holdMs: 180 },
  { id: 'eyesClosed', name: 'Eyes closed', emoji: '😴', holdMs: 800 },
  { id: 'browsRaised', name: 'Raised eyebrows', emoji: '🤨', holdMs: 300 },
  { id: 'mouthOpen', name: 'Mouth open', emoji: '😲', holdMs: 300 },
]

export const NEUTRAL: ExpressionDef = { id: 'neutral', name: 'Neutral', emoji: '😐', holdMs: 0 }

/** A shape on the left hides weaker readings of the same muscles. */
const HIDES: Record<string, string[]> = {
  laugh: ['smile', 'happy', 'mouthOpen'],
  happy: ['smile'],
  surprise: ['mouthOpen', 'browsRaised'],
  eyesClosed: ['wink'],
}

const clamp = (v: number) => Math.min(Math.max(v, 0), 1)

/** Score 0 to 1 for every expression; 0.5 is the normal trigger point. */
export function scoreExpressions(b: Blendshapes): Record<string, number> {
  const get = (name: string) => b[name] ?? 0
  const pair = (name: string) => (get(`${name}Left`) + get(`${name}Right`)) / 2
  const smile = pair('mouthSmile')
  const jaw = get('jawOpen')
  const squint = Math.max(pair('eyeSquint'), pair('cheekSquint'))
  const brows = Math.max(get('browInnerUp'), pair('browOuterUp'))
  const blinkL = get('eyeBlinkLeft')
  const blinkR = get('eyeBlinkRight')
  const notSmiling = clamp(1 - smile * 3)
  return {
    smile: clamp(smile),
    laugh: clamp(Math.min(smile, jaw * 1.8)),
    happy: clamp(Math.min((smile - 0.2) * 1.2, squint * 1.3)),
    surprise: clamp(Math.min(jaw * 1.8, Math.max(brows, pair('eyeWide') * 1.5) * 1.3)),
    sad: clamp((pair('mouthFrown') * 3 + get('mouthShrugLower') * 0.5 + get('browInnerUp') * 0.3) * notSmiling),
    angry: clamp((pair('browDown') * 1.1 + pair('noseSneer') * 0.6 + pair('mouthPress') * 0.3) * notSmiling),
    wink: clamp(Math.abs(blinkL - blinkR) > 0.3 && Math.min(blinkL, blinkR) < 0.4 ? Math.max(blinkL, blinkR) : 0),
    eyesClosed: clamp(Math.min(blinkL, blinkR)),
    browsRaised: clamp(brows * (jaw < 0.25 ? 1 : 0.4)),
    mouthOpen: clamp(jaw * 1.3 * notSmiling * (brows < 0.4 ? 1 : 0.5)),
  }
}

/** Temporal smoothing with hold and release, so effects do not flicker. Several can be active at once. */
export class ExpressionTracker {
  private smooth: Record<string, number> = {}
  private since: Record<string, number> = {}
  private low: Record<string, number> = {}
  private active = new Set<string>()
  private last: number | null = null

  update(shapes: Blendshapes, t: number, sensitivity: number) {
    const dt = this.last === null ? 33 : t - this.last
    this.last = t
    const alpha = 1 - Math.exp(-dt / 90)
    const threshold = 0.5 - (sensitivity - 0.5) * 0.4
    const started: string[] = []
    const scores = scoreExpressions(shapes)

    for (const { id, holdMs } of EXPRESSIONS) {
      const value = (this.smooth[id] ??= 0) + (scores[id] - this.smooth[id]) * alpha
      this.smooth[id] = value
      if (value >= threshold) {
        delete this.low[id]
        this.since[id] ??= t
        if (!this.active.has(id) && t - this.since[id] >= holdMs) {
          this.active.add(id)
          started.push(id)
        }
      } else {
        // Small dips around the threshold neither cancel the hold nor release it.
        if (value >= threshold * 0.7) continue
        delete this.since[id]
        if (this.active.has(id)) {
          this.low[id] ??= t
          if (t - this.low[id] >= 250) this.active.delete(id)
        }
      }
    }
    const hidden = new Set([...this.active].flatMap((id) => HIDES[id] ?? []))
    return {
      active: [...this.active].filter((id) => !hidden.has(id)),
      started: started.filter((id) => !hidden.has(id)),
    }
  }

  reset() {
    this.smooth = {}
    this.since = {}
    this.low = {}
    this.active.clear()
    this.last = null
  }
}
