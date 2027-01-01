// Run with the bundled Node 24. All records, databases, and HTML are synthetic.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {spawnSync} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname,basename,join,resolve} from 'node:path'
import {copyFileSync,mkdirSync,mkdtempSync,rmSync,readFileSync,existsSync,renameSync,readdirSync} from 'node:fs'
const home=dirname(fileURLToPath(import.meta.url))
const site=resolve(process.argv[2]||join(home,'..','服务'))
const tmp=mkdtempSync(join(home,'.mirror-test-')),bin=join(tmp,'程序')
const file=join(tmp,'学习档案.sqlite'),html=join(tmp,'我的学习档案.html')
const count=rows=>Object.fromEntries(['points','references','events'].map(k=>[k,rows[k].length]))
const time=index=>new Date(Date.parse('2025-11-30T12:00:00Z')+index*1000).toISOString()
const snap=(index,data,full=true)=>structuredClone({version:1,syncedAt:time(index),...(full?{full:true,counts:count(data)}:{}),data})
const source={row:{id:'q',seqNo:7,subject:'数学',skill:'验证代入',questionText:'合成题，代入变量核实结果'},attempts:[
 {id:'e1',createdAt:'2025-11-26T10:00:00Z',skills:[{name:'验证代入',status:'薄弱',evidence:'漏代负值',first:true}],sourceType:'独立作答',result:'wrong'},
 {id:'e2',createdAt:'2025-11-29T10:00:00Z',skills:[{name:'验证代入',status:'独立',evidence:'独立代入两种值'}],sourceType:'独立作答',result:'correct'}
]}
function dbRead(fn){
 const db=new DatabaseSync(file,{readOnly:true})
 try{return fn(db)}finally{db.close()}
}
function inspect(){
 return dbRead(db=>({
  refs:db.prepare("SELECT active FROM learning_references WHERE owner='self' ORDER BY source_id").all().map(x=>x.active),
  events:db.prepare("SELECT active FROM learning_events WHERE owner='self' ORDER BY event_id").all().map(x=>x.active),
  last:db.prepare("SELECT value FROM local_status WHERE key='last'").get()?.value,
  version:db.prepare('PRAGMA user_version').get().user_version,
  integrity:db.prepare('PRAGMA integrity_check').get().integrity_check
 }))
}
let passed=0
function check(label,fn){fn();passed++;console.log('✓ '+label)}
try {
 mkdirSync(bin)
 for(const name of ['engine','catalog','page'])copyFileSync(join(site,'worker/learning',name+'.js'),join(bin,name+'.mjs'))
 ;(await import('node:fs')).cpSync(join(site,'worker/learning/packs'),join(bin,'packs'),{recursive:true})
 for(const file of ['curricula.mjs','framework.mjs'])copyFileSync(join(site,'worker/learning',file),join(bin,file))
 copyFileSync(join(site,'drizzle/0000_learning.sql'),join(bin,'schema.sql'))
 copyFileSync(join(site,'local','mirror.mjs'),join(bin,'mirror.mjs'))
 const mod=pathToFileURL(join(bin,'mirror.mjs')).href
 const {mirrorLearning:sync,renderLocalLearning:render}=await import(mod)
 const {catalog}=await import(pathToFileURL(join(bin,'catalog.mjs')))
 const {createLearning}=await import(pathToFileURL(join(bin,'engine.mjs')))
 const engine=createLearning(catalog),all=engine.project([source])
 const partial={...all,events:all.events.slice(0,1)}
 const empty=engine.empty()
 check('只读打开不创建缺失的数据库',()=>{assert.throws(()=>render());assert(!existsSync(file))})
 check('不完整的全量包在建库前拒收',()=>{
  const bad=snap(1,all)
  bad.data.events.pop()
  assert.throws(()=>sync(bad),/count/)
  assert.throws(()=>sync({...snap(1,all),counts:undefined}),/count/)
  assert(!existsSync(file))
 })
 check('旧版首次同步保留原表结构及两次作答',()=>{
  const first=sync(snap(1,all,false))
  assert.equal(first.linkedEvents,2)
  assert.equal(first.changes,4)
  assert.deepEqual(inspect(),{refs:[1],events:[1,1],last:time(1),version:1,integrity:'ok'})
  assert(readFileSync(html,'utf8').includes('独立代入两种值'))
 })
 check('旧版部分包不隐藏未给出的作答',()=>{
  const r=sync(snap(2,partial,false))
  assert.equal(r.linkedEvents,2)
  assert.deepEqual(inspect().events,[1,1])
 })
 check('首次有完整标记的同时间快照可以修复旧投影，缺项仅失效',()=>{
  const r=sync(snap(2,partial))
  assert.equal(r.retired,1)
  assert.equal(r.linkedEvents,1)
  assert.deepEqual(inspect().events,[1,0])
  assert(!readFileSync(html,'utf8').includes('独立代入两种值'))
 })
 check('过期和同一时刻乱序重发不会复活作答',()=>{
  assert(sync(snap(1,all)).stale)
  assert.throws(()=>sync(snap(2,all)),/Conflicting/)
  assert.equal(sync(snap(2,partial)).changes,0)
  assert.deepEqual(inspect().events,[1,0])
 })
 check('旧协议单独运行时也不能恢复已隔离的作答',()=>{
  const sub=join(tmp,'legacy')
  mkdirSync(sub)
  const hidden=structuredClone(all)
  hidden.events[0].active=0
  assert.equal(sync(snap(1,hidden,false),sub).linkedEvents,1)
  assert.throws(()=>sync(snap(2,all,false),sub),/Full/)
  assert.equal(sync(snap(2,all),sub).linkedEvents,2)
 })
 check('完整协议启用后拦截旧版增量和异常清空',()=>{
  assert.throws(()=>sync(snap(3,all,false)),/Full/)
  assert.throws(()=>sync(snap(3,empty)),/empty/)
  assert.deepEqual(inspect().events,[1,0])
  assert.equal(inspect().last,time(2))
 })
 check('新完整快照可明确恢复或撤销来源，未发生物理删除',()=>{
  assert.equal(sync(snap(4,all)).linkedEvents,2)
  const noSource={points:all.points,references:[],events:[]}
  const r=sync(snap(5,noSource))
  assert.equal(r.retired,3)
  assert.equal(r.points,0)
  assert.deepEqual(inspect().events,[0,0])
  assert.deepEqual(inspect().refs,[0])
  const explicit=structuredClone(all)
  explicit.events[0].active=0
  assert.equal(sync(snap(6,explicit)).linkedEvents,1)
  assert.deepEqual(inspect().events,[0,1])
 })
 check('错科、孤立、测试、图片、重复和数量不符一律不污染数据库',()=>{
  const before=readFileSync(file)
  for(const mutate of [
   x=>x.data.events[0].subject='化学',
   x=>x.data.events[0].source_id='陌生来源',
   x=>x.data.events[1].source_type='系统验证',
   x=>x.data.events[0].context_label='data:image/png;base64,AA',
   x=>x.data.events[1].event_id=x.data.events[0].event_id,
   x=>x.data.references[0].active=0,
   x=>x.counts.events=100,
   x=>x.data.events[1].marks_json='[]',
   x=>x.data.references[0].points_json='["失效标识"]',
   x=>x.data.events[0].active=2
  ]){
   const test=snap(7,all)
   mutate(test)
   assert.throws(()=>sync(test))
  }
  assert.deepEqual(readFileSync(file),before)
 })
 check('SQLite 约束冲突原子回滚，旧时间与 HTML 不变',()=>{
  const invalid=structuredClone(all)
  invalid.points.push({...all.points[0],point_id:'conflict'})
  invalid.points.unshift({...all.points[0],point_id:'inserted',name:'不应留存'})
  const before=readFileSync(html)
  assert.throws(()=>sync(snap(7,invalid)),/UNIQUE/)
  assert.equal(dbRead(db=>db.prepare('SELECT COUNT(*) AS n FROM learning_points').get().n),1)
  assert.equal(inspect().last,time(6))
  assert.deepEqual(readFileSync(html),before)
 })
 let latest
 check('独立反馈与已学范围可共存，资料展示可转义',()=>{
  const separate=structuredClone(partial)
  const point=engine.project([{row:{id:'o',subject:'数学',skill:'验证新条件'},attempts:[]}]).points[0]
  separate.points.push(point)
  separate.references.push({...all.references[0],source_id:'scope/演示',seq_no:null,topic:'已学条件',basis:'已学范围',review_on:null,points_json:JSON.stringify([point.point_id])})
  separate.events.push({...all.events[1],event_id:'direct/1',origin:'独立记录',source_id:null,context_label:'反馈</script><script>bad()</script>'})
  latest=snap(8,separate)
  const r=sync(latest)
  assert.equal(r.linkedEvents,1)
  assert.equal(r.standaloneEvents,1)
  assert.equal(r.points,2)
  assert(!readFileSync(html,'utf8').includes('反馈</script>'))
 })
 check('只读重建不改 SQLite，重试可修复上一次 HTML 写入中断',()=>{
  const before=readFileSync(file)
  renameSync(html,html+'.previous')
  const r=render()
  assert.equal(r.syncedAt,time(8))
  assert.equal(r.rendered,true)
  assert.equal(render().rendered,false)
  assert.deepEqual(readFileSync(file),before)
  assert.deepEqual(readFileSync(html),readFileSync(html+'.previous'))
  renameSync(html,html+'.again')
  assert.throws(()=>sync(snap(8,partial)),/Incomplete/)
  assert.equal(sync(latest).rendered,true)
  assert.equal(inspect().integrity,'ok')
  assert(!readdirSync(tmp).some(x=>x.endsWith('.writing')))
 })
 check('全新 Node 进程从相对路径加载镜像并离线读档',()=>{
  const child=spawnSync(process.execPath,['--input-type=module','-e','const {renderLocalLearning}=await import('+JSON.stringify(mod)+');console.log(JSON.stringify(renderLocalLearning()))'],{encoding:'utf8',cwd:tmp,windowsHide:true})
  assert.equal(child.status,0,child.stderr)
  const r=JSON.parse(child.stdout)
  assert.equal(r.linkedEvents,1)
  assert.equal(r.standaloneEvents,1)
  assert.equal(r.rendered,false)
 })
 console.log('镜像隔离检查通过 '+passed+' 项')
}finally{
 if(dirname(tmp)===home&&basename(tmp).startsWith('.mirror-test-'))rmSync(tmp,{recursive:true,force:true})
}
