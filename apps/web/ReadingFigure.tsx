import type { Lesson } from '../../packages/lessons'

export function ReadingFigure({
  figure,
  base = '.',
}: {
  figure: NonNullable<Lesson['figure']>
  base?: string
}) {
  const src = `${base}/docs/images/${figure.image}.webp`
  return (
    <figure className="readingFigure">
      <a href={src} target="_blank" rel="noopener" aria-label="Open full-size measurement in a new tab">
        <img src={src} alt="" loading="lazy" />
      </a>
      <figcaption>
        {figure.caption}{' '}
        <a href={src} download={`CircuitBench-${figure.image}.webp`}>
          Download image
        </a>
      </figcaption>
    </figure>
  )
}
