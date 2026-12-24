/** Every effect is synthesized with the Web Audio API: no files to download, license or cache. */
let context: AudioContext | undefined
let output: GainNode | undefined
let muted = false
let volume = 0.6

function audio() {
  if (!context) {
    context = new AudioContext()
    output = context.createGain()
    output.gain.value = muted ? 0 : volume
    output.connect(context.destination)
  }
  if (context.state === 'suspended') void context.resume()
  return { ctx: context, out: output! }
}

/** Call from a click handler so mobile browsers allow playback. */
export const unlockAudio = () => void audio()

export function setMuted(value: boolean) {
  muted = value
  if (output) output.gain.value = value ? 0 : volume
  if (value) globalThis.speechSynthesis?.cancel()
}

/** Master volume, 0 to 1. */
export function setVolume(value: number) {
  volume = Math.min(Math.max(value, 0), 1)
  if (output && !muted) output.gain.value = volume
}

interface Voice {
  at?: number
  dur: number
  /** Frequencies glided through over the duration. */
  freq: number[]
  type?: OscillatorType
  gain?: number
  filter?: { type: BiquadFilterType; freq: number; q?: number }
  /** Amplitude modulation rate in Hz, for purrs, growls and rotors. */
  am?: number
  noise?: boolean
  attack?: number
}

function voice({ at = 0, dur, freq, type = 'sine', gain = 0.3, filter, am, noise, attack = 0.02 }: Voice) {
  const { ctx, out } = audio()
  const start = ctx.currentTime + at
  const end = start + dur
  let source: AudioScheduledSourceNode
  if (noise) {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const node = ctx.createBufferSource()
    node.buffer = buffer
    source = node
  } else {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq[0], start)
    freq.slice(1).forEach((f, i) => osc.frequency.exponentialRampToValueAtTime(f, start + (dur * (i + 1)) / (freq.length - 1)))
    source = osc
  }
  let node: AudioNode = source
  if (filter) {
    const biquad = ctx.createBiquadFilter()
    biquad.type = filter.type
    biquad.frequency.value = filter.freq
    biquad.Q.value = filter.q ?? 1
    node = node.connect(biquad)
  }
  const envelope = ctx.createGain()
  envelope.gain.setValueAtTime(0.0001, start)
  envelope.gain.exponentialRampToValueAtTime(gain, start + attack)
  envelope.gain.exponentialRampToValueAtTime(0.0001, end)
  node = node.connect(envelope)
  if (am) {
    const tremolo = ctx.createGain()
    tremolo.gain.value = 0.5
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = am
    depth.gain.value = 0.5
    lfo.connect(depth).connect(tremolo.gain)
    lfo.start(start)
    lfo.stop(end)
    node = node.connect(tremolo)
  }
  node.connect(out)
  source.start(start)
  source.stop(end)
}

const times = (n: number, fn: (i: number) => void) => Array.from({ length: n }, (_, i) => fn(i))

function say(text: string) {
  if (muted || !globalThis.speechSynthesis) return
  speechSynthesis.cancel()
  speechSynthesis.speak(new SpeechSynthesisUtterance(text))
}

