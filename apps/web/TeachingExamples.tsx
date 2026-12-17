import { useState } from 'react'
import { ArrowLeftRight, Binary, Cpu, Lightbulb, SquareTerminal, Activity } from 'lucide-react'
import {
  dialSketches,
  printSketches,
  pwmSketches,
  sketches,
  spiSketches,
} from '../../packages/board-c3/examples'
import { profiles } from '../../packages/topology'
import type { Example } from '../../packages/topology/examples'

export default function TeachingExamples({
  starter,
  loaded,
  apply,
}: {
  starter: Example
  loaded?: string
  apply: (source: string, name: string) => void
}) {
  const { choices, icons, lab } =
    starter === 'shift'
      ? { choices: spiSketches, icons: [Binary, ArrowLeftRight, Activity], lab: 33 }
      : starter === 'print'
        ? { choices: printSketches, icons: [Lightbulb, SquareTerminal, Binary], lab: 32 }
        : starter === 'pwm'
          ? { choices: pwmSketches, icons: [Lightbulb, Activity, ArrowLeftRight], lab: 31 }
          : starter === 'pot'
            ? { choices: dialSketches, icons: [SquareTerminal, Cpu, Binary], lab: 30 }
            : { choices: sketches, icons: [Lightbulb, ArrowLeftRight, SquareTerminal], lab: 16 }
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
          {profiles.c3.engine} · {profiles.c3.logic} V · Lab {lab}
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
