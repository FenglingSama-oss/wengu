// Only synthetic work in memory. Browsing the framework never needs a learning store.
import assert from 'node:assert/strict'
import {catalog} from '../worker/learning/catalog.js'
import {curricula} from '../worker/learning/curricula.mjs'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
globalThis.fetch=()=>{throw Error('offline')}
const subject='化学',api='study_framework',f=catalog.framework
const {chapters,bridges,bridgeGroups}=curricula[subject]
const {env,sqlite}=sandbox(),request=localCall(worker,env)
const publicOnly=localCall(worker,{get DB(){throw Error('个人库不应被打开')}})
async function rpc(name,args={},call=request){
 const {result}=await (await call('mcp',{id:1,method:'tools/call',params:{name,arguments:{subject,...args}}})).json()
 assert.equal(result.isError,false,result.content[0].text)
 return JSON.parse(result.content[0].text)
}
let day=0
Date.now=()=>Date.parse('2026-12-01T12:00:00+08:00')+day*86400000
const lookup=(keyword,extra={})=>rpc(api,{keyword,...extra},publicOnly)
const inspect=async()=>await (await request('learning/data')).json()
const queue=async()=> (await rpc('review_queue')).learning
const before=await queue()
const directory=await rpc(api,{},publicOnly)
assert.equal(directory.chapters.length,20)
assert.equal(directory.chapters.reduce((n,c)=>n+c.count,0),146)
assert.deepEqual(directory.cross.map(g=>g.count),[5,5,5,5])
const empty=await inspect()
assert.equal(empty.items.length,0)
const nodes=new Map(empty.network.filter(n=>n.subject===subject).map(n=>[n.name,n]))
assert.equal([...nodes.values()].filter(n=>n.frame).length,166)
const ids=new Map(),bases=new Set()
async function pages(keyword){
 const names=[]
 let offset=0
 do{
  const r=await lookup(keyword,{offset,limit:7})
  assert(!r.personal&&!r.bridges&&!r.items.some(i=>i.body))
  names.push(...r.items.map(i=>i.name))
  offset=r.nextOffset
  assert.equal(offset||r.total,names.length)
 }while(offset)
 return names
}
const books=[...new Set(chapters.map(c=>c.book))]
assert.equal(books.length,5)
for(const [ix,b] of books.entries()){
 const names=chapters.filter(c=>c.book===b).flatMap(c=>c.items.map(i=>i.name))
 assert.equal(names.length,[33,28,34,20,31][ix])
 assert.deepEqual(await pages(b),names)
 assert.deepEqual(await pages(['必修一','必修2','选必一','选必2','选择性必修三'][ix]),names)
}
for(const c of chapters){
 assert(c.lead&&c.map&&c.items.length)
 for(const keyword of [c.title,c.book+c.unit]){
  const r=await lookup(keyword,{full:true,limit:12})
  assert.deepEqual(r.items.map(i=>i.name),c.items.map(i=>i.name),keyword)
  assert.equal(r.overview[0].book,c.book)
  for(const [ix,i] of c.items.entries()){
   assert.deepEqual(r.items[ix].base,i.base)
   assert.equal(r.items[ix].body,i.body)
   assert.equal(r.items[ix].under,i.under)
  }
 }
 for(const i of c.items){
  ids.set(i.id,i)
  assert(c.topics.includes(i.under),i.name)
  const node=nodes.get(i.name)
  assert.equal(node.frame.chapter,c.title)
  assert(f.classify(subject,i.name).sameName)
  assert.deepEqual(await pages(i.name),[i.name])
  for(const b of i.base){
   bases.add(b)
   assert(node.related.some(e=>e.name===catalog.normalize('知识·'+b)||e.name===catalog.normalize(b)),i.name+' / '+b)
  }
 }
}
assert.equal(ids.size,146)
assert.equal(bridges.length,20)
assert.deepEqual(await pages('跨章重点'),bridges.map(b=>b.name))
for(const group of Object.keys(bridgeGroups))assert.deepEqual(await pages(group),bridges.filter(b=>b.under===group).map(b=>b.name))
for(const b of bridges){
 ids.set(b.id,b)
 const r=await lookup(b.name,{full:true})
 assert.equal(r.total,1)
 assert.equal(r.items[0].name,b.name)
 assert.equal(r.items[0].body,b.body)
 assert.equal(r.items[0].under,b.under)
 const points=b.items.map(id=>ids.get(id).name)
 assert.deepEqual(r.items[0].base,points)
 assert.deepEqual(r.bridges[0].items,points)
 assert(new Set(points.map(name=>nodes.get(name).chapter)).size>1)
 assert(f.classify(subject,b.name).sameName)
 for(const p of points){
  assert(nodes.get(b.name).related.some(n=>n.type==='前置'&&n.name===p))
  assert(nodes.get(p).related.some(n=>n.type==='应用'&&n.name===b.name))
  assert(f.search(subject,{keyword:p,full:true}).bridges.some(link=>link.name===b.name))
  assert(!nodes.has('知识·'+p))
 }
}
assert.equal(ids.size,166)
// Curriculum standard, appendix 3. One experiment is itself a cross-chapter skill.
const labs=[
 ['c2-11','配制一定物质的量浓度的溶液'],
 ['c3-2','铁及其化合物的性质'],
 ['c5-1','不同价态含硫物质的转化'],
 ['c5-11','用化学沉淀法去除粗盐中的杂质离子'],
 ['c4-4','同周期、同主族元素性质的递变'],
 ['c6-4','化学反应速率的影响因素'],
 ['c6-2','化学能转化成电能'],
 ['c7-1','搭建球棍模型认识有机化合物分子结构的特点'],
 ['c7-4','乙醇、乙酸的主要性质'],
 ['c12-7','简单的电镀实验'],
 ['c12-2','制作简单的燃料电池'],
 ['c10-5','探究影响化学平衡移动的因素'],
 ['c11-8','强酸与强碱的中和滴定'],
 ['c11-4','盐类水解的应用'],
 ['c15-6','简单配合物的制备'],
 ['cD4','乙酸乙酯的制备与性质'],
 ['c18-8','有机化合物中常见官能团的检验'],
 ['c19-1','糖类的性质']
]
assert.deepEqual((await pages('学生必做实验')).sort(),labs.map(([id])=>ids.get(id).name).sort())
for(const [id,name] of labs){
 const point=ids.get(id),response=await lookup(name,{full:true})
 assert.equal(response.total,1,name)
 assert.equal(response.items[0].name,point.name)
 assert.equal(response.items[0].lab.name,name)
 assert(response.items[0].lab.body)
 assert.deepEqual(f.classify(subject,name).focus,[point.name])
 assert.deepEqual(nodes.get(point.name).frame.lab,response.items[0].lab)
}
assert.equal((await pages('物质分类与变化')).length,10)
assert.equal((await pages('必修二第6章')).length,5)
assert.equal((await pages('选必一第三章')).length,11)
assert.equal((await pages('工艺流程')).length,5)
for(const [q,id] of [['化学平衡移动','c10-5'],['正反滴加','c2-4'],['Na2O2','c2-2'],['CO₃²⁻','c2-4'],['Fe2+','c3-1'],['滴定曲线','c11-9'],['离子推断','cA1'],['间接滴定','cB4'],['乙酸乙酯制备','cD4']]){
 assert((await pages(q)).includes(ids.get(id).name),q)
}
assert.deepEqual(f.classify(subject,'离子共存的判断').chapters,[chapters[0].title])
assert.deepEqual(f.classify(subject,'强酸与强碱的中和滴定误差分析').chapters,[chapters[10].title])
assert.deepEqual(f.classify(subject,'卤代烃').chapters,[chapters[17].title])
assert(!f.classify(subject,'有机化学'))
assert.deepEqual(await rpc('get_learning_profile',{keyword:'框架·离子推断'},publicOnly),await lookup('离子推断'))
assert.deepEqual(await queue(),before)
assert.equal((await inspect()).items.length,0)

