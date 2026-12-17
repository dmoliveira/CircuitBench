import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { Activity, ArrowDownToLine, FileDown, Send } from 'lucide-react'
import type { Frame } from '../../packages/runtime'
import { rxLimit } from '../../packages/board-uno/serial'
import {
  completeLines,
  hexByte,
  reconstruct,
  serialCsv,
  serialDecoder,
  serialEvent,
  utf8At,
} from '../../packages/instruments/serial'
import { download } from './firmware'
import { UartFrame } from './UartFrame'

const views = ['Text', 'Hex', 'Timing'] as const
export type Monitor = {
  view: (typeof views)[number]
  selected?: number
  focusByte?: boolean
  line: string
  ending: string
}

type Props = {
  f: Frame
  idleHint?: string
  uno: boolean
  state: Monitor
  change: (next: Monitor) => void
  send: (text: string) => void
  mark?: () => void
  expanded: boolean
}

export default function Serial({
  details,
  ...props
}: Props & { details?: { index: number; expand?: () => void } }) {
  return (
    <>
      <Terminal {...props} />
      {details && <SerialDetails f={props.f} {...details} />}
    </>
  )
}

function Terminal({ f, idleHint, uno, state, change, send, mark, expanded }: Props) {
  const { view, selected, line, ending } = state
  const { serial, serialDropped, serialPort: port } = f
  const count = serial.length
  const total = serialDropped + count
  const sample = f.adc.at(-1)
  const index = selected === undefined ? count - 1 : selected - serialDropped
  const frame = expanded && view === 'Timing' && reconstruct(f, index)
  const packet = line + ending
  const full = (port?.pending ?? 0) + new TextEncoder().encode(packet).length > rxLimit
  const blocked = !port?.rx || !packet || full
  const pre = useRef<HTMLPreElement>(null)
  const [follow, Follow] = useState(true)
  useLayoutEffect(() => {
    if (follow && pre.current) pre.current.scrollTop = pre.current.scrollHeight
  }, [follow, total, view, f.paused])
  const info = !uno ? (
    'Teaching print'
  ) : f.baud && !port?.frameCycles ? (
    'Raw USART'
  ) : f.baud ? (
    <>
      {f.baud} baud<span className="portFormat"> · {port?.format}</span>
    </>
  ) : f.cycle ? (
    'Serial off'
  ) : (
    'Power off'
  )
  const waiting = !f.cycle
    ? (idleHint ?? 'Run to start the serial monitor.')
    : !uno
      ? 'Waiting for a print statement…'
      : port?.pending && f.paused
        ? 'Press Run to deliver queued bytes.'
        : !port?.tx
          ? 'The sketch has not enabled TX.'
          : 'Waiting for serial output…'
  const latest = () => {
    Follow(true)
    change({ ...state, selected: undefined })
    if (pre.current) pre.current.scrollTop = pre.current.scrollHeight
  }
  return (
    <div className="terminal">
      <div className="terminalTop">
        <span
          className="portStatus"
          title={
            !uno
              ? 'Output only · bytes in one print share a teaching tick. No UART frames.'
              : port?.frameCycles && f.baud
                ? `USART · ${port.frameCycles} ticks per frame · ${port.frameCycles / 16} µs · timestamps at transmit callbacks`
                : undefined
          }
        >
          {info}
        </span>
        <span className="serialCount">{count} B</span>
        <div className="serialViews" role="group" aria-label="Serial display">
          {views.map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                Follow(true)
                change({ ...state, view: v, selected: undefined })
              }}
            >
              {v}
            </button>
          ))}
        </div>
        {view === 'Timing' && (
          <button
            className="jumpToScope"
            title={
              !f.paused
                ? 'Pause to mark a byte on the scope'
                : !mark
                  ? 'Outside the available scope trace'
                  : 'Mark selected byte on scope'
            }
            aria-label="Mark selected byte on scope"
            disabled={!mark}
            onClick={mark}
          >
            <Activity />
            <span>Show on scope</span>
          </button>
        )}
        <button
          title="Follow latest byte"
          aria-pressed={view === 'Timing' ? selected === undefined : follow}
          onClick={latest}
        >
          <ArrowDownToLine />
        </button>
        <button
          title="Export serial CSV"
          disabled={!count}
          onClick={() => download('serial.csv', serialCsv(f), 'text/csv;charset=utf-8')}
        >
          <FileDown />
        </button>
      </div>
      {serialDropped > 0 && (
        <div className="serialGap">
          {serialDropped} older bytes outside history
          {selected != null && selected < serialDropped ? ' · selection expired' : ''}
        </div>
      )}
      {sample?.voltage === null && (
        <div className="serialGap" role="status">
          {sample.pin} floating · ADC fallback {sample.code} · see Diagnostics
        </div>
      )}
      {frame && <UartFrame packet={frame} />}
      {!uno && view === 'Timing' && serial[index] && <PrintByte f={f} index={index} />}
      {view === 'Timing' && count ? (
        <ByteTable
          f={f}
          selected={selected}
          focus={state.focusByte}
          select={(selected) => change({ ...state, selected, focusByte: false })}
        />
      ) : (
        <pre
          ref={pre}
          aria-label="Serial output"
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget
            Follow(el.scrollHeight - el.scrollTop - el.clientHeight < 3)
          }}
        >
          {!count ? (
            waiting
          ) : view === 'Hex' ? (
            serial.map((b) => hexByte(b.byte)).join(' ')
          ) : (
            <Output
              f={f}
              inspect={(selected) => change({ ...state, view: 'Timing', selected, focusByte: true })}
            />
          )}
        </pre>
      )}
      {uno && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (blocked) return
            send(packet)
            change({ ...state, line: '' })
          }}
        >
          <input
            maxLength={250}
            aria-label="Serial input"
            autoComplete="off"
            spellCheck={false}
            placeholder={port?.rx ? 'Send to RX' : 'RX off'}
            value={line}
            onChange={(e) => change({ ...state, line: e.target.value })}
          />
          {(full || !!port?.pending) && (
            <span className="pendingBytes" role="status">
              {full ? 'RX full' : `${port?.pending} B queued`}
            </span>
          )}
          <select
            aria-label="Line ending"
            value={ending}
            onChange={(e) => change({ ...state, ending: e.target.value })}
          >
            <option value="">None</option>
            <option value={'\n'}>LF</option>
            <option value={'\r'}>CR</option>
            <option value={'\r\n'}>CRLF</option>
          </select>
          <button
            disabled={blocked}
            title={f.paused ? 'Queue input until the next Run or Step' : 'Send to the receiver'}
          >
            <Send />
            Send
          </button>
        </form>
      )}
    </div>
  )
}

