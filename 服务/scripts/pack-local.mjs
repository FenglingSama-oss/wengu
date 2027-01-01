// Prepare a portable reader. This does not start synchronization or open a database.
import { mkdir, copyFile } from 'node:fs/promises'
import {presets} from '../worker/learning/curricula.mjs'
const root = new URL('../',import.meta.url)
const out = new URL('离线程序/',root)
await mkdir(new URL('packs/',out),{recursive:true})
const files = [
  ...[...Object.keys(presets),'defaults'].map(name=>['worker/learning/packs/'+name+'.json','packs/'+name+'.json']),
  ['worker/learning/curricula.mjs','curricula.mjs'],
  ['worker/learning/framework.mjs','framework.mjs'],
  ['drizzle/0000_learning.sql','schema.sql'],
  ['local/mirror.mjs','mirror.mjs'],
  ...['catalog','engine','page'].map(name=>['worker/learning/'+name+'.js',name+'.mjs'])
]
for (const [source,target] of files) await copyFile(new URL(source,root),new URL(target,out))
console.log('已生成离线程序。')
