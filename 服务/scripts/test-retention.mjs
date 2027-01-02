// Public worker plus isolated histories. Never query a personal queue.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
import {createLearning} from '../worker/learning/engine.js'
import {catalog} from '../worker/learning/catalog.js'
globalThis.fetch=()=>{throw Error('offline')}
const engine=createLearning(catalog),day=86400000
const start=Date.parse('2026-12-29T08:00:00+08:00')
const at=t=>start+t*day
const date=t=>new Date(at(t)).toISOString().slice(0,10)
Date.now=()=>at(120)
const item=(name,status='独立',more={})=>({name,status,evidence:'合成证据 '+name,...more})
const tasks=['判断条件','观察图形','分段求解','选择对象','验证边界','反推参数','推理证明','筛选可能性','独立解释']
const make=(days,meta={},name='选择方法',subject='数学')=>days.map((input,i)=>{
 const [t,status,extra={},context=tasks[i]]=Array.isArray(input)?input:[input]
 const id=name+i
 return {row:{id,subject,skill:name,questionText:context},
   attempts:[{id:'a'+id,attemptKey:'k'+id,sourceType:'独立作答',createdAt:new Date(at(t)).toISOString(),
     questionText:context,result:status==='薄弱'?'wrong':'correct',skills:[item(name,status,{...(!i?meta:{}),...extra})]}]}
})
const view=(rows,t=120)=>engine.profile(engine.project(rows),at(t))
const point=(days,meta={},name)=>view(make(days,meta,name),Math.max(120,...days.map(d=>Array.isArray(d)?d[0]:d))).items[0]
const weak=t=>[t,'薄弱']
const list=[0,7,17]
const early=point([0,7,16]),onTime=point(list)
assert.equal(early.heldDays,9)
assert.equal(onTime.heldDays,10)
assert.ok(early.last.gap>10&&Math.abs(early.last.gap-onTime.last.gap)<=2)
assert.equal(early.mode,'长期维护')
assert.equal(onTime.mode,'长期维护')
assert.equal(point([0,2,4,7,9,11,14]).heldDays,undefined)
const old=point([0,[2,'迁移'],[9,'稳定']])
assert.equal(old.status,'独立')
assert.notEqual(old.mode,'休眠')
assert.equal(old.due,point([0,2,9]).due)
assert.ok(point([weak(0),weak(2),weak(4),7]).pastErrors)
assert.ok(!point([weak(0),weak(2),weak(4),7]).slip)
assert.ok(!point([[0,'提示'],[1,'提示'],[2,'提示'],[3,'提示'],[4,'提示']]).pastErrors)
assert.ok(!point([weak(0),weak(0),weak(0)]).pastErrors)
assert.equal(engine.recallKey('请把 -(x+2) 这个代数式化简。'),engine.recallKey('化简 -(x+2)'))
assert.notEqual(engine.recallKey('展开式求系数'),engine.recallKey('证明式子非负'))
const trivial=['','请','麻烦'].map((s,i)=>[[0,21,49][i],'独立',{},s+'闭卷说出定义'])
assert.equal(point(trivial).heldDays,undefined)
assert.equal(point(trivial,{},'知识·奇函数定义').heldDays,28)
assert.equal(view(make([0,[7,'独立',{natural:true}]],{natural:true,important:true}),7).items[0].mode,'自然覆盖')
assert.ok(point([weak(0),weak(2),weak(4),7]).last.gap<point([7]).last.gap)
assert.equal(point([weak(0),weak(0),weak(0),7]).last.gap,point([weak(0),7]).last.gap)
assert.ok(point([weak(0),weak(2),weak(4),7]).last.gap<point([weak(0),weak(2),weak(4),120]).last.gap)
// Ratings from old clients and old DB rows never schedule a review.
const flags={pitfall:'区分严格与非严格不等号'}
const tagged=(days,meta=flags)=>view(make(days,meta),500).items[0]
const long=[0,10,31,78,175]
for(const old of [{effort:'轻松',slip:true},{effort:'费力',slip:false}]){
 const rows=engine.project(make([0,10,31],old))
 assert.ok(!/effort|slip/.test(rows.events[0].marks_json))
 for(const e of rows.events)e.marks_json=JSON.stringify(JSON.parse(e.marks_json).map(m=>({...m,...old})))
 const before=JSON.stringify(rows),p=engine.profile(rows,at(500)).items[0]
 assert.equal(p.last.gap,tagged([0,10,31],{}).last.gap)
 assert.equal(p.mode,'长期维护')
 assert.equal(p.pitfall,undefined)
 assert.equal(JSON.stringify(rows),before)
}
const applied=[0,7,[21,'独立',{natural:true}]]
assert.equal(tagged([0],{}).last.gap,7)
assert.equal(tagged(applied,{}).mode,'休眠')
assert.equal(tagged([0,7,21],{}).mode,'长期维护')
assert.equal(tagged([0,7,[20,'独立',{natural:true}]],{}).mode,'长期维护')
assert.equal(tagged([0,7,[21,'独立',{natural:true},tasks[1]]]).mode,'主动训练')
assert.equal(tagged([0,7,21,43]).mode,'休眠')
assert.equal(tagged([0,7,21,43],{}).priority,tagged([0,7,21,43]).priority)
assert.equal(tagged([0,7,21,43],{important:true}).mode,'长期维护')
assert.equal(tagged(long,{important:true}).mode,'休眠')
assert.equal(tagged([...long,weak(183)]).mode,'重新激活')
assert.equal(tagged([...long,weak(183),185]).relapseOn,date(183))
assert.equal(tagged([weak(0),weak(3),6,12,23,46]).mode,'长期维护')
assert.equal(tagged([weak(0),weak(3),6,12,23,46,90]).mode,'休眠')
assert.equal(tagged([weak(0),weak(3),6,12,23,46,90,weak(91)]).mode,'重新激活')
assert.equal(tagged([weak(0),weak(3)],{training:'低'}).mode,'重新激活')
assert.equal(tagged([weak(0),[3,'薄弱',{training:'低'}]],{}).mode,'主动训练')
assert.equal(tagged([[0,'待验证',flags]],{}).pitfall,undefined)
assert.equal(tagged([0,[1,'待验证',{pitfall:'不可覆盖'}]]).pitfall,flags.pitfall)
assert.equal(tagged(applied).mode,'休眠')
assert.equal(tagged(applied).samplePriority,true)
assert.equal(tagged(applied,{}).samplePriority,undefined)
assert.equal(tagged([0,7,21,43]).last.gap,tagged([0,7,21,43],{}).last.gap)
const delayed=view(make([0,10],flags),45)
const first=engine.compactQueue(engine.digest(delayed,'数学'),'数学').proposals[0]
assert.equal(first.pitfall,flags.pitfall)
assert.equal(first.last.on,date(10))
assert.ok(first.last.evidence)
console.log('PASS 旧评级不调度、易错条件、独立保持、实际复发、自然运用、同日与待验证保护')
const stalled=view(make([0]),7).items[0],later=view(make([0]),23).items[0]
assert.ok(later.priority<stalled.priority)
assert.equal(later.status,stalled.status)
assert.equal(later.due,stalled.due)
assert.ok(view(make([0,7]),16).items[0].ready)
assert.ok(!view(make([0,7]),14).items[0].ready)
console.log('PASS 个人难度取消、短期错误衰减、跨日巩固、低频维护、旧评级、易错与休眠、窗口和等待')
for(const subject of ['数学','物理','化学','生物']){
 const weekdays=['数学','生物'].includes(subject)?[2,4,6]:[1,3,5]
 const rows=Array.from({length:7},(_,i)=>make(long,{important:true},'休眠能力'+String.fromCharCode(65+i),subject)).flat()
 rows.push(...make([weak(379)],{important:true},'共存困难',subject))
 const data=engine.project(rows),snapshot=JSON.stringify(data)
 const unique=new Set()
 for(let t=400;t<1130;t++){
   if(!weekdays.includes(new Date(at(t)).getUTCDay()))continue
   const curr=engine.profile(data,at(t))
   const q=engine.digest(curr,subject)
   assert.equal(q.sleeping,7)
   assert.equal(q.active,1)
   assert.equal(q.proposals[0].name,'共存困难')
   if(q.coverage.spot){
     unique.add(q.coverage.spot.name)
     assert.deepEqual(q.coverage.spot,engine.digest(curr,subject).coverage.spot)
   }
 }
 assert.equal(unique.size,7)
 assert.equal(JSON.stringify(data),snapshot)
}
console.log('PASS 四科每周三个运行日，固定七个重点休眠项与一个持续薄弱项共存，730 天每科覆盖 7/7')
// Compare heterogeneous fixed pools under each of the four actual schedules.
for(const subject of ['数学','物理','化学','生物']){
 const weekdays=['数学','生物'].includes(subject)?[2,4,6]:[1,3,5]
 const rows=make([weak(376)],{},'待练',subject)
 const categories=[
   [applied,{},'自然'],[long,{},'常规'],[long,flags,'易错条件'],[long,{important:true},'重要'],
   [[weak(0),weak(3),6,12,23,46,90],{},'反复'],[long,{important:false},'低重要性'],
   [[0],{training:'低'},'低专项'],[[weak(0)],{training:'低'},'一次性线索'],
   [[0,weak(4),6,12,23,46,90],{},'复发恢复']]
 for(const [seq,meta,name] of categories)rows.push(...make(seq,meta,name,subject))
 const hist=engine.project(rows),actual=new Map()
 for(let t=400;t<765;t++){
   if(!weekdays.includes(new Date(at(t)).getUTCDay()))continue
   const q=engine.digest(engine.profile(hist,at(t)),subject)
   assert.equal(q.active,1)
   assert.equal(q.sleeping,categories.length)
   const p=q.coverage.spot
   if(p)actual.set(p.name,(actual.get(p.name)||0)+1)
 }
 assert.equal(actual.size,categories.length)
 assert.ok(actual.get('易错条件')>actual.get('常规'))
 console.log('PASS',subject,'365天固定混合池抽查机会',categories.map(c=>c[2]+' '+actual.get(c[2])).join('，'))
}
const {sqlite,env}=sandbox(),call=localCall(worker,env)
async function rpc(name,args,fail=false){
 const {result}=await (await call('mcp',{id:1,method:'tools/call',params:{name,arguments:args},jsonrpc:'2.0'})).json()
 assert.equal(result.isError,fail,result.content[0].text)
 if(!fail)return JSON.parse(result.content[0].text)
}
try{
 const listed=(await (await call('mcp',{id:2,method:'tools/list',params:{},jsonrpc:'2.0'})).json()).result.tools
 const writers=listed.filter(t=>t.inputSchema.properties.skills)
 assert.deepEqual(writers.map(t=>t.name).sort(),['correct_learning_evidence','record_learning_evidence'])
 for(const writer of writers){
   const field=writer.inputSchema.properties.skills
   if(writer.name==='record_learning_evidence')assert.match(field.items.properties.pitfall.description,/条件/)
   else assert.equal(field.items.properties.pitfall,undefined)
   assert.equal(field.items.properties.effort,undefined)
   assert.equal(field.items.properties.slip,undefined)
   assert.equal(writer.inputSchema.properties.difficultyStars,undefined)
   assert.deepEqual(field.items.required,['name','status','evidence'])
 }
 const subject='数学',write='record_learning_evidence'
 const mixed={subject,context:'合成综合题',sourceType:'提示后完成',studiedOn:date(0),attemptKey:'mixed',
  skills:[item('前置判断','独立',{effort:'轻松',slip:true,...flags}),item('中间步骤'),item('难点','提示')]}
 for(const invalid of [{slip:'x'},{unaided:'x'},{effort:'x'},{pitfall:'  '},{pitfall:42},{pitfall:'长'.repeat(81)}])
  await rpc(write,{...mixed,skills:[item('测试','独立',invalid)]},true)
 assert.equal((await rpc(write,mixed)).saved,true)
 assert.equal((await rpc(write,mixed)).duplicate,true)
 const profile=async t=>(await rpc('get_learning_profile',{subject,toDay:date(t),limit:4,full:true})).points
 const steps=await profile(0)
 assert.equal(steps.length,3)
 assert.equal(steps.find(p=>p.name==='前置判断').pitfall,flags.pitfall)
 assert.ok(!/effort|slip/.test(JSON.stringify(steps)))
 assert.deepEqual(steps.map(s=>s.status).sort(),['独立','独立','提示'].sort())
 assert.equal(steps.find(p=>p.status==='提示').due,date(3))
 assert.equal(steps.find(p=>p.name==='前置判断').due,date(7))
 const q=async full=>(await rpc('review_queue',{subject,full})).learning
 const full=await q(true),brief=await q(false)
 assert.equal(brief.proposals.length,1)
 const g=brief.proposals[0],f=full.proposals[0]
 assert.equal(g.last.status,f.status)
 assert.equal(g.last.evidence,f.last.evidence)
 assert.deepEqual(g.otherDue,f.dueSteps.slice(1))
 assert.equal(g.otherDue.find(x=>x.name==='前置判断').pitfall,flags.pitfall)
 assert.ok(!/effort|slip/.test(JSON.stringify(brief)))
 assert.ok(JSON.stringify(brief).length<JSON.stringify(full).length)
 const saved=await rpc(write,{...mixed,context:'合成多步变式',attemptKey:'combined',sourceType:'订正',studiedOn:date(12)})
 assert.equal(saved.saved,true)
 const restored=await profile(12)
 assert.equal(restored.find(s=>s.name==='中间步骤').last.status,'独立')
 assert.equal(restored.find(s=>s.name==='难点').last.status,'订正')
 assert.ok(!JSON.stringify(await rpc('study_summary',{subject,completeWeek:true})).includes('"transfer"'))
 console.log('PASS 混合提示、整题订正、分步保留、未重复写入、精简证据与详情一致、周报不评级迁移')
 const resolved=item('已核实条件','独立',{unaided:true}),maybe=item('未辨认结论','待验证')
 for(const source of ['学习反馈','待确认'])assert.equal(engine.rate(source,resolved,'unknown'),'待验证')
 for(const mark of [maybe,{...resolved,unaided:undefined},{...resolved,evidence:' '},{...resolved,status:'稳定'}])
   assert.equal(engine.rate('独立作答',mark,'unknown'),'待验证')
 assert.equal(engine.rate('独立作答',resolved,'not_attempted'),'待验证')
 const uncertain={sourceType:'提示后完成',result:'unknown',skills:[item('甲'),item('乙','提示')]}
 engine.prepare(uncertain)
 assert.equal(uncertain.skills[0].status,'待验证')
 const partial={subject:'物理',questionText:'隔离多问检验',skill:'已核实条件',evidence:'能确认两步推导，末行未看清',
   attemptKey:'ink-test',sourceType:'独立作答',studiedOn:date(0),result:'unknown',
   skills:[resolved,item('第二步','独立',{unaided:true}),maybe]}
 const wrote=await rpc(write,{subject:partial.subject,context:partial.questionText,attemptKey:partial.attemptKey,sourceType:partial.sourceType,studiedOn:partial.studiedOn,skills:partial.skills})
 assert.equal(wrote.saved,true)
 const observed=(await rpc('get_learning_profile',{subject:'物理',full:true,limit:4})).points
 assert.deepEqual(observed.map(x=>x.status).sort(),['独立','独立','待验证'].sort())
 assert.equal(observed.find(x=>x.name===resolved.name).last.gap,7)
 assert.equal(observed.find(x=>x.name===maybe.name).ready,false)
 console.log('PASS 手写整题未知不覆盖明确独立步骤，未确认部分和整题不升级')
}finally{sqlite.close()}