function PrintByte({ f, index }: { f: Frame; index: number }) {
  const u = utf8At(f.serial, index)
  const byte = f.serial[index]
  return (
    <div className="printByte" aria-live={f.paused ? 'polite' : 'off'}>
      <span>
        #{f.serialDropped + index + 1} · tick {byte.cycle}
      </span>
      {u ? (
        <>
          <b>
            {u.label !== u.point && <bdi>{u.label} </bdi>}
            {u.point}
          </b>
          <span>
            {f.serial.slice(u.start, u.start + u.length).map(({ byte }, i) => (
              <span key={i} aria-current={u.start + i === index}>
                {hexByte(byte)}
              </span>
            ))}
          </span>
          {u.length > 1 && (
            <span>
              byte {index - u.start + 1}/{u.length}
            </span>
          )}
        </>
      ) : (
        <b>0x{hexByte(byte.byte)} · no complete UTF-8</b>
      )}
    </div>
  )
}

function Output({ f, inspect }: { f: Frame; inspect: (index: number) => void }) {
  const bytes = Uint8Array.from(f.serial, (b) => b.byte)
  // Keep the live terminal plain and the paused tab order bounded. Offsets
  // come from bytes, so a UTF-8 character cannot shift a later line's link.
  const lines = f.paused ? completeLines(f, 32) : []
  if (!lines.length) return serialDecoder.decode(bytes)
  return (
    <>
      {serialDecoder.decode(bytes.subarray(0, lines[0].start))}
      {lines.map(({ start, text, ending }) => (
        <Fragment key={start}>
          {text && (
            <button
              className="lineLink"
              title={`Inspect in Timing · byte #${f.serialDropped + start + 1}`}
              onClick={() => {
                if (window.getSelection()?.isCollapsed !== false) inspect(f.serialDropped + start)
              }}
            >
              {text}
            </button>
          )}
          {ending}
        </Fragment>
      ))}
      {serialDecoder.decode(bytes.subarray(lines.at(-1)!.end + 1))}
    </>
  )
}

