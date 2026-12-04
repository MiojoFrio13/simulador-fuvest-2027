(() => {
  const { courses, rounds } = window.FUVEST_CALL_DATA
  const get = id => document.getElementById(id)
  const roundPicker = get('fuvest-round')
  const search = get('fuvest-search')
  const modalityPicker = get('fuvest-modality')
  const filter = get('fuvest-filter')
  const careerPicker = get('fuvest-career')
  const choicePickers = [1, 2, 3, 4].map(number => get('fuvest-choice-' + number))
  const onlyChoices = get('fuvest-only-choices')
  const sourcePicker = get('fuvest-compare-source')
  const manualInput = get('fuvest-manual-score')
  const format = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const title = course => [course.name, course.shift].filter(Boolean).join(' · ')
  const unitLabel = course => course.unit === 'EP' ? 'Escola Politécnica (Poli)' : course.unit
  const collator = new Intl.Collator('pt-BR')
  const alphabetical = (a, b) => collator.compare(title(a), title(b))
  const historical = new Map(courses.map(course => [course.id, course]))
  const careers = new Map(window.FUVEST_CAREER_DATA.map(career => [String(career.id), career]))
  const catalog = [...careers.values()].sort((a, b) => String(a.id).localeCompare(String(b.id), 'pt-BR', { numeric: true }))
  for (const career of catalog) careerPicker.add(new Option(career.id + ' · ' + career.label, career.id))

  function searchEntry(course) {
    const name = normalize(course.name)
    const economics = name.startsWith('ciencias economicas') ? 'economia' : ''
    const fea = String(course.career) === '502' ? 'FEA São Paulo' : ''
    const primary = normalize([title(course), course.career, course.id, economics, fea].join(' '))
    return { course, primary, terms: primary + ' ' + normalize([course.unit, unitLabel(course)].filter(Boolean).join(' ')) }
  }

  const allCourses = [...courses].sort(alphabetical).map(searchEntry)
  let searchable = allCourses
  let chosen = []
  let calculation = { mode: 'final', score: null, eliminated: false }

  for (const round of rounds) roundPicker.add(new Option(round.label, round.id))

  function comparisonScore() {
    const manual = sourcePicker.value === 'manual'
    get('fuvest-manual-field').hidden = !manual
    if (manual) {
      const raw = manualInput.value.trim()
      const value = Number(raw.replace(',', '.'))
      const valid = /^(?:\d+(?:[,.]\d{1,2})?|[,.]\d{1,2})$/.test(raw) && value <= 1000
      manualInput.setAttribute('aria-invalid', String(Boolean(raw) && !valid))
      return {
        score: valid ? Math.round(value * 100) : null,
        message: raw ? 'Informe uma nota final de 0 a 1.000.' : 'Digite a nota final do seu boletim.',
        eliminated: false,
        manual,
      }
    }

    let message = 'Preencha suas notas no modo Nota final para comparar.'
    if (calculation.mode === 'goal') message = 'Use o modo Nota final ou digite a nota final do boletim.'
    if (calculation.eliminated) message = 'As notas informadas têm um critério de eliminação.'
    return { ...calculation, message, manual }
  }

  function compare(course, round, modality, input) {
    const cutoff = course.cutoffs?.[round]?.[modality] ?? null
    const needsSpecificScore = !input.manual && course.requiresSpecificScore
    const score = needsSpecificScore || input.eliminated ? null : input.score
    const entry = { course, cutoff, score, delta: null, status: 'unavailable' }
    if (cutoff === null) return { ...entry, label: 'Sem nota publicada' }
    if (needsSpecificScore) return { ...entry, label: 'Informe a nota final com Competências Específicas' }
    if (input.eliminated) return { ...entry, label: 'Critério de eliminação', status: 'minimum' }
    if (score === null) return { ...entry, label: 'Informe a sua nota', status: 'pending' }

    const delta = score - Math.round(cutoff * 100)
    const difference = format.format(Math.abs(delta) / 100)
    const label = delta > 0 ? '+' + difference + ' pts acima' :
      delta < 0 ? 'Faltam ' + difference + ' pts' : 'Igual à referência'
    return { ...entry, delta, label, status: delta >= 0 ? 'reached' : 'below' }
  }

  function makeRow(result, reference, priority) {
    const { course, score, cutoff, status } = result
    const row = document.createElement('tr')
    const courseCell = row.insertCell()
    const name = document.createElement('span')
    name.className = 'comparison-course'
    name.textContent = title(course)
    const unit = document.createElement('small')
    unit.textContent = [priority ? priority + 'ª opção' : '', course.id, unitLabel(course)].filter(Boolean).join(' · ')
    courseCell.append(name, unit)

    const scoreCell = row.insertCell()
    scoreCell.dataset.label = 'Sua nota'
    scoreCell.textContent = score === null ? '—' : format.format(score / 100)
    const cutoffCell = row.insertCell()
    cutoffCell.dataset.label = reference
    cutoffCell.textContent = cutoff === null ? '—' : format.format(cutoff)
    const outcome = row.insertCell()
    outcome.className = 'comparison-' + status
    outcome.textContent = result.label
    return row
  }

  function render() {
    const input = comparisonScore()
    const round = rounds.find(call => call.id === roundPicker.value)
    const reference = round.label + ' · 2026'
    get('fuvest-cutoff-heading').textContent = reference
    get('fuvest-round-source').href = round.url
    get('fuvest-compare-score').textContent = input.score === null || input.eliminated ? input.message :
      'Sua nota final · ' + format.format(input.score / 100)
    const query = normalize(search.value.trim()).split(/\s+/).filter(Boolean)
    const rank = new Map(chosen.map((id, index) => [id, index + 1]))
    const scope = onlyChoices.checked ? searchable.filter(item => rank.has(item.course.id)) : searchable
    const direct = scope.filter(item => query.every(term => item.primary.includes(term)))
    const found = direct.length ? direct : scope.filter(item => query.every(term => item.terms.includes(term)))
    const matches = found.map(({ course }) => compare(course, round.id, modalityPicker.value, input))
    const reached = matches.filter(row => row.status === 'reached').length
    const visible = matches.filter(row => filter.value === 'all' || row.status === filter.value)
    if (onlyChoices.checked) {
      visible.sort((a, b) => rank.get(a.course.id) - rank.get(b.course.id))
    } else if (input.score !== null && !input.eliminated) {
      visible.sort((a, b) => (b.delta ?? -Infinity) - (a.delta ?? -Infinity) || alphabetical(a.course, b.course))
    }

    get('fuvest-rows').replaceChildren(...visible.map(row => makeRow(row, reference, rank.get(row.course.id))))
    get('fuvest-comparison-table').hidden = !visible.length
    get('fuvest-comparison-empty').hidden = Boolean(visible.length)
    const count = visible.length === 1 ? '1 curso exibido' : visible.length + ' cursos exibidos'
    get('fuvest-count').textContent = count + (input.score !== null && !input.eliminated ?
      ' · ' + reached + (reached === 1 ? ' atinge a referência nesta busca' : ' atingem a referência nesta busca') : '')
  }

  function updateChoices() {
    const career = careers.get(careerPicker.value)
    const options = career?.courses ?? []
    const limit = Math.min(career?.maxChoices ?? 0, options.length)
    get('fuvest-only-choices-field').hidden = !chosen.length
    if (!chosen.length) onlyChoices.checked = false
    const hint = get('fuvest-choices-hint')
    if (!career) hint.textContent = 'Selecione uma carreira para liberar até quatro opções de curso e turno em ordem de preferência.'
    else if (limit === 1) hint.textContent = 'Esta carreira permite uma opção de curso e turno.'
    else hint.textContent = 'Esta carreira permite até ' + limit + ' opções em ordem de preferência.'

    choicePickers.forEach((picker, index) => {
      const current = chosen[index] ?? ''
      const available = options.filter(course => course.id === current || !chosen.includes(course.id))
      picker.closest('.field').hidden = Boolean(career) && index >= limit
      const placeholder = index ? 'Opcional' : career ? 'Selecione um curso' : 'Selecione a carreira primeiro'
      picker.replaceChildren(new Option(placeholder, ''),
        ...available.map(course => new Option([title(course), unitLabel(course)].filter(Boolean).join(' — '), course.id)))
      picker.value = current
      picker.disabled = index >= limit || index > chosen.length || !available.length
    })
  }

  careerPicker.addEventListener('change', () => {
    chosen = []
    const career = careers.get(careerPicker.value)
    searchable = career ? career.courses.map(course => {
      const cutoff = historical.get(course.historicalId)
      return searchEntry({ ...cutoff, ...course, career: career.id })
    }) : allCourses
    search.value = ''
    filter.value = 'all'
    updateChoices()
    render()
  })
  for (const picker of choicePickers) {
    picker.addEventListener('change', () => {
      const wasEmpty = !chosen.length
      chosen = choicePickers.map(option => option.value).filter(Boolean)
      updateChoices()
      if (wasEmpty && chosen.length) {
        onlyChoices.checked = true
        search.value = ''
        filter.value = 'all'
      }
      render()
    })
  }

  document.addEventListener('fuvest-score', event => {
    calculation = event.detail
    if (sourcePicker.value === 'calculated') render()
  })
  for (const control of [sourcePicker, roundPicker, modalityPicker, filter, onlyChoices]) control.addEventListener('change', render)
  for (const input of [manualInput, search]) input.addEventListener('input', render)
  updateChoices()
  render()
})()
