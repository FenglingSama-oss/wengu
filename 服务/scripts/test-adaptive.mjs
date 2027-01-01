// All observations are synthetic. Exercise the real bundle without a network or a persistent database.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {createLearning} from '../worker/learning/engine.js'
import {catalog} from '../worker/learning/catalog.js'
import {sandbox,localCall} from './mock-store.mjs'
globalThis.fetch=async()=>{throw Error('offline')}
const model=createLearning(catalog),subject='数学',day=86400000
const start=Date.parse('2026-01-01T12:00:00+08:00')
const at=i=>start+i*day,on=i=>new Date(at(i)).toISOString().slice(0,10)
Date.now=()=>at(160)
let checks=0
const check=async(name,run)=>{
 try{await run();checks++}catch(e){console.error(name);throw e}
}
const step=(name,status='独立',extra={})=>({name,status,evidence:'实际表现 '+name,...extra})
const attempt=(n,text,skills,extra={})=>({createdAt:new Date(at(n)).toISOString(),sourceType:'独立作答',
 questionText:text,result:skills.some(s=>s.status==='薄弱')?'wrong':'correct',skills,...extra})
const one=(n,text,status='独立',meta={},opts={})=>attempt(n,text,[step('步骤甲',status,meta)],opts)
const project=events=>model.project(events.map((e,i)=>({
 row:{id:'q'+i,subject,skill:e.skills[0].name,questionText:e.questionText},
 attempts:[{...e,id:'e'+i,attemptKey:'key'+i}]
})))
const point=(rows,t=160)=>model.profile(project(rows),at(t)).items[0]
const retained=(meta={})=>[one(0,'判断条件','独立',meta),one(7,'几何图形'),one(17,'建立方程')]
const variation=[one(0,'判断条件'),one(20,'几何图形')]
await check('实际间隔、上限和原日回放',()=>{
 const regular=point(retained().slice(0,2)),late=point(variation)
 assert.equal(regular.last.gap,10)
 assert.ok(late.last.gap>regular.last.gap)
 assert.equal(late.heldDays,20)
 assert.equal(late.status,'独立')
 assert.equal(point(variation,19).due,on(7))
 assert.equal(point(variation,19).ready,true)
 assert.equal(point(variation,19).recurrent,false)
 const long=point([one(0,'建立模型'),one(150,'变量代换')])
 assert.ok(long.last.gap<40)
 assert.equal(point(variation.slice().reverse()).due,late.due)
})
await check('提前练、换数、同日重复不膨胀',()=>{
 const early=point([one(0,'口头推理'),one(3,'代入验证'),one(3,'换元')])
 assert.equal(early.due,on(7))
 assert.equal(early.heldDays,undefined)
 const numbers=point([one(0,'计算 x=3'),one(30,'计算 x=9')])
 assert.equal(numbers.last.gap,7)
 assert.notEqual(numbers.mode,'休眠')
 const hint=point([one(0,'推理'),one(20,'作图','独立',{natural:true},{sourceType:'提示后完成'})])
 assert.equal(hint.status,'提示')
 assert.equal(hint.last.gap,3)
 assert.equal(hint.natural,0)
})
await check('再度复发缩短恢复间隔，重发与当天集中失误不叠加',()=>{
 const list=[one(0,'建立方程'),one(8,'图像','薄弱'),one(9,'独立恢复')]
 assert.equal(point(list).last.gap,4)
 list.push(one(17,'变换','薄弱'),one(17,'相同困难','薄弱'),one(18,'完整推导'))
 const item=point(list)
 assert.equal(item.last.gap,3)
 assert.equal(item.important,undefined)
 assert.equal(item.pastErrors,true)
 assert.ok(item.relapseOn)
 assert.equal(item.recurrent,false)
 assert.equal(point([...list,one(27,'新的应用','独立',{important:false})]).important,false)
})
await check('重要性、专项价值、自然覆盖、复发相互独立',()=>{
 const active=one(0,'基础','独立',{important:true,training:'高'})
 const stable=point([active,...retained().slice(1)])
 assert.equal(stable.mode,'长期维护')
 assert.ok(stable.important)
 assert.equal(stable.training,'高')
 assert.equal(point([one(0,'一次性困难','薄弱',{training:'低'})]).mode,'休眠')
 const natural=[one(0,'应用','独立',{natural:true}),one(9,'论证','独立',{natural:true})]
 assert.equal(point(natural).mode,'主动训练')
 assert.equal(point([...natural,one(25,'另一任务','薄弱')]).mode,'重新激活')
 const graph=point([one(0,'题干','独立',{related:[{type:'前置',name:'步骤乙'}]})])
 assert.equal(graph.related[0].name,'步骤乙')
 assert.equal(graph.natural,0)
})
await check('长期未见的重要内容只给稀疏可选提示，不生成到期债务',()=>{
 const learned=meta=>[...retained(meta),one(40,'辨认适用条件'),one(88,'反推边界')]
 const rows=project(learned({important:true}))
 const serialized=JSON.stringify(rows),seen=[]
 const quiet=t=>model.digest(model.profile(rows,at(t)),subject)
 for(let i=89;i<360;i++){
   const q=quiet(i)
   assert.equal(q.totalGroups,0)
   assert.equal(q.active,0)
   assert.equal(q.sleeping,1)
   if(q.coverage.spot){
     seen.push(i)
     assert.equal(q.coverage.spot.name,'步骤甲')
     assert.equal(quiet(i).coverage.spot.name,'步骤甲')
   }
 }
 assert.ok(seen.length>0&&seen.length<36&&seen[0]>=148)
 assert.ok(seen.every((date,i)=>!i||date-seen[i-1]>=1))
 const t=seen[0]
 const many=Array.from({length:7},(_,i)=>attempt(t,'独立任务'+i,[step('新任务'+i)]))
 const busy=model.profile(project([...learned({important:true}),...many]),at(t))
 assert.deepEqual(model.digest(busy,subject).coverage.spot,quiet(t).coverage.spot)
 for(const meta of [{important:false},{training:'低'}]){
   const pool=project(learned(meta))
   assert.equal(model.digest(model.profile(pool,at(t)),subject).coverage.spot,undefined)
   assert.ok(Array.from({length:160},(_,j)=>model.digest(model.profile(pool,at(248+j)),subject).coverage.spot).some(Boolean))
 }
 const now=one(t-1,'自然解释','独立',{natural:true})
 assert.equal(model.digest(model.profile(project([...learned({important:true}),now]),at(t)),subject).coverage.spot,undefined)
 assert.equal(JSON.stringify(rows),serialized)
})
await check('近期作答量不裁剪候选，跨页覆盖全部到期组',()=>{
 const due=Array.from({length:13},(_,i)=>attempt(50,'旧题'+i,[step('步骤'+i,'薄弱')]))
 const heavy=Array.from({length:7},(_,i)=>attempt(160,'当天练习'+i,[step('新步骤'+i)]))
 const view=model.profile(project([...due,...heavy]),at(160))
 const plain=model.profile(project(due),at(160))
 const first=model.digest(view,subject)
 assert.equal(first.totalGroups,13)
 assert.equal(first.nextOffset,12)
 assert.deepEqual(first.proposals,model.digest(plain,subject).proposals)
 assert.doesNotMatch(first.note,/负担|减量/)
 const collect=(n,full)=>{
   const names=[]
   let offset=0
   do{
     const q=model.digest(view,subject,n,{offset,full})
     assert.equal(q.proposals.length,Math.min(n,13-offset))
     names.push(...q.proposals.map(p=>p.name))
     offset=q.nextOffset
     if(offset!=null)assert.equal(offset,names.length)
   }while(offset!=null)
   return names
 }
 const all=collect(3,false)
 assert.equal(new Set(all).size,13)
 assert.deepEqual(all,collect(12,true))
})
await check('优先级保留复发和价值，与关联、练习时长无关',()=>{
 const weak=(name,fields={})=>attempt(42,'旧题'+name,[step(name,'薄弱',fields)])
 const rows=[weak('甲'),weak('乙',{important:true}),weak('丙',{related:[{name:'甲',type:'关联'}]}),
   weak('丁'),attempt(1,'曾经完成',[step('戊')]),weak('戊')]
 const view=model.profile(project(rows),at(160))
 const result=model.digest(view,subject,6)
 assert.deepEqual(model.digest(view,subject,6,{minutes:new Map([['pony/e3',40],['pony/e2',60]])}),result)
 assert.deepEqual(result.proposals.slice(0,2).map(p=>p.name),['戊','乙'])
 const noLinks=structuredClone(rows)
 delete noLinks[2].skills[0].related
 assert.deepEqual(result,model.digest(model.profile(project(noLinks),at(160)),subject,6))
 assert.ok(result.proposals.every(p=>!('related' in p)))
})
const {env,sqlite}=sandbox(),rpc=localCall(worker,env)
const call=async(name,args,error=false)=>{
 const res=await (await rpc('mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})).json()
 const out=res.result.content[0].text
 assert.equal(res.result.isError,error,out)
 return JSON.parse(out)
}
try{
 await check('打包接口、输入校验、隔离、按需详情',async()=>{
   const write='record_learning_evidence'
   const evidence={subject,studiedOn:on(0),attemptKey:'original',context:'建立方程',sourceType:'独立作答'}
   await call(write,{...evidence,skills:[step('步骤甲','独立',{important:'是'})]},true)
   const saved=await call(write,{...evidence,skills:[step('步骤甲','独立',{important:true})]})
   assert.equal(saved.updates[0].observations,1)
   await call(write,{...evidence,studiedOn:on(20),attemptKey:'later',context:'图形推理',skills:[step('步骤甲')]})
   const part=await call('get_learning_profile',{subject,full:true})
   assert.ok(part.points[0].important)
   assert.equal(part.points[0].heldDays,20)
   assert.equal((await call('get_learning_profile',{subject,testOnly:true})).matched,0)
 })
 await check('同日练习不影响默认分页和候选，保留实际表现',async()=>{
   await call('record_study_scope',{subject,topic:'合成未测章节',targets:['知识·合成未测概念'],phase:'学过',sourceType:'本人进度',studiedOn:on(130)})
   for(let i=0;i<4;i++){
     const name='演练步骤'+i
     const args={subject,studiedOn:on(130),attemptKey:'task'+i,context:'分步论证'+i,skills:[step(name,'薄弱')]}
     const check=await call('record_learning_evidence',args)
     assert.equal(check.nameCandidates[0].name,name)
     assert.ok((await call('record_learning_evidence',{...args,nameChoices:[{name,use:name}]})).saved)
   }
   const read=(args={})=>call('review_queue',{subject,...args})
   const before=await read()
   assert.equal(before.learning.proposals.length,5)
   assert.equal(before.nextOffset,undefined)
   assert.equal(before.learning.coverage.candidates[0].name,'知识·合成未测概念')
   const data={subject,skill:'辅助任务',studiedOn:on(160),sourceType:'独立作答',attemptKey:'timed',
     minutes:60,questionText:'计时综合推理',evidence:'独立完成',result:'correct',skills:[step('辅助任务')]}
   const {studiedOn,sourceType,attemptKey,skills}=data
   assert.ok((await call('record_learning_evidence',{subject,context:data.questionText,studiedOn,sourceType,attemptKey,skills})).saved)
   const queue=await read(),short=await read({limit:3}),page=await read({offset:short.nextOffset})
   assert.deepEqual(queue.learning.proposals,before.learning.proposals)
   assert.deepEqual(queue.learning.coverage.candidates,before.learning.coverage.candidates)
   assert.equal(queue.nextOffset,undefined)
   assert.equal(short.nextOffset,3)
   assert.deepEqual([...short.learning.proposals,...page.learning.proposals],queue.learning.proposals)
   assert.equal(queue.learning.last7.events,before.learning.last7.events+1)
   assert.doesNotMatch(queue.learning.note,/负担|减量/)
   assert.equal(queue.learning.last7.recent,undefined)
   assert.notEqual(page.learning.proposals[0].name,queue.learning.proposals[0].name)
   assert.equal((await read({limit:4})).learning.proposals.length,4)
   assert.ok((await read({full:true})).learning.last7.recent.length)
 })
}finally{sqlite.close()}
console.log('动态间隔、重要性、自然应用、优先级、可选抽查及选题分页回放通过',checks,'组。')