function SerialDetails({ f, index, expand }: { f: Frame; index: number; expand?: () => void }) {
  const port = f.serialPort
  const byte = f.serial[index]
  const e = byte && serialEvent(f.serial, index)
  const frame = reconstruct(f, index)
  return (
    <div className="readouts serialDetails">
      <div className="eyebrow">
        {e ? `${port ? 'TX byte' : 'Print byte'} #${f.serialDropped + index + 1}` : 'Serial monitor'}
      </div>
      {e && (
        <>
          <div>
            Value
            <strong>
              0x{e.hex} · {e.label}
            </strong>
          </div>
          <div>
            Tick<strong>{e.cycle}</strong>
          </div>
          <div>
            Δ<strong>{e.deltaUs == null ? '—' : `${e.deltaUs} µs`}</strong>
          </div>
        </>
      )}
      {frame && (
        <div title={`${frame.frameUs * 16} clocks per frame at the time of this write`}>
          {frame.format} frame<strong>{frame.frameUs} µs</strong>
        </div>
      )}
      <small>
        {!f.cycle ? 'Run the sketch to start.' : port ? 'TX callback times' : 'Synthetic print times'}
      </small>
      {expand && frame && (
        <button className="compare" onClick={expand}>
          Explore frame bits
        </button>
      )}
    </div>
  )
}

// Keep a long capture scrollable without mounting thousands of controls
// for every display frame. Rows and selection use absolute event numbers.
const rowHeight = 24
function ByteTable({
  f,
  selected,
  focus,
  select,
}: {
  f: Frame
  selected?: number
  focus?: boolean
  select: (n?: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [start, setStart] = useState(0)
  const [height, setHeight] = useState(0)
  const end = start + Math.ceil(height / rowHeight) + 8
  const bytes = f.serial
  const first = f.serialDropped
  const last = first + bytes.length - 1
  const active = selected ?? last
  const expired = active < first
  const reveal = (n: number) => {
    const el = box.current!
    const y = (n - first) * rowHeight
    if (y < el.scrollTop) el.scrollTop = y
    if (y + rowHeight > el.scrollTop + el.clientHeight) el.scrollTop = y + rowHeight - el.clientHeight
    setStart(Math.max(0, Math.floor(el.scrollTop / rowHeight) - 4))
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (!expired) reveal(active)
  }, [active, first, expired, height])
  // Entering Timing from a line or the guide should immediately support
  // the arrow keys, even if the guide just closed or this panel loaded late.
  useLayoutEffect(() => {
    if (focus) {
      box.current?.focus({ preventScroll: true })
      select(selected)
    }
  }, [focus, select, selected])
  return (
    <div className="byteTable">
      <div className="byteRow byteHead">
        <span>Time (ms)</span>
        <span>Δ (µs)</span>
        <span>Hex</span>
        <span>Dec</span>
        <span>ASCII</span>
      </div>
      <div
        ref={box}
        className="byteList"
        role="listbox"
        aria-label={f.serialPort ? 'Transmit callbacks' : 'Teaching print events'}
        tabIndex={0}
        aria-activedescendant={
          !expired && active - first >= start && active - first < end ? `tx-${active}` : undefined
        }
        onScroll={(e) => {
          const el = e.currentTarget
          setStart(Math.max(0, Math.floor(el.scrollTop / rowHeight) - 4))
          if (selected == null && el.scrollTop + el.clientHeight < el.scrollHeight - 2)
            select(first + Math.max(0, Math.floor((el.scrollTop + el.clientHeight) / rowHeight) - 1))
        }}
        onKeyDown={(e) => {
          if (!['ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape'].includes(e.key)) return
          e.stopPropagation()
          e.preventDefault()
          const index =
            e.key === 'Home'
              ? first
              : e.key === 'End' || e.key === 'Escape'
                ? last
                : Math.min(last, Math.max(first, active + (e.key === 'ArrowUp' ? -1 : 1)))
          select(e.key === 'Escape' ? undefined : index)
          reveal(index)
        }}
      >
        <div style={{ height: bytes.length * rowHeight, paddingTop: start * rowHeight }}>
          {bytes.slice(start, end).map((_, i) => {
            const n = first + start + i
            const e = serialEvent(bytes, start + i)
            return (
              <div
                key={n}
                id={`tx-${n}`}
                role="option"
                aria-selected={n === active}
                aria-posinset={start + i + 1}
                aria-setsize={bytes.length}
                aria-label={`Byte ${n + 1}, ${e.ms} ms, hex ${e.hex}, decimal ${e.byte}, ${e.label}${e.deltaUs !== undefined ? `, delta ${e.deltaUs} µs` : ''}`}
                className="byteRow"
                style={{ height: rowHeight }}
                title={`#${n + 1} · ${e.cycle} ticks · ${e.ms} ms`}
                onClick={() => {
                  select(n)
                  box.current?.focus({ preventScroll: true })
                }}
              >
                <span>{e.ms}</span>
                <span>{e.deltaUs ?? '—'}</span>
                <span>{e.hex}</span>
                <span>{e.byte}</span>
                <span>{e.label}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
