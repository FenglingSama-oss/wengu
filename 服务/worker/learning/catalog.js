import { createFramework } from './framework.mjs'

// This projection can be rebuilt from the JSON alone. No user state lives here.
export function createCatalog(config, edited=false) {
  function normalize(name) {
    return name.trim().replace(/^知识(?:点)?\s*[·：:]\s*/, '知识·')
      .replace(/^能力\s*[·：:]\s*/, '').replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1')
  }
  const index = new Map()
  const key = (subject, name) => JSON.stringify([subject, name])
  function node(subject, name, chapter, lookup = false) {
    const id = key(subject, name)
    if (!lookup && !index.has(id)) index.set(id, {subject, name, chapter, related: []})
    return index.get(id)
  }
  function link(a, b, type, back = '关联') {
    if (a === b) return
    if (!a.related.some(e => e.name === b.name)) a.related.push({name: b.name, type})
    if (!b.related.some(e => e.name === a.name)) b.related.push({name: a.name, type: back})
  }
  const framework = createFramework(config, normalize, edited)
  function resolve(overrides={}, subject='') {
    const data=Object.entries({...config,...overrides}).filter(([s,v])=>v&&(!subject||s===subject))
    return createCatalog(Object.fromEntries(data),true)
  }
  framework.connect(node, link)
  const nodes = Object.freeze([...index.values()])
  const network = subject => subject ? nodes.filter(n => n.subject === subject) : nodes
  const related = (subject, name) => index.get(key(subject, normalize(name)))?.related || []
  function teach(q) {
    if (q.skill && q.kind && q.kind !== '错题' && !q.events?.some(e => e.skills?.length)) {
      const title = normalize(q.skill)
      return {topic: q.skill, basis: '待验证线索',
        names: [q.kind === '知识点' && !title.startsWith('知识·') ? '知识·' + title : title]}
    }
  }
  return {normalize, resolve, original:framework.original, subjects:framework.subjects, teach, check: () => null, network, related, framework}
}
