import { EXPRESSIONS } from '../face/expressions'
import { GESTURES } from '../magic/catalog'
import { BALLS } from '../ninja/balls'
import type { ModuleId } from './modules'

const BLASTER = [
  ['👉', 'Finger gun', 'Thumb up and index out arms the blaster; drop your thumb to fire'],
  ['☝️', 'Point', 'Aim the crosshair at an opponent'],
  ['🤏', 'Pinch', 'Charge a big shot; open your fingers to release it'],
  ['✋', 'Open palm', 'Energy shield while your palm is open'],
  ['✊', 'Closed fist', 'Reload'],
  ['🙌', 'Both palms forward', 'Special energy wave'],
]

const NINJA = [
  ['🤲', 'Hands together', 'Hold both hands close to form a ball'],
  ['↩️', 'Pull back', 'Move your hands away from the camera to charge faster'],
  ['💨', 'Push forward', 'Move your hands quickly toward the camera to throw'],
]

export default function Gallery({ onTry }: { onTry: (module: ModuleId) => void }) {
  const groups: { module: ModuleId; title: string; rows: string[][] }[] = [
    { module: 'draw', title: 'Air Drawing', rows: [['☝️', 'Index finger up', 'Draw'], ['✊', 'Curl the finger', 'Lift the pen'], ['✋', 'Hold an open palm', 'Finish the drawing']] },
    { module: 'magic', title: 'Gesture Magic', rows: GESTURES.map((g) => [g.emoji, g.name, g.howTo]) },
    { module: 'face', title: 'Face shapes', rows: EXPRESSIONS.map((e) => [e.emoji, e.name, 'Hold the face shape briefly']) },
    { module: 'arena', title: 'Battle Arena', rows: BLASTER },
    { module: 'ninja', title: 'Ninja Magic', rows: [...NINJA, ...BALLS.map((b) => [b.emoji, b.name, 'Choose it before charging'])] },
  ]
  return (
    <section className="pointer-events-auto absolute inset-0 overflow-y-auto px-3 pb-6 pt-[calc(var(--top,4rem)+0.5rem)]" aria-label="Gesture Gallery">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-xl font-bold">📖 Gesture Gallery</h2>
        {groups.map((group) => (
          <div key={group.title} className="glass mt-3 rounded-3xl p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-bold">{group.title}</h3>
              <button className="btn btn-primary" onClick={() => onTry(group.module)}>
                Try it →
              </button>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {group.rows.map(([icon, name, how]) => (
                <li key={name} className="flex gap-2 text-sm">
                  <span className="text-2xl">{icon}</span>
                  <span>
                    <b>{name}</b>
                    <span className="block text-xs text-white/60">{how}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
