import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
const root=new URL('../',import.meta.url)
const read=path=>readFile(new URL(path,root),'utf8')
// Only pack the explicit local, dependency-free modules. The deployment accepts one ESM file.
import {curricula,presets} from '../worker/learning/curricula.mjs'
let main=await read('worker/index.js')
for (const [file,symbol] of [['learning/catalog','catalog'],['learning/edit','createFrameworkEditor'],['learning/packages','createPackageService'],['learning/engine','createLearning'],['learning/corrections','createCorrections'],['learning/page','learningPage'],['learning/names','createNameLookup'],['review/chapters','createChapterPlan'],['review/service','createReviewService'],['review/activity','createActivity'],['review/summary','studySummary']]){
 const decl="import { "+symbol+" } from './"+file+".js'"
 if(!main.includes(decl))throw Error('Missing module '+file)
 let unit=await read('worker/'+file+'.js')
 if(file==='learning/catalog'){
   const marker="import { curricula, presets } from './curricula.mjs'"
   if(!unit.includes(marker))throw Error('Missing preset import')
   unit=unit.replace(marker,()=>'const presets=JSON.parse('+JSON.stringify(JSON.stringify(presets))+')\nconst curricula=Object.fromEntries('+JSON.stringify(Object.keys(curricula))+'.map(s=>[s,presets[s]]))')
 }
 if(file==='learning/catalog')for(const [name,id] of [['createFramework','framework']]){
   const line="import { "+name+" } from './"+id+".mjs'"
   const content=await read('worker/learning/'+id+'.mjs')
   if(!unit.includes(line)||!content.includes('export ')||/^import /m.test(content))throw Error('Unexpected framework module '+id)
   unit=unit.replace(line,()=>content.replace(/^export /m,''))
 }
 if(!unit.includes('export ')||/^import /m.test(unit))throw Error('Unexpected module structure '+file)
 main=main.replace(decl,()=>unit.replace(/^export /m,''))
}
await Promise.all(['dist/server/','dist/.openai/'].map(dir=>mkdir(new URL(dir,root),{recursive:true})))
await writeFile(new URL('dist/server/index.js',root),main)
await copyFile(new URL('.openai/hosting.json',root),new URL('dist/.openai/hosting.json',root))
console.log('Built Wengu.')
