import { Check } from 'lucide-react'
import { labNumber, lessons } from '../../packages/lessons'
import { lessonFilter, words } from '../../packages/lessons/search'
import { boardLabel } from '../../packages/topology'
import { examples, type Example } from '../../packages/topology/examples'

// The same circuit can teach two different lessons, and one lesson can have
// several starters. Keep both identities all the way through to navigation.
const choices = lessons.flatMap((lesson, i) =>
  [lesson.key, ...(lesson.alternatives ?? [])].map((key) => {
    const { name, board, level } = lesson
    const hardware = boardLabel(board ?? 'uno')
    const alias = examples[key]
    return {
      i,
      key,
      name,
      subtitle: board ? hardware : alias !== name ? alias : '',
      tokens: words(
        [
          name,
          alias,
          hardware,
          level,
          key,
          board === 'c3' && lesson.adc ? 'GPIO0 IO0 ADC1 analogRead 12-bit' : '',
          board === 'c3' && key === 'pwm' ? 'GPIO4 IO4 ledcAttach ledcWrite duty cycle' : '',
          key === 'print' ? 'UTF-8 Unicode println write hex LF CRLF line endings' : '',
          key === 'shift' ? 'CB8 MOSI MISO SCK CS MSB LSB CPOL CPHA' : '',
          board === 'c3' && lesson.spi ? 'IO4 IO5 IO6 IO7 SPISettings transfer' : '',
        ].join(' '),
        true,
      ),
    }
  }),
)

export type Starters = {
  num: number
  current?: Example
  start: (i: number, key: Example) => void
}
export default function Examples({ num, current, start, query }: Starters & { query: string }) {
  const matches = lessonFilter(query)
  const results = choices.filter(({ i, tokens }) => matches(i, tokens))
  return (
    <>
      <div className="exampleHeader">
        <div className="eyebrow">Open a fresh circuit</div>
        <span role="status">
          {results.length} {results.length === 1 ? 'starter' : 'starters'}
        </span>
      </div>
      <div className="examples exampleGrid">
        {results.map(({ i, key, name, subtitle }) => {
          const active = num === i && current === key
          return (
            <button
              key={`${i}:${key}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => start(i, key)}
            >
              <span>{labNumber(i)}</span>
              <span>
                {name}
                {subtitle && <small>{subtitle}</small>}
              </span>
              {active && <Check aria-hidden="true" />}
            </button>
          )
        })}
        {!results.length && <p>No match. Try “04”, “Blank bench” or “C3”.</p>}
      </div>
    </>
  )
}
