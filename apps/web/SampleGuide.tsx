import { ChevronRight, Cpu } from 'lucide-react'
import { adcNote, freshConversion } from '../../packages/instruments/adc'
import type { Frame } from '../../packages/runtime/frame'
import type { Part } from '../../packages/topology'
import { condition } from './conditions'
import { ranges, setting } from './LiveControl'
import { Presets } from './Presets'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './sampleGuide.css'

export type SampleTools = ReadingTools & {
  show: (index?: number) => void
}
type Props = SampleTools & {
  part: Part
  f: Frame
  set: (id: string, value: number) => void
  select: (id: string) => void
}

export default function SampleGuide({ part, f, set, select, log, show, pending, stale }: Props) {
  const range = ranges[part.kind]
  const value = setting(part, f)
  const live = f.reading.volts.A0
  const blocked = waiting(f, pending, stale) ?? (!f.cycle ? 'Choose a setting, then Run.' : undefined)
  const held = blocked ? undefined : freshConversion(f, 'A0')
  const sample = held?.voltage != null ? held : undefined
  const status =
    blocked ??
    (held?.voltage === null
      ? 'Floating at hold. Check the A0 wire.'
      : f.paused
        ? 'Run for a new A0 sample.'
        : 'Waiting for an A0 sample…')
  function record() {
    if (!sample) return
    log(`${condition(part, f)} · ${adcNote(sample)} · hold tick ${sample.cycle}`)
  }
  function bits() {
    if (!sample) return
    // Follow the latest conversion in the starter sketch. In multichannel
    // firmware a different channel may have completed more recently.
    show(sample === f.adc.at(-1) ? undefined : f.adcDropped + f.adc.lastIndexOf(sample) + 1)
  }
  return (
    <section className="sampleGuide readingGuide" aria-label="Sample A0">
      {range && (
        <div className="inputRange">
          <button className="sampleInput" onClick={() => select(part.id)} title={`Inspect ${part.id}`}>
            {part.id} · {range.name}
            <strong>
              {value} {range.unit} <ChevronRight />
            </strong>
          </button>
          <Presets part={part} value={value} set={set} />
        </div>
      )}
      <div className="sampleReadout" role="status">
        {!blocked && (
          <div>
            A0 now
            <strong>{live == null ? 'Floating' : `${live.toFixed(6)} V`}</strong>
          </div>
        )}
        {sample?.voltage != null ? (
          <div title={`Hold tick ${sample.cycle} · Ready tick ${sample.ready}`}>
            ADC hold
            <strong>{sample.voltage.toFixed(6)} V</strong>
            <b>→ {sample.code}</b>
          </div>
        ) : (
          <p>{status}</p>
        )}
      </div>
      <div className="sampleActions">
        <ReadingLog
          label="Log sample"
          title="Add setting and sample to lab notes"
          changeTick={f.changeTick}
          record={sample ? record : undefined}
        />
        <button disabled={!sample} onClick={bits}>
          <Cpu /> See bits
        </button>
      </div>
    </section>
  )
}
