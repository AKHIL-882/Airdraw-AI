import type { ShapeAttributes } from './shape'
import { SUBJECTS, type Subject } from './taxonomy'
import type { Prediction } from './types'

/**
 * Combines the fast 345-class sketch model, the optional vision model and the drawing's shape into
 * one ranked list of specific subjects.
 */
export function refine(base: Prediction[], smart: Prediction[], shape: ShapeAttributes): Prediction[] {
  const scores = new Map<string, number>()
  const offer = (label: string, confidence: number) => scores.set(label, Math.max(scores.get(label) ?? 0, Math.min(confidence, 0.99)))

  for (const p of smart) offer(p.label, p.confidence)
  for (const p of base) {
    const family = SUBJECTS.filter((s) => s.base.includes(p.label))
    if (!family.length) {
      offer(p.label, p.confidence * 0.9)
      continue
    }
    // Within a family, the vision model decides the member; otherwise the shape does.
    const seen = family.map((s) => ({ s, score: smart.find((m) => m.label === s.label)?.confidence ?? 0 })).sort((a, b) => b.score - a.score)[0]
    let member: Subject = seen.score > 0.08 ? seen.s : (family.find((s) => s.label === 'Daisy' || s.label === 'Tree') ?? family[0])
    if (p.label === 'tree' && shape.outline === 'triangular') member = SUBJECTS.find((s) => s.model === 'christmasTree')!
    offer(member.label, p.confidence * 0.92)
  }
  // A triangle-shaped drawing with round decorations is a Christmas tree even if the sketch model misses it.
  if (shape.outline === 'triangular' && shape.details >= 2) offer('Decorated Christmas tree', 0.6)

  return [...scores]
    .map(([label, confidence]) => ({ label, confidence }))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5)
}

export const subjectFor = (label: string) => SUBJECTS.find((s) => s.label.toLowerCase() === label.trim().toLowerCase())

export const LOW_CONFIDENCE = 0.5
