import { useState } from 'react'
import { CATALOG, resolveObject } from '../objects/catalog'
import { LOW_CONFIDENCE, subjectFor } from '../recognition/semantic'
import type { ShapeAttributes } from '../recognition/shape'
import { SUBJECTS } from '../recognition/taxonomy'
import type { Prediction } from '../recognition'

interface Props {
  predictions: Prediction[]
  labels: string[]
  error: string
  shape: ShapeAttributes
  smart: boolean
  /** Null when the vision model is idle, otherwise its download progress. */
  smartProgress: number | null
  onSmart: () => void
  onConfirm: (label: string, confidence: number | null) => void
  onCancel: () => void
}

const percent = (value: number) => `${Math.round(value * 100)}%`

export default function ResultPanel({ predictions, labels, error, shape, smart, smartProgress, onSmart, onConfirm, onCancel }: Props) {
  const [chosen, setChosen] = useState<Prediction | undefined>(predictions[0])
  const [typed, setTyped] = useState('')
  const label = typed.trim() || chosen?.label || ''
  const object = label ? resolveObject(label) : null
  const unsure = !typed.trim() && !!chosen && chosen.confidence < LOW_CONFIDENCE
  const description = object && {
    object: label,
    category: subjectFor(label)?.category ?? 'other',
    model: object.id,
    confidence: typed.trim() ? null : Math.round((chosen?.confidence ?? 0) * 100) / 100,
    attributes: shape,
    animations: object.actions.map((a) => a.id),
    sounds: [...new Set(object.actions.flatMap((a) => (a.sound ? [a.sound] : [])))],
  }

  return (
    <section className="glass rise pointer-events-auto w-full max-w-md rounded-3xl p-4" aria-label="Recognition result">
      {error && <p className="mb-2 rounded-xl bg-amber-400/15 p-2 text-xs text-amber-200">{error}</p>}
      {chosen && !typed.trim() ? (
        <div className="flex items-center gap-3">
          <span className="text-4xl">{object?.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-widest text-cyan-300">{unsure ? 'Not sure. Did you mean' : 'I think you drew'}</p>
            <h2 className="text-xl font-bold leading-tight first-letter:capitalize">{chosen.label}</h2>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: percent(chosen.confidence) }} />
            </div>
          </div>
          <span className="text-lg font-bold tabular-nums">{percent(chosen.confidence)}</span>
        </div>
      ) : (
        <h2 className="text-xl font-bold">{label ? `${object?.emoji} ${label}` : 'What did you draw?'}</h2>
      )}

      {predictions.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {predictions.map((p) => (
            <button
              key={p.label}
              className={`btn capitalize ${p === chosen && !typed ? 'ring-2 ring-cyan-300' : ''}`}
              onClick={() => {
                setChosen(p)
                setTyped('')
              }}
            >
              {p.label} <span className="opacity-60">{percent(p.confidence)}</span>
            </button>
          ))}
        </div>
      )}

      <input
        className="mt-3 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm outline-none focus:border-cyan-300"
        placeholder="Wrong? Type what it is…"
        list="object-labels"
        value={typed}
        maxLength={40}
        onChange={(e) => setTyped(e.target.value)}
      />
      <datalist id="object-labels">
        {[...new Set([...SUBJECTS.map((s) => s.label), ...CATALOG.map((c) => c.name), ...labels])].map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>
      {object?.id.startsWith('card:') && (
        <p className="mt-2 text-xs text-white/60">There is no picture for that word yet, so it will appear as a name card. Try another name for it.</p>
      )}

      {!smart && (
        <button className="btn mt-2 w-full text-xs" onClick={onSmart}>
          🧠 Turn on Smart AI for exact subtypes (Santa, rocket, stocking…), one-time ~150 MB download
        </button>
      )}
      {smartProgress !== null && (
        <p className="mt-2 animate-pulse text-xs text-cyan-200" role="status">
          🧠 {smartProgress < 100 ? `Downloading Smart AI… ${Math.round(smartProgress)}%` : 'Smart AI is looking…'}
        </p>
      )}
      {description && (
        <details className="mt-2 text-xs text-white/70">
          <summary className="cursor-pointer">Object description (JSON)</summary>
          <pre className="mt-1 max-h-32 overflow-auto rounded-xl bg-black/40 p-2">{JSON.stringify(description, null, 2)}</pre>
        </details>
      )}

      <div className="mt-3 flex gap-2">
        <button className="btn" onClick={onCancel}>
          Keep drawing
        </button>
        <button
          className="btn btn-primary flex-1"
          disabled={!label}
          onClick={() => onConfirm(label, typed.trim() ? null : (chosen?.confidence ?? null))}
        >
          ✨ Bring to Life
        </button>
      </div>
    </section>
  )
}
