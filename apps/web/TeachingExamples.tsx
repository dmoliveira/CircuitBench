import { useState } from 'react'
import { ArrowLeftRight, Binary, Cpu, Lightbulb, SquareTerminal } from 'lucide-react'
import { dialSketches, sketches } from '../../packages/board-c3/examples'
import { profiles } from '../../packages/topology'

export default function TeachingExamples({
  dial,
  loaded,
  apply,
}: {
  dial: boolean
  loaded?: string
  apply: (source: string, name: string) => void
}) {
  const choices = dial ? dialSketches : sketches
  const icons = dial ? [SquareTerminal, Cpu, Binary] : [Lightbulb, ArrowLeftRight, SquareTerminal]
  const [chosen, choose] = useState(() =>
    Math.max(
      0,
      choices.findIndex((s) => s.source === loaded),
    ),
  )
  const sketch = choices[chosen]
  const active = loaded === sketch.source
  return (
    <div className="sketchGallery">
      <div role="group" aria-label="Teaching sketches">
        {choices.map(({ name }, i) => {
          const Icon = icons[i]
          return (
            <button key={name} aria-pressed={chosen === i} onClick={() => choose(i)}>
              <Icon aria-hidden="true" />
              {name}
            </button>
          )
        })}
      </div>
      <section key={chosen} aria-label={sketch.name}>
        <div className="eyebrow">
          {profiles.c3.engine} · {profiles.c3.logic} V · Lab {dial ? '30' : '16'}
        </div>
        <h3>{sketch.question}</h3>
        <p>{sketch.tryIt}</p>
        <details>
          <summary>Explain the result</summary>
          <p>{sketch.explain}</p>
        </details>
      </section>
      <pre aria-label={`${sketch.name} source`}>
        <code>{sketch.source}</code>
      </pre>
      <div className="applyExample">
        <p>
          {active
            ? 'This sketch is already loaded.'
            : 'Replaces code, clears the recording and powers off. Keeps your wiring.'}{' '}
          <b>Restore example</b> brings back the original sketch.
        </p>
        <button className="run" disabled={active} onClick={() => apply(sketch.source, sketch.name)}>
          {active ? 'Loaded' : 'Apply example'}
        </button>
      </div>
    </div>
  )
}
