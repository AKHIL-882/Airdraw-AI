import { useSyncExternalStore } from 'react'
import { setVolume } from './audio/engine'

export interface AppSettings {
  /** Use the larger vision model for exact subtypes (one-time download of about 150 MB). */
  smart: boolean
  volume: number
  quality: 'auto' | 'high' | 'low'
  playerName: string
  avatar: string
}

const KEY = 'airdraw.settings.v1'
const DEFAULTS: AppSettings = { smart: false, volume: 0.6, quality: 'auto', playerName: 'Player', avatar: '🦊' }

function read(): AppSettings {
  try {
    return { ...DEFAULTS, ...JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

let current = read()
const listeners = new Set<() => void>()

export const getSettings = () => current

export function updateSettings(patch: Partial<AppSettings>) {
  current = { ...current, ...patch }
  if (patch.volume !== undefined) setVolume(patch.volume)
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Preferences are optional.
  }
  listeners.forEach((l) => l())
}

export function useSettings() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSettings,
  )
}
