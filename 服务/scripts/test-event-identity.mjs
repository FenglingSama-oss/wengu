// Public tool protocol, in-memory SQLite and mock object store, no network.
import assert from 'node:assert/strict'
import {sandbox,localCall} from './mock-store.mjs'
import worker from '../dist/server/index.js'
Date.now=()=>Date.parse('2027-01-12T12:00:00+08:00')
globalThis.fetch=async()=>{throw Error('network disabled')}
const direct='record_learning_evidence'
const subject='数学',day='2027-01-02'
const step={name:'整体变号',status:'薄弱',evidence:'负号只作用于第一项'}
const entry={subject,context:'去括号的独立推理',studiedOn:day,sourceType:'独立作答',attemptKey:'a1',skills:[step]}
const other={...entry,attemptKey:'a2',context:'展开带负号的括号',skills:[{...step,evidence:'只给首项变了号，遗漏常数项'}]}
const progress={topic:'整式',phase:'在学'}
let checks=0
function box(){
 const {env,sqlite,store}=sandbox(),req=localCall(worker,env)
 const run=async(name,args)=>{
   const {result}=await (await req('mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})).json()
   const value=result.content[0].text
   assert.equal(result.isError,false,value)
   return JSON.parse(value)
 }
 const data=()=>JSON.parse(store.get('study/demo')?.content||'{"rows":[]}')
 const tally=()=>[data().rows.length,data().rows.reduce((n,q)=>n+q.events.length,0),
   sqlite.prepare("SELECT COUNT(*) n FROM learning_events WHERE origin='独立记录'").get().n,
   sqlite.prepare("SELECT COUNT(*) n FROM learning_references WHERE source_id LIKE 'scope/%'").get().n]
 return {run,tally,sqlite,env,data,req}
}
async function test(label,fn){
 const b=box()
 try{await fn(b);checks++}catch(e){console.error(label);throw e}finally{b.sqlite.close()}
}
function pending(r){
 assert.equal(r.saved,false)
 assert.equal(r.needsReview,true)
 assert.match(r.candidate.ref,/^ev\//)
 assert.ok(JSON.stringify(r).length<500)
 return [r.candidate.ref]
}
await test('重发和冲突均不得更改原有证据或进度',async({run,tally})=>{
 assert.ok((await run(direct,entry)).saved)
 assert.ok((await run(direct,{...entry,progress})).duplicate)
 const conflict=await run(direct,{...other,attemptKey:entry.attemptKey,distinctFrom:['ev/other']})
 assert.ok(conflict.needsReview&&!conflict.saved)
 pending(await run(direct,{...entry,studiedOn:'2027-01-03'}))
 assert.deepEqual(tally(),[0,0,1,0])
})
await test('改写、确认新事件、重复确认',async({run,tally})=>{
 await run(direct,entry)
 const hold=await run(direct,{...other,progress})
 assert.ok(hold.progress.skipped)
 const distinctFrom=pending(hold)
 pending(await run(direct,{...other,distinctFrom:['ev/invalid']}))
 assert.deepEqual(tally(),[0,0,1,0])
 const fresh={...other,distinctFrom,progress}
 const ok=await run(direct,fresh)
 assert.ok(ok.saved&&ok.progress.saved)
 assert.ok((await run(direct,fresh)).duplicate)
 assert.deepEqual(tally(),[0,0,2,1])
})
await test('同日不同情境的同一失误、换科、独立恢复、隔日复发',async({run,tally})=>{
 const once={...entry,subject:'物理',context:'斜面受力分析',skills:[{name:'受力分析',status:'薄弱',evidence:'漏掉摩擦力'}]}
 const again={...once,context:'传送带受力分析',attemptKey:'b'}
 const correct={...again,attemptKey:'c',skills:[{...once.skills[0],status:'独立',evidence:'完整列出所有力'}]}
 for(const args of [once,again,{...once,subject:'数学'},correct,{...once,attemptKey:'d',studiedOn:'2027-01-08'}])
   assert.ok((await run(direct,args)).saved)
 const p=(await run('get_learning_profile',{subject:'物理'})).points[0]
 assert.equal(p.observations,4)
 assert.equal(p.last.change,'复发')
 assert.deepEqual(tally(),[0,0,5,0])
})
await test('跨日换情境只调到期候选次序，不缩短间隔或虚报复发',async({run,sqlite})=>{
 const put=async(name,context,key,on)=>assert.ok((await run(direct,{...entry,context,attemptKey:key,studiedOn:on,
   nameChoices:[{name,use:name}],skills:[{...step,name}]})).saved)
 await put('持续失误','向量运算','c1',day)
 await put('集中失误','几何证明','b1',day)
 await put('集中失误','坐标计算','b2',day)
 await put('持续失误','函数推导','c2','2027-01-08')
 const list=(await run('review_queue',{subject})).learning.proposals
 assert.equal(list[0].name,'持续失误')
 assert.equal(list[0].due,'2027-01-09')
 assert.ok(!list[0].recurrent&&list[0].repeatedDifficulty)
 assert.equal(list[1].due,'2027-01-03')
 assert.equal(list[1].name,'集中失误')
 assert.equal(sqlite.prepare('SELECT count(*) n FROM learning_events').get().n,4)
})
await test('只提示一个候选，保留其他步骤和试用区隔离',async({run,tally})=>{
 const multi={...entry,skills:[step,{name:'合并同类项',status:'独立',evidence:'正确合并'}]}
 await run(direct,multi)
 const changed={...other,context:entry.context,skills:[multi.skills[1],step]}
 const check=await run(direct,changed)
 pending(check)
 assert.ok(!check.candidates&&!check.updates)
 assert.ok((await run(direct,{...changed,testOnly:true})).saved)
 assert.ok((await run(direct,{...entry,attemptKey:'new',skills:[{...step,name:'因式分解'}]})).saved)
 assert.deepEqual(tally(),[0,0,3,0])
})
await test('明确复练保留真实失误和进步，稳定标识与同日原样改号重发仍拦截',async({run,tally})=>{
 await run(direct,entry)
 const again={...entry,attemptKey:'retry',sourceType:'变式复练',newAttempt:true}
 assert.ok((await run(direct,again)).saved)
 assert.ok((await run(direct,again)).duplicate)
 pending(await run(direct,{...again,attemptKey:'copied'}))
 const conflict=await run(direct,{...again,skills:other.skills})
 assert.ok(conflict.needsReview&&!conflict.saved)
 const correct={...entry,context:'化简 3x-(10x+7)',skills:[{...step,status:'独立',evidence:'两项都已变号'}],attemptKey:'independent'}
 assert.ok((await run(direct,correct)).saved)
 const variant={...correct,context:'化简 3x-(11x+7)',attemptKey:'another'}
 pending(await run(direct,variant))
 assert.ok((await run(direct,{...variant,newAttempt:true})).saved)
 assert.ok((await run(direct,{...variant,newAttempt:true})).duplicate)
 pending(await run(direct,{...correct,attemptKey:'copied2',newAttempt:true}))
 assert.deepEqual(tally(),[0,0,4,0])
})
console.log('独立记录、同日和跨日去重通过',checks,'组')
