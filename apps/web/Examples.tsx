import { useRef, useState } from 'react'
import { Check, Search, X } from 'lucide-react'
import { labNumber, lessons } from '../../packages/lessons'
import { lessonFilter, words } from '../../packages/lessons/search'
import { examples, type Example } from '../../packages/topology/examples'

// The same circuit can teach two different lessons, and one lesson can have
// several starters. Keep both identities all the way through to navigation.
const choices = lessons.flatMap((lesson, i) =>
  [lesson.key, ...(lesson.alternatives ?? [])].map((key) => {
    const { name, hardware, level } = lesson
    const alias = examples[key]
    return {
      i,
      key,
      name,
      subtitle: hardware ?? (alias !== name ? alias : ''),
      tokens: words([name, alias, hardware ?? 'Uno R3', level, key].join(' '), true),
    }
  }),
)

export default function Examples({
  num,
  current,
  start,
}: {
  num: number
  current?: Example
  start: (i: number, key: Example) => void
}) {
  const [query, search] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const matches = lessonFilter(query)
  const results = choices.filter(({ i, tokens }) => matches(i, tokens))
  return (
    <section className="examplePicker" aria-label="Lab examples">
      <div className="exampleHeader">
        <div className="eyebrow">Open a fresh circuit</div>
        <span role="status">
          {results.length} {results.length === 1 ? 'starter' : 'starters'}
        </span>
      </div>
      <div className="search">
        <Search />
        <input
          ref={input}
          id="starterSearch"
          aria-label="Find a lab or starter"
          placeholder="Lab number, title or starter…"
          maxLength={80}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {query && (
          <button
            title="Clear search"
            onClick={() => {
              search('')
              input.current?.focus()
            }}
          >
            <X />
          </button>
        )}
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
    </section>
  )
}
