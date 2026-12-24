import { getSettings } from '../settings'

let level = 1

const lowEnd = () => (navigator.hardwareConcurrency || 8) <= 4

/** 0.4 to 1: how much visual detail the device can afford right now. */
export function quality(): number {
  const chosen = getSettings().quality
  return chosen === 'high' ? 1 : chosen === 'low' ? 0.45 : level * (lowEnd() ? 0.7 : 1)
}

/** Feed every rendered frame's duration; detail drops when frames run long and recovers slowly. */
export function measureFrame(seconds: number) {
  if (seconds > 0.034) level = Math.max(0.4, level - 0.01)
  else if (seconds < 0.022) level = Math.min(1, level + 0.002)
}
