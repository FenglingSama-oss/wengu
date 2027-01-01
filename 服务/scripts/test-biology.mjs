// Only synthetic work in memory. Browsing the framework never needs a learning store.
import assert from 'node:assert/strict'
import {catalog} from '../worker/learning/catalog.js'
import {curricula} from '../worker/learning/curricula.mjs'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
globalThis.fetch=()=>{throw Error('offline')}
const subject='生物',api='study_framework',f=catalog.framework
const {chapters,bridges,supplement,roundTitles}=curricula[subject]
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
assert.equal(directory.chapters.length,25)
assert.equal(directory.chapters.reduce((n,c)=>n+c.count,0),215)
assert.equal(directory.cross.reduce((n,c)=>n+c.count,0),19)
const guide=await lookup('一轮目录')
assert.deepEqual(guide.guide.map(g=>g.title),roundTitles)
assert.equal(roundTitles.length,28)
const all=chapters.flatMap(c=>c.items),items=[...all,...bridges,...supplement.items]
const names=new Map(items.map(i=>[i.id,i.name]))
const graph=new Map((await inspect()).network.filter(n=>n.subject===subject&&n.frame).map(n=>[n.name,n]))
assert.equal(graph.size,254)
assert.equal(names.size,254)
async function pages(keyword,full=false){
 const items=[]
 let offset=0
 do{
  const page=await lookup(keyword,{full,offset,limit:12})
  assert(!page.personal)
  if(!full)assert(!page.bridges&&!page.overview&&page.items.every(i=>!i.body&&!i.base))
  items.push(...page.items)
  offset=page.nextOffset
  assert.equal(offset||page.total,items.length)
 }while(offset)
 return items
}
const keys=async q=>(await pages(q)).map(i=>i.name)
for(const c of chapters){
 assert(c.lead&&c.map&&c.items.length)
 assert.deepEqual(await keys(c.book+c.unit),c.items.map(i=>i.name))
 assert.deepEqual(await pages(c.title,true),c.items.map(({name,body,base,under})=>({chapter:c.title,name,body,base,under})))
 assert(c.items.every(i=>c.topics.includes(i.under)))
}
for(const [i,q] of ['必修一','必修2','选必一','选必2','选择性必修三'].entries()){
 const book=[...new Set(chapters.map(c=>c.book))][i]
 const wanted=chapters.filter(c=>c.book===book).flatMap(c=>c.items.map(it=>it.name))
 for(const term of [q,book,book.split(' · ')[1]])assert.deepEqual(await keys(term),wanted)
}
for(const i of items){
 const n=graph.get(i.name)
 assert(n&&n.frame.body===i.body,i.id)
 assert(f.classify(subject,i.name).sameName,i.name)
 assert.equal((await lookup(i.name)).total,1,i.name)
 assert(i.name.length<=80&&i.body&&i.under&&(i.items||i.base).length>=2)
 for(const id of i.items||[])assert(n.related.some(e=>e.type==='前置'&&e.name===names.get(id)),i.name+' '+id)
}
for(const [i,g] of guide.guide.entries()){
 const expected=items.filter(it=>it.round?.includes(i+1)).map(it=>it.name)
 assert(expected.length>0)
 assert.deepEqual((await keys(g.label)).sort(),expected.sort(),g.title)
}
assert.deepEqual(await keys('一轮书第八章'),await keys('一轮第8章'))
assert.deepEqual(await keys('光合作用'),await keys('一轮第7章'))
assert((await keys('光合作用')).includes(names.get('b5-16')))
assert.equal((await keys('一轮第12章')).length,9)
assert.deepEqual(await keys('实验专题'),await keys('一轮第28章'))
assert.equal((await keys('实验专题')).length,45)
assert.deepEqual(await keys('拔高拓展'),supplement.items.map(it=>it.name))
assert((await keys('SSR')).includes(names.get('be9')))
assert(!(await keys('光合作用')).some(s=>s.includes('【拓展】')))
assert(!(await keys('基因工程')).some(s=>s.includes('【拓展】')))
assert.deepEqual(await keys('跨章重点'),bridges.map(it=>it.name))
assert.deepEqual(await rpc('get_learning_profile',{keyword:'框架·一轮第8章'},publicOnly),await lookup('一轮第8章'))
assert.equal((await inspect()).items.length,0)
assert.deepEqual(await queue(),before)
assert(!f.classify(subject,'遗传与进化'))
assert(!f.classify(subject,'一轮第8章'))
assert.deepEqual(f.classify(subject,'孟德尔的分离定律').chapters,['遗传因子的发现'])
// Distinct clocks for an integrated skill, a constituent skill and one concept.
const whole=names.get('bx12'),part=names.get('b5-16'),base='知识·净光合速率'
const booked=await rpc('record_study_scope',{topic:'实验专题',targets:[whole],phase:'学过',sourceType:'本人进度',firstReview:true})
assert.equal(booked.firstReview[0].due,'2026-12-02')
day=1
assert.deepEqual((await queue()).proposals.map(p=>p.name),[whole])
const attempt={attemptKey:'bio-mixed',sourceType:'提示后完成',context:'合成练习甲',skills:[
 {name:whole,status:'提示',evidence:'经提示才区分两个过程'},
 {name:part,status:'独立',unaided:true,evidence:'独立核对量的关系'},
 {name:base,status:'薄弱',evidence:'混淆净值含义'}
]}
const r=await rpc('record_learning_evidence',attempt)
if(r.needsReview){
 attempt.nameChoices=r.nameCandidates.map(({name})=>({name,use:name}))
 assert((await rpc('record_learning_evidence',attempt)).saved)
}else assert(r.saved)
assert((await rpc('record_learning_evidence',attempt)).duplicate)
const saved=(await inspect()).items
assert.equal(saved.length,3)
assert(saved.every(p=>p.observations===1))
assert.deepEqual([whole,part,base].map(name=>saved.find(p=>p.name===name.replace(/^知识·/,'')).due),['2026-12-05','2026-12-09','2026-12-03'])
day=2
const after=await queue()
assert.deepEqual(after.proposals.map(p=>p.name),[base])
assert.doesNotMatch(JSON.stringify(after),/bridges|classification|modules|frame|拔高拓展|跨章重点|一轮第/)
await pages('实验专题',true)
assert.deepEqual(await queue(),after)
sqlite.close()
console.log('PASS 生物五册25章、一轮28章、跨章19项和拓展20项，框架只读，复习独立。')

