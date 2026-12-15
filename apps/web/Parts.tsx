import { useRef, useState } from 'react'
import { ChevronDown, PanelLeftClose, Search, X } from 'lucide-react'
import { catalogue, type Kind } from '../../packages/topology'
import PartArt from './PartArt'
export type Choice = Kind | 'wire'
const groups: { label: string; items: Choice[] }[] = [
  { label: 'Essentials', items: ['resistor', 'led', 'button', 'wire', 'capacitor', 'pot'] },
  { label: 'Inputs & outputs', items: ['toggle', 'ldr', 'ntc', 'rgb', 'dip', 'diode', 'encoder'] },
  { label: 'Displays & ICs', items: ['digit', 'cb8', 'cbt'] },
]
const terms: Partial<Record<Choice, string>> = {
  ldr: 'lux light sensor',
  ntc: 'temperature sensor',
  led: 'lamp red',
  pot: 'dial knob wiper variable resistor',
  encoder: 'CB-Q24 quadrature click turn knob mechanical switch detent gray code',
  cb8: 'digital chip IC DIP8 MOSI MISO',
  cbt: 'CB-T digital chip IC DIP8 i2c temperature sensor SCL SDA',
  digit: 'seven segment LED display digit common anode cathode CC CA hexadecimal decimal point',
}
const shortName: Partial<Record<Choice, string>> = {
  wire: 'Jumper wire',
  cb8: 'CB8 · SPI',
  cbt: 'CB-T · I²C',
  digit: '7-segment',
  encoder: 'Encoder',
}
export function Parts({
  onPick,
  take,
  chosen,
  close,
}: {
  onPick: (id: Choice) => void
  take?: (kind: Kind, id: number, x: number, y: number, touch: boolean) => void
  chosen?: Choice
  close: () => void
}) {
  const [query, Q] = useState(''),
    [hidden, set] = useState<string[]>([])
  const origin = useRef<{ id: number; x: number; y: number } | undefined>(undefined)
  const filter = (id: Choice) =>
    `${id} ${id === 'wire' ? 'jumper cable' : catalogue[id].join(' ')} ${terms[id] ?? ''}`
      .toLowerCase()
      .includes(query.toLowerCase())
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
      {groups.map(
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
      {!groups.some((g) => g.items.some(filter)) && <p>No matching components.</p>}
    </aside>
  )
}
