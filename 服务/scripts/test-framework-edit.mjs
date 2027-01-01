// End-to-end using the bundled Worker and temporary in-memory storage only.
import assert from 'node:assert/strict'
import {sandbox,localCall,frameworkOnly} from './mock-store.mjs'
import worker from '../dist/server/index.js'
import {curricula} from '../worker/learning/curricula.mjs'
const {env,sqlite}=sandbox()
Date.now=()=>Date.parse('2027-01-02T09:00:00+08:00')
globalThis.fetch=()=>{throw Error('offline')}
const subject='数学', read='study_framework',edit='edit_framework'
const who=localCall(worker,env),other=localCall(worker,env,'second')
const call=async(name,options={},err=false,api=who)=>{
  const {result}=await(await api('mcp',{id:1,method:'tools/call',params:{name,arguments:options}})).json()
  assert.equal(result.isError,err,JSON.stringify({name,options,response:result.content[0].text}).slice(0,550))
  return JSON.parse(result.content[0].text)
}
const query=(subject,keyword,extra={},api=who)=>call(read,{subject,keyword,...extra},false,api)
const save=(subject,expectedRevision,changes,opts={},error=false)=>call(edit,{subject,expectedRevision,changes,...opts},error)
const restore=(subject,expectedRevision,restoreRevision)=>call(edit,{subject,expectedRevision,restoreRevision})
const profile=async(api=who)=>await(await api('learning/data')).json()
const records=()=>['learning_points','learning_events','learning_references','learning_name_aliases'].map(table=>sqlite.prepare('SELECT * FROM '+table+' ORDER BY rowid').all())
const queue=async()=> (await call('review_queue',{subject,full:true})).learning
const list=()=>call(read,{})
const rows=()=>sqlite.prepare('SELECT COUNT(*) AS n FROM wengu_framework_versions').get().n
const add=(chapter,name,body='测试说明')=>({action:'add_item',chapter,name,body})
try{
  const {result:{tools}}=await(await who('mcp',{method:'tools/list',id:1})).json()
  const writer=tools.find(t=>t.name===edit)
  assert.equal(writer.annotations.readOnlyHint,false)
  assert.equal(writer.annotations.destructiveHint,true)
  assert.deepEqual(writer.inputSchema.required,['subject','expectedRevision'])
  assert.deepEqual((await list()).subjects.map(s=>s.subject),Object.keys(curricula))
  assert.equal(rows(),0)
  const target=curricula.数学.chapters[0],first=target.items[0]
  const baseline=await query(subject,first.name,{full:true})
  assert.equal(baseline.revision,0)
  const attempt={subject,sourceType:'独立作答',studiedOn:'2027-01-01',attemptKey:'demo',context:'合成练习',
    skills:[{name:first.name,status:'薄弱',evidence:'遗漏条件',first:true}]}
  assert.ok((await call('record_learning_evidence',attempt)).saved)
  const old=records(),prior=await queue(),initial=await profile()
  assert.equal(prior.proposals[0].name,first.name)
  const chapter='合成专题',name='测试练习重点',next='新重点名'
  const ops=[{action:'add_chapter',chapter,book:'补充册',aliases:['合成检索词']},
    {...add(chapter,name),under:'测试主题',base:['测试基础'],tags:['测试标签']},
    add(chapter,'知识·测试概念'),{action:'update_item',name:first.name,body:'替换练习说明'}]
  assert.equal((await save(subject,0,ops,{preview:true})).saved,false)
  assert.equal(rows(),0)
  assert.match(await save(subject,0,[...ops,add(chapter,name)],{},true),/同名/)
  assert.equal(rows(),0)
  const result=await save(subject,0,ops)
  assert.equal(result.revision,1)
  assert.equal((await save(subject,0,ops)).duplicate,true)
  assert.equal(rows(),1)
  assert.match(await save(subject,0,[{action:'remove_subject'}],{},true),/版本/)
  const hit=await query(subject,'测试标签',{forEdit:true},localCall(worker,frameworkOnly(env)))
  assert.equal(hit.items[0].name,name)
  assert.deepEqual(hit.details[0].tags,['测试标签'])
  assert.equal((await query(subject,first.name,{full:true})).items[0].body,'替换练习说明')
  assert.equal((await query(subject,'合成检索词')).total,2)
  assert.equal((await query(subject,'测试基础')).items[0].name,name)
  assert.equal((await query(subject,chapter)).total,2)
  assert.equal((await call('get_learning_profile',{subject,keyword:'框架·'+chapter})).total,2)
  assert.equal((await query(subject,chapter,{},other)).total,0)
  assert.equal((await query(subject,chapter,{testOnly:true})).total,0)
  assert.equal((await query(subject,'测试概念')).total,1)
  assert.ok((await profile()).network.some(n=>n.frame?.chapter===chapter&&n.name===name))
  assert.ok(!(await profile(other)).network.some(n=>n.frame?.chapter===chapter))
  assert.deepEqual(await queue(),prior)
  const modified='合成新章'
  await save(subject,1,[{action:'update_chapter',chapter,newName:modified,map:'思路改动'},
    {action:'update_item',name,newName:next,body:'修改后',tags:['修改关键词'],keywords:[],base:['新基础']}])
  assert.equal((await query(subject,'修改关键词')).items[0].chapter,modified)
  assert.equal((await query(subject,'测试标签')).total,0)
  assert.equal((await query(subject,'合成检索词')).total,2)
  const move={action:'update_item',name:next,chapter:target.title}
  await save(subject,2,[move,{action:'remove_chapter',chapter:modified}])
  assert.equal((await query(subject,next)).items[0].chapter,target.title)
  assert.equal((await query(subject)).chapters.length,18)
  await save(subject,3,[{action:'remove_item',name:next},{action:'remove_item',name:first.name}])
  assert.ok(!(await query(subject,target.title)).items.some(i=>i.name===first.name))
  assert.equal((await profile()).items[0].name,first.name)
  assert.deepEqual(await queue(),prior)
  const h=await query(subject,undefined,{history:true,limit:2})
  assert.deepEqual(h.history.map(r=>r.revision),[4,3])
  assert.equal(h.nextOffset,2)
  assert.equal((await restore(subject,4,3)).revision,5)
  assert.equal((await query(subject,next)).items[0].name,next)
  await save(subject,5,[{action:'remove_subject'}])
  assert.equal((await query(subject)).configured,false)
  assert.ok(!(await profile()).curriculum.some(c=>c.subject===subject))
  assert.equal((await profile()).items.length,1)
  assert.deepEqual(await queue(),prior)
  await restore(subject,6,0)
  assert.deepEqual({...await query(subject,first.name,{full:true}),revision:0},baseline)
  assert.deepEqual(await profile(),initial)
  assert.deepEqual(records(),old)
  console.log('✓ 预览、同科批量修改、原版重点、移章、删除与按版本恢复。作答表、复习日期与候选未变。')

  for(const s of ['物理','化学','生物']){
    const original=await query(s),source=curricula[s],ch=source.chapters[0]
    const focus=ch.items[0],label='临时修订'+s
    await save(s,0,[{action:'update_item',name:focus.name,newName:label}])
    assert.equal((await query(s,label)).items[0].name,label)
    const bridge=source.bridges.find(b=>b.items.includes(focus.id))
    if(bridge)assert.ok((await query(s,bridge.name,{full:true})).bridges.some(b=>b.items.includes(label)))
    await save(s,1,[{action:'remove_chapter',chapter:ch.title}])
    assert.equal((await query(s)).chapters.length,original.chapters.length-1)
    assert.ok(!(await profile()).network.some(n=>n.subject===s&&(n.name===label||n.chapter===ch.title)))
    await restore(s,2,0)
    assert.deepEqual({...await query(s),revision:0},original)
  }
  const cross=curricula.生物.bridges[0],supp=curricula.生物.supplement.items[0]
  await save('生物',3,[{action:'update_bridge',name:cross.name,body:'新关联'},
    {action:'update_item',name:supp.name,body:'新拓展'}])
  assert.equal((await query('生物',cross.name,{full:true})).items[0].body,'新关联')
  assert.equal((await query('生物',supp.name,{full:true})).items[0].body,'新拓展')
  await restore('生物',4,0)
  assert.deepEqual(await profile(),initial)
  assert.deepEqual(records(),old)
  const s='写作',custom=[{action:'add_chapter',chapter},add(chapter,'归纳中心'),add(chapter,'整理段落'),
    {action:'add_bridge',name:'首尾呼应',links:['归纳中心','整理段落'],body:'组合训练'}]
  await save(s,0,custom)
  assert.equal((await query(s,'首尾呼应')).total,2)
  assert.ok((await list()).subjects.some(x=>x.subject===s&&x.configured))
  assert.equal((await query(s,undefined,{},other)).configured,false)
  assert.equal((await query(s,undefined,{testOnly:true})).configured,false)
  const receipt=await call('record_study_scope',{subject:s,topic:chapter,sourceType:'本人进度',phase:'学过',targets:['整理段落']})
  assert.deepEqual(receipt.classification[0].chapters,[chapter])
  assert.equal((await query(s,chapter,{includePersonal:true})).personalTotal,1)
  assert.equal((await call('review_queue',{subject:s})).learning.progress[0].topic,chapter)
  assert.ok((await call('study_summary',{subject:s})).recentQueueReads[s])
  await save(s,1,[{action:'remove_bridge',name:'首尾呼应'}])
  await restore(s,2,0)
  assert.equal((await query(s)).configured,false)
  assert.equal((await call('review_queue',{subject:s})).learning.progress[0].topic,chapter)
  console.log('✓ 四科原版与扩展、跨章引用、新科接入和移除、进度归类、周报。')
  for(const bad of [
    {changes:[]},{changes:[{action:'remove_subject',name:'多余'}]}, {restoreRevision:8},
    {changes:[{action:'remove_item',name:'不存在'}]}, {changes:[null]}, {changes:[{action:'add_item',chapter}]},
    {changes:[add(target.title,'错误','data:image/png;base64,no')]},
    {changes:[{...add(target.title,'错误'),round:[1]}]}, {changes:[{action:'remove_subject'}],restoreRevision:0},
    {changes:[{action:'add_chapter',chapter:'__proto__'}]}, {changes:[{action:'remove_subject',owner:'x'}]},
    {changes:[{action:'remove_subject'}],expectedRevision:undefined}
  ])await call(edit,{subject,expectedRevision:7,...bad},true)
  await save(subject,0,[{action:'add_chapter',chapter:'测试隔离'}],{testOnly:true})
  assert.equal((await query(subject,undefined,{testOnly:true})).chapters.length,19)
  assert.equal((await query(subject)).chapters.length,18)
  assert.equal((await query(subject,undefined,{history:true},other)).history.length,0)
  const requests=['一','二'].map(x=>who('mcp',{id:9,method:'tools/call',params:{name:edit,arguments:{
    subject,expectedRevision:7,changes:[{action:'add_chapter',chapter:'并发'+x}]}}}))
  const replies=await Promise.all((await Promise.all(requests)).map(async r=>(await r.json()).result))
  assert.equal(replies.filter(r=>!r.isError).length,1)
  assert.equal((await query(subject)).revision,8)
  await restore(subject,8,0)
  assert.deepEqual(await queue(),prior)
  console.log('✓ 异常输入、按账户与隔离区分离、冲突保护、原样重试、原始复习队列。')
} finally {sqlite.close()}