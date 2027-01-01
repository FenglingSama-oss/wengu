// Outside the learning timeline. A read can never become evidence.
export function createActivity() {
  // A custom subject can itself be called "mirror". Keep replay protection separate.
  const prefix = 'queue/'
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
    if (!subject || subject.length > 36) return
    try { await advance(db, owner, prefix + subject, Date.now(), count) }
    catch { console.warn('queue receipt unavailable') }
  }
  async function recent(db, owner, subject) {
    const [row] = await db.batch([db.prepare(
      'SELECT action,at_ms,count_value FROM wengu_activity WHERE owner=?'
    ).bind(owner)])
    return Object.fromEntries(row.results
      .filter(r => r.action.startsWith(prefix) && (!subject || prefix + subject === r.action))
      .map(r => [r.action.slice(prefix.length), {at:new Date(r.at_ms).toISOString(), returned:r.count_value, unit:'候选组'}]))
  }
  return {mirror, note, recent}
}
