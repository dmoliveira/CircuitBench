import { useState } from 'react'
import { ChevronDown, PanelLeftClose, Search, X } from 'lucide-react'
import { catalogue, type Kind } from '../../packages/topology'
import PartArt from './PartArt'
export type Choice = Kind | 'wire'
const groups: { label: string; items: Choice[] }[] = [
  { label: 'Essentials', items: ['resistor', 'led', 'button', 'wire', 'capacitor', 'pot'] },
  { label: 'Inputs & outputs', items: ['toggle', 'ldr', 'ntc', 'rgb', 'dip', 'diode'] },
]
export function Parts({
  onPick,
  chosen,
  close,
}: {
  onPick: (id: Choice) => void
  chosen?: Choice
  close: () => void
}) {
  const [query, Q] = useState(''),
    [hidden, set] = useState<string[]>([])
  const filter = (id: Choice) =>
    `${id} ${id === 'wire' ? 'jumper cable' : catalogue[id].join(' ')} ${id === 'ldr' ? 'lux light sensor' : id === 'ntc' ? 'temperature sensor' : id === 'led' ? 'lamp red' : ''}`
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
                      draggable={id !== 'wire'}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('kind', id)
                        e.dataTransfer.setData('part-' + id, '1')
                      }}
                      onClick={() => onPick(id)}
                    >
                      <PartArt kind={id} />
                      {id === 'wire' ? 'Jumper wire' : catalogue[id][0]}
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
