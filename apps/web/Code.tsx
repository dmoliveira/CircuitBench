import { useEffect, useRef, useState } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import { cpp } from '@codemirror/lang-cpp'
import { oneDark } from '@codemirror/theme-one-dark'
import { Download, Upload } from 'lucide-react'
import { codeMode, download, executable, teachingProgram, type Program } from './firmware'
import { request } from './companionApi'
import { parseHex } from '../../packages/board-uno/hex'
import { TeachingC3, TeachingError, teachingPinRange } from '../../packages/board-c3'
import { c3Ledc } from '../../packages/board-c3/ledc'
import { c3Spi } from '../../packages/board-c3/spi'
import { profiles, type Board } from '../../packages/topology'
import { sha } from '../../packages/schema/project'
import { useRevision } from './useRevision'

type Props = {
  program: Program
  draft: string
  write: (text: string) => void
  load: () => void
  reset: () => void
  revert: () => void
  recover?: () => void
  board: Board
  examples: () => void
  compiler: boolean
  blank: boolean
  help: boolean
  showHelp: (open: boolean) => void
  compiled: (program: Program) => void
}

function Instructions({ board, compiler }: Pick<Props, 'board' | 'compiler'>) {
  if (profiles[board].teaching)
    return (
      <>
        <p>
          Use <code>void setup()</code> followed by <code>void loop()</code>. Write one or more
          statements in the loop. End each with a semicolon. Choose <b>Apply teaching sketch</b>, then
          Run. A rejected edit stays in the editor. Choose <b>Examples</b> to preview a different sketch.
        </p>
        <ul>
          <li>
            GPIO {teachingPinRange}. Set INPUT, INPUT_PULLUP or OUTPUT with <code>pinMode</code>.
          </li>
          <li>
            Write HIGH, LOW, 1, 0, <code>digitalRead(5)</code> or its inverse with{' '}
            <code>digitalWrite</code>.
          </li>
          <li>
            <code>delay(10)</code> waits 10 simulated ms. Use a whole number from 0 to 999999.
          </li>
          <li>
            <code>Serial.println</code> prints a quoted message, <code>millis()</code> or a pin reading.
            Without <code>begin</code>, backslashes are literal.
          </li>
          <li>
            Lab 32: put <code>Serial.begin(115200);</code> once in setup before printing to enable
            escapes (<code>{String.raw`\n \r \t \" \\`}</code>), decimal integers and raw bytes.{' '}
            <code>Serial.print(65)</code> sends the digits 6 and 5, <code>Serial.write(65)</code> sends A
            and <code>Serial.println()</code> adds CRLF. Output only. Each call shares a teaching tick,
            with no UART timing.
          </li>
          <li>
            Lab 30: use <code>analogRead(0)</code> to sample IO0, or{' '}
            <code>Serial.println(analogRead(0))</code> to print it too. Raw 12-bit codes, 0–2.5 V at
            fixed 11 dB. No millivolt calibration.
          </li>
          <li>
            Lab 31: call <code>ledcAttach(4, 1000, 8)</code> once in setup, then{' '}
            <code>ledcWrite(4, 128)</code> for half duty. IO4 only, {c3Ledc.frequencies.join(', ')} Hz,{' '}
            {c3Ledc.minBits}–{c3Ledc.maxBits} bits. At 8 bits, 0 is off and 255 is fully on. Omit pinMode
            for IO4.
          </li>
          <li>
            SPI: set IO7 to OUTPUT and HIGH before <code>SPI.begin(4, 5, 6, 7)</code> in setup. These are
            SCK, MISO, MOSI and CS. Use{' '}
            <code>SPI.beginTransaction(SPISettings(100000, MSBFIRST, SPI_MODE0))</code>, drive IO7 LOW,
            then try <code>Serial.write(SPI.transfer(0xA6))</code>. Return IO7 HIGH and call{' '}
            <code>SPI.endTransaction()</code>. Choose {c3Spi.frequencies.join(', ')} Hz, MSBFIRST or
            LSBFIRST, modes 0–3. IO4 cannot also drive LEDC.
          </li>
        </ul>
        <p>
          Teaching events only. The optional <code>#include &lt;SPI.h&gt;</code> header loads no files.
          No variables, control blocks, external libraries or wireless APIs.
        </p>
      </>
    )
  return (
    <>
      {compiler && (
        <p>
          Choose <b>Compile Uno</b>. Once the new HEX is loaded, press Run.
        </p>
      )}
      <p>
        {compiler ? 'For an external build, ' : 'The hosted lab runs an Uno application HEX. '}
        Download <b>Source</b> and save it as <code>Sketch/Sketch.ino</code>. Compile for Arduino Uno in
        the Arduino IDE using <b>Sketch → Export Compiled Binary</b>, or with Arduino CLI:
      </p>
      <code className="buildCommand">
        arduino-cli compile --fqbn arduino:avr:uno --output-dir build Sketch
      </code>
      <p>
        Choose <b>Import HEX</b> and select <code>Sketch.ino.hex</code> without the bootloader. Only the
        imported binary runs. Keep the source alongside it.
      </p>
    </>
  )
}

