// Synthetic learning snapshot, no environment file, credentials or legacy notebook.
import {mkdtempSync,mkdirSync,copyFileSync,rmSync,readFileSync,existsSync} from 'node:fs'
import {join,resolve,dirname,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {sandbox} from '../服务/scripts/mock-store.mjs'
import {createLearning} from '../服务/worker/learning/engine.js'
import {catalog} from '../服务/worker/learning/catalog.js'
const root=fileURLToPath(new URL('../',import.meta.url))
const work=mkdtempSync(join(root,'验证','isolated-'))
const bin=join(work,'runtime','自动同步'),dir=join(work,'知识与能力档案','程序')
const {env,sqlite}=sandbox(),model=createLearning(catalog)
try{
 mkdirSync(bin,{recursive:true});mkdirSync(dir,{recursive:true})
 copyFileSync(join(root,'同步','wengu.cjs'),join(bin,'wengu.cjs'))
 ;(await import('node:fs')).cpSync(join(root,'服务','worker','learning','packs'),join(dir,'packs'),{recursive:true})
 for(const file of ['curricula.mjs','framework.mjs'])copyFileSync(join(root,'服务','worker','learning',file),join(dir,file))
 for(const name of ['engine','catalog','page','mirror','schema']){
  const source=name==='schema'?'drizzle/0000_learning.sql':name==='mirror'?'local/mirror.mjs':'worker/learning/'+name+'.js'
  copyFileSync(join(root,'服务',source),join(dir,name+(name==='schema'?'.sql':'.mjs')))
 }
 await model.record(env.DB,'test',{subject:'数学',sourceType:'独立作答',context:'隔离练习',attemptKey:'sample',skills:[{name:'检查范围',status:'独立',evidence:'正确'}]})
 const data=await model.load(env.DB,'test')
 const learning={version:1,full:true,syncedAt:new Date().toISOString(),counts:{points:1,references:0,events:1},data}
 const run=input=>spawnSync(process.execPath,['--no-warnings',join(bin,'wengu.cjs')],{input:JSON.stringify(input),encoding:'utf8',cwd:bin})
 assert.equal(run({learning:{...learning,full:false}}).status,1)
 const result=run({learning})
 assert.equal(result.status,0)
 assert.equal(JSON.parse(result.stdout).standaloneEvents,1)
 const html=resolve(dir,'../我的学习档案.html')
 assert.match(readFileSync(html,'utf8'),/温故/)
 assert.equal(run({learning:{...learning,syncedAt:'2020-01-01T00:00:00Z'}}).status,1)
 assert.ok(!existsSync(join(work,'runtime','wrong-notebook-HEAD')))
 console.log('隔离镜像接收通过，无旧题库、旧程序或配对信息。')
}finally{
 sqlite.close()
 if(dirname(work)===resolve(root,'验证') && basename(work).startsWith('isolated-'))rmSync(work,{recursive:true})
}
