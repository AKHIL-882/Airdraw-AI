import { CATALOG, type ObjectDef } from '../objects/catalog'

export default function Playground({ onOpen }: { onOpen: (object: ObjectDef) => void }) {
  return (
    <section className="pointer-events-auto absolute inset-0 overflow-y-auto px-3 pb-6 pt-[calc(var(--top,4rem)+0.5rem)]" aria-label="3D Object Playground">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-xl font-bold">🧊 3D Object Playground</h2>
        <p className="mb-3 text-sm text-white/60">Pick an object to animate, move, resize and hear it. No drawing needed.</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {CATALOG.map((o) => (
            <button key={o.id} className="btn glass flex flex-col items-center gap-1 !py-3" onClick={() => onOpen(o)}>
              <span className="text-3xl">{o.emoji}</span>
              <span className="text-xs">{o.name}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
