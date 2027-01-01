// All records are synthetic and live only in memory.
import assert from 'node:assert/strict'
import { sandbox, localCall } from './mock-store.mjs'
import { bundle } from './bundle.mjs'
import { createCatalog } from '../worker/learning/catalog.js'
import { createActivity } from '../worker/review/activity.js'
import current from '../worker/index.js'
import configured from '../framework.json' with { type: 'json' }

const {env,sqlite} = sandbox()
const subject='写作', topic='篇章结构', name='调整段落顺序'
const config = {
  [subject]:{chapters:[{title:topic,items:[
    {name,body:'按时间线重组段落。',base:['衔接语'],under:'顺序',tags:['时间线']},
    '选择过渡句'
  ]}]},
  '口头表达':{chapters:[{title:'组织材料',items:[name]}]}
}
async function fixture(data) {
  const {source,preview}=await bundle(data)
  const url='data:text/javascript;base64,'+Buffer.from(source).toString('base64')
  const worker=(await import(url)).default
  const request=localCall(worker,env)
  return {worker,preview,request,call:rpc(request),profile:async()=>await (await request('learning/data')).json()}
}
function rpc(request) {
  return async(name,args={},error=false)=>{
    const res=await request('mcp',{id:1,method:'tools/call',params:{name,arguments:args}})
    const {result}=await res.json()
    assert.equal(result.isError,error,result.content[0].text)
    return JSON.parse(result.content[0].text)
  }
}
const records=()=>['learning_points','learning_events','learning_references','learning_name_aliases']
  .map(table=>sqlite.prepare('SELECT * FROM '+table+' ORDER BY rowid').all())
const day=daysAgo=>new Date(Date.now()+8*3600_000-daysAgo*86400_000).toISOString().slice(0,10)

