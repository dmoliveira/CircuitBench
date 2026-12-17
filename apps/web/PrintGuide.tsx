import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { hexByte, utf8At } from '../../packages/instruments/serial'
import { compareLines, printLines, printResult, type PrintLine } from '../../packages/lessons/print'
import type { Frame } from '../../packages/runtime/frame'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './printGuide.css'

export type PrintTools = ReadingTools & {
  step: () => void
  inspect: (index: number) => void
  active?: number
  choose: (from: number) => void
}

const pageSize = 8

function Bytes({ f, row, inspect }: { f: Frame; row: PrintLine; inspect: PrintTools['inspect'] }) {
  const [offset, turn] = useState(0)
  const end = Math.min(row.data.length, offset + pageSize)
  return (
    <div className="printBytes">
      <div className="printRange">
        {row.data.length > pageSize && (
          <button aria-label="Previous bytes" disabled={!offset} onClick={() => turn(offset - pageSize)}>
            <ChevronLeft />
          </button>
        )}
        <span>
          #{row.from + offset}–{row.from + end - 1} · Tap for Timing
        </span>
        {row.data.length > pageSize && (
          <button aria-label="Next bytes" disabled={end === row.data.length} onClick={() => turn(end)}>
            <ChevronRight />
          </button>
        )}
      </div>
      <div className="byteTiles" role="group" aria-label="Inspect a byte in Timing">
        {Array.from(row.data.subarray(offset, end), (byte, i) => {
          const index = row.start + offset + i
          const u = utf8At(f.serial, index)
          const position = u && u.length > 1 ? ` ${index - u.start + 1}/${u.length}` : ''
          const label = u ? u.label + position : 'Raw'
          const hex = hexByte(byte)
          return (
            <button
              key={index}
              className={byte < 32 ? 'control' : undefined}
              aria-label={`Inspect byte ${f.serialDropped + index + 1} · 0x${hex} · ${label}`}
              title={`${u?.point ?? 'No complete UTF-8'} · tick ${f.serial[index].cycle}`}
              onClick={() => inspect(index)}
            >
              <b>{hex}</b>
              <bdi>{label}</bdi>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function PrintGuide({
  f,
  step,
  inspect,
  active,
  choose,
  pending,
  stale,
  log,
}: PrintTools & { f: Frame }) {
  const blocked = waiting(f, pending, stale)
  const running = !!f.cycle && !f.paused
  const rows = blocked ? [] : printLines(f)
  const row = rows.find((r) => r.from === active) ?? rows[0]
  const result = row && printResult(row)
  const status =
    blocked ??
    (!f.cycle
      ? 'Step to compare two lines.'
      : running
        ? 'Pause to inspect the latest lines.'
        : !f.printModel
          ? 'Use Serial.begin(115200) in setup first.'
          : !row
            ? 'Waiting for a complete line. End with LF or println().'
            : (compareLines(rows) ?? 'One complete line'))
  return (
    <section className="printGuide readingGuide" aria-label="Serial byte experiment">
      <div className="printSetup">
        <div className="printActions">
          <button aria-disabled={!!blocked || running} onClick={() => !blocked && !running && step()}>
            Step 1 ms
          </button>
          <ReadingLog
            label="Log line"
            title="Add the selected line’s counts, tick span and hex to lab notes"
            record={
              result
                ? () =>
                    log(
                      `${result.source} · ${result.value} · ${result.detail} · ends at tick ${result.tick}`,
                    )
                : undefined
            }
            changeTick={row?.to ?? 0}
          />
        </div>
        <strong role="status">{status}</strong>
        {row ? (
          <div className="printLines" role="group" aria-label="Complete lines">
            {rows.map((r, i) => (
              <button key={r.from} aria-pressed={row === r} onClick={() => choose(r.from)}>
                <b>{i === rows.length - 1 ? 'Latest' : 'Earlier'}</b>
                {printResult(r).value}
              </button>
            ))}
          </div>
        ) : (
          !f.cycle && (
            <p>
              In UTF-8 a single symbol can take several bytes. Look for the invisible bytes at the end of
              a line.
            </p>
          )
        )}
      </div>
      <div className="printInspection">
        {row && (
          <p>
            {row.points == null ? 'Non-UTF-8' : `${row.points} code point${row.points === 1 ? '' : 's'}`}{' '}
            + {row.ending}
            <br />
            Ticks {row.first} → {row.last} · <b>Δ {row.last - row.first}</b>
          </p>
        )}
        {row && <Bytes key={row.from} {...{ f, row, inspect }} />}
        <p>Bytes in one call share a teaching tick. No UART bit timing.</p>
      </div>
    </section>
  )
}
