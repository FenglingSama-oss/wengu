import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
const {env,sqlite}=sandbox(),request=localCall(worker,env)
const rpc=async(name,args)=>{
 const {result}=await (await request('mcp',{id:2,method:'tools/call',params:{name,arguments:args}})).json()
 assert.equal(result.isError,false)
 return JSON.parse(result.content[0].text)
}
Date.now=()=>Date.parse('2027-01-03T02:00:00Z')
const subject='数学'
for(let i=0;i<23;i++) {
 const name='校验步骤'+i
 const args={subject,context:'隔离情境'+i,attemptKey:'case'+i,studiedOn:'2026-12-30',
  sourceType:'独立作答',skills:[{name,status:'薄弱',evidence:'实际演练'+i}],nameChoices:[{name,use:name}]}
 assert.ok((await rpc('record_learning_evidence',args)).saved)
}
const run=(offset=0,full=false)=>rpc('review_queue',{subject,offset,full})
const a=await run(),b=await run(a.nextOffset),detail=await run(0,true)
assert.equal(a.nextOffset,12)
assert.equal(b.nextOffset,undefined)
assert.equal(new Set([...a.learning.proposals,...b.learning.proposals].map(p=>p.name)).size,23)
assert.ok(JSON.stringify(a).length<JSON.stringify(detail).length)
assert.deepEqual(detail.learning.proposals.map(p=>p.name),a.learning.proposals.map(p=>p.name))
assert.equal((await rpc('study_summary',{subject})).learning.standaloneEvents,23)
assert.deepEqual(a,await run())
console.log('温故候选分页与精简输出通过。')
sqlite.close()
