import pack0 from './packs/数学.json' with {type:'json'}
import pack1 from './packs/物理.json' with {type:'json'}
import pack2 from './packs/化学.json' with {type:'json'}
import pack3 from './packs/生物.json' with {type:'json'}
import defaults from './packs/defaults.json' with {type:'json'}
export const presets=Object.fromEntries([pack0,pack1,pack2,pack3].map(p=>[p.subject,p.framework]))
if(!Array.isArray(defaults)||new Set(defaults).size!==defaults.length||defaults.some(s=>!Object.hasOwn(presets,s)))throw Error('请核对默认学科')
export const curricula=Object.fromEntries(defaults.map(s=>[s,presets[s]]))
