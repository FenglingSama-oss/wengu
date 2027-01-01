import assert from 'node:assert/strict'
import {sandbox,localCall} from './mock-store.mjs'
import worker from '../dist/server/index.js'
import {curricula,presets} from '../worker/learning/curricula.mjs'
const {env,sqlite}=sandbox(),api=localCall(worker,env)
async function send(body,status=200,owner='demo',extra={}){
 const r=await worker.fetch(new Request('https://preview.invalid/learning/packages',{
  method:'POST',headers:{'x-wengu-pack':'1','Content-Type':'application/json','oai-authenticated-user-id':owner,...extra},body:JSON.stringify(body)
 }),env)
 const data=await r.json()
 assert.equal(r.status,status,body.action+' '+body.subject+' '+data.error)
 return data
}
const call=async(name,args)=>{
 const {result}=await(await api('mcp',{id:1,method:'tools/call',params:{name,arguments:args}})).json()
 assert.equal(result.isError,false)
 return JSON.parse(result.content[0].text)
}
const tables=()=>['learning_points','learning_events','learning_references','learning_name_aliases'].map(t=>sqlite.prepare('select * from '+t).all())
try{
 await send({action:'list'},403,'demo',{'x-wengu-pack':''})
 await send({action:'list'},403,'demo',{origin:'https://other.invalid'})
 assert.equal((await send({action:'list'})).subjects.filter(r=>r.configured).length,Object.keys(curricula).length)
 const subject='数学'
 await call('record_learning_evidence',{subject,sourceType:'独立作答',studiedOn:'2027-01-01',attemptKey:'temp',context:'模拟作答仅属于个人',skills:[{name:'分析条件',status:'薄弱',evidence:'练习中漏看条件',first:true}]})
 const initial=tables()
 for(const [s,framework] of Object.entries(presets)){
  let revision=0
  const request=(action,file,preview=false)=>send({action,subject:s,revision,preview,file})
  if(!curricula[s])revision=(await request('install')).revision
  const file=await request('export')
  assert.deepEqual(file,{format:'wengu/1',subject:s,framework})
  const r=await request('remove')
  revision=r.revision
  assert.ok(!r.configured)
  assert.equal((await request('import',file,true)).saved,false)
  revision=(await request('import',file)).revision
  assert.deepEqual(await request('export'),file)
  await send({action:'remove',subject:s,revision:revision-1,preview:false},400)
  revision=(await request('undo')).revision
  assert.equal((await call('study_framework',{subject:s})).configured,false)
  revision=(await request('install')).revision
  assert.deepEqual(await request('export'),file)
  const v=await call('edit_framework',{subject:s,expectedRevision:revision,changes:[{action:'add_chapter',chapter:'扩展单元'}]})
  revision=v.revision
  const custom=await request('export')
  assert.equal(custom.framework.chapters.at(-1).title,'扩展单元')
  assert.ok(!JSON.stringify(custom).includes('模拟作答仅属于个人'))
  const rs=await send({action:'import',subject:s,revision:0,preview:false,file:custom},200,'other')
  assert.ok(rs.saved)
  assert.deepEqual((await send({action:'export',subject:s},200,'other')),custom)
  assert.deepEqual(tables(),initial)
 }
 const old={写作:{chapters:[{title:'结构',items:['确定次序']}]}}
 const a={subject:'写作',action:'import',file:old,preview:false,revision:0}
 for(const file of [{写作:{chapters:[],events:[]}}, {写作:{chapters:[null]}},{format:'wengu/1',subject:'外语',framework:{chapters:[]}}])
   await send({...a,file},400)
 assert.ok((await send(a)).saved)
 assert.equal((await call('study_framework',{subject:'写作',keyword:'确定次序'})).total,1)
 assert.deepEqual(tables(),initial)
 console.log('PASS 四科独立导出、卸载、预览、重装、撤销、跨账户导入、旧版 JSON、冲突保护、原学习表一致')
}finally{sqlite.close()}