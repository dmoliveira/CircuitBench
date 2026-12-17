import { renderToStaticMarkup } from 'react-dom/server'
import { ReadingFigure } from '../apps/web/ReadingFigure'
import { markKey } from '../apps/web/notes'
import { partTerms } from '../apps/web/partTerms'
import { lessons } from '../packages/lessons'
import { boardLabel, catalogue as parts } from '../packages/topology'
import { example, examples } from '../packages/topology/examples'

// Serve all lessons as HTML, even with JavaScript turned off. Search and
// reading marks are local enhancements; the index never starts a simulation.
export function catalogue(html: string) {
  if (!html.includes('<!--lessons-->') || !html.includes('<!--schema-->'))
    throw new Error('Missing lesson index template markers')
  const site = 'https://dmoliveira.github.io/CircuitBench/'
  const listings = lessons.map((l, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    item: {
      '@type': 'LearningResource',
      name: l.name,
      url: `${site}?lab=${i + 1}`,
      educationalLevel: l.level,
      description: l.question,
      learningResourceType: 'Interactive simulation',
      isAccessibleForFree: true,
      image: l.figure && `${site}docs/images/${l.figure.image}`,
    },
  }))
  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'CircuitBench electronics labs',
    numberOfItems: listings.length,
    itemListElement: listings,
  }).replaceAll('<', '\\u003c')
  const cards = lessons.map((lesson, i) => {
    const { name, level, figure, classroom } = lesson
    const number = String(i + 1).padStart(2, '0')
    const url = `../?lab=${i + 1}`
    const circuit = example(lesson.key, lesson.board)
    const kinds = [...new Set(circuit.parts.map((p) => p.kind))]
    const kit = kinds.map((kind) => {
      const n = circuit.parts.filter((p) => p.kind === kind).length
      return `${n > 1 ? n + ' × ' : ''}${parts[kind][0]}`
    })
    const topics = [
      lesson.key,
      examples[lesson.key],
      ...(lesson.alternatives ?? []).map((key) => examples[key]),
      ...kinds.flatMap((kind) => [kind, partTerms[kind]]),
      ...circuit.parts.map((p) => p.id),
      boardLabel(circuit.board),
      lesson.serial &&
        (lesson.board === 'c3' ? 'UTF-8 Unicode println write hex LF CRLF line endings' : 'UART serial'),
      lesson.scope && 'oscilloscope',
      lesson.meter && 'multimeter',
      lesson.interrupts && 'aliasing',
      lesson.key === 'greenhouse' && 'environmental dashboard analogRead ADC hysteresis fault recovery',
      lesson.key === 'rc' &&
        'backward Euler convergence integration error exponential charging transient',
      lesson.key === 'driver' &&
        'signed voltage differential probes polarity output resistance resolution rounding',
      lesson.key === 'bridge' &&
        'balance differential voltage common mode Thevenin equivalent resistance shunt null measurement',
      lesson.key === 'latency' &&
        'UART transmit register queue backlog drained timing 8N1 baud rate delay startup write callback',
      lesson.key === 'filter' &&
        'PWM ripple smoothing low pass settling time constant peak to peak Vpp AC RMS duty cycle',
      lesson.contacts &&
        'switch bounce debounce debouncing millis polling contact chatter compare sketches ButtonLamp ideal hold phase test D2 D8',
      lesson.adc && 'analogRead',
      lesson.board === 'c3' &&
        lesson.adc &&
        'GPIO0 IO0 ADC1 CH0 12-bit raw clipping attenuation saturation',
      lesson.board === 'c3' &&
        lesson.key === 'pwm' &&
        'GPIO4 IO4 ledcAttach ledcWrite pulse width modulation duty cycle timer frequency resolution',
      lesson.spi && 'CB8 MOSI MISO SCK CS MSB LSB CPOL CPHA',
      lesson.board === 'c3' && lesson.spi && 'IO4 IO5 IO6 IO7 SPISettings transfer',
      lesson.classroom && 'replay',
    ].filter(Boolean)
    return (
      <article
        key={i}
        id={`lab-${number}`}
        aria-labelledby={`name-${i}`}
        data-level={level}
        data-topics={topics.join(' ')}
        data-review={markKey(i)}
        data-replays={classroom?.experiments.length}
      >
        <small>
          Lab {number} · {level} <span hidden>✓ Read by me</span>
        </small>
        <h2 id={`name-${i}`}>{name}</h2>
        <strong>{lesson.question}</strong>
        {lesson.predict && <p>{lesson.predict}</p>}
        <p>{lesson.test}</p>
        <p className="kit">
          {kit.length
            ? kit.join(' · ')
            : lesson.serial
              ? `${boardLabel(circuit.board)} · Serial monitor`
              : 'Blank breadboard'}
        </p>
        <details>
          <summary>Explain the reading</summary>
          <p>{lesson.why}</p>
          {figure && <ReadingFigure figure={figure} base=".." />}
          <p>
            <b>Try next:</b> {lesson.change}
          </p>
        </details>
        {classroom?.zip && classroom.pdf && (
          <p className="files">
            <a href={classroom.zip}>Classroom ZIP</a> ·{' '}
            <a href={classroom.pdf}>Worksheet &amp; key (PDF)</a>
          </p>
        )}
        <footer>
          <a href={url}>Open simulation →</a>
          <a href={`${url}#notebook`}>
            {classroom ? `${classroom.experiments.length} replays` : 'Worksheet'}
          </a>
        </footer>
      </article>
    )
  })
  return html
    .replace('<!--lessons-->', () => renderToStaticMarkup(<>{cards}</>))
    .replaceAll('{{count}}', String(lessons.length))
    .replace('<!--schema-->', () => `<script type="application/ld+json">${schema}</script>`)
}
