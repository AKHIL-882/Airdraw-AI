export interface Stroke {
  points: { x: number; y: number }[]
  color: string
  size: number
}

export interface Drawing {
  past: Stroke[][]
  strokes: Stroke[]
  future: Stroke[][]
}

export type DrawingAction =
  | { type: 'add'; stroke: Stroke }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'clear' }
  | { type: 'reset' }
  | { type: 'load'; strokes: Stroke[] }

export const emptyDrawing: Drawing = { past: [], strokes: [], future: [] }

export function drawingReducer(state: Drawing, action: DrawingAction): Drawing {
  const commit = (strokes: Stroke[]): Drawing => ({ past: [...state.past, state.strokes], strokes, future: [] })
  switch (action.type) {
    case 'add':
      return commit([...state.strokes, action.stroke])
    case 'clear':
      return state.strokes.length ? commit([]) : state
    case 'undo': {
      const previous = state.past.at(-1)
      return previous ? { past: state.past.slice(0, -1), strokes: previous, future: [state.strokes, ...state.future] } : state
    }
    case 'redo': {
      const [next, ...rest] = state.future
      return next ? { past: [...state.past, state.strokes], strokes: next, future: rest } : state
    }
    case 'reset':
      return emptyDrawing
    case 'load':
      return { ...emptyDrawing, strokes: action.strokes }
  }
}
