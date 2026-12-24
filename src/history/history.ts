import type { Stroke } from '../drawing/strokes'

export interface HistoryEntry {
  id: string
  createdAt: number
  label: string
  objectId: string
  confidence: number | null
  strokes: Stroke[]
}

const KEY = 'airdraw.history.v1'
const LIMIT = 30

export function loadHistory(): HistoryEntry[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function save(entries: HistoryEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries))
  } catch {
    // Storage full or blocked: history is a convenience, so keep running without it.
  }
}

export function addHistory(entry: Omit<HistoryEntry, 'id' | 'createdAt'>): HistoryEntry[] {
  const strokes = entry.strokes.map((s) => ({
    ...s,
    points: s.points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
  }))
  const next = [{ ...entry, strokes, id: crypto.randomUUID(), createdAt: Date.now() }, ...loadHistory()].slice(0, LIMIT)
  save(next)
  return next
}

export const clearHistory = () => save([])
