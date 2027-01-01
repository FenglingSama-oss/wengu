// Isolated six-volume framework and study records. Never read a real account.
import assert from 'node:assert/strict'
import {catalog} from '../worker/learning/catalog.js'
import {curricula} from '../worker/learning/curricula.mjs'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
globalThis.fetch=()=>{throw Error('offline')}
const subject='物理',api='study_framework',f=catalog.framework
const {chapters,bridges}=curricula[subject]
const {env,sqlite}=sandbox()
const request=localCall(worker,env)
const noDb=localCall(worker,{get DB(){throw Error('unexpected personal read')}})
async function rpc(name,args={},call=request){
 const {result}=await (await call('mcp',{id:1,method:'tools/call',params:{name,arguments:{subject,...args}}})).json()
 assert.equal(result.isError,false,result.content[0].text)
 return JSON.parse(result.content[0].text)
}
let day=0
Date.now=()=>Date.parse('2026-12-01T12:00:00+08:00')+day*86400000
const lookup=(keyword,extra={})=>rpc(api,{keyword,...extra},noDb)
const directory=await rpc(api,{},noDb)
assert.equal(directory.chapters.length,27)
const books=[...new Set(chapters.map(c=>c.book))]
assert.equal(books.length,6)
async function pages(keyword){
 let offset=0,names=[]
 do{
  const r=await lookup(keyword,{offset,limit:7})
  assert(!r.personal&&!r.bridges)
  names.push(...r.items.map(i=>i.name))
  offset=r.nextOffset
  if(offset)assert.equal(offset,names.length)
  else assert.equal(names.length,r.total)
 }while(offset)
 return names
}
for(const [index,b] of books.entries()){
 const part=chapters.filter(c=>c.book===b)
 const names=part.flatMap(c=>c.items.map(i=>i.name))
 assert.equal(names.length,[28,26,31,25,26,24][index])
 assert.deepEqual(await pages(b),names)
 assert.deepEqual(await pages(['必修一','必修二','必修3','选必一','选必2','选择性必修三'][index]),names)
}
const before=(await rpc('review_queue')).learning
const profile=await (await request('learning/data')).json()
assert.equal(profile.items.length,0)
const nodes=new Map(profile.network.filter(n=>n.subject===subject).map(n=>[n.name,n]))
assert.equal([...nodes.values()].filter(n=>n.frame).length,160)
const ids=new Map(),foundations=new Set()
for(const c of chapters){
 assert(c.lead&&c.map&&c.items.length)
 for(const keyword of [c.title,c.book+c.unit]){
  const part=await lookup(keyword,{full:true,limit:12})
  assert.deepEqual(part.items.map(i=>i.name),c.items.map(i=>i.name),keyword)
  assert.equal(part.overview[0].book,c.book)
 }
 for(const i of c.items){
  ids.set(i.id,i)
  assert(c.topics.includes(i.under),i.name)
  const node=nodes.get(i.name)
  assert.equal(node.frame.chapter,c.title)
  assert(f.classify(subject,i.name).sameName,i.name)
  assert.equal(f.search(subject,{keyword:i.name}).items[0].name,i.name)
  for(const b of i.base){
   foundations.add(b)
   assert(node.related.some(r=>r.name===catalog.normalize('知识·'+b)||r.name===catalog.normalize(b)),i.name+' / '+b)
  }
 }
}
assert.equal(ids.size,160)
assert.equal(bridges.length,26)
for(const b of bridges){
 const r=await lookup(b.name,{full:true,limit:12})
 assert.equal(r.bridges[0].name,b.name)
 assert(new Set(r.items.map(x=>x.chapter)).size>1,b.name)
 assert.deepEqual(r.items.map(i=>i.name).sort(),b.items.map(id=>ids.get(id).name).sort())
}
// The order here follows the two experiment lists in the curriculum standard.
const labs='p1-5 p3-3 p3-6 p4-2 p8-8 p5-5 p6-3 p10-5 p11-3 p11-4 p11-8 p12-4 p14-7 p15-5 p17-2 p17-5 p19-1 p20-3 p22-3 p23-2 p24-2'.split(' ').map(id=>ids.get(id).name)
assert.deepEqual((await pages('学生必做实验')).sort(),labs.sort())
assert.equal((await lookup('电磁感应初步')).items[0].chapter,'电磁感应与电磁波初步')
assert.equal((await lookup('选必二第二章')).items[0].chapter,'电磁感应')
assert.equal((await lookup('必修二第6章')).items[0].chapter,'圆周运动')
assert.equal((await lookup('必修3第13章')).items[0].chapter,'电磁感应与电磁波初步')
assert.deepEqual((await pages('霍尔元件')),[ids.get('p22-1').name])
assert.deepEqual((await pages('测电源内阻')),[ids.get('p12-4').name])
assert.equal((await lookup('传送带')).total,3)
assert.deepEqual(f.classify(subject,'静摩擦力的临界条件').chapters,['相互作用——力'])
assert.deepEqual(f.classify(subject,'向心加速度').chapters,['圆周运动'])
assert.deepEqual(f.classify(subject,'电势差').chapters,['静电场中的能量'])
assert(!f.classify(subject,'力学'))
assert.deepEqual(await rpc('get_learning_profile',{keyword:'框架·竖直圆周'},noDb),await lookup('竖直圆周'))
assert.deepEqual((await rpc('review_queue')).learning,before)
const topic='圆周运动',whole=ids.get('p6-5').name,simple='知识·向心加速度'
const save=await rpc('record_study_scope',{topic,targets:[whole],phase:'学过',sourceType:'本人进度',firstReview:true})
assert(save.classification[0].sameName)
assert.equal(save.firstReview[0].due,'2026-12-02')
const basic=await rpc('record_learning_evidence',{attemptKey:'acc',sourceType:'独立作答',
 skills:[{name:simple,status:'独立',topic,evidence:'独立求出加速度'}],context:'合成练习一'})
assert(basic.saved)
day=1
const due=(await rpc('review_queue')).learning
assert.equal(due.proposals.length,1)
assert.equal(due.proposals[0].name,whole)
assert.equal(due.proposals[0].kind,'首次复习')
assert.doesNotMatch(JSON.stringify(due),/bridges|classification|modules|frame|判断势能变化/)
const personal=async keyword=>(await rpc(api,{keyword,full:true,includePersonal:true})).personal
assert.equal((await personal('必修二')).length,2)
assert.equal((await personal('选必二')).length,0)
assert.deepEqual((await rpc('review_queue')).learning,due)
assert((await rpc('record_learning_evidence',{attemptKey:'highest',sourceType:'提示后完成',
 skills:[{name:whole,status:'提示',topic,evidence:'提示后才检查约束是否成立'}],context:'合成练习二'})).saved)
const after=await personal(topic)
assert.equal(after.find(r=>r.name===whole).due,'2026-12-05')
assert.equal(after.find(r=>r.name===simple).due,'2026-12-08')
assert.equal((await (await request('learning/data')).json()).items.length,2)
sqlite.close()
console.log('PASS 物理六册 27 章、160 个重点、'+foundations.size+' 个基础、26 条跨章联系、21 项实验，公共检索和独立排期。')
