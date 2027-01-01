// Isolated MCP write contract, no credentials, external traffic or learner records.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
globalThis.fetch=()=>{throw Error('offline')}
const {env,sqlite,store}=sandbox()
const owner=JSON.stringify(['personal','demo'])
const client=(user='demo')=>async(name,args,fail=false)=>{
 const req=localCall(worker,env,user)
 const {result}=await(await req('mcp',{id:1,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})).json()
 assert.equal(result.isError,fail,result.content[0].text)
 return fail?result.content[0].text:JSON.parse(result.content[0].text)
}
const run=client(),other=client('other')
const direct='record_learning_evidence',scope='record_study_scope',profile='get_learning_profile'
const subject='物理',original='用速度时间图像求位移',variant='由速度时间图像算出位移',separate='用速度时间图像求路程'
const step=name=>({name,status:'独立',evidence:'独立画出各段并核对方向'})
const write=(name,k)=>({subject,sourceType:'独立作答',attemptKey:k,context:'情境'+k,skills:[step(name)],newAttempt:true})
const total=table=>sqlite.prepare('SELECT COUNT(*) n FROM learning_'+table).get().n
const counts=()=>['points','events','references','name_aliases'].map(total)
const choose=(name,use,remember=false)=>({name,use,remember})
const query=(name,extra={})=>({subject,matchNames:[name],...extra})
const seed=await run(direct,write(original,'a'))
assert.ok(seed.saved)
const req={...write(variant,'b'),progress:{topic:'阶段进度',phase:'在学',targets:[variant]}}
const held=await run(direct,req)
assert.ok(held.needsReview&&!held.saved)
assert.deepEqual(held.nameCandidates,[{name:variant,candidates:[original]}])
assert.doesNotMatch(JSON.stringify(held),/独立画出|情境a|student|attemptKey|eventId/)
assert.deepEqual(counts(),[1,1,0,0])
for(const nameChoices of [[choose('不存在',original)], [choose(variant,'知识·'+original)], [choose(variant,'错误目标')], [choose(variant,original),choose(variant,original)], [{name:variant,use:original,remember:'是'}]]){
 await run(direct,{...req,nameChoices},true)
}
assert.deepEqual(counts(),[1,1,0,0])
const confirmed={...req,nameChoices:[choose(variant,original,true)]}
const accepted=await run(direct,confirmed)
assert.ok(accepted.saved&&accepted.progress.saved)
assert.equal(accepted.rememberedNames,1)
assert.deepEqual(counts(),[1,2,1,1])
assert.ok((await run(direct,req)).duplicate)
env.DB={...env.DB}
assert.equal((await run(profile,query(variant))).nameCandidates[0].confirmed,original)
assert.equal((await run(direct,write(variant,'c'))).usedNames[0].use,original)
assert.deepEqual(counts(),[1,3,1,1])
for(const opt of [{subject:'化学'},{testOnly:true}]){
 assert.deepEqual((await run(profile,query(variant,opt))).nameCandidates[0].candidates,[])
}
assert.deepEqual((await other(profile,query(variant))).nameCandidates[0].candidates,[])
assert.deepEqual((await run(profile,query('知识·'+variant))).nameCandidates[0].candidates,[])
assert.ok((await run(direct,write(separate,'d'))).nameCandidates)
assert.ok((await run(direct,{...write(separate,'d'),nameChoices:[choose(separate,separate)]})).saved)
assert.deepEqual(counts(),[2,4,1,1])
assert.ok((await run(direct,write(separate,'e'))).saved)
await run(direct,{...write(separate,'f'),nameChoices:[choose(separate,original,true)]},true)
const conflict={...write(variant,'g'),skills:[step(original),step(variant)]}
await run(direct,conflict,true)
assert.deepEqual(counts(),[2,5,1,1])
// Distinct aliases cannot make the same attempt into a second event.
const maybe='从速度时间图像算位移'
const retry=await run(direct,{...write(maybe,'a'),nameChoices:[choose(maybe,original,true)]})
assert.ok(retry.duplicate&&!retry.saved)
assert.deepEqual(counts(),[2,5,1,1])
const q=write(maybe,'one')
q.skills[0].evidence='用梯形的面积得到前三秒总位移'
const preview=await run(direct,q)
assert.ok(preview.nameCandidates&&!preview.saved)
assert.ok(!store.has('study/demo'))
const bk=await run(direct,{...q,nameChoices:[choose(maybe,original)]})
assert.ok(bk.saved,JSON.stringify(bk))
assert.equal(total('name_aliases'),1)
const follow={...write(maybe,'two'),sourceType:'变式复练'}
follow.skills[0].evidence='第二次通过分割三角形与矩形算面积'
assert.ok((await run(direct,follow)).nameCandidates)
const second=await run(direct,{...follow,nameChoices:[choose(maybe,original,true)]})
assert.ok(second.saved,JSON.stringify(second))
assert.equal(total('name_aliases'),2)
assert.ok((await run(direct,follow)).duplicate)
assert.equal(store.size,0)
const topic='知识·牛顿第二定律',alt='知识·牛顿运动第二定律'
assert.ok((await run(scope,{subject,topic:'力学',targets:[topic],phase:'在学',sourceType:'本人进度'})).saved)
const advance={subject,topic:'动力学',targets:[alt],phase:'学过',sourceType:'本人进度'}
assert.deepEqual((await run(scope,advance)).nameCandidates,[{name:alt,candidates:[topic]}])
assert.ok((await run(scope,{...advance,nameChoices:[choose(alt,topic)]})).saved)
assert.equal(total('points'),3)
const db=env.DB
env.DB=null
await run(direct,{...write('陌生项','off'),subject:'生物'},true)
await run(direct,confirmed,true)
env.DB=db
await run(profile,query(variant,{keyword:'不可混用'}),true)
await run(profile,{subject,matchNames:[]},true)
sqlite.close()
console.log('Name lookup: controlled choices, durable aliases, replay, attached scope, isolation and offline error passed.')
