// Complete weeks end on Saturday in Beijing. Freeze the learning profile
// at that boundary so a later answer cannot affect the report.
export function studySummary(learning, data, args, limit, now=Date.now()) {
  const date = ms => new Date(ms + 8*3600000).toISOString().slice(0,10)
  const today = date(now)
  const day = 86400000
  const sunday = new Date(today).getUTCDay()
  const end = Date.parse(today) - (args.completeWeek ? sunday+1 : 0)*day
  const view = learning.profile(data, end)
  const subject = String(args.subject || '').trim().replace(/\s+/g, ' ')
  const names = new Set()
  if (subject) names.add(subject)
  if (args.completeWeek) {
    const start = date(end-13*day)
    for (const event of view.timeline) if (event.on >= start) names.add(event.subject)
  } else {
    for (const point of view.items) names.add(point.subject)
  }
  const offset = args.offset || 0
  const selected = [...names].sort().slice(offset, offset+limit)
  const page = offset+limit < names.size ? {nextOffset:offset+limit} : {}
  const coverage = '按北京时间原学习日计次，同次多步只算一次。held 表示隔一段时间后仍独立完成。未记录的学习情况未知。'
  function period(to) {
    const fromDay = date(to-6*day), toDay = date(to)
    const bySubject = Object.fromEntries(selected.map(s => {
      const {recent,fromDay:from,toDay:until,...steps} = learning.interval(view,s,fromDay,toDay,2,!!args.full)
      if (args.full) steps.recent=recent
      return [s,{steps}]
    }))
    return {fromDay,toDay,bySubject}
  }
  if (args.completeWeek) {
    return {today,completeWeek:true,last7:period(end),prior7:period(end-7*day),...page,partial:false,coverage}
  }
  const summarize = s => {
    const part = learning.digest(view,s,2,{full:!!args.full})
    if (args.full) return part
    const span = ({recent,changes,...period}) => ({...period,changes:changes?.slice(0,3)})
    return {points:part.points,withEvidence:part.withEvidence,active:part.active,sleeping:part.sleeping,
      totalGroups:part.totalGroups,progress:part.progress,untested:part.coverage.untestedCount,
      last7:span(part.last7),prior7:span(part.prior7)}
  }
  return {today,coverage,...page,learning:{...view.summary,
    bySubject:Object.fromEntries(selected.map(s => [s,summarize(s)]))}}
}
