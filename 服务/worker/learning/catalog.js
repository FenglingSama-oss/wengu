import { curricula, presets } from './curricula.mjs'
import { createFramework } from './framework.mjs'
// Topic names are retrieval hints only. Nothing in this catalogue creates an observation.
export const catalog=(()=>{
 // Exact synonyms only. Similar reasoning errors and different subjects retain distinct identities.
 const aliases=new Map()
 for(const [standard,...names] of [
 ['知识·奇函数定义','知识·奇函数的定义','知识·奇函数定义式','知识·奇函数的定义式'],
 ['知识·二力平衡的条件','知识·二力平衡条件'],
 ['知识·溶液电中性','知识·溶液的电中性','知识·溶液电中性原理'],
 ['知识·对数函数单调性','知识·对数函数的单调性'],
 ['整体变号','去括号整体变号','去括号时整体变号','负号去括号整体变号','括号前负号的分配','括号外负号分配','负号分配到各项','外层负号整体变号'],
 ['移项变号','移项时变号','移项符号处理'],
 ['求内层表达式范围','求内层表达式的范围','求内层表达式的取值范围','求内层表达式取值范围'],
 ['核查全部输入范围','检查所有输入的定义域','核查每个输入是否在定义域内','逐一核查各项输入范围'],
 ['保持同一自变量逐点比较','同一自变量逐点比较','同一自变量下逐点比较','保持同一自变量进行逐点比较','保持同一变量逐点比较'],
 ['核查边界能否取到','检查端点能否取到','核查端点能否取到','判断端点能否取到','核查端点可取性'],
 ['区分累计时间与分段时间','区分累计时间和分段时间','区分分段时间与累计时间','区分累计用时与分段用时'],
 ['选定研究对象并清点外力','确定研究对象并清点外力','选定研究对象并列出外力']
 ])for(const name of names)aliases.set(name,standard)
 function normalize(name){
 const n=name.trim().replace(/^知识(?:点)?\s*[·：:]\s*/,'知识·').replace(/^能力\s*[·：:]\s*/,'').replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'$1')
 return aliases.get(n)||n
 }
 function historical(q){
 if(!q.tags?.includes('历史回顾'))return
 const entry=curricula[q.subject]?.graph?.sets.find(([label])=>q.tags.includes(label))
 if(!entry)return
 const [topic,knowledge,...skills]=entry
 return {topic,basis:q.tags.includes('有失误记录')?'历史失误':'待验证线索',names:['知识·'+knowledge,...skills]}
 }
 function teach(q){
 const cue=historical(q)
 if(cue)return cue
 if(q.skill&&q.kind&&q.kind!=='错题'&&!q.events?.some(e=>e.skills?.length)){
 const title=normalize(q.skill)
 return {topic:q.skill,basis:'待验证线索',names:[q.kind==='知识点'&&!title.startsWith('知识·')?'知识·'+title:title]}
 }
 }
 // Observable checks are examples for choosing a context, not a mandatory extra assignment.
 const check=(subject,name)=>curricula[subject]?.graph?.guidance?.[subject+'·'+name]
 // Work on an independent index for each requested set of overrides. Never mutate the shared catalogue.
 function build(data) {
 // A legacy grouping can share a title with a textbook chapter. Track that
 // chapter by stable ID so a removed title cannot return through the old graph.
 const sectionsBySubject=Object.fromEntries(Object.keys(data).map(s=>{
   const graph=data[s].graph
   if(!graph)return [s,[]]
   const baseline=new Map((presets[s]?.chapters||[]).map(c=>[c.title,c.id]))
   const live=new Map(data[s].chapters.map(c=>[c.id,c.title]))
   return [s,graph.sections.flatMap(([title,...items])=>{
     const current=baseline.has(title)?live.get(baseline.get(title)):title
     return current?[[current,...items]]:[]
   })]
 }))
 const index=new Map(),key=(s,n)=>s+'\0'+n
 const knowledge=n=>normalize('知识·'+n)
 function node(subject,name,chapter,lookup=false){
 const id=key(subject,name)
 if(lookup)return index.get(id)
 if(!index.has(id))index.set(id,{subject,name,chapter,related:[]})
 return index.get(id)
 }
 function link(a,b,type,back='关联'){
 if(a===b)return
 if(!a.related.some(edge=>edge.name===b.name))a.related.push({name:b.name,type})
 if(!b.related.some(edge=>edge.name===a.name))b.related.push({name:a.name,type:back})
 }
 for(const [s,sections] of Object.entries(sectionsBySubject)){
 const graph=data[s].graph
 if(!graph)continue
 for(const [chapter,topic,...parts] of sections){
 const parent=node(s,knowledge(topic),chapter)
 for(const part of parts)link(parent,node(s,knowledge(part),chapter),'包含')
 }
 for(const [topic,...bases] of graph.foundations){
 const own=node(s,knowledge(topic),'基础概念')
 for(const base of bases)link(own,node(s,knowledge(base),own.chapter),'前置','应用')
 }
 for(const [left,right] of graph.associations){
 const a=node(s,knowledge(left),'基础概念')
 link(a,node(s,knowledge(right),a.chapter),'关联')
 }
 // Reuse the generic skills in the catalogue without exposing exercise labels.
 for(const [,topic,...skills] of graph.sets){
 const base=node(s,knowledge(topic),'基础概念')
 for(const skill of skills)link(base,node(s,normalize(skill),'解题能力'),'关联')
 }
 }
 const framework=createFramework(data,sectionsBySubject,normalize)
 framework.connect(node,link,[...index.values()])
 const nodes=Object.freeze([...index.values()])
 for(const n of nodes){for(const e of n.related)Object.freeze(e);Object.freeze(n.related);Object.freeze(n)}
 const network=(subject='')=>subject?nodes.filter(n=>n.subject===subject.replace(/^高中/,'')):nodes
 const related=(subject,name)=>index.get(key(subject.replace(/^高中/,''),normalize(name)))?.related||[]
 return {normalize,historical,teach,check,network,related,framework}
 }
 // Pre-package snapshots in the four-subject edition used the bundled concept graph.
 const upgrade=(s,d)=>d&&!Object.hasOwn(d,'graph')&&Object.hasOwn(curricula,s)?{...d,graph:curricula[s].graph}:d
 const original=build(curricula)
 function resolve(overrides={},subject=''){
   if(!Object.keys(overrides).length)return original
   const sources={...curricula,...Object.fromEntries(Object.entries(overrides).map(([s,d])=>[s,upgrade(s,d)]))}
   return build(Object.fromEntries(Object.entries(sources).filter(([s,value])=>value&&(!subject||subject===s))))
 }
 return {...original,resolve,upgrade,presets,original:s=>Object.hasOwn(curricula,s)?curricula[s]:null,subjects:Object.keys(curricula)}
})()