/** `every` is the repeat period in seconds while an action stays active. */
const SOUNDS = {
  meow: { every: 3, play: () => voice({ dur: 0.8, freq: [520, 880, 760, 430], type: 'sawtooth', gain: 0.5, attack: 0.1, filter: { type: 'bandpass', freq: 1200, q: 2.5 } }) },
  purr: { every: 2.2, play: () => voice({ dur: 2.2, freq: [52, 56, 50], type: 'sawtooth', gain: 0.5, am: 24, attack: 0.3, filter: { type: 'lowpass', freq: 320 } }) },
  bark: {
    every: 2,
    play: () =>
      times(2, (i) => {
        voice({ at: i * 0.28, dur: 0.18, freq: [420, 560, 210], type: 'sawtooth', gain: 0.7, filter: { type: 'bandpass', freq: 900, q: 1.4 } })
        voice({ at: i * 0.28, dur: 0.12, freq: [0], noise: true, gain: 0.25, filter: { type: 'bandpass', freq: 1400 } })
      }),
  },
  pant: { every: 3, play: () => times(5, (i) => voice({ at: i * 0.28, dur: 0.16, freq: [0], noise: true, gain: 0.12, attack: 0.05, filter: { type: 'bandpass', freq: 700, q: 1.5 } })) },
  growl: { every: 5, play: () => voice({ dur: 1.3, freq: [95, 75, 85], type: 'sawtooth', gain: 0.45, am: 32, attack: 0.25, filter: { type: 'lowpass', freq: 500 } }) },
  roar: {
    every: 4,
    play: () => {
      voice({ dur: 2, freq: [110, 210, 150, 60], type: 'sawtooth', gain: 0.8, am: 28, attack: 0.3, filter: { type: 'lowpass', freq: 800 } })
      voice({ dur: 1.8, freq: [0], noise: true, gain: 0.4, attack: 0.35, filter: { type: 'bandpass', freq: 420, q: 0.8 } })
    },
  },
  chirp: { every: 2.4, play: () => times(4, (i) => voice({ at: i * 0.14 + (i > 1 ? 0.2 : 0), dur: 0.1, freq: [2600, 4200, 3100], gain: 0.25 })) },
  engineIdle: { every: 1.4, play: () => voice({ dur: 1.45, freq: [48, 46, 48], type: 'sawtooth', gain: 0.35, am: 18, attack: 0.1, filter: { type: 'lowpass', freq: 260 } }) },
  engine: { every: 2, play: () => voice({ dur: 2.05, freq: [60, 160, 120, 190], type: 'sawtooth', gain: 0.4, am: 36, attack: 0.1, filter: { type: 'lowpass', freq: 700 } }) },
  horn: { every: 3, play: () => times(2, (i) => [370, 466].forEach((f) => voice({ at: i * 0.45, dur: 0.33, freq: [f, f], type: 'square', gain: 0.18 }))) },
  flutter: { every: 1.6, play: () => times(8, (i) => voice({ at: i * 0.09, dur: 0.05, freq: [0], noise: true, gain: 0.09, filter: { type: 'highpass', freq: 2500 } })) },
  sparkle: { every: 2, play: () => [1319, 1568, 2093, 2637].forEach((f, i) => voice({ at: i * 0.08, dur: 0.45, freq: [f, f], gain: 0.15 })) },
  bubbles: { every: 1.8, play: () => times(5, (i) => voice({ at: i * 0.22 + Math.random() * 0.08, dur: 0.09, freq: [350 + i * 60, 900 + i * 80], gain: 0.2 })) },
  splash: { every: 2, play: () => voice({ dur: 0.7, freq: [0], noise: true, gain: 0.5, filter: { type: 'bandpass', freq: 1100, q: 0.6 } }) },
  steps: { every: 1.2, play: () => times(2, (i) => voice({ at: i * 0.6, dur: 0.12, freq: [0], noise: true, gain: 0.4, filter: { type: 'lowpass', freq: 380 } })) },
  hello: { every: 4, play: () => say('Hello! Nice to meet you.') },
  talk: { every: 6, play: () => say('You drew me in the air, and now here I am!') },
  rustle: { every: 2.6, play: () => voice({ dur: 1.8, freq: [0], noise: true, gain: 0.16, attack: 0.7, filter: { type: 'highpass', freq: 3200 } }) },
  breeze: { every: 4, play: () => voice({ dur: 3, freq: [0], noise: true, gain: 0.09, attack: 1.4, filter: { type: 'bandpass', freq: 650, q: 0.7 } }) },
  chime: { every: 5, play: () => [523, 659, 784, 1047].forEach((f, i) => voice({ at: i * 0.16, dur: 1, freq: [f, f], type: 'triangle', gain: 0.18 })) },
  creak: { every: 3, play: () => voice({ dur: 0.9, freq: [130, 210, 170, 260], type: 'sawtooth', gain: 0.25, am: 47, filter: { type: 'bandpass', freq: 1100, q: 6 } }) },
  doorbell: { every: 3, play: () => [659, 523].forEach((f, i) => voice({ at: i * 0.45, dur: 1.1, freq: [f, f], gain: 0.3 })) },
  warmth: { every: 3.5, play: () => [196, 247, 294].forEach((f) => voice({ dur: 3.6, freq: [f, f * 1.01], gain: 0.07, attack: 1.2 })) },
  jet: {
    every: 2.4,
    play: () => {
      voice({ dur: 2.5, freq: [0], noise: true, gain: 0.3, attack: 0.5, filter: { type: 'lowpass', freq: 900 } })
      voice({ dur: 2.5, freq: [620, 600], gain: 0.04, attack: 0.5 })
    },
  },
  whoosh: { every: 2, play: () => voice({ dur: 0.8, freq: [0], noise: true, gain: 0.35, attack: 0.3, filter: { type: 'bandpass', freq: 800, q: 1 } }) },
  rotor: { every: 1.5, play: () => voice({ dur: 1.55, freq: [0], noise: true, gain: 0.8, am: 13, attack: 0.08, filter: { type: 'lowpass', freq: 340 } }) },
  tick: { every: 2, play: () => times(2, (i) => voice({ at: i, dur: 0.05, freq: [i ? 1500 : 2000, 900], type: 'square', gain: 0.2 })) },
  alarm: { every: 1.4, play: () => times(14, (i) => voice({ at: i * 0.07, dur: 0.06, freq: [i % 2 ? 1760 : 2217, 1760], type: 'triangle', gain: 0.3 })) },
  ringtone: { every: 2.4, play: () => times(2, (i) => times(6, (j) => voice({ at: i * 0.65 + j * 0.07, dur: 0.07, freq: [j % 2 ? 1175 : 988, j % 2 ? 1175 : 988], gain: 0.25 }))) },
  romantic: { every: 4, play: () => [392, 494, 587, 740, 880].forEach((f, i) => voice({ at: i * 0.18, dur: 1.4, freq: [f, f * 1.004], gain: 0.12, attack: 0.08 })) },
  applause: { every: 3, play: () => times(60, (i) => voice({ at: i * 0.03 + Math.random() * 0.05, dur: 0.05, freq: [0], noise: true, gain: 0.22 * (1 - i / 80), attack: 0.004, filter: { type: 'bandpass', freq: 1500 + Math.random() * 1500, q: 0.8 } })) },
  firework: {
    every: 1.6,
    play: () => {
      voice({ dur: 0.5, freq: [500, 1900], gain: 0.08 })
      voice({ at: 0.5, dur: 0.9, freq: [0], noise: true, gain: 0.5, attack: 0.005, filter: { type: 'lowpass', freq: 1200 } })
      times(12, () => voice({ at: 0.6 + Math.random() * 0.7, dur: 0.03, freq: [0], noise: true, gain: 0.16, attack: 0.002, filter: { type: 'highpass', freq: 3000 } }))
    },
  },
  celebrate: {
    every: 4,
    play: () => {
      voice({ dur: 0.5, freq: [180, 50], gain: 0.7, attack: 0.005 })
      voice({ dur: 0.6, freq: [0], noise: true, gain: 0.35, attack: 0.005, filter: { type: 'lowpass', freq: 2500 } })
      ;[523, 659, 784, 1047, 784, 1047].forEach((f, i) => voice({ at: 0.2 + i * 0.12, dur: i === 5 ? 0.8 : 0.16, freq: [f, f], type: 'square', gain: 0.14 }))
    },
  },
  magic: { every: 2, play: () => [880, 1175, 1480, 1760, 2349].forEach((f, i) => voice({ at: i * 0.05, dur: 0.5, freq: [f, f * 1.02], type: 'triangle', gain: 0.1 })) },
  charge: { every: 1.2, play: () => voice({ dur: 1.25, freq: [110, 440], type: 'sawtooth', gain: 0.18, am: 22, attack: 0.2, filter: { type: 'lowpass', freq: 1400 } }) },
  release: {
    every: 2,
    play: () => {
      voice({ dur: 0.9, freq: [900, 60], type: 'sawtooth', gain: 0.3, filter: { type: 'lowpass', freq: 2000 } })
      voice({ dur: 0.7, freq: [0], noise: true, gain: 0.4, attack: 0.01, filter: { type: 'bandpass', freq: 700, q: 0.6 } })
    },
  },
  laser: { every: 0.5, play: () => voice({ dur: 0.5, freq: [1400, 1300], type: 'sawtooth', gain: 0.07, am: 40, filter: { type: 'bandpass', freq: 1600, q: 3 } }) },
  thunder: {
    every: 2,
    play: () => {
      voice({ dur: 0.25, freq: [0], noise: true, gain: 0.5, attack: 0.003, filter: { type: 'highpass', freq: 1800 } })
      voice({ at: 0.08, dur: 1.1, freq: [0], noise: true, gain: 0.55, attack: 0.02, filter: { type: 'lowpass', freq: 220 } })
    },
  },
  cheer: { every: 2, play: () => [523, 784, 1047].forEach((f, i) => voice({ at: i * 0.08, dur: 0.25, freq: [f, f], type: 'triangle', gain: 0.22 })) },
  womp: { every: 2, play: () => [311, 277, 233].forEach((f, i) => voice({ at: i * 0.22, dur: i === 2 ? 0.6 : 0.2, freq: [f, f * 0.92], type: 'sawtooth', gain: 0.2, filter: { type: 'lowpass', freq: 900 } })) },
  jingle: { every: 2.4, play: () => [1319, 1319, 1319, 1319, 1319, 1319, 1319, 1568, 1047, 1175, 1319].forEach((f, i) => voice({ at: i * 0.15 + (i > 2 ? 0.12 : 0) + (i > 5 ? 0.12 : 0), dur: 0.14, freq: [f, f], type: 'triangle', gain: 0.14 })) },
  birthday: { every: 6, play: () => [392, 392, 440, 392, 523, 494].forEach((f, i) => voice({ at: [0, 0.22, 0.45, 0.85, 1.25, 1.65][i], dur: i === 5 ? 0.8 : 0.3, freq: [f, f], type: 'triangle', gain: 0.2 })) },
  hoho: { every: 3, play: () => times(3, (i) => voice({ at: i * 0.42, dur: 0.3, freq: [190, 150, 110], type: 'sawtooth', gain: 0.5, attack: 0.05, filter: { type: 'bandpass', freq: 520, q: 2 } })) },
  launch: {
    every: 3.2,
    play: () => {
      voice({ dur: 3, freq: [0], noise: true, gain: 0.6, attack: 0.9, filter: { type: 'lowpass', freq: 700 } })
      voice({ dur: 3, freq: [70, 520], type: 'sawtooth', gain: 0.12, attack: 0.5, filter: { type: 'lowpass', freq: 900 } })
    },
  },
  harp: { every: 3, play: () => [523, 587, 659, 784, 880, 1047, 1175].forEach((f, i) => voice({ at: i * 0.09, dur: 0.9, freq: [f, f], type: 'triangle', gain: 0.12 })) },
  rain: { every: 2, play: () => voice({ dur: 2.1, freq: [0], noise: true, gain: 0.14, attack: 0.2, filter: { type: 'highpass', freq: 1800 } }) },
  boing: { every: 1.6, play: () => voice({ dur: 0.45, freq: [160, 520, 300, 420], gain: 0.35, am: 18 }) },
  pop: { every: 1.1, play: () => voice({ dur: 0.16, freq: [240, 760], gain: 0.4 }) },
} satisfies Record<string, { every: number; play: () => void }>

export type SoundId = keyof typeof SOUNDS

export const playSound = (id: SoundId) => SOUNDS[id].play()

/** Plays now and repeats until the returned function is called. */
export function loopSound(id: SoundId): () => void {
  playSound(id)
  const timer = setInterval(() => playSound(id), SOUNDS[id].every * 1000)
  return () => clearInterval(timer)
}
