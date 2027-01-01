// Subject-scoped review uses the learning database. No notebook, page,
// synchronization or transport dependency belongs in this module.
export function createReviewService(learning, chapterPlan) {
  const subjectOf = s => String(s || '').trim().replace(/\s+/g, ' ')
  function queue(view, args, size) {
    const subject = subjectOf(args.subject)
    const full = !!args.full
    const plan = chapterPlan(view, subject, full)
    const digest = learning.digest(view, subject, size, {offset:args.offset || 0, full, canSuggest:plan.canSuggest})
    if (!full) learning.compactQueue(digest, subject)
    digest.progress = plan.progress
    if (plan.omitted) digest.coverage.moreProgress = plan.omitted
    digest.note = 'progress 仅表示学习范围，在学只用已接触部分。practiced 是有据的最近练习。无错题也可自主选重点。综合练习可按整体能力记录。' +
      (digest.proposals.some(p=>p.kind==='首次复习')?'首次复习是本人指定的重点，尚无可判断表现。实际练到时沿用该名称记作答。':'') +
      (full ? digest.note : 'last 为可判断表现，latestContact 仅接触，near 临近到期，spot 可选。易错条件不等于个人常错。')
    return digest
  }
  async function load(db, owner, subject) {
    const data = await learning.load(db, owner, subjectOf(subject))
    return {data,view:learning.profile(data)}
  }
  async function record(db, owner, args) {
    return learning.record(db, owner, structuredClone(args))
  }
  return {queue, load, record}
}