try {
  const active=rpc(localCall(current,env))
  assert.deepEqual((await active('study_framework')).subjects,Object.keys(configured))
  for(const [s,c] of Object.entries(configured)){
    const result=await active('study_framework',{subject:s})
    assert.equal(result.chapters.length,c.chapters.length)
  }
  const empty=await fixture({})
  const custom=await fixture(config)
  const reduced=await fixture({'口头表达':config['口头表达']})
  assert.equal((await empty.worker.fetch(new Request('https://preview.invalid/learning/data'),env)).status,401)
  assert.deepEqual((await empty.call('study_framework')).subjects,[])
  assert.equal((await empty.call('study_framework',{subject})).configured,false)
  assert.deepEqual((await empty.profile()).network,[])
  assert.deepEqual((await empty.profile()).curriculum,[])
  assert.deepEqual((await custom.call('study_framework')).subjects,[subject,'口头表达'])
  const directory=await custom.call('study_framework',{subject})
  assert.equal(directory.chapters[0].count,2)
  const page=await custom.call('study_framework',{subject,keyword:topic,limit:1})
  assert.equal(page.nextOffset,1)
  assert.equal((await custom.call('study_framework',{subject,keyword:topic,offset:1})).items[0].name,'选择过渡句')
  for(const keyword of ['时间线','衔接语',name,'顺序']){
    const hit=await custom.call('study_framework',{subject,keyword,full:true})
    assert.equal(hit.items[0].name,name)
    assert.deepEqual(hit.items[0].base,['衔接语'])
  }
  const clean=await custom.profile()
  assert.equal(clean.curriculum.length,2)
  assert.ok(clean.network.some(n=>n.name===name&&n.subject===subject&&n.frame.chapter===topic))
  assert.deepEqual(clean.items,[])
  assert.deepEqual((await custom.call('review_queue',{subject})).learning.proposals,[])
  assert.deepEqual(records(),[[],[],[],[]])
  console.log('✓ 空框架与多学科查询、分页和零学习记录')

  const progress={subject,topic,targets:[name],phase:'学过',sourceType:'本人进度',studiedOn:day(3)}
  const receipt=await empty.call('record_study_scope',progress)
  assert.equal(receipt.saved,true)
  assert.deepEqual(receipt.classification[0].chapters,[])
  const event={subject,context:'练习中调整次序',sourceType:'独立作答',attemptKey:'sample-1',
    studiedOn:day(2),skills:[{name,status:'薄弱',evidence:'前后次序颠倒'}]}
  assert.equal((await empty.call('record_learning_evidence',event)).saved,true)
  const before=records()
  const queue=async instance=>(await instance.call('review_queue',{subject})).learning
  const baseline=await queue(empty)
  assert.ok(baseline.proposals.some(p=>p.name===name))
  assert.equal(baseline.progress[0].topic,topic)
  const match=await custom.call('study_framework',{subject,keyword:topic,includePersonal:true})
  assert.equal(match.personalTotal,1)
  assert.deepEqual(match.personal[0].chapters,[topic])
  assert.equal((await custom.profile()).items[0].group.focus[0],name)
  assert.equal((await reduced.profile()).items[0].group,undefined)
  assert.equal((await reduced.call('study_framework',{subject})).configured,false)
  assert.equal((await reduced.call('study_framework',{subject:'口头表达'})).configured,true)
  for(const version of [custom,reduced,empty]){
    assert.deepEqual(await queue(version),baseline)
    const report=await version.call('study_summary',{subject})
    assert.equal(report.learning.bySubject[subject].last7.events,1)
    assert.equal(report.recentQueueReads[subject].returned,baseline.proposals.length)
    assert.equal((await version.profile()).items[0].observations,1)
  }
  assert.equal((await custom.call('record_learning_evidence',event)).duplicate,true)
  assert.deepEqual(records(),before)
  assert.deepEqual((await (await localCall(custom.worker,env,'second')('learning/data')).json()).items,[])
  const activity=createActivity()
  assert.ok(await activity.mirror(env.DB,'test',100))
  await activity.note(env.DB,'test','mirror',2)
  assert.ok(await activity.mirror(env.DB,'test',101))
  assert.equal((await activity.recent(env.DB,'test')).mirror.returned,2)
  console.log('✓ 空白录入、接入与移除框架、去重、复习日期与候选、周报、账号隔离')

  assert.throws(()=>createCatalog([]),/对象/)
  assert.throws(()=>createCatalog({x:{chapters:[]}}),/数组/)
  const one=(...items)=>({x:{chapters:[{title:'开始',items}]}})
  assert.throws(()=>createCatalog(one('重点','重 点')),/重复/)
  assert.throws(()=>createCatalog(one({name:'a',base:'b'})),/数组/)
  assert.throws(()=>createCatalog(one({name:'a',round:[1]})),/编号/)
  assert.throws(()=>createCatalog(one({name:'a',unknown:true})),/不识别/)
  const tricky='</script><script>unexpected()</script> $& $1'
  const literal=await fixture(one({name:'测试条目',body:tricky}))
  assert.ok(!literal.preview.includes(tricky))
  assert.equal((await literal.call('study_framework',{subject:'x',keyword:'开始',full:true})).items[0].body,tricky)
  const advanced=createCatalog({A:{chapters:[
    {book:'上册',title:'开头',items:[{id:'one',name:'说明目的'}]},
    {book:'上册',title:'结尾',items:[{id:'two',name:'提出建议'}]}],
    bridges:[{name:'首尾呼应',body:'形成呼应',items:['one','two']}]}})
  assert.equal(advanced.framework.search('A',{keyword:'首尾呼应'}).total,2)
  assert.equal(advanced.framework.search('A',{keyword:'上册'}).total,2)
  const run=rpc(localCall(empty.worker,env,'editor'))
  const query=keyword=>run('study_framework',{subject,keyword,forEdit:true})
  const edit=(expectedRevision,...changes)=>run('edit_framework',{subject,expectedRevision,changes})
  const add={action:'add_item',chapter:topic,name,body:'按时间线安排。'}
  await edit(0,{action:'add_chapter',chapter:topic})
  await edit(1,add)
  assert.equal((await query(name)).items[0].chapter,topic)
  assert.equal((await empty.call('study_framework',{subject})).configured,false)
  await edit(2,{action:'update_item',name,newName:'组织段落'})
  await edit(3,{action:'remove_item',name:'组织段落'})
  assert.equal((await query('组织段落')).total,0)
  await run('edit_framework',{subject,expectedRevision:4,restoreRevision:2})
  assert.equal((await query(name)).total,1)
  await run('edit_framework',{subject,expectedRevision:5,restoreRevision:0})
  assert.equal((await query()).configured,false)
  const imported=rpc(localCall(custom.worker,env,'imported'))
  await imported('edit_framework',{subject,expectedRevision:0,changes:[{action:'update_item',name,newName:'调整次序'}]})
  assert.equal((await imported('study_framework',{subject,keyword:'调整次序'})).total,1)
  assert.deepEqual(records(),before)
  console.log('✓ 对话建章、增删改、撤销、账户隔离及导入后编辑')
  console.log('✓ 配置校验、跨章索引、文本转义和离线预览')
} finally { sqlite.close() }
