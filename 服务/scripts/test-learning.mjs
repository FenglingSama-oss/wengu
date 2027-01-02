// Run every public operation with a deliberately inaccessible archive.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
globalThis.fetch=()=>{throw Error('No external requests')}
Date.now=()=>Date.parse('2027-01-03T10:00:00+08:00')
const {env,sqlite}=sandbox()
let reads=0
Object.defineProperty(env,'BUCKET',{get(){ reads++; throw Error('Old archive disabled') }})
const request=localCall(worker,env)
const tools=(await (await request('mcp',{method:'tools/list',id:1})).json()).result.tools
assert.deepEqual(tools.map(t=>t.name).sort(),['correct_learning_evidence','edit_framework','get_learning_profile','record_learning_evidence','record_study_scope','review_queue','study_framework','study_summary'])
assert.ok(tools.every(t=>t.annotations.readOnlyHint===!(t.name.startsWith('record_')||['correct_learning_evidence','edit_framework'].includes(t.name))))
assert.equal(tools.find(t=>t.name==='correct_learning_evidence').annotations.destructiveHint,true)
assert.match(tools.find(t=>t.name==='correct_learning_evidence').description,/本次.*自动更正.*其他记录仅按本人明确要求.*不确定就不改.*回读.*告知/)
assert.equal(tools.find(t=>t.name==='edit_framework').annotations.destructiveHint,true)
const rpc=async(name,args={},error=false,user='demo')=>{
 const q=localCall(worker,env,user)
 const {result}=await (await q('mcp',{method:'tools/call',id:1,params:{name,arguments:args}})).json()
 assert.equal(result.isError,error,result.content[0].text)
 return JSON.parse(result.content[0].text)
}
const subject='数学', write='record_learning_evidence', queue='review_queue', report='study_summary'
const step={name:'检验端点',status:'薄弱',evidence:'遗漏端点',first:true}
const entry={subject,context:'测试情境',skills:[step,{name:'列方程',status:'独立',evidence:'独立完成'}],
 studiedOn:'2026-12-28',sourceType:'独立作答',attemptKey:'trial'}
const count=()=>sqlite.prepare("SELECT count(*) n FROM learning_events").get().n
for(const name of ['search_pony_questions','save_pony_question','record_pony_attempt'])await rpc(name,{},true)
for(const path of ['sync','learning/sync','duplicates','duplicates/list','status','abilities']) {
 assert.equal((await request(path,{})).status,410)
}
for(const bad of [{context:'data:image/png;base64,abc'},{skills:[]},{skills:[step,step]},
 {skills:[{...step,status:'独立'}]},{studiedOn:'2027-01-04'},{studiedOn:'2026-12-32'},
 {subject:''},{sourceType:'历史补录',studiedOn:undefined},{questionText:'无原题入口'}]){
 await rpc(write,{...entry,...bad},true)
}
assert.equal(count(),0)
assert.equal((await worker.fetch(new Request('https://preview.invalid/learning/data'),env)).status,401)
assert.ok((await rpc(write,{...entry,testOnly:true})).isolated)
assert.equal((await rpc(report)).learning.withEvidence,0)
assert.equal((await rpc(queue,{subject,testOnly:true})).learning.totalGroups,1)
assert.equal((await rpc(report)).recentQueueReads.数学,undefined)
await Promise.all([rpc(write,entry),rpc(write,entry)])
assert.ok((await rpc(write,entry)).duplicate)
assert.equal(count(),2)
assert.equal((await rpc(report,{},false,'other-user')).learning.withEvidence,0)
const before=await rpc(queue,{subject})
assert.equal(before.learning.totalGroups,1)
assert.equal(before.learning.proposals[0].name,step.name)
assert.deepEqual(await rpc('pony_review_queue',{subject}),before)
assert.deepEqual(await rpc('pony_study_summary',{completeWeek:true}),await rpc(report,{completeWeek:true}))
assert.equal((await rpc(report)).recentQueueReads.数学.returned,1)
for(const full of [true,false]){
 const week=await rpc(report,{completeWeek:true,full})
 assert.equal(week.last7.bySubject.数学.steps.events,1)
 assert.equal(week.last7.bySubject.数学.notebook,undefined)
 const group=await rpc(queue,{subject,full})
 assert.doesNotMatch(JSON.stringify(group),/测试情境|questionText|"questions"|eventId|seqNo|attemptKey|"refs"/)
 const range=await rpc('get_learning_profile',{subject,fromDay:'2026-12-27',toDay:'2027-01-02',full})
 assert.equal(range.range.events,1)
 assert.equal(range.notebookRange,undefined)
}
const page=await (await request('')).text()
assert.match(page,/温故/)
assert.doesNotMatch(page,/小马|\/learning\/sync|\/duplicates/)
assert.equal((await (await request('learning/data')).json()).summary.standaloneEvents,1)
assert.equal(count(),2)
assert.deepEqual(await rpc(queue,{subject}),before)
const db=env.DB
env.DB=null
for (const [name,args] of [[write,entry],[report,{}],[queue,{subject}],['get_learning_profile',{subject}]]) await rpc(name,args,true)
assert.equal((await request('learning/data')).status,503)
env.DB=db
assert.equal(count(),2)
assert.equal(reads,0)
sqlite.close()
console.log('温故通过八个工具、权限、停用入口、并发重发、周报、页面、故障与隔离检查，原库访问为零。')
