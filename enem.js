(() => {
  const byId = id => document.getElementById(id)
  const sources = {
    fuvest: 'https://fuvest.br/arquivos/vestibular/fuvest2027-resolucao-DOE.pdf',
    enem: 'https://www.fuvest.br/wp-content/uploads/enem2027-resolucao.pdf',
  }
  const tabs = [...document.querySelectorAll('.calculator-nav a')]

  function showPage() {
    const showEnem = location.hash === '#enem-usp'
    byId('fuvest-panel').hidden = showEnem
    byId('fuvest-footer').hidden = showEnem
    byId('enem-usp-panel').hidden = !showEnem
    byId('official-source').href = showEnem ? sources.enem : sources.fuvest
    for (const tab of tabs) {
      const active = tab.hash === (showEnem ? '#enem-usp' : '#fuvest')
      if (active) tab.setAttribute('aria-current', 'page')
      else tab.removeAttribute('aria-current')
    }
  }

  for (const tab of tabs) {
    tab.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (location.hash !== tab.hash) history.pushState(null, '', tab.hash)
      showPage()
    })
  }
  window.addEventListener('hashchange', showPage)
  showPage()

  const { courses, modalities } = window.ENEM_USP_DATA
  const rounds = window.ENEM_USP_ROUNDS
  const roundSources = {
    'regular-1': 'https://www.fuvest.br/wp-content/uploads/enem_usp_2026_notas_minimas_classificacao_aprovado_chamada_1.pdf',
    'regular-2': 'https://www.fuvest.br/wp-content/uploads/enem_usp_2026_notas_minimas_classificacao_aprovado_chamada_2.pdf',
    'regular-3': 'https://www.fuvest.br/wp-content/uploads/enem_usp_2026_notas_minimas_classificacao_aprovado_chamada_3-1.pdf',
    'wait-1': 'https://www.fuvest.br/wp-content/uploads/enem2026-chamada-1-lista-espera-notas-minimas.pdf',
  }
  const areaNames = ['Redação', 'Natureza', 'Humanas', 'Linguagens', 'Matemática']
  const fields = ['enem-red', 'enem-cn', 'enem-ch', 'enem-lc', 'enem-mt'].map(byId)
  const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
  const scoreFormat = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  })
  const collator = new Intl.Collator('pt-BR')
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const courseTitle = course => [course.name, course.shift].filter(Boolean).join(' · ')
  const courseContext = course => [course.unit, course.campus].filter(Boolean).join(' · ')
  const alphabetic = (a, b) => collator.compare(courseTitle(a.course ?? a), courseTitle(b.course ?? b))

  const coursePicker = byId('enem-course')
  const choiceMode = byId('enem-choice-mode')
  const careerPicker = byId('enem-career')
  const areaPicker = byId('enem-area')
  const choicePickers = [1, 2, 3].map(number => byId('enem-choice-' + number))
  const onlyChoices = byId('enem-only-choices')
  const roundPicker = byId('enem-round')
  const modalityPicker = byId('enem-modality')
  const search = byId('enem-search')
  const filter = byId('enem-filter')
  const rows = byId('enem-rows')

  const orderedCourses = [...courses].sort(alphabetic)
  const searchableCourses = orderedCourses.map(course => {
    const name = normalize(course.name)
    const alias = name.startsWith('ciencias economicas') ? 'economia' :
      name.startsWith('ciencias contabeis') ? 'contabilidade' : ''
    return { course, searchText: normalize([courseTitle(course), courseContext(course), alias].join(' ')) }
  })
  const courseOption = course => new Option(courseTitle(course) + ' — ' + courseContext(course), course.id)
  const preferred = orderedCourses.find(course =>
    course.unit === 'FEA' && normalize(course.name).startsWith('ciencias economicas') && course.shift === 'Integral')
  const careers = new Map(window.FUVEST_ENEM_CAREERS.filter(career => career.courses.length)
    .map(career => [String(career.id), career]))
  for (const career of [...careers.values()].sort((a, b) => collator.compare(a.label, b.label))) {
    careerPicker.add(new Option(career.id + ' · ' + career.label, career.id))
  }
  let scopedCourses = orderedCourses
  let chosen = []

  function updateCoursePickers() {
    const useCareer = choiceMode.value === 'career'
    const career = careers.get(careerPicker.value)
    const area = areaPicker.value
    const scopeSelected = useCareer ? Boolean(career) : Boolean(area)
    byId('enem-career-field').hidden = !useCareer
    byId('enem-area-field').hidden = useCareer
    byId('enem-choice-hint').textContent = useCareer ?
      'Escolha uma carreira da FUVEST e até três opções de curso e turno dentro dela, em ordem de preferência.' :
      'Escolha uma área do conhecimento e até três opções de curso e turno, em ordem de preferência.'
    scopedCourses = orderedCourses.filter(course => {
      if (!scopeSelected) return true
      return useCareer ? career.courses.includes(course.id) : course.area === area
    })
    const featured = coursePicker.value || preferred?.id
    coursePicker.replaceChildren(...scopedCourses.map(courseOption))
    if (scopedCourses.some(course => course.id === featured)) coursePicker.value = featured

    choicePickers.forEach((picker, index) => {
      const current = chosen[index] ?? ''
      const prompt = index === 0 ? 'Selecione um curso' : 'Opcional'
      const available = scopeSelected ? scopedCourses.filter(course => course.id === current || !chosen.includes(course.id)) : []
      picker.replaceChildren(new Option(prompt, ''), ...available.map(courseOption))
      picker.value = current
      picker.disabled = !available.length || index > chosen.length
    })
    byId('enem-only-choices-field').hidden = chosen.length === 0
    if (!chosen.length) onlyChoices.checked = false
  }

  updateCoursePickers()

  for (const modality of modalities) modalityPicker.add(new Option(modality.label, modality.id))
  modalityPicker.value = 'AC'

  function readScores() {
    const values = fields.map(field => {
      const raw = field.value.trim()
      if (!raw) {
        field.removeAttribute('aria-invalid')
        return null
      }
      const number = Number(raw.replace(',', '.'))
      const valid = /^(?:\d+(?:[,.]\d{1,2})?|[,.]\d{1,2})$/.test(raw) && number <= 1000
      field.setAttribute('aria-invalid', String(!valid))
      return valid ? number : null
    })
    byId('enem-error').hidden = !fields.some(field => field.getAttribute('aria-invalid') === 'true')
    return values.every(value => value !== null) ? values : null
  }

  function evaluate(course, scores, modality, round) {
    const available = (course.seats[modality] ?? 0) > 0
    const cutoffs = round === 'regular-1' ? course.cutoffs : rounds[course.id]?.[round]
    const cutoff = cutoffs?.[modality] ?? null
    const reasons = []
    let score = null
    if (scores && course.weights) {
      const weightTotal = course.weights.reduce((total, weight) => total + weight, 0)
      const points = scores.reduce((total, value, index) => total + value * course.weights[index], 0)
      score = points / weightTotal
      scores.forEach((value, index) => {
        if (value < course.minimums[index]) reasons.push(areaNames[index] + ' ' + decimal.format(course.minimums[index]))
      })
      if (score + 1e-9 < course.averageMinimum) reasons.push('média ' + decimal.format(course.averageMinimum))
    }
    const scoreCents = score === null ? null : Math.round((score + 1e-9) * 100)
    const delta = scoreCents === null || cutoff === null ? null : (scoreCents - Math.round(cutoff * 100)) / 100
    let status = 'pending'
    if (!available || cutoff === null || !course.weights) status = 'unavailable'
    if (available && reasons.length) status = 'minimum'
    if (available && !reasons.length && delta !== null) status = delta < 0 ? 'below' : 'reached'
    return { course, available, cutoff, reasons, score, delta, status }
  }

  function comparisonText(result) {
    if (!result.available) return 'Sem vaga nesta modalidade em 2027'
    if (!result.course.weights) return 'Pesos de 2027 indisponíveis para este turno'
    if (result.status === 'minimum') return 'Abaixo das mínimas do edital'
    if (result.cutoff === null) return 'Sem nota publicada nesta chamada para a modalidade'
    if (result.delta === null) return 'Preencha as cinco notas'
    if (result.delta === 0) return 'Igual à referência de 2026'
    const gap = scoreFormat.format(Math.abs(result.delta))
    return result.delta < 0 ? 'Faltam ' + gap + ' pts' : '+' + gap + ' pts acima'
  }

  function detailText(result) {
    const text = comparisonText(result)
    if (result.status !== 'minimum' || result.delta === null) return text
    const gap = scoreFormat.format(Math.abs(result.delta))
    const comparison = result.delta < 0 ? gap + ' pts abaixo da referência' :
      result.delta > 0 ? gap + ' pts acima da referência' : 'igual à referência'
    return text + ' · ' + comparison
  }

  function renderFeatured(result, modality, reference) {
    const { course, score, reasons, cutoff } = result
    byId('enem-score').textContent = score === null ? '—' : scoreFormat.format(score + 1e-9)
    byId('enem-summary').textContent = !course.weights ? comparisonText(result) + '.' : score === null ? 'Preencha as cinco notas para calcular.' :
      modality + ' · ' + detailText(result) + '.'
    byId('enem-reference').textContent = reference + ' · ' + modality +
      (cutoff === null ? ' · sem nota publicada' : ' · ' + scoreFormat.format(cutoff) + ' pts')

    const weights = course.weights ? areaNames.map((area, index) => {
      const item = document.createElement('div')
      const label = document.createElement('dt')
      const value = document.createElement('dd')
      label.textContent = area
      value.textContent = '×' + decimal.format(course.weights[index]) + ' · mín. ' + decimal.format(course.minimums[index])
      item.append(label, value)
      return item
    }) : []
    byId('enem-weights').replaceChildren(...weights)
    byId('enem-minimum').textContent = course.weights ? 'Média mínima no edital: ' + decimal.format(course.averageMinimum) + '.' :
      'O Anexo II não informa os pesos e as mínimas deste turno.'
    const notice = byId('enem-minimums-alert')
    notice.hidden = !reasons.length
    notice.textContent = reasons.length ? 'Mínimas exigidas que você ainda precisa atingir: ' + reasons.join(', ') + '.' : ''
  }

  function createRow(result, reference, priority) {
    const { course, score, cutoff, status } = result
    const row = document.createElement('tr')
    const courseCell = row.insertCell()
    const button = document.createElement('button')
    const context = document.createElement('small')
    button.type = 'button'
    button.dataset.courseId = course.id
    button.textContent = courseTitle(course)
    context.textContent = (priority ? priority + 'ª opção · ' : '') + courseContext(course)
    courseCell.append(button, context)

    const scoreCell = row.insertCell()
    scoreCell.dataset.label = 'Sua média'
    scoreCell.textContent = score === null ? '—' : scoreFormat.format(score + 1e-9)
    const cutoffCell = row.insertCell()
    cutoffCell.dataset.label = reference
    cutoffCell.textContent = cutoff === null ? '—' : scoreFormat.format(cutoff)
    const comparisonCell = row.insertCell()
    comparisonCell.className = 'comparison-' + status
    comparisonCell.textContent = detailText(result)
    return row
  }

  function render() {
    const scores = readScores()
    const modality = modalityPicker.value
    const round = roundPicker.value
    const reference = roundPicker.selectedOptions[0].textContent + ' · 2026'
    byId('enem-cutoff-heading').textContent = reference
    byId('enem-round-source').href = roundSources[round]
    const selected = scopedCourses.find(course => course.id === coursePicker.value)
    renderFeatured(evaluate(selected, scores, modality, round), modality, reference)
    const terms = normalize(search.value.trim()).split(/\s+/).filter(Boolean)
    const scope = new Set(scopedCourses.map(course => course.id))
    const rank = new Map(chosen.map((id, index) => [id, index + 1]))
    const results = searchableCourses
      .filter(({ course, searchText }) =>
        scope.has(course.id) &&
        (!onlyChoices.checked || rank.has(course.id)) &&
        terms.every(term => searchText.includes(term)))
      .map(({ course }) => evaluate(course, scores, modality, round))
    const reached = results.filter(result => result.status === 'reached').length
    const visible = results.filter(result => filter.value === 'all' || result.status === filter.value)
    if (onlyChoices.checked) {
      visible.sort((a, b) => rank.get(a.course.id) - rank.get(b.course.id))
    } else if (scores) {
      const order = { reached: 0, below: 1, minimum: 2, unavailable: 3 }
      visible.sort((a, b) => order[a.status] - order[b.status] ||
        (b.delta ?? -Infinity) - (a.delta ?? -Infinity) || alphabetic(a, b))
    }
    rows.replaceChildren(...visible.map(result => createRow(result, reference, rank.get(result.course.id))))
    byId('enem-empty').hidden = visible.length > 0
    byId('enem-count').textContent = visible.length + (visible.length === 1 ? ' curso exibido' : ' cursos exibidos') +
      (scores ? ' · ' + reached + (reached === 1 ? ' atingiria a referência' : ' atingiriam a referência') + ' na busca.' : '.')
  }

  for (const field of [...fields, search]) field.addEventListener('input', render)
  for (const picker of [coursePicker, roundPicker, modalityPicker, filter, onlyChoices]) picker.addEventListener('change', render)
  for (const picker of [choiceMode, careerPicker, areaPicker]) {
    picker.addEventListener('change', () => {
      chosen = []
      updateCoursePickers()
      render()
    })
  }
  for (const picker of choicePickers) {
    picker.addEventListener('change', () => {
      const previouslyEmpty = chosen.length === 0
      chosen = choicePickers.map(option => option.value).filter(Boolean)
      updateCoursePickers()
      if (chosen.length) {
        if (previouslyEmpty) {
          onlyChoices.checked = true
          search.value = ''
          filter.value = 'all'
        }
        coursePicker.value = chosen[0]
      }
      render()
    })
  }
  byId('enem-clear').addEventListener('click', () => {
    for (const field of fields) field.value = ''
    fields[0].focus()
    render()
  })
  rows.addEventListener('click', event => {
    const button = event.target.closest('[data-course-id]')
    if (!button) return
    coursePicker.value = button.dataset.courseId
    render()
    coursePicker.focus()
  })
  render()
})()
