import { useRef, useState } from 'react'
import { ChevronDown, PanelLeftClose, Search, X } from 'lucide-react'
import { catalogue, type Kind } from '../../packages/topology'
import PartArt from './PartArt'
import { ClipDiagram } from './Continuity'
import { FirstKit } from './FirstBuild'
import type { BuildPlan } from '../../packages/lessons/firstBuild'
import { partTerms } from './partTerms'
export type Choice = Kind | 'wire'
const groups: { label: string; items: Choice[] }[] = [
  { label: 'Essentials', items: ['resistor', 'led', 'button', 'wire', 'capacitor', 'pot'] },
  { label: 'Inputs & outputs', items: ['toggle', 'ldr', 'ntc', 'rgb', 'dip', 'diode', 'encoder'] },
  { label: 'Displays & ICs', items: ['digit', 'cb8', 'cbt'] },
]
const shortName: Partial<Record<Choice, string>> = {
  wire: 'Jumper wire',
  cb8: 'CB8 · SPI',
  cbt: 'CB-T · I²C',
  digit: '7-segment',
  encoder: 'Encoder',
}
export default function Parts({
  firstGuide,
  plan,
  onPick,
  take,
  chosen,
  close,
}: {
  firstGuide: boolean
  plan?: BuildPlan
  onPick: (id: Choice) => void
  take?: (kind: Kind, id: number, x: number, y: number, touch: boolean) => void
  chosen?: Choice
  close: () => void
}) {
  const [query, Q] = useState(''),
    [hidden, set] = useState<string[]>([])
  const origin = useRef<{ id: number; x: number; y: number } | undefined>(undefined)
  const term = query.trim().toLowerCase()
  const [all, reveal] = useState(false)
  const kit = firstGuide && !all && !term
  const board =
    term.length >= 3 &&
    'breadboard bread board protoboard spring clip split rail continuity'.includes(term)
  const filter = (id: Choice) =>
    `${id} ${id === 'wire' ? 'jumper wire' : catalogue[id].join(' ')} ${partTerms[id] ?? ''}`
      .toLowerCase()
      .includes(term)
  return (
    <aside className="parts pane">
      <div className="panelTitle">
        Components
        <button title="Hide components" onClick={close}>
          <PanelLeftClose />
        </button>
      </div>
      <label className="search">
        <Search />
        <input
          value={query}
          placeholder="Search parts…"
          aria-label="Search parts"
          onChange={(e) => Q(e.target.value)}
        />
        {query && (
          <button onClick={() => Q('')} title="Clear search">
            <X />
          </button>
        )}
      </label>
      {board && (
        <section className="boardHelp">
          <h3>Breadboard</h3>
          <p>
            The cream board is already on the bench. Each clip joins five holes. The gap separates the
            clips.
          </p>
          <ClipDiagram />
          <a href="./?lab=2" target="_blank" rel="noopener">
            02 · Hidden metal ↗<small>Try continuity in a new tab</small>
          </a>
        </section>
      )}
      {firstGuide && !term && all && (
        <button className="allParts" aria-expanded="true" onClick={() => reveal(false)}>
          Show lab kit <ChevronDown />
        </button>
      )}
      {(kit ? [{ label: 'Lab 01 kit', items: groups[0].items.slice(0, 4) }] : groups).map(
        ({ label, items }) =>
          items.some(filter) && (
            <section key={label}>
              <button
                className={'category ' + (hidden.includes(label) ? 'fold' : '')}
                onClick={() =>
                  set(hidden.includes(label) ? hidden.filter((x) => x !== label) : [...hidden, label])
                }
              >
                {label}
                <ChevronDown />
              </button>
              {(!hidden.includes(label) || query) && (
                <div className="partGrid">
                  {items.filter(filter).map((id) => (
                    <button
                      key={id}
                      title={id === 'wire' ? 'Connect two sockets' : `Place ${catalogue[id][0]}`}
                      className={'part ' + (chosen === id ? 'active' : '')}
                      onPointerDown={(e) => {
                        if (!take || id === 'wire' || !e.isPrimary || e.button !== 0) return
                        origin.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
                        e.currentTarget.setPointerCapture(e.pointerId)
                      }}
                      onPointerMove={(e) => {
                        const start = origin.current
                        if (!start || !take || start.id !== e.pointerId || id === 'wire') return
                        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return
                        origin.current = undefined
                        take(id, e.pointerId, e.clientX, e.clientY, e.pointerType === 'touch')
                      }}
                      onLostPointerCapture={() => {
                        origin.current = undefined
                      }}
                      onPointerUp={() => {
                        origin.current = undefined
                      }}
                      onClick={() => onPick(id)}
                    >
                      <PartArt kind={id} />
                      {shortName[id] ?? (id !== 'wire' && catalogue[id][0])}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ),
      )}
      {kit && (
        <>
          <button className="allParts" aria-expanded="false" onClick={() => reveal(true)}>
            All components <ChevronDown />
          </button>
          <FirstKit plan={plan} />
        </>
      )}
      {!board && !groups.some((g) => g.items.some(filter)) && <p>No matching components.</p>}
    </aside>
  )
}
