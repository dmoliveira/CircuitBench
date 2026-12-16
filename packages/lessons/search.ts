// Share spelling, number and prefix rules between the HTML catalogue and the
// in-bench starter picker. NFKD lets I2C match I²C; keep CB-T as one term.
export function words(text: string, indexing = false) {
  const terms =
    text
      .normalize('NFKD')
      .toLowerCase()
      .match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []
  return terms.flatMap((term) => {
    if (!term.includes('-')) return [term]
    return [term.replaceAll('-', ''), ...(indexing ? term.split('-') : [])]
  })
}

export function lessonFilter(query: string) {
  const text = query.trim()
  // A bare number selects a lesson. In a phrase like "7 segment" the
  // number is part of the topic unless the learner explicitly typed Lab.
  const lab = text.match(/^lab\s*(\d+)(?=\s|$)/i) ?? text.match(/^(\d+)$/)
  const terms = words(lab ? text.slice(lab[0].length) : text)
  return (i: number, tokens: string[]) =>
    (!lab || Number(lab[1]) === i + 1) &&
    terms.every((term) =>
      /^\d+$/.test(term) ? tokens.includes(term) : tokens.some((word) => word.startsWith(term)),
    )
}
