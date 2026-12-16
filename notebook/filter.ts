import { enableOffline } from '../apps/web/offline'
import { lessonFilter, words } from '../packages/lessons/search'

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
  const matches = lessonFilter(search.value)
  let count = 0
  let read = 0
  for (const [i, { el, mark, tokens }] of cards.entries()) {
    if (!mark.hidden) read++
    el.hidden =
      (!!level.value && el.dataset.level !== level.value) ||
      (replays.checked && !el.dataset.replays) ||
      (pending.checked && !mark.hidden) ||
      !matches(i, tokens)
    if (!el.hidden) count++
  }
  output.textContent = count
    ? `${count} of ${cards.length} labs${read ? ` · ${read} marked as read on this device` : ''}`
    : 'No matching labs. Try a different topic or level.'
  clear.disabled = !search.value && !level.value && !replays.checked && !pending.checked
}

function update() {
  filter()
  // Keep the public filters in the link, never the local reading marks.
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
  const anyRead = cards.some(({ mark }) => !mark.hidden)
  pending.closest('label')!.hidden = !anyRead
  if (!anyRead) pending.checked = false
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
