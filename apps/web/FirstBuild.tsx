import { ArrowUpRight, Cable, Check, MapPin } from 'lucide-react'
import { catalogue } from '../../packages/topology'
import { recipe, type BuildPlan, type BuildStep } from '../../packages/lessons/firstBuild'

export function BuildLink() {
  return (
    <a className="buildLink" href="?lab=1&build=1" target="_blank" rel="noopener">
      Build it yourself <ArrowUpRight />
      <small>7 steps · Opens a new tab</small>
    </a>
  )
}

export function FirstKit({ plan }: { plan?: BuildPlan }) {
  return (
    <section className="firstKit">
      {!plan && <BuildLink />}
      <details open={!!plan}>
        <summary>{plan && !plan.conflict ? 'Build list' : 'Example wiring'}</summary>
        <p>
          {plan && !plan.conflict
            ? 'Ticks show your connections. Gold shows the next free sockets.'
            : 'Each row shows the sockets for one part or jumper.'}
        </p>
        <ol>
          {recipe.map((piece, i) => {
            const placed = !plan?.conflict && plan?.placed[i]
            const next = plan?.next?.index === i ? plan.next : undefined
            return (
              <li key={piece.id} className={next ? 'now' : ''}>
                <span>
                  {placed
                    ? placed.id
                    : plan && !plan.conflict && piece.kind === 'wire'
                      ? 'Wire'
                      : piece.id}
                  {placed && <Check aria-label="Fitted" />}
                </span>
                <b>{(placed ? placed.pins : (next ?? piece).pins).join(' → ')}</b>
              </li>
            )
          })}
        </ol>
      </details>
      {plan && (
        <a href="?lab=1" target="_blank" rel="noopener">
          See the prewired example ↗
        </a>
      )}
    </section>
  )
}

export function BuildInstruction({
  plan: { total, next, conflict, variation },
  powered,
  powerOff,
  place,
  select,
}: {
  plan: BuildPlan
  powered: boolean
  powerOff: () => void
  place: (step: BuildStep) => void
  select: (id: string) => void
}) {
  if (conflict)
    return (
      <section className="buildStep">
        <b>Different from the example</b>
        <p>{conflict.message}</p>
        <p>Use Undo or move the part. Other layouts can work too: try Check my circuit.</p>
        <button onClick={() => select(conflict.id)}>Inspect {conflict.id}</button>
      </section>
    )
  if (!next)
    return (
      <p className="buildReady" role="status">
        All {total} pieces in place. {variation}
      </p>
    )
  const wire = next.kind === 'wire'
  const part = next.kind === 'wire' ? 'Jumper' : catalogue[next.kind][0]
  return (
    <section className="buildStep">
      <div role="status">
        <div className="eyebrow">
          Build {next.index + 1} of {total} · {part}
        </div>
        <div className="stepTarget">
          <b>{next.title}</b>
          <strong>{next.pins.join(' → ')}</strong>
        </div>
        <p>{next.reason}</p>
      </div>
      {powered ? (
        <button onClick={powerOff}>Power off to build</button>
      ) : (
        <button onClick={() => place(next)}>
          {wire ? <Cable /> : <MapPin />} {wire ? 'Wire' : 'Place'} by name
        </button>
      )}
      {!powered && (
        <p>{wire ? 'Check both ends, then Connect.' : 'Check the leads, then choose Place.'}</p>
      )}
    </section>
  )
}
