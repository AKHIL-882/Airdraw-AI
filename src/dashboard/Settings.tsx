import { useState } from 'react'
import { playSound, unlockAudio } from '../audio/engine'
import { updateSettings, useSettings, type AppSettings } from '../settings'

export default function Settings({ onCleared }: { onCleared: () => void }) {
  const settings = useSettings()
  const [cleared, setCleared] = useState(false)

  /** Removes everything this app saved in the browser, including downloaded models. */
  const clearData = async () => {
    if (!window.confirm('Delete your history, custom gestures, preferences and downloaded AI models from this browser?')) return
    for (const key of Object.keys(localStorage)) if (key.startsWith('airdraw')) localStorage.removeItem(key)
    for (const key of await caches.keys()) if (key.startsWith('airdraw') || key.startsWith('transformers')) await caches.delete(key)
    updateSettings({ smart: false, volume: 0.6, quality: 'auto', playerName: 'Player', avatar: '🦊' })
    onCleared()
    setCleared(true)
  }

  return (
    <section className="pointer-events-auto absolute inset-0 overflow-y-auto px-3 pb-6 pt-[calc(var(--top,4rem)+0.5rem)]" aria-label="Settings">
      <div className="glass mx-auto flex max-w-md flex-col gap-4 rounded-3xl p-5 text-sm">
        <h2 className="text-xl font-bold">⚙️ Settings</h2>
        <label>
          Sound volume
          <input type="range" className="w-full accent-cyan-400" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => updateSettings({ volume: Number(e.target.value) })} />
        </label>
        <button
          className="btn"
          onClick={() => {
            unlockAudio()
            playSound('chime')
          }}
        >
          🔊 Test sound
        </button>
        <label className="flex items-center justify-between gap-2">
          Visual quality
          <select className="rounded-xl bg-slate-800 px-3 py-2" value={settings.quality} onChange={(e) => updateSettings({ quality: e.target.value as AppSettings['quality'] })}>
            <option value="auto">Automatic</option>
            <option value="high">High</option>
            <option value="low">Low (slower phones)</option>
          </select>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" checked={settings.smart} onChange={(e) => updateSettings({ smart: e.target.checked })} />
          <span>
            Smart AI for exact subtypes
            <span className="block text-xs text-white/60">Downloads about 150 MB once. Drawings stay on this device.</span>
          </span>
        </label>
        <button className="btn" onClick={clearData}>
          🗑 Clear saved data
        </button>
        {cleared && <p role="status">Saved data cleared.</p>}
        <p className="text-xs text-white/50">Camera video and faces are processed on this device and are never stored or uploaded.</p>
      </div>
    </section>
  )
}
