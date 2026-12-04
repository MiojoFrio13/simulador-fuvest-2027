const byId = id => document.getElementById(id)
const form = byId('scores')
const share = byId('share')
const fields = {
  first: { label: 'Acertos', max: 80, integer: true },
  port: { label: 'Português', max: 50 },
  essay: { label: 'Redação', max: 50 },
  day: { label: 'Dia 2', max: 60 },
  target: { label: 'Nota desejada', max: 1000 },
}
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const fixed = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
let mode = 'final'
let goal = 'two'
let showErrors = false

function readInput(id) {
  const { max, integer } = fields[id]
  const raw = byId(id).value.trim()
  const pattern = integer ? /^\d+$/ : /^(?:\d+(?:[,.]\d{1,2})?|[,.]\d{1,2})$/
  const value = Number(raw.replace(',', '.'))
  if (!pattern.test(raw) || value > max) return null
  return integer ? value : Math.round(value * 100)
}

// Scores are in hundredths, and D2 is converted from 60 to 100 by multiplying by 5/3.
function scoreInCents(first, dayOne, dayTwo) {
  return Math.round(((first * 125 + dayOne) * 3 + dayTwo * 5) * 10 / 9)
}

function minimumScore(target, low, high, finalScoreAt) {
  if (finalScoreAt(high) < target) return null
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (finalScoreAt(mid) >= target) high = mid
    else low = mid + 1
  }
  return low
}

function requiredDayOne(first, dayTwo, target) {
  // Português and Redação each need a positive score.
  return minimumScore(target, 2, 10000, dayOne => scoreInCents(first, dayOne, dayTwo))
}

function requiredDayTwo(first, dayOne, target) {
  return minimumScore(target, 1, 6000, dayTwo => scoreInCents(first, dayOne, dayTwo))
}

function planBoth(first, target, shareForDayTwo) {
  const minimum = requiredDayOne(first, 6000, target)
  if (minimum === null) return null
  const maximum = requiredDayOne(first, 1, target) ?? 10000
  const normalizedTotal = target * 3 / 10 - first * 125
  const preferred = Math.round(normalizedTotal * (100 - shareForDayTwo) / 100)
  const dayOne = Math.max(minimum, Math.min(maximum, preferred))
  const dayTwo = requiredDayTwo(first, dayOne, target)
  return { dayOne, dayTwo, adjusted: dayOne !== preferred }
}

function updateComponent(name, value) {
  byId('n-' + name).textContent = value == null ? '—' : decimal.format(value)
  byId('bar-' + name).style.width = (value ?? 0) + '%'
}

function setNotice(message) {
  byId('notice').textContent = message
  byId('notice').hidden = !message
}

function renderGoal(first, dayOne, dayTwo, target, shareForDayTwo) {
  if (goal === 'both') {
    const plan = planBoth(first, target, shareForDayTwo)
    if (!plan) {
      setNotice('A nota final máxima com esses acertos é ' + fixed.format(scoreInCents(first, 10000, 6000) / 100) + '.')
      return 'Meta fora do alcance com esses acertos.'
    }

    byId('value-one').textContent = decimal.format(plan.dayOne / 100)
    byId('value-two').textContent = decimal.format(plan.dayTwo / 100)
    updateComponent('one', plan.dayOne / 100)
    updateComponent('two', plan.dayTwo / 60)
    if (plan.adjusted) setNotice('A divisão foi ajustada para respeitar os limites de pontuação dos dois dias.')
    return 'Com essas notas, a estimativa final é ' + fixed.format(scoreInCents(first, plan.dayOne, plan.dayTwo) / 100) + ' pontos.'
  }

  const estimateOne = goal === 'one'
  const needed = estimateOne ? requiredDayOne(first, dayTwo, target) : requiredDayTwo(first, dayOne, target)
  if (needed === null) {
    const best = scoreInCents(first, estimateOne ? 10000 : dayOne, estimateOne ? dayTwo : 6000)
    setNotice('Mesmo com a pontuação máxima nesse dia, a nota final seria ' + fixed.format(best / 100) + '.')
    return 'Meta fora do alcance com essas notas.'
  }

  byId('value').textContent = decimal.format(needed / 100)
  if (estimateOne) {
    updateComponent('one', needed / 100)
    return 'Total mínimo de Português e Redação para atingir ' + fixed.format(target / 100) + '. Cada parte precisa de nota acima de zero.'
  }

  updateComponent('two', needed / 60)
  if (scoreInCents(first, dayOne, 0) >= target) setNotice('A pontuação das outras etapas já alcança a meta. O edital exige nota acima de zero no dia 2.')
  return 'Pontuação mínima para chegar a ' + fixed.format(target / 100) + ' na nota final.'
}