export default function Code({
  program,
  draft,
  write,
  load,
  reset,
  revert,
  recover,
  board,
  examples,
  compiler,
  blank,
  compiled,
  help,
  showHelp,
}: Props) {
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState('')
  const [issue, setIssue] = useState<TeachingError>()
  const c3 = profiles[board].teaching
  const revision = useRef(0)
  const parent = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | undefined>(undefined)
  const change = useRef(write)
  change.current = write
  const stale = draft !== program.source
  const unverified = program.origin === 'file' || program.origin === 'project'
  const sourceId = useRevision(unverified && !stale ? undefined : draft)
  const appliedId = useRevision(c3 && stale ? program.image : undefined)
  const imageId = c3 ? (stale ? appliedId : sourceId) : program.hash.slice(0, 12)
  const instructions = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (help) instructions.current?.scrollIntoView({ block: 'nearest' })
  }, [help])
  useEffect(() => {
    setIssue(undefined)
    const editor = new EditorView({
      doc: draft,
      parent: parent.current!,
      extensions: [
        basicSetup,
        cpp(),
        oneDark,
        EditorView.contentAttributes.of({ 'aria-label': 'Sketch source' }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          revision.current++
          setIssue(undefined)
          setLog('')
          change.current(update.state.doc.toString())
        }),
      ],
    })
    view.current = editor
    return () => {
      revision.current++
      view.current = undefined
      editor.destroy()
    }
  }, [program])
  function highlight(problem: TeachingError) {
    const editor = view.current
    if (!editor) return
    const doc = editor.state.doc
    const { from, to } = doc.line(Math.min(doc.lines, problem.line))
    editor.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true })
    editor.focus()
  }
  function apply() {
    try {
      new TeachingC3(draft, () => {})
      compiled(teachingProgram(draft))
    } catch (err) {
      if (!(err instanceof TeachingError)) return setLog(String(err))
      showHelp(false)
      setIssue(err)
      highlight(err)
    }
  }
  async function build() {
    setBusy(true)
    setLog('Building Arduino Uno application…')
    const version = revision.current
    try {
      const { image, hash, diagnostics } = await request<{
        image: string
        hash: string
        diagnostics: string
      }>('compile', { source: draft })
      parseHex(image)
      if ((await sha(image)) !== hash) throw Error('Inconsistent build hash')
      if (version !== revision.current) return
      compiled({ image, source: draft, name: 'Sketch', hash, origin: 'compiled' })
      setLog(diagnostics)
    } catch (err) {
      if (version === revision.current) setLog(String(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="codePane">
      <div className={`codeActions${c3 ? ' teachingActions' : ''}`}>
        <div className="codeTarget">
          <b title={codeMode(board, compiler)}>
            {profiles[board].short} ·{' '}
            {c3 ? (
              <>
                Teaching<span> sketch</span>
              </>
            ) : unverified ? (
              executable(program)
            ) : (
              codeMode(board, compiler)
            )}
          </b>
          {c3 && (
            <button aria-label="C3 examples" aria-haspopup="dialog" onClick={examples}>
              Examples
            </button>
          )}
        </div>
        <button className="action" onClick={() => download('Sketch.ino', draft)}>
          <Download />
          Source
        </button>
        {compiler && !c3 && (
          <button className="action" disabled={busy} onClick={build}>
            {busy ? 'Building…' : 'Compile Uno'}
          </button>
        )}
        {c3 ? (
          <button className="action" onClick={apply}>
            Apply teaching sketch
          </button>
        ) : (
          <button className="action" disabled={busy} onClick={load}>
            <Upload />
            Import HEX
          </button>
        )}
        <button onClick={reset} disabled={busy}>
          Restore example
        </button>
      </div>
      <div ref={parent} className="editor" />
      <div className="buildInfo">
        {issue && (
          <div className="sourceIssue" role="alert">
            <button onClick={() => highlight(issue)}>Line {issue.line}</button> {issue.reason}
            <div>
              Use pinMode, digitalWrite, analogRead(0), LEDC, SPI, delay or Serial output. Your draft is
              intact.
            </div>
          </div>
        )}
        <div className="revisions" title="First 12 characters of each SHA-256 digest">
          <span>
            Loaded · {executable(program)} <code>{imageId}</code>
          </span>
          {unverified && !stale ? (
            <span>Source unverified</span>
          ) : (
            <span>
              {stale ? <b>Edited source</b> : 'Source'} <code>{sourceId}</code>
            </span>
          )}
        </div>
        {blank && (
          <p>
            The wiring starts blank. ButtonLamp is ready for a D2 button and D8 LED. Keep power off for
            continuity.
          </p>
        )}
        {stale && (
          <p className="draftState" role="status">
            {c3
              ? 'Apply the draft to enable Run, Step and Replay.'
              : compiler
                ? 'Compile Uno or import a new HEX to enable Run, Step and Replay.'
                : 'Build the draft externally and import its HEX to enable Run, Step and Replay.'}
          </p>
        )}
        <div className="codeHelp">
          <details ref={instructions} open={help} onToggle={(e) => showHelp(e.currentTarget.open)}>
            <summary>{stale ? 'How to run my changes' : 'What runs here?'}</summary>
            <Instructions board={board} compiler={compiler} />
          </details>
          {stale ? (
            <button disabled={busy} onClick={revert}>
              Use loaded version
            </button>
          ) : (
            recover && <button onClick={recover}>Recover previous draft</button>
          )}
        </div>
        {log && <pre role="status">{log}</pre>}
      </div>
    </div>
  )
}
