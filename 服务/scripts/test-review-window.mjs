// Isolated fixtures only. Check what the GPT actually receives.
import assert from 'node:assert/strict'
import {sandbox,localCall} from './mock-store.mjs'
import worker from '../dist/server/index.js'
import {createLearning} from '../worker/learning/engine.js'
import {catalog} from '../worker/learning/catalog.js'
globalThis.fetch=async()=>{throw Error('offline')}
const engine=createLearning(catalog),day=86400000
const base=Date.parse('2026-12-27T00:00:00+08:00')
Date.now=()=>base
const {env,sqlite,store}=sandbox()
const client=id=>{
 const request=localCall(worker,env,id)
 return async(name,args={})=>{
  const res=await (await request('mcp',{id:1,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})).json()
  assert.equal(res.result.isError,false,res.result.content[0].text)
  return JSON.parse(res.result.content[0].text)
 }
}
const queue='review_queue',summary='study_summary',direct='record_learning_evidence'
const subject='数学'
const step=(name,status='薄弱',extra={})=>({name,status,evidence:'合成证据'+name,...extra})
const item=(studiedOn,context,skills)=>({subject,context,skills,studiedOn,sourceType:'独立作答',attemptKey:context})
try{
 const rpc=client('touch')
 const fact=item('2026-12-20','合成范围初见',[
  step('取值范围','薄弱',{first:true,related:[{type:'前置',name:'合成前置'}]}),
  step('区间端点'),step('整理表达式','独立')])
 assert.ok((await rpc(direct,fact)).saved)
 for(const date of ['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26']){
  const r=await rpc(direct,{...item(date,'后续接触'+date,[step('取值范围','待验证'),step('区间端点','待验证')]),sourceType:'学习反馈'})
  assert.ok(r.saved)
 }
 for(const full of [false,true]){
  const output=await rpc(queue,{subject,full})
  assert.doesNotMatch(JSON.stringify(output),/"(related|next|timing|priority|minutes)"|合成前置/)
  const p=output.learning.proposals.find(x=>full?x.primary==='取值范围':x.first&&x.name==='取值范围')
  assert.equal(p.last.on,'2026-12-20')
  assert.equal(p.last.status,'薄弱')
  assert.equal(p.due,'2026-12-21')
  assert.equal(p.latestContact.on,'2026-12-26')
  assert.equal(p.latestContact.status,'待验证')
  assert.equal((p.dueSteps||p.otherDue).find(t=>t.name==='区间端点').latestContact.on,'2026-12-26')
  assert.ok((p.dueSteps||p.otherDue).some(t=>t.status==='独立'))
 }
 const same=await rpc(direct,fact)
 assert.equal(same.duplicate,true)
 assert.ok((await rpc(direct,item('2026-12-27','独立恢复',[step('取值范围','独立')]))).saved)
 Date.now=()=>base+7*day
 const now=(await rpc(queue,{subject})).learning.proposals.find(p=>p.name==='取值范围')
 assert.equal(now.last.status,'独立')
 assert.equal(now.latestContact,undefined)
 assert.equal(now.previous.status,'薄弱')
 assert.equal(now.last.change,'独立纠正')

 // 8 stable priority places, 4 rotating places. Even a single fixed weekday
 // gets every other group over successive weeks. Reads do not move due dates.
 const rows=Array.from({length:33},(_,i)=>({
  row:{id:'q'+i,subject,skill:'项目'+i,questionText:'场景'+i},
  attempts:[{id:'e'+i,attemptKey:'a'+i,sourceType:'独立作答',createdAt:'2026-10-02T10:00:00Z',
   questionText:'条件'+i,skills:[step('项目'+i,'薄弱',i<8?{important:true}:{})],result:'wrong'}]
 }))
 const data=engine.project(rows),original=JSON.stringify(data)
 const seen=new Set()
 for(let w=0;w<7;w++){
  const v=engine.profile(data,base+w*7*day)
  const q=engine.digest(v,subject)
  assert.deepEqual(q,engine.digest(v,subject))
  assert.equal(q.proposals.length,12)
  assert.equal(q.nextOffset,12)
  assert.equal(q.otherGroups['历史待核实'],21)
  assert.ok(q.proposals.slice(0,8).every(p=>p.important))
  for(const p of q.proposals){
   assert.equal(p.historical,true)
   assert.equal(p.due,'2026-10-03')
   seen.add(p.name)
  }
  const names=[]
  for(const offset of [0,12,24])names.push(...engine.digest(v,subject,12,{offset}).proposals.map(p=>p.name))
  assert.equal(new Set(names).size,33)
  assert.equal(names.length,33)
 }
 assert.equal(seen.size,33)
 assert.equal(JSON.stringify(data),original)
 const old=client('older')
 for(const args of [item('2026-08-12','早期一次',[step('旧单次')]),item('2026-08-11','甲问题',[step('旧多次')]),
  item('2026-09-18','乙条件',[step('旧多次')]),item('2026-12-22','独立代入',[step('近期订正','提示')])])
   assert.ok((await old(direct,{...args,nameChoices:args.skills.map(({name})=>({name,use:name}))})).saved)
 const older=(await old(queue,{subject})).learning.proposals
 assert.deepEqual(older.map(p=>p.name),['旧多次','近期订正','旧单次'])
 assert.equal(older[0].repeatedDifficulty,true)
 assert.equal(older[2].kind,'历史待核实')
 assert.equal(older[2].last.status,'薄弱')

 const holds=client('holds')
 const skills=[step('步骤一','独立'),step('步骤二','独立')]
 for(const [date,context] of [['2026-12-15','建立方程'],['2026-12-23','图形推理'],['2026-12-24','说明理由']]){
  assert.ok((await holds(direct,item(date,context,skills))).saved)
 }
 Date.now=()=>base
 const kept=await holds(summary,{completeWeek:true})
 assert.equal(kept.last7.bySubject.数学.steps.held,1)
 assert.equal(kept.prior7.bySubject.数学.steps.held,0)

 // The Beijing Sunday boundary is 16:00 UTC on Saturday. Include a previous
 // week, an unknown result and an entry on report day. Cross the year boundary.
 const weekly=client('calendar')
 Date.now=()=>base+8*day
 for(const [d,label] of [['2026-12-19','前周末'],['2026-12-20','周日起点'],['2026-12-26','周六末尾'],
  ['2026-12-27','新周开始'],['2027-01-02','跨年末尾'],['2027-01-03','报告当日']]){
  assert.ok((await weekly(direct,{...item(d,label,[step(label)]),nameChoices:[{name:label,use:label}]})).saved)
 }
 const answer={subject:'物理',context:'核对力的方向',sourceType:'独立作答',studiedOn:'2026-12-26',attemptKey:'sat',skills:[step('核对方向')]}
 assert.ok((await weekly(direct,answer)).saved)
 assert.ok((await weekly(direct,{...answer,studiedOn:'2026-12-27',attemptKey:'sun',newAttempt:true,sourceType:'订正',skills:[step('核对方向','待验证')]})).saved)
 Date.now=()=>base-1
 assert.equal((await weekly(summary,{completeWeek:true})).last7.toDay,'2026-12-19')
 Date.now=()=>base
 const dec=await weekly(summary,{completeWeek:true})
 assert.equal(dec.last7.fromDay,'2026-12-20')
 assert.equal(dec.last7.toDay,'2026-12-26')
 assert.equal(dec.last7.bySubject.数学.steps.events,2)
 assert.equal(dec.prior7.bySubject.数学.steps.events,1)
 assert.equal(dec.last7.bySubject.物理.steps.events,1)
 assert.equal((await weekly(summary,{})).learning.bySubject.数学.last7.fromDay,'2026-12-21')
 Date.now=()=>base+7*day
 const jan=await weekly(summary,{completeWeek:true,full:true})
 assert.equal(jan.last7.fromDay,'2026-12-27')
 assert.equal(jan.last7.toDay,'2027-01-02')
 assert.equal(jan.last7.bySubject.数学.steps.events,2)
 assert.equal(jan.last7.bySubject.物理.steps.events,1)
 assert.equal(jan.prior7.bySubject.数学.steps.events,2)
 assert.doesNotMatch(JSON.stringify(jan),/报告当日/)
 const math=await weekly(summary,{subject,completeWeek:true})
 assert.deepEqual(Object.keys(math.last7.bySubject),[subject])
 assert.equal(store.size,0)
 console.log('PASS 选题证据与待验证、旧记录、跨周轮换覆盖 33/33、完整周与北京跨年边界、只读隔离')
}finally{sqlite.close()}
