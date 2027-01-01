// Chapters describe study scope. Only dated evidence sets a practice date.
export function createChapterPlan(view, requested, expanded = false) {
  const subject = String(requested || '').trim().replace(/\s+/g, ' ')
  const phaseRank = { '学过': 0, '在学': 1, '预习': 2, '未学': 3 }
  const key = (s, t) => JSON.stringify([s, t])
  const groups = new Map()
  // Multiple targets may describe one chapter. A more recent correction
  // supersedes older descriptions, with the narrower scope preferred on ties.
  for (const row of view.progress) {
    if (subject && row.subject !== subject) continue
    const id = key(row.subject, row.topic)
    const saved = groups.get(id)
    if (saved && (saved.on > row.on ||
        (saved.on === row.on && phaseRank[saved.phase] >= phaseRank[row.phase]))) continue
    groups.set(id, { ...row })
  }
  const all = [...groups.values()]
  const eligible = all.filter(r => r.phase === '学过' || r.phase === '在学')
  const byTarget = new Map()
  for (const row of eligible) {
    for (const name of row.targets) {
      const id = key(row.subject, name)
      if (!byTarget.has(id)) byTarget.set(id, [])
      byTarget.get(id).push(row)
    }
  }
  // Exact current target or a teacher's explicit link to an existing topic.
  // Never infer chapter completion from a question or an unverified contact.
  for (const event of view.timeline) {
    if (subject && event.subject !== subject) continue
    for (const mark of event.marks) {
      if (mark.status === '待验证') continue
      const rows = mark.topic ? [groups.get(key(event.subject, mark.topic))] :
        (byTarget.get(key(event.subject, mark.name)) || [])
      for (const row of rows) {
        if (!row || event.on < row.on || phaseRank[row.phase] >= 2) continue
        if (!row.practiced || event.on > row.practiced) row.practiced = event.on
      }
    }
  }
  // A scope-only record has a synthetic target named after the chapter.
  const scopeName = topic => '知识·' + topic.replace(/^知识·/, '')
  const brief = r => {
    const {topic, phase, on, targets, practiced} = r
    const showTargets = expanded || phase === '在学'
    return {topic, phase, on, ...(practiced ? {practiced} : {}),
      ...(!subject ? {subject:r.subject} : {}),
      ...(showTargets && (expanded || targets.length !== 1 || targets[0] !== scopeName(topic)) ?
        {targets:targets.slice(0, expanded ? 12 : 4)} : {})}
  }
  const limit = expanded ? 36 : 12
  const blocked = all.filter(r => phaseRank[r.phase] >= 2)
  const visible = all.length <= limit ? all : [...blocked, ...eligible].slice(0, limit)
  return {
    progress: visible.map(brief),
    omitted: all.length - visible.length,
    canSuggest({subject, topic, name}, normalize) {
      const row = groups.get(key(subject, topic))
      if (!row || phaseRank[row.phase] >= 2) return false
      return name !== normalize(scopeName(topic))
    }
  }
}
