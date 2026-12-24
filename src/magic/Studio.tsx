import { useEffect, useRef, useState } from 'react'
import { ASSIGNABLE_EFFECTS, EFFECT_NAMES, type EffectId } from './catalog'
import { vectorize, type CustomGesture } from './custom'
import type { Hand } from './features'

const SAMPLES_PER_TAKE = 15
const MIN_SAMPLES = 15

interface Props {
  gestures: CustomGesture[]
  onChange: (gestures: CustomGesture[]) => void
  /** Latest tracked hands, updated outside React state. */
  hands: React.RefObject<Hand[]>
  /** Id of the custom gesture being seen right now, for testing. */
  seen: { id: string; confidence: number } | null
  cameraReady: boolean
  onClose: () => void
}

export default function Studio({ gestures, onChange, hands, seen, cameraReady, onClose }: Props) {
  const [name, setName] = useState('')
  const [effect, setEffect] = useState<EffectId>('confetti')
  const [samples, setSamples] = useState<number[][]>([])
  const [countdown, setCountdown] = useState(0)
  const [recording, setRecording] = useState(false)
  const [message, setMessage] = useState('')
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)

  useEffect(() => () => clearInterval(timer.current), [])

  const record = () => {
    setMessage('')
    let ticks = 3
    setCountdown(ticks)
    clearInterval(timer.current)
    timer.current = setInterval(() => {
      if (--ticks > 0) return setCountdown(ticks)
      clearInterval(timer.current)
      setCountdown(0)
      setRecording(true)
      const take: number[][] = []
      let attempts = 0
      let handCount = 0
      timer.current = setInterval(() => {
        const current = hands.current ?? []
        // Keep a take consistent: same number of hands throughout.
        handCount ||= samples[0] ? (samples[0].length > 42 ? 2 : 1) : current.length
        if (current.length && current.length === handCount) take.push(vectorize(current))
        if (take.length < SAMPLES_PER_TAKE && ++attempts < 60) return
        clearInterval(timer.current)
        setRecording(false)
        setSamples((s) => [...s, ...take])
        if (take.length < SAMPLES_PER_TAKE) setMessage('Lost sight of your hand. Keep it in view and record again.')
      }, 90)
    }, 1000)
  }

  const save = () => {
    onChange([...gestures, { id: crypto.randomUUID(), name: name.trim(), effect, samples }])
    setName('')
    setSamples([])
  }

  const busy = countdown > 0 || recording
  const field = 'w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-cyan-300'

  return (
    <section className="glass rise pointer-events-auto absolute left-3 top-[var(--top,4rem)] z-20 max-h-[75%] w-80 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-3xl p-4" aria-label="Custom Gesture Studio">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-bold">✨ Gesture Studio</h2>
        <button className="btn" onClick={onClose}>
          Close
        </button>
      </div>
      {!cameraReady && <p className="mb-2 text-xs text-amber-200">Start the camera to record.</p>}
      <input className={field} placeholder="Name your gesture" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
      <select className={`${field} mt-2`} value={effect} onChange={(e) => setEffect(e.target.value as EffectId)} aria-label="Effect">
        {ASSIGNABLE_EFFECTS.map((id) => (
          <option key={id} value={id}>
            {EFFECT_NAMES[id]}
          </option>
        ))}
      </select>
      <div className="mt-2 flex gap-2">
        <button className="btn flex-1" disabled={!cameraReady || busy} onClick={record}>
          {countdown ? `Get ready… ${countdown}` : recording ? '🔴 Hold the pose' : samples.length ? 'Record more' : '⏺ Record pose'}
        </button>
        <button className="btn" disabled={!samples.length || busy} onClick={() => setSamples([])}>
          Discard
        </button>
      </div>
      <p className="mt-1 text-xs text-white/60">
        {samples.length} samples. Record two or three takes, moving and tilting your hand a little between them.
      </p>
      {message && <p className="mt-1 text-xs text-amber-200">{message}</p>}
      <button className="btn btn-primary mt-2 w-full" disabled={busy || !name.trim() || samples.length < MIN_SAMPLES} onClick={save}>
        Save gesture
      </button>

      <h3 className="mt-4 text-xs uppercase tracking-widest text-cyan-300">Your gestures</h3>
      {!gestures.length && <p className="mt-1 text-xs text-white/60">None yet. They are saved only on this device.</p>}
      {gestures.map((g) => (
        <div key={g.id} className={`mt-1.5 flex items-center gap-2 rounded-xl p-2 text-sm ${seen?.id === g.id ? 'bg-emerald-400/25' : 'bg-white/5'}`}>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{g.name}</p>
            <p className="text-xs text-white/50">{seen?.id === g.id ? `Recognized · ${Math.round(seen.confidence * 100)}%` : EFFECT_NAMES[g.effect]}</p>
          </div>
          <button className="btn" aria-label={`Delete ${g.name}`} onClick={() => onChange(gestures.filter((other) => other.id !== g.id))}>
            🗑
          </button>
        </div>
      ))}
    </section>
  )
}