function render({ submit = false } = {}) {
  const planning = mode === 'goal'
  const both = planning && goal === 'both'
  const active = Object.keys(fields).filter(id => !byId(id).disabled)
  const values = Object.fromEntries(active.map(id => [id, readInput(id)]))
  const { first, port, essay, day, target } = values
  const invalid = active.find(id => values[id] === null)
  const dayOne = port == null || essay == null ? null : port + essay
  const error = byId('error')
  const shareForDayOne = Number(share.value)
  const shareForDayTwo = 100 - shareForDayOne
  byId('share-one').textContent = shareForDayOne + '%'
  byId('share-two').textContent = shareForDayTwo + '%'
  share.style.setProperty('--split', shareForDayOne / 100)
  if (shareForDayOne === 0 || shareForDayOne === 100) {
    share.style.setProperty('--fill-stop', shareForDayOne + '%')
  } else {
    share.style.removeProperty('--fill-stop')
  }
  share.setAttribute('aria-valuetext', 'Dia 1: ' + shareForDayOne + '%, Dia 2: ' + shareForDayTwo + '%')

  for (const id of Object.keys(fields)) {
    const input = byId(id)
    const flagged = showErrors && values[id] === null
    input.toggleAttribute('aria-errormessage', flagged)
    if (flagged) input.setAttribute('aria-errormessage', 'error')
    input.setAttribute('aria-invalid', String(flagged))
  }
  error.hidden = !(showErrors && invalid)
  if (showErrors && invalid) {
    const { label, max, integer } = fields[invalid]
    error.textContent = integer
      ? label + ' deve ser um número inteiro de 0 a ' + max + '.'
      : label + ' deve ficar entre 0 e ' + decimal.format(max) + ', com até duas casas decimais.'
    if (submit) byId(invalid).focus()
  }

  const title = byId('result-title')
  const value = byId('value')
  const caption = byId('caption')
  const announcement = byId('announcement')
  announcement.textContent = ''
  title.textContent = planning
    ? { one: 'Nota necessária no dia 1', two: 'Nota necessária no dia 2', both: 'Notas estimadas para a 2ª fase' }[goal]
    : 'Nota final estimada'
  value.textContent = '—'
  byId('value-one').textContent = '—'
  byId('value-two').textContent = '—'
  updateComponent('first', first == null ? null : first * 1.25)
  updateComponent('one', dayOne == null ? null : dayOne / 100)
  updateComponent('two', day == null ? null : day / 60)
  setNotice('')

  if (invalid) {
    document.dispatchEvent(new CustomEvent('fuvest-score', { detail: { mode, score: null } }))
    caption.textContent = both ? 'Informe seus acertos e a meta final.' :
      planning ? 'Preencha as notas e informe sua meta.' : 'Preencha suas notas para calcular.'
    return
  }

  const blockers = []
  if (first < 24) blockers.push('menos de 24 acertos na 1ª fase')
  if (port === 0) blockers.push('zero em Português')
  if (essay === 0) blockers.push('zero na Redação')
  if (day === 0) blockers.push('zero no dia 2')

  const score = planning ? null : scoreInCents(first, dayOne, day)
  document.dispatchEvent(new CustomEvent('fuvest-score', { detail: { mode, score, eliminated: blockers.length > 0 } }))

  if (planning) {
    caption.textContent = blockers.length ? 'As notas informadas impedem a classificação.' :
      renderGoal(first, dayOne, day, target, shareForDayTwo)
  } else {
    if (blockers.length) title.textContent = 'Nota teórica'
    value.textContent = fixed.format(score / 100)
    caption.textContent = 'Média das três etapas convertida para a escala de 0 a 1.000.'
  }
  if (blockers.length) setNotice('Critério de eliminação pelo edital: ' + blockers.join(', ') + '.')

  if (submit) {
    const result = byId('result')
    let summary = value.textContent === '—' ? '' : value.textContent + ' ' + byId('maximum').textContent + '. '
    if (both && byId('value-one').textContent !== '—') {
      summary = 'Dia 1: ' + byId('value-one').textContent + ' de 100. Dia 2: ' + byId('value-two').textContent + ' de 60. '
    }
    announcement.textContent = title.textContent + '. ' + summary + caption.textContent + ' ' + byId('notice').textContent
    if (result.getBoundingClientRect().bottom > window.innerHeight) result.scrollIntoView({ block: 'nearest' })
  }
}

function configureMode() {
  const planning = mode === 'goal'
  const estimateOne = planning && goal !== 'two'
  const estimateTwo = planning && goal !== 'one'
  const both = estimateOne && estimateTwo

  byId('goal-modes').hidden = !planning
  byId('one-phase').hidden = estimateOne
  byId('port').disabled = estimateOne
  byId('essay').disabled = estimateOne
  byId('two-phase').hidden = estimateTwo
  byId('day').disabled = estimateTwo
  byId('goal-field').hidden = !planning
  byId('target').disabled = !planning
  byId('priority').hidden = !both
  share.disabled = !both
  byId('single-score').hidden = both
  byId('dual-score').hidden = !both
  byId('one-label').textContent = estimateOne ? 'Dia 1 · Nota necessária' : '2ª fase · Dia 1'
  byId('day-label').textContent = estimateTwo ? 'Dia 2 · Nota necessária' : '2ª fase · Dia 2'
  byId('maximum').textContent = planning ? (estimateOne ? '/ 100' : '/ 60') : '/ 1.000'
  byId('calculate').textContent = planning ? 'Calcular meta' : 'Calcular nota final'
  showErrors = false
  render()
}

for (const group of ['mode', 'goal']) {
  const buttons = document.querySelectorAll('[data-' + group + ']')
  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (group === 'mode') mode = button.dataset.mode
      else goal = button.dataset.goal
      for (const option of buttons) option.setAttribute('aria-pressed', String(option === button))
      configureMode()
    })
  }
}

form.addEventListener('input', () => render())
form.addEventListener('submit', event => {
  event.preventDefault()
  showErrors = true
  render({ submit: true })
})
byId('example').addEventListener('click', () => {
  const example = { first: '56', port: '34', essay: '31', day: '42', target: '700' }
  for (const [id, value] of Object.entries(example)) byId(id).value = value
  showErrors = false
  render({ submit: true })
})
byId('clear').addEventListener('click', () => {
  form.reset()
  showErrors = false
  render()
  byId('first').focus()
})
