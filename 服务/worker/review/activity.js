// Outside the learning timeline. A read can never become evidence.
export function createActivity() {
  // Keep existing activity keys intact, reserve the mirror replay marker.
  const original = ['数学', '物理', '化学', '生物']
  const actionKey = s => original.includes(s) ? s : 'queue/'+s
  async function advance(db, owner, action, time, count) {
    const [row] = await db.batch([db.prepare(
      'INSERT INTO wengu_activity(owner,action,at_ms,count_value) VALUES (?,?,?,?) ' +
      'ON CONFLICT(owner,action) DO UPDATE SET at_ms=excluded.at_ms,count_value=excluded.count_value ' +
      'WHERE excluded.at_ms > wengu_activity.at_ms'
    ).bind(owner, action, time, count)])
    if (!row?.success) throw Error('温故暂时无法确认时间')
    return row.meta.changes === 1
  }
  const mirror = (db, owner, time) => advance(db, owner, 'mirror', time, 0)
  async function note(db, owner, subject, count) {
    if (!subject || subject.length>36) return
    try { await advance(db, owner, actionKey(subject), Date.now(), count) }
    catch { console.warn('queue receipt unavailable') }
  }
  async function recent(db, owner, subject) {
    const [row] = await db.batch([db.prepare(
      'SELECT action,at_ms,count_value FROM wengu_activity WHERE owner=?'
    ).bind(owner)])
    return Object.fromEntries(row.results
      .filter(r => (original.includes(r.action)||r.action.startsWith('queue/')) && (!subject || actionKey(subject) === r.action))
      .map(r => [r.action.replace(/^queue\//,''), {at:new Date(r.at_ms).toISOString(), returned:r.count_value, unit:'候选组'}]))
  }
  return {mirror, note, recent}
}
