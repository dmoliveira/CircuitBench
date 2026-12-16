import { useMemo, useState } from 'react'
import { component, type Circuit, type Kind, type Topology } from '../../packages/topology'
import { footprint, leadNames } from '../../packages/topology/placement'

type Props = {
  c: Circuit
  t: Topology
  kind?: Kind
  angle: number
  moving: string
  probe: boolean
  initial: [string, string]
  submit: (start: string, end: string) => void
  highlight: (pin: string) => void
  message: string
}

export default function SocketPicker({
  c,
  t,
  kind,
  angle,
  moving,
  probe,
  initial,
  submit,
  highlight,
  message,
}: Props) {
  const [fields, change] = useState(initial)
  const [focus, setFocus] = useState(0)
  const [start, end] = fields.map((s) => s.trim())
  const wire = !kind && !probe
  const id = focus ? end : start
  const valid = (pin: string) => Object.hasOwn(t.holes, pin)
  const socket = valid(id) ? t.holes[id] : undefined
  const options = useMemo(() => Object.keys(t.holes).map((k) => <option value={k} key={k} />), [t])
  const placement = useMemo(() => {
    if (!kind) return
    const part = c.parts.find((p) => p.id === moving) ?? component(c, kind)
    return { part, shape: footprint(t, part, angle), labels: leadNames(kind) }
  }, [c, kind, moving, t, angle])
  const seat = placement && socket && placement.shape.at(socket)
  const busy = (pin: string) => !probe && t.used.has(pin) && t.used.get(pin) !== moving
  const strip = socket && Object.values(t.holes).filter((s) => s.strip === socket.strip)
  function issue() {
    for (const pin of wire ? [start, end] : [start]) {
      if (!pin) continue
      if (!valid(pin)) return `No socket “${pin}”. Check the row and column.`
      if (busy(pin)) return `${pin} holds ${t.used.get(pin)}. Choose a free socket.`
    }
    if (placement && start) {
      if (!seat) return 'The leads do not all fit. Try another breadboard hole or rotate the part.'
      if (seat.blocked) return `${seat.blocked} holds ${t.used.get(seat.blocked)}. Try another position.`
    }
    if (wire && start && start === end) return 'Choose two different sockets.'
  }
  const error = issue()
  function update(i: number, value: string) {
    change(i ? [fields[0], value] : [value, fields[1]])
    setFocus(i)
    highlight(value.trim())
  }
  return (
    <form
      className="modalBody socketForm"
      onSubmit={(e) => {
        e.preventDefault()
        if (!error && start && (!wire || end)) submit(start, end)
      }}
    >
      <datalist id="names">{options}</datalist>
      <div className="socketFields">
        {fields.slice(0, wire ? 2 : 1).map((value, i) => (
          <label key={i}>
            {i ? 'End socket' : 'Start socket'}
            <input
              list="names"
              placeholder={i ? 'c10' : placement ? 'b6' : 'D8 or a10'}
              required
              maxLength={16}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-describedby="socketHelp"
              value={value}
              onFocus={() => {
                setFocus(i)
                highlight(value.trim())
              }}
              onChange={(e) => update(i, e.target.value)}
            />
          </label>
        ))}
      </div>
      <div id="socketHelp">
        <p>
          Case matters: <b>a1</b> is on the breadboard{c.board === 'uno' ? ', A1 is on the Uno' : ''}.
        </p>
        {socket && strip && (
          <div className="stripPicker">
            <b>
              {socket.header
                ? 'Board terminal'
                : strip.length === 5
                  ? 'Same metal clip'
                  : 'Same rail section'}
              {' · '}
              {focus ? 'end' : 'start'}
            </b>
            <div>
              {strip.map(({ id: pin }) => (
                <button
                  key={pin}
                  type="button"
                  aria-pressed={id === pin}
                  disabled={busy(pin)}
                  onClick={() => update(focus, pin)}
                >
                  {pin}
                  {t.used.has(pin) && <small>{t.used.get(pin)}</small>}
                </button>
              ))}
            </div>
          </div>
        )}
        {seat && placement && (
          <p className="footprint">
            {placement.part.id} ·{' '}
            {seat.pins.map((pin, i) => `${placement.labels[i]} → ${pin}`).join(' · ')}
          </p>
        )}
        {wire && start && end && !error && t.net(start) === t.net(end) && (
          <p>These sockets are already on the same conductor. A jumper adds a second path.</p>
        )}
        <p role="status">{error || message}</p>
      </div>
      <button className="run" disabled={!!error || !start || (wire && !end)}>
        {kind ? 'Place' : probe ? 'Measure' : 'Connect'}
      </button>
    </form>
  )
}
