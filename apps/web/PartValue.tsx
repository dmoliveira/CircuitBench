import { useId, useMemo, useRef, useState } from 'react'
import { catalogue, valueLimits, type Kind, type Part } from '../../packages/topology'
import { resistorCode } from '../../packages/scene/resistor'
import { parsePartValue, valueExample } from './partValues'

const names: Partial<Record<Kind, string>> = {
  cbt: 'Base address',
  cb8: 'Preload',
  rgb: 'Red forward knee',
  led: 'Forward knee',
  diode: 'Forward knee',
  digit: 'Forward knee',
  digitCA: 'Forward knee',
  capacitor: 'Capacitance',
  ldr: 'Resistance at 10 lx',
  ntc: 'Resistance at 25 °C',
  pot: 'End-to-end resistance',
  button: 'Closed contact resistance',
  toggle: 'Closed contact resistance',
  dip: 'Closed contact resistance',
  encoder: 'Closed contact resistance',
}

function BandKey({ value }: { value: number }) {
  const code = resistorCode(value)
  if (!code) return <span>Custom value · no exact marking in this band set.</span>
  return (
    <details className="bandKey">
      <summary>Read the {code.bands.length} colour bands</summary>
      <div>
        {code.bands.map(({ name, ink }, i) => (
          <span key={i}>
            <i style={{ background: ink }} />
            {name}
            <b>
              {code.figures[i] ??
                (i === code.figures.length ? `×${code.multiplier}` : `±${code.tolerance}%`)}
            </b>
          </span>
        ))}
      </div>
      <p>
        {code.figures} × {code.multiplier} = <b>{value} Ω</b>. The last band shows a typical tolerance.
        The simulation uses the exact value.
      </p>
    </details>
  )
}

type Props = { part: Part; apply: (value: number) => void }
export function PartValue(props: Props) {
  const { kind, value } = props.part
  // Reset the text on a committed edit, but let learners keep the band
  // key open while comparing two component values.
  return (
    <div className="partValue">
      <ValueField key={value} {...props} />
      {kind === 'resistor' && <BandKey value={value} />}
    </div>
  )
}

function ValueField({ part, apply }: Props) {
  const { kind, value } = part
  const unit = catalogue[kind][3]
  const { min, max, integer } = valueLimits(kind)
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, change] = useState(String(value))
  const [submitted, submit] = useState(false)
  const parsed = useMemo(() => parsePartValue(kind, text), [kind, text])
  const error = submitted && parsed.error
  const show = (n: number) =>
    integer ? `${n} · 0x${n.toString(16).toUpperCase().padStart(2, '0')}` : `${n} ${unit}`
  function revert() {
    change(String(value))
    submit(false)
  }
  function commit() {
    if (parsed.value == null) return submit(true)
    if (parsed.value === value) return revert()
    apply(parsed.value)
  }
  return (
    <>
      <label htmlFor={id}>
        {names[kind] ?? 'Resistance'} · {unit}
      </label>
      <input
        id={id}
        ref={input}
        type="text"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="done"
        value={text}
        aria-invalid={!!error}
        aria-describedby={`${id}-limits ${id}-hint`}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') {
            e.preventDefault()
            revert()
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (parsed.error) submit(true)
            else e.currentTarget.blur()
          }
        }}
        onBlur={commit}
      />
      <div id={`${id}-limits`} className="valueLimits">
        <span>
          Allowed · {min}–{String(max).replace(/\B(?=(\d{3})+$)/g, ' ')}
          {integer ? ' · whole numbers' : ` ${unit}`}
        </span>
        <span>
          In circuit · <b>{show(value)}</b>
        </span>
      </div>
      <div id={`${id}-hint`} className="valueHint">
        {error ? (
          <div role="alert">
            <b>Not applied.</b> {error}{' '}
            <button
              onClick={() => {
                revert()
                input.current?.focus()
              }}
            >
              Restore {show(value)}
            </button>
          </div>
        ) : parsed.value != null && text !== String(value) ? (
          <span role="status">Enter or Tab → {show(parsed.value)}</span>
        ) : (
          <>Try {valueExample(kind)}.</>
        )}
      </div>
    </>
  )
}