// The same mixed attempt has independent clocks, including the cross-chapter whole.
// No inference of success, first review, or practice on its other prerequisites.
const whole=ids.get('cA1').name,part=ids.get('c1-6').name,base='知识·溶液电中性'
const topic=ids.get('cA1').under
const booked=await rpc('record_study_scope',{topic,targets:[whole],phase:'学过',sourceType:'本人进度',firstReview:true})
assert(booked.classification[0].sameName)
assert.equal(booked.firstReview[0].due,'2026-12-02')
day=1
const first=await queue()
assert.deepEqual(first.proposals.map(i=>[i.name,i.kind]),[[whole,'首次复习']])
const attempt={attemptKey:'ion-mixed',sourceType:'提示后完成',context:'合成练习甲',skills:[
 {name:whole,status:'提示',topic,evidence:'提示后才排除试剂带入的离子'},
 {name:part,status:'独立',topic:chapters[0].title,unaided:true,evidence:'先独立判断共存条件'},
 {name:base,status:'薄弱',topic:chapters[0].title,evidence:'没有核对溶液中电荷是否平衡'}
]}
const pending=await rpc('record_learning_evidence',attempt)
if(pending.needsReview){
 assert(pending.nameCandidates.some(c=>c.name===part&&c.candidates.includes(whole)))
 assert.deepEqual(await queue(),first)
 attempt.nameChoices=pending.nameCandidates.map(({name})=>({name,use:name}))
 assert((await rpc('record_learning_evidence',attempt)).saved)
}else assert(pending.saved)
assert((await rpc('record_learning_evidence',attempt)).duplicate)
const saved=(await inspect()).items
assert.equal(saved.length,3)
assert(saved.every(p=>p.observations===1))
const due=name=>saved.find(p=>p.name===name.replace(/^知识·/,'')).due
assert.equal(due(whole),'2026-12-05')
assert.equal(due(part),'2026-12-09')
assert.equal(due(base),'2026-12-03')
const mine=await rpc(api,{keyword:'跨章重点',includePersonal:true})
assert.deepEqual(mine.personal.map(p=>p.name),[whole])
assert.equal((await rpc(api,{keyword:'跨章重点',includePersonal:true,testOnly:true})).personalTotal,0)
day=2
const next=await queue()
assert.deepEqual(next.proposals.map(p=>p.name),[base])
assert.doesNotMatch(JSON.stringify(next),/bridges|classification|modules|frame|学生必做实验|跨章重点/)
await lookup('跨章重点',{full:true})
assert.deepEqual(await queue(),next)
sqlite.close()
console.log('PASS 化学五册 20 章，146 个章内重点、'+bases.size+' 个不同基础、20 个跨章重点、18 项实验，查询无写入，三层表现独立排期。')
