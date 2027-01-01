// Synthetic data only. Public browsing, classification and scheduling are independent.
import assert from 'node:assert/strict'
import {catalog} from '../worker/learning/catalog.js'
import {curricula} from '../worker/learning/curricula.mjs'
import {createFramework} from '../worker/learning/framework.mjs'
import worker from '../dist/server/index.js'
import {sandbox,localCall,frameworkOnly} from './mock-store.mjs'
globalThis.fetch=()=>{throw Error('offline')}
const {env,sqlite}=sandbox()
const subject='数学',api='study_framework',f=catalog.framework
let day=0
Date.now=()=>Date.parse('2026-12-01T12:00:00+08:00')+day*86400000
const request=localCall(worker,env)
async function rpc(name,args={},error=false,call=request){
 const {result}=await (await call('mcp',{method:'tools/call',id:1,params:{name,arguments:{subject,...args}}})).json()
 assert.equal(result.isError,error,result.content[0].text)
 return JSON.parse(result.content[0].text)
}
const noStore=localCall(worker,frameworkOnly(env))
const all=await rpc(api,{},false,noStore)
assert.equal(all.chapters.length,18)
assert.equal(all.chapters.reduce((n,c)=>n+c.count,0),105)
const profile=async()=>await (await request('learning/data')).json()
const initial=await profile()
assert.equal(initial.items.length,0)
assert.equal(initial.curriculum.find(x=>x.subject===subject).bridges.length,12)
assert.equal(initial.network.filter(n=>n.subject===subject&&n.frame).length,105)
const nodes=new Map(initial.network.filter(n=>n.subject===subject).map(n=>[n.name,n]))
const base=new Set()
for(const c of curricula.数学.chapters){
 const result=f.search(subject,{keyword:c.title,full:true,limit:12})
 assert.equal(result.total,c.items.length)
 for(const item of c.items){
  const p=nodes.get(item.name)
  assert.equal(p.frame.chapter,c.title)
  assert(f.classify(subject,item.name).sameName)
  for(const b of item.base){
   base.add(b)
   assert(p.related.some(e=>e.name===catalog.normalize('知识·'+b)||e.name===catalog.normalize(b)),item.name+' / '+b)
  }
 }
}
for(const b of curricula.数学.bridges){
 const hit=f.search(subject,{keyword:b.name,full:true})
 assert.equal(hit.total,b.items.length)
 assert.equal(hit.bridges[0].name,b.name)
}
const part=await rpc(api,{keyword:'三角恒等变换',limit:2})
assert.equal(part.nextOffset,2)
assert.equal(part.total,3)
assert(!part.bridges&&!part.personal&&!part.items[0].base)
const more=await rpc(api,{keyword:'三角恒等变换',offset:2,full:true})
assert.equal(more.items.length,1)
assert(more.items[0].base.length)
assert.deepEqual(await rpc('get_learning_profile',{keyword:'框架·目录'},false,noStore),all)
assert.deepEqual(await rpc('get_learning_profile',{keyword:'框架·三角恒等变换',limit:2},false,noStore),part)
await rpc(api,{includePersonal:true},true)
assert.equal((await rpc(api,{subject:'其他'})).configured,false)
await rpc(api,{limit:100},true)
assert.deepEqual(f.classify(subject,'含参函数的零点问题',['函数的概念与性质']).chapters,['函数的概念与性质'])
assert(!f.classify(subject,'含参函数的零点问题').focus)
assert(f.classify(subject,'数量积的坐标运算').modules.includes('向量的数量积'))
assert(f.classify(subject,'余弦二倍角公式').modules.includes('三角恒等变换'))
const whole='按项的结构选择求和方法',mine='错位相减时保留末项',simple='知识·等比数列',topic='数列'
const save=(targets,options={})=>rpc('record_study_scope',{topic,targets,phase:'学过',sourceType:'本人进度',...options})
const own=await save([mine,simple])
assert.deepEqual(own.classification[0].focus,[whole])
assert(!own.classification[1].focus)
assert((await save([mine,simple])).duplicate)
const unknown='检查题末的附加限制'
assert.deepEqual((await save([unknown],{topic:'补充方法'})).classification[0].chapters,[])
const find=(keyword,options={})=>rpc(api,{keyword,includePersonal:true,...options})
assert.equal((await find(unknown)).personal[0].name,unknown)
assert.equal((await find(whole)).personal.length,1)
assert.equal((await find(topic)).personalTotal,2)
assert.equal((await find(topic,{testOnly:true})).personalTotal,0)
assert.equal((await find(topic)).personal[0].due,null)
assert.equal((await rpc(api,{keyword:topic})).personal,undefined)
const booked=await save([whole],{firstReview:true})
assert.equal(booked.firstReview[0].due,'2026-12-02')
assert(booked.classification[0].sameName)
day=1
const q=async()=> (await rpc('review_queue')).learning
const first=await q()
assert.equal(first.proposals.length,1)
assert.equal(first.proposals[0].name,whole)
assert.equal(first.proposals[0].kind,'首次复习')
assert.doesNotMatch(JSON.stringify(first),/bridges|classification|modules|frame|顺序相减|前置/)
const detail=await find(topic,{full:true})
assert.equal(detail.personalTotal,3)
assert.deepEqual(first,await q())
const skills=[{name:whole,status:'提示',evidence:'提示后选择了适当方法'},
 {name:simple,status:'独立',unaided:true,evidence:'此前已独立辨认公比'}]
