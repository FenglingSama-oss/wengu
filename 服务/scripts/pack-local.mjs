// Prepare a portable reader. This does not start synchronization or open a database.
import { mkdir, copyFile } from 'node:fs/promises'
import { createCatalog } from '../worker/learning/catalog.js'
import config from '../framework.json' with { type: 'json' }
createCatalog(config)
const root = new URL('../',import.meta.url)
const out = new URL('离线程序/',root)
await mkdir(out,{recursive:true})
const files = [
  ['framework.json','framework.json'],
  ['worker/learning/framework.mjs','framework.mjs'],
  ['drizzle/0000_learning.sql','schema.sql'],
  ['local/mirror.mjs','mirror.mjs'],
  ...['catalog','engine','page'].map(name=>['worker/learning/'+name+'.js',name+'.mjs'])
]
for (const [source,target] of files) await copyFile(new URL(source,root),new URL(target,out))
console.log('已生成离线程序。')
