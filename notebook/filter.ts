import { enableOffline } from '../apps/web/offline'

const form = document.querySelector('form')!
const search = form.querySelector<HTMLInputElement>('[name=q]')!
const level = form.querySelector('select')!
const replays = form.querySelector<HTMLInputElement>('[name=replays]')!
const pending = form.querySelector<HTMLInputElement>('[name=pending]')!
const output = form.querySelector('output')!
const clear = form.querySelector('button')!
const query = new URLSearchParams(location.search)
search.value = (query.get('q') ?? '').slice(0, search.maxLength)
level.value = query.get('level') ?? ''
if (!level.value) level.selectedIndex = 0
replays.checked = query.has('replays')

// Keep part names like CB-T together. Also index each side of "low-pass"
// so that a search for "low pass" works. NFKD makes "I2C" match I²C.
function words(text: string, indexing = false) {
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
const cards = Array.from(document.querySelectorAll('article'), (el) => ({
  el,
  mark: el.querySelector<HTMLElement>('small span')!,
  tokens: words(
    [
      el.dataset.topics,
      el.querySelector('h2')!.textContent,
      ...Array.from(el.querySelectorAll('p,strong,figcaption'), (p) => p.textContent),
    ].join(' '),
    true,
  ),
}))

function filter() {
  const terms = words(search.value)
  const lab = search.value.trim().match(/^(?:lab\s*)?(\d+)$/i)
  let count = 0
  let reviewed = 0
  for (const [i, { el, mark, tokens }] of cards.entries()) {
    if (!mark.hidden) reviewed++
    el.hidden =
      (!!level.value && el.dataset.level !== level.value) ||
      (replays.checked && !el.dataset.replays) ||
      (pending.checked && !mark.hidden) ||
      (lab
        ? Number(lab[1]) !== i + 1
        : !terms.every((term) =>
            /^\d+$/.test(term) ? tokens.includes(term) : tokens.some((word) => word.startsWith(term)),
          ))
    if (!el.hidden) count++
  }
  output.textContent = count
    ? `${count} of ${cards.length} labs${reviewed ? ` · ${reviewed} reviewed on this device` : ''}`
    : 'No matching labs. Try a different topic or level.'
  clear.disabled = !search.value && !level.value && !replays.checked && !pending.checked
}

function update() {
  filter()
  // Keep the public filters in the link, never the local review state.
  const url = new URL(location.href)
  for (const [key, value] of [
    ['q', search.value],
    ['level', level.value],
    ['replays', replays.checked ? '1' : ''],
  ]) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  history.replaceState(null, '', url)
}
function progress() {
  for (const { el, mark } of cards) {
    try {
      mark.hidden = localStorage.getItem(el.dataset.review!) !== '1'
    } catch {
      mark.hidden = true
    }
  }
  const anyReviewed = cards.some(({ mark }) => !mark.hidden)
  pending.closest('label')!.hidden = !anyReviewed
  if (!anyReviewed) pending.checked = false
  filter()
}
form.addEventListener('input', update)
form.addEventListener('submit', (e) => e.preventDefault())
form.addEventListener('reset', () => {
  requestAnimationFrame(() => {
    update()
    search.focus()
  })
})
window.addEventListener('storage', progress)
window.addEventListener('pageshow', progress)
progress()
form.hidden = false
enableOffline('../sw.js')