assert((await rpc('record_learning_evidence',{attemptKey:'mixed',sourceType:'提示后完成',skills,context:'合成任务甲'})).saved)
const after=(await find(topic)).personal
assert.equal(after.find(x=>x.name===whole).due,'2026-12-05')
assert.equal(after.find(x=>x.name===simple).due,'2026-12-09')
assert.equal(after.find(x=>x.name===mine).due,null)
const note='核对特殊项是否已经计入'
assert((await rpc('record_learning_evidence',{attemptKey:'other',sourceType:'独立作答',
  skills:[{name:note,status:'独立',topic,evidence:'独立核对'}],context:'合成任务乙'})).saved)
assert((await find(topic)).personal.some(p=>p.name===note))
const g=await profile()
assert.equal(g.items.length,5)
assert(g.items.find(p=>p.name===mine).group.focus.includes(whole))
assert(!g.items.find(p=>p.name===unknown).group)
for(const [s,name,expected] of [['物理','静摩擦力的临界条件','相互作用'],['化学','离子共存的判断','物质分类与变化'],['生物','孟德尔的分离定律','遗传与进化']]){
 const result=await save([name],{subject:s,topic:'新课补充'})
 const ch=result.classification[0].chapters[0]
 assert(ch)
 if(!curricula[s].chapters)assert.equal(ch,expected)
 const response=await find(ch,{subject:s})
 assert.deepEqual(response.personal.map(p=>p.name),[name])
 assert.equal((await find(name)).personal.length,0)
}
// The same name or id in another subject never resolves to the first subject.
const extras={},outline={}
for(const s of ['数学','物理','化学','生物']){
 outline[s]=[[s+'模块','共同名称']]
 extras[s]={chapters:[{title:s+'模块',topics:['共同名称'],items:[
  {id:'local1',name:'比较两种方案',body:'示例',under:'共同名称',base:['示例基础'],tags:[s+'情境']}
 ]}]}
}
const additional=createFramework(extras,outline,catalog.normalize)
for(const s of Object.keys(outline)){
 assert.deepEqual(additional.classify(s,'比较两种方案').chapters,[s+'模块'])
 assert.equal(additional.search(s,{keyword:s+'情境'}).items[0].name,'比较两种方案')
 if(s!=='数学')assert(!additional.classify(s,'数学情境'))
}
assert.equal((await find(topic)).personalTotal,4)
assert.equal((await rpc(api,{keyword:topic,includePersonal:true},false,localCall(worker,env,'second'))).personalTotal,0)
sqlite.close()
console.log('PASS 四科框架、归类、保留原名、首次复习和整体与基础的独立间隔。数学 18 章、105 个重点、'+base.size+' 个基础、12 条跨章联系。')
