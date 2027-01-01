// Outside the learning timeline. A read can never become evidence.
export function createActivity() {
  const subjects = ['数学', '物理', '化学', '生物']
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
    if (!subjects.includes(subject)) return
    try { await advance(db, owner, subject, Date.now(), count) }
    catch { console.warn('queue receipt unavailable') }
  }
  async function recent(db, owner, subject) {
    const [row] = await db.batch([db.prepare(
      'SELECT action,at_ms,count_value FROM wengu_activity WHERE owner=?'
    ).bind(owner)])
    return Object.fromEntries(row.results
      .filter(r => subjects.includes(r.action) && (!subject || subject === r.action))
      .map(r => [r.action, {at:new Date(r.at_ms).toISOString(), returned:r.count_value, unit:'候选组'}]))
  }
  return {mirror, note, recent}
}
