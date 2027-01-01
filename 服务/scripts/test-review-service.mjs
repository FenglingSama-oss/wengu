import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
import {createChapterPlan} from '../worker/review/chapters.js'
import {createLearning} from '../worker/learning/engine.js'
import {catalog} from '../worker/learning/catalog.js'
import {createReviewService} from '../worker/review/service.js'
globalThis.fetch=()=>{throw Error('offline')}
const day=86400000, base=Date.parse('2026-12-01T09:00:00+08:00')
let now=8
Date.now=()=>base+now*day
const date=t=>new Date(base+t*day).toISOString().slice(0,10)
const subject='数学',queue='review_queue',direct='record_learning_evidence',scope='record_study_scope'
const name='判断边界能否取到',topic='数列'
const chapter={subject,topic,phase:'学过',sourceType:'本人进度',studiedOn:date(0)}
const step={name,status:'薄弱',evidence:'遗漏必要条件'}
const answer={subject,context:'合成练习：对任意正整数的限制',sourceType:'独立作答',studiedOn:date(8),attemptKey:'separate',
  skills:[{name,status:'独立',evidence:'检验临界值并排除另一侧',topic}]}
function setup(){
  const b=sandbox(),request=localCall(worker,b.env)
  let serial=0
  async function run(name,args={subject},error=false){
    const response=await request('mcp',{id:++serial,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})
    const {result}=await response.json()
    assert.equal(result.isError,error,result.content[0].text)
    if(!error)return JSON.parse(result.content[0].text)
  }
  return {...b,request,run}
}
{
  const {run,sqlite}=setup()
  assert.ok((await run(scope,chapter)).saved)
  assert.ok((await run(direct,{...answer,context:'检验条件',skills:[step],attemptKey:'initial-a',studiedOn:date(7)})).saved)
  const first=await run(queue)
  assert.equal(first.learning.proposals[0].due,date(8))
  assert.equal(first.learning.progress[0].topic,topic)
  assert.ok(!Object.hasOwn(first.learning.coverage,'chapters'))
  assert.deepEqual(first.learning.coverage.candidates,[])
  assert.deepEqual(first,await run(queue))
  assert.ok((await run(direct,answer)).saved)
  assert.ok((await run(direct,answer)).duplicate)
  const learned=await run(queue)
  assert.equal(learned.learning.totalGroups,0)
  assert.equal(learned.learning.progress[0].practiced,date(8))
  assert.equal(learned.learning.coverage.chapters,undefined)
  assert.equal((await run(queue,{subject,testOnly:true})).learning.progress.length,0)
  assert.equal((await run(queue,{subject:'生物'})).learning.progress.length,0)
  now=15
  const later=(await run(queue)).learning
  assert.equal(later.coverage.chapters,undefined)
  assert.equal(later.progress[0].practiced,date(8))
  assert.equal(later.proposals[0].last.status,'独立')
  sqlite.close()
}
{
  const {run,sqlite,store}=setup()
  assert.ok((await run(scope,chapter)).saved)
  const empty=await run(queue)
  assert.equal(empty.learning.totalGroups,0)
  assert.equal(empty.learning.coverage.chapters,undefined)
  assert.deepEqual(empty.learning.coverage.candidates,[])
  assert.equal(empty.learning.progress[0].topic,topic)
  assert.doesNotMatch(empty.learning.note,/chapters|章节轮换/)
  assert.equal(empty.learning.withEvidence,0)
  assert.equal(store.has('study/demo'),false)
  await run(direct,{...answer,sourceType:'学习反馈',skills:[{...answer.skills[0],status:'待验证'}]})
  assert.equal((await run(queue)).learning.progress[0].practiced,undefined)
  await run(direct,{...answer,skills:[{...answer.skills[0],topic:'  '}]},true)
  assert.ok((await run(scope,{...chapter,studiedOn:date(9),phase:'未学'})).saved)
  const blocked=(await run(queue)).learning
  assert.equal(blocked.coverage.chapters,undefined)
  assert.equal(blocked.coverage.candidates.length,0)
  assert.equal(blocked.progress[0].phase,'未学')
  sqlite.close()
}
{
  // Scope remains available, including narrow targets, without date-based chapter picks.
  for(const s of ['数学','物理','化学','生物']){
    const db=sandbox(),owner='demo',engine=createLearning(catalog)
    const service=createReviewService(engine,createChapterPlan)
    const total=22
    for(let i=0;i<total;i++)await engine.scope(db.env.DB,owner,{...chapter,subject:s,topic:'章节'+i,studiedOn:date(i===0?0:1)})
    for(const phase of ['未学','预习','在学'])await engine.scope(db.env.DB,owner,{...chapter,subject:s,topic:'额外'+phase,targets:['指定'+phase],phase})
    await engine.scope(db.env.DB,owner,{...chapter,subject:'其他',topic:'其他学科'})
    const data=await engine.load(db.env.DB,owner)
    let progress
    for(let i=0;i<total+3;i++){
      const v=engine.profile(data,base+(16+i*7)*day)
      const q=service.queue(v,{subject:s},12)
      assert.equal(q.totalGroups,0)
      assert.equal(q.progress.length,12)
      assert.deepEqual(q,service.queue(v,{subject:s},12))
      assert.ok(q.progress.every(r=>r.topic!=='其他学科'))
      progress ??= q.progress
      assert.deepEqual(q.progress,progress)
      assert.equal(q.coverage.moreProgress,total+3-12)
      const detail=service.queue(v,{subject:s,full:true},12)
      assert.equal(detail.progress.length,total+3)
      assert.deepEqual(detail.progress.find(r=>r.topic==='额外在学').targets,['指定在学'])
      for(const page of [q,detail]){
        assert.ok(!Object.hasOwn(page.coverage,'chapters'))
        assert.deepEqual(page.coverage.candidates,[{subject:s,topic:'额外在学',name:'指定在学'}])
      }
    }
    assert.equal(data.events.length,0)
    db.sqlite.close()
  }
}
{
  const {run,sqlite}=setup()
  const target='多步恒等变换', request={...chapter,topic:'三角函数',phase:'在学',targets:[target],firstReview:true}
  const inspect=async()=> (await run('get_learning_profile',{subject,keyword:target})).points[0]
  now=0
  for(const bad of [{...chapter,firstReview:true},{...request,targets:['知识·三角函数']},
      {...request,phase:'预习'},{...request,phase:'未学'}])await run(scope,bad,true)
  assert.equal((await run(queue)).learning.points,0)
  const {firstReview,...plain}=request
  await run(scope,plain)
  assert.equal((await inspect()).due,null)
  assert.equal((await run(scope,request)).firstReview[0].due,date(1))
  assert.equal((await run(scope,request)).duplicate,true)
  assert.equal((await inspect()).observations,0)
  const early=(await run(queue)).learning
  assert.deepEqual(early.coverage.candidates,[])
  assert.equal(early.totalGroups,0)
  now=1
  assert.equal((await run(scope,{...request,studiedOn:date(1)})).duplicate,true)
  for(const full of [false,true]){
    const r=(await run(queue,{subject,full})).learning
    assert.equal(r.totalGroups,1)
    assert.equal(r.withEvidence,0)
    assert.equal(r.active,1)
    assert.equal(r.last7.events,0)
    assert.equal(r.progress[0].practiced,undefined)
    assert.deepEqual(r.coverage.candidates,[])
    const p=r.proposals[0]
    assert.equal(p.kind,'首次复习')
    assert.equal(p.last,null)
    assert.equal(p.name,target)
    assert.equal(p.due,date(1))
    assert.deepEqual(r,(await run(queue,{subject,full})).learning)
  }
  assert.equal((await run(queue,{subject,testOnly:true})).learning.totalGroups,0)
  assert.equal((await run(queue,{subject:'物理'})).learning.totalGroups,0)
  await run(scope,{...plain,phase:'学过',studiedOn:date(1)})
  assert.equal((await inspect()).due,date(1))
  await run(direct,{...answer,sourceType:'学习反馈',studiedOn:date(1),attemptKey:'pending',skills:[
    {name:target,status:'待验证',evidence:'没有可判断的步骤'}]})
  assert.equal((await run(queue)).learning.proposals[0].kind,'首次复习')
  now=3
  const mixed={...answer,sourceType:'提示后完成',studiedOn:date(3),attemptKey:'whole',
    context:'合成练习：多角化简',skills:[
      {name:target,status:'提示',evidence:'提示后才完成整体变形'},
      {name:'判断正负',status:'独立',unaided:true,evidence:'此前独立判断象限'}]}
  assert.ok((await run(direct,mixed)).saved)
  assert.ok((await run(direct,mixed)).duplicate)
  assert.equal((await inspect()).due,date(6))
  assert.equal((await run(queue)).learning.totalGroups,0)
  now=6
  const q=(await run(queue)).learning
  assert.equal(q.totalGroups,1)
  assert.equal(q.proposals[0].name,target)
  assert.equal(q.proposals[0].last.status,'提示')
  assert.equal(q.proposals[0].laterSteps[0].name,'判断正负')
  await run(direct,{...answer,studiedOn:date(6),sourceType:'变式复练',context:'合成练习：对称式证明',
    skills:[{name:target,status:'独立',evidence:'独立选取方向并完成证明'}]})
  const after=await inspect()
  assert.equal(after.due,date(13))
  assert.equal((await run(scope,{...request,studiedOn:date(6)})).firstReview[0].due,after.due)
  sqlite.close()
}
{
  // A cached schema accepts only the old fields. No operation prefix may
  // escape into the stored topic or the name lookup.
  const {run,sqlite}=setup()
  const req={...chapter,targets:['合成分式化简']}
  now=2
  assert.match((await run(scope,req)).note,/首次复习·/)
  const add={...req,topic:'首次复习·'+topic}
  const cancel={...req,topic:'取消首次复习·'+topic}
  await run(scope,{...add,firstReview:false},true)
  await run(scope,{...chapter,topic:add.topic},true)
  await run(scope,{...add,phase:'预习'},true)
  const out=await run(scope,add)
  assert.equal(out.firstReview[0].due,date(1))
  assert.equal((await run(scope,{...req,firstReview:true})).duplicate,true)
  const current=(await run(queue)).learning
  assert.equal(current.proposals[0].topic,topic)
  assert.deepEqual(current.progress.map(r=>r.topic),[topic])
  assert.equal((await run(scope,cancel)).firstReview[0].due,null)
  assert.equal((await run(queue)).learning.totalGroups,0)
  sqlite.close()
}
{
  const {run,sqlite}=setup()
  const req={...chapter,targets:['分组求和'],firstReview:true}
  now=5
  await run(scope,req)
  await run(scope,{...req,firstReview:false})
  assert.equal((await run(queue)).learning.active,0)
  await run(scope,{...req,studiedOn:date(2)})
  assert.equal((await run(queue)).learning.proposals[0].due,date(3))
  await run(scope,{...chapter,phase:'未学',studiedOn:date(3)})
  assert.equal((await run(queue)).learning.active,0)
  await run(scope,{...chapter,phase:'学过',studiedOn:date(4)})
  assert.equal((await run(queue)).learning.active,1)
  sqlite.close()
}
{
  const {run,sqlite}=setup()
  now=8
  await run(direct,{...answer,skills:[step],studiedOn:date(7)})
  for(const s of ['数学','物理','化学','生物']){
    for(let i=0;i<2;i++){
      const targets=Array.from({length:8},(_,j)=>'合成目标'+(i*8+j))
      const r=await run(scope,{...chapter,subject:s,targets,firstReview:true,
        nameChoices:targets.map(name=>({name,use:name}))})
      assert.equal(r.firstReview.length,8)
    }
    const first=(await run(queue,{subject:s})).learning
    if(s===subject)assert.equal(first.proposals[0].name,name)
    const rest=(await run(queue,{subject:s,offset:first.nextOffset})).learning
    const all=[...first.proposals,...rest.proposals].filter(p=>p.kind==='首次复习')
    assert.equal(new Set(all.map(p=>p.name)).size,16)
    assert.equal(all.length,16)
  }
  sqlite.close()
}
{
  // A catalogue entry never establishes progress. Unlisted topics are valid too.
  const {run,sqlite}=setup()
  const bio={subject:'生物'}
  now=3
  assert.equal((await run(queue,bio)).learning.points,0)
  const req={...chapter,...bio,topic:'遗传与进化',targets:['知识·遗传的基本规律'],firstReview:true}
  await run(scope,req)
  await run(scope,{...req,topic:'生物与环境',targets:['从图中比较种群变化']})
  await run(scope,{...chapter,...bio,topic:'稳态与调节',phase:'预习'})
  const q=(await run(queue,bio)).learning
  assert.equal(q.withEvidence,0)
  assert.deepEqual(q.proposals.map(p=>p.topic).sort(),['生物与环境','遗传与进化'])
  await run(direct,{...answer,...bio,context:'合成练习：读图比较',studiedOn:date(3),
    skills:[{name:'从图中比较种群变化',status:'独立',evidence:'独立完成读图'}]})
  assert.equal((await run(queue,bio)).learning.totalGroups,1)
  now=10
  assert.equal((await run(queue,bio)).learning.proposals.find(p=>p.name==='从图中比较种群变化').last.status,'独立')
  sqlite.close()
}
console.log('温故首次复习、整体能力与分步间隔、同次去重、四科进度、生物跨册复习和分页轮换通过。')
