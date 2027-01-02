// Study history and review schedule. Historical source IDs are immutable.
export function createLearning(catalog){
 const day=86400000
 const date=t=>new Date(+t+8*3600000).toISOString().slice(0,10)
 const plus=(t,n)=>date(Date.parse(t)+n*day)
 const compact=s=>String(s||'').trim().replace(/\s+/g,' ')
 const normalized=s=>compact(s).replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/−/g,'-').replace(/\$|\s+/g,'').replace(/[。?]+$/,'')
 const form=s=>normalized(s).replace(/\d+(?:\.\d+)?/g,(n,i,t)=>Number(n)===0||/\^\{?$/.test(t.slice(0,i))?n:'{n}')
 // Short non-secret comparators for repeated contexts. Never used as a learner identifier.
 function contextId(text){return fingerprint(form(text))}
 function recallKey(text){
   const raw=compact(text).replace(/^(?:请问|请|麻烦|帮我|能否|试着|试)+[，,：:\s]*/,'')
   // Normalize only explicit, equivalent calculation instructions.
   return contextId(raw.replace(/^把(.+?)(?:这个代数式|这个式子|这个算式)?(化简|展开|因式分解)[。？?]?$/,'$2$1'))
 }
 function fingerprint(t){
 if(!t)return ''
 let a=2166136261,b=5381
 for(const c of t){a=Math.imul(a^c.codePointAt(0),16777619);b=Math.imul(b,33)^c.codePointAt(0)}
 return [t.length,a>>>0,b>>>0].join('-')
 }
 const schema={
 points:['point_id','subject','dimension','name'],
 references:['source_id','subject','seq_no','topic','basis','review_on','points_json','active'],
 events:['event_id','subject','observed_at','origin','source_id','source_type','context_label','context_id','result','attempt_key','marks_json','active']
 }
 const keys=Object.keys(schema)
 const empty=()=>({points:[],references:[],events:[]})
 function point(subject,s){
 const full=catalog.normalize(s),dimension=full.startsWith('知识·')?'知识点':'能力',name=full.replace(/^知识·/,'')
 if(!name||name.length>80||!subject||subject.length>36)throw Error('请核对知识点或能力名称')
 return {point_id:JSON.stringify([subject,dimension,normalized(name)]),subject,dimension,name}
 }
 const itemName=p=>p.dimension==='知识点'?'知识·'+p.name:p.name
 const trainingLevels=['低','常规','高']
 const phases=['在学','学过','预习','未学']
 const learnedPhase=phase=>phase==='在学'||phase==='学过'
 const clean=(s,max)=>typeof s==='string'&&!!compact(s)&&s.length<=max&&!/data:|https?:\/\/|base64,/i.test(s)
 // Relations are suggestions about the task. They never create or grade another point.
 function linksFor(subject,name,edges){
 const grouped=new Map()
 for(const edge of edges||[]){
 if(!['前置','包含','应用','关联'].includes(edge?.type)||!clean(edge.name,80))continue
 const related=catalog.normalize(edge.name)
 if(related&&related!==name&&!grouped.has(related))grouped.set(related,{name:related,type:edge.type})
 if(grouped.size===6)break
 }
 return [...grouped.values()]
 }
 function markInfo(subject,s){
 const info={}
 if(trainingLevels.includes(s.training))info.training=s.training
 if(typeof s.important==='boolean')info.important=s.important
 if(clean(s.reason,120))info.reason=compact(s.reason)
 if(s.natural===true)info.natural=true
 if(s.unaided===true)info.unaided=true
 if(clean(s.pitfall,80))info.pitfall=compact(s.pitfall)
 if(clean(s.topic,100))info.topic=compact(s.topic)
 if(Array.isArray(s.related)&&s.related.length)info.related=linksFor(subject,catalog.normalize(s.name),s.related)
 return info
 }
 function register(points,subject,name){
 const row=point(subject,name)
 if(!points.has(row.point_id))points.set(row.point_id,row)
 return row.point_id
 }
 function marks(points,subject,skills){
 const result=[],seen=new Set()
 for(const s of skills||[]){
 if(!s?.name||!s?.evidence)continue
 const point_id=register(points,subject,s.name)
 if(seen.has(point_id))continue
 seen.add(point_id)
 result.push({point_id,status:s.status,evidence:compact(s.evidence).slice(0,400),...(s.first===true?{first:true}:{}),...(s.limited?{limited:true}:{}),...(s.transfer?{transfer:s.transfer}:{}),...markInfo(subject,s)})
 }
 return result
 }
 // Offline history fixtures only. No application route performs imports.
 function project(records,excluded=[]){
 const points=new Map(),refs=[],events=[],seen=new Set()
 for(const {row:q,attempts} of records){
 if(!q.subject||q.testOnly||q.sourceType==='系统验证')continue
 const hint=catalog.teach(q),topic=hint?.topic||q.skill||'关联作答'
 const subject=q.subject.replace(/^高中/,'')
 const links=new Set((hint?.names||[]).map(n=>register(points,subject,n)))
 for(const e of attempts){
 if(e.voided||!e.id||seen.has(e.id)||!e.skills?.length||e.testOnly||e.sourceType==='系统验证'||e.result==='not_attempted'||!Number.isFinite(Date.parse(e.createdAt)))continue
 const m=marks(points,subject,e.skills)
 // Only infer the first loss from an explicit first-error statement with a single matching mark.
 const line=compact(e.mistakeAnalysis).split(/[。！？\n]/)[0]
 if(!m.some(v=>v.first)&&/^(?:最早|第一处|首先)/.test(line)){
 const matches=m.filter(v=>{
 if(v.status!=='薄弱')return false
 const name=points.get(v.point_id)?.name
 return name&&(line.includes(name)||(name==='整体变号'&&/去括号.*(?:漏改|变号|符号)/.test(line)))
 })
 if(matches.length===1)matches[0].first=true
 }
 if(!m.length)continue
 for(const x of m)links.add(x.point_id)
 seen.add(e.id)
 const variant=e.questionText&&normalized(e.questionText)!==normalized(q.questionText)
 events.push({event_id:'pony/'+e.id,subject,observed_at:e.createdAt,origin:'小马',source_id:q.id,source_type:e.sourceType||'待确认',
 context_label:(variant?'变式 · ':'')+compact(topic).slice(0,100),context_id:recallKey(e.questionText||q.questionText),result:e.result||'unknown',
 attempt_key:e.attemptKey||'',marks_json:JSON.stringify(m),active:1})
 }
 // A useful item without an explicit step assessment is a lead, never a graded answer.
 if(!links.size&&q.skill&&q.skill.length<=80)links.add(register(points,subject,q.skill))
 if(links.size)refs.push({source_id:q.id,subject,seq_no:q.seqNo||null,topic:compact(topic).slice(0,100),basis:hint?.basis||(attempts.some(x=>x.skills?.length)?'作答材料':'待验证线索'),
 review_on:q.due||null,points_json:JSON.stringify([...links]),active:1})
 }
 return {points:[...points.values()],references:refs,events,excluded}
 }
 function forSubject(data,subject){
 const s=compact(subject).replace(/^高中/,'')
 if(!s||!data)return data
 return {...data,...Object.fromEntries(keys.map(k=>[k,data[k].filter(row=>row.subject===s)]))}
 }
 async function load(db,owner,subject=''){
 if(!owner||!db)throw Error('独立学习库尚未连接')
 const s=compact(subject).replace(/^高中/,'')
 const result=await db.batch(keys.map(k=>db.prepare('SELECT '+schema[k].join(',')+' FROM learning_'+k+' WHERE owner = ?'+(s?' AND subject = ?':'')).bind(owner,...(s?[s]:[]))))
 const rows=empty()
 for(const [i,k] of keys.entries()){
 if(!Array.isArray(result[i]?.results))throw Error('独立学习库读取失败')
 rows[k]=result[i].results
 }
 return rows
 }
 function merge(saved,patch){
 const next=empty(),blocked=new Set(patch.excluded||[])
 for(const k of keys){
 const field=schema[k][0],map=new Map(saved[k].map(x=>[x[field],x]))
 for(const row of patch[k]){
 if((k==='points'||k==='events'&&row.origin==='独立记录')&&map.has(row[field]))continue
 map.set(row[field],row)
 }
 next[k]=[...map.values()].map(x=>x.source_id&&blocked.has(x.source_id)?{...x,active:0}:x)
 }
 return next
 }
 function statements(db,owner,old,next,direct=false){
 const ops=[]
 for(const k of keys){
 const cols=schema[k],pk=cols[0],byId=new Map(old[k].map(r=>[r[pk],r]))
 const todo=next[k].filter(r=>{const prev=byId.get(r[pk]);return !prev||cols.some(f=>prev[f]!==r[f])})
 const size=Math.floor(90/(cols.length+1))
 for(let i=0;i<todo.length;i+=size){
 const batch=todo.slice(i,i+size)
 const bind=batch.flatMap(row=>[owner,...cols.map(c=>row[c])])
 const values=batch.map(()=>'(?'+',?'.repeat(cols.length)+')').join(',')
 const how=k==='points'||direct?'DO NOTHING':'DO UPDATE SET '+cols.slice(1).map(c=>c+'=excluded.'+c).join(',')
 const sql='INSERT INTO learning_'+k+' (owner,'+cols.join(',')+') VALUES '+values+' ON CONFLICT(owner,'+pk+') '+how
 ops.push(db.prepare(sql).bind(...bind))
 }
 }
 return ops
 }
 async function persist(db,owner,old,next,direct){
 const ops=statements(db,owner,old,next,direct)
 if(!ops.length)return false
 const result=await db.batch(ops)
 if(result.some(r=>r.success===false))throw Error('独立学习库写入失败')
 return true
 }
 // Append progress revisions to the existing references table. Their effective date
 // lives in the key so a study date can never be misread as a question's due date.
 function normalizeScope(a){
 const subject=compact(a.subject).replace(/^高中/,''),topic=compact(a.topic)
 const phase=a.phase??(a.alreadyLearned===true?'学过':null)
 const studiedOn=a.studiedOn??date(Date.now())
 if(!clean(subject,36)||!clean(topic,100)||!phases.includes(phase)||!['本人进度','已学材料'].includes(a.sourceType)||
   (a.alreadyLearned!==undefined&&a.alreadyLearned!==learnedPhase(phase)))throw Error('需有明确的进度来源、章节和学习阶段')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(studiedOn)||!Number.isFinite(Date.parse(studiedOn))||plus(studiedOn,0)!==studiedOn||studiedOn>date(Date.now()))throw Error('请核实学习日期')
 const targets=a.targets??(a.phase?['知识·'+topic.replace(/^知识·/,'')]:null)
 if(!Array.isArray(targets)||!targets.length||targets.length>12||targets.some(n=>!clean(n,84)))throw Error('请提供简短的具体知识点或能力名称')
 if(learnedPhase(phase)&&/(?:未学|没学|将学|准备学|计划学|还没讲|仅目录|尚未学|预习)/.test([topic,...targets].join(' ')))throw Error('不从预习、目录、计划或发题推断已经学过')
 if(a.firstReview!==undefined){
   if(typeof a.firstReview!=='boolean'||!learnedPhase(phase)||!a.phase||!a.targets||
      targets.some(n=>normalized(point(subject,n).name)===normalized(topic.replace(/^知识·/,''))))
     throw Error('首次复习需明确已接触的具体目标 targets，topic 填所属范围，不安排整章')
 }
 for(const name of targets)point(subject,name)
 return {subject,topic,targets,phase,studiedOn,sourceType:a.sourceType}
 }
 const isScope=r=>r.source_id.startsWith('scope/')
 function currentScopes(refs,today){
 const latest=new Map()
 for(const r of refs){
 if(!r.active||!isScope(r))continue
 const id=JSON.parse(r.points_json)[0]
 const [on='',serial='0']=r.source_id.slice(('scope/'+id+'/').length).split('/')
 const phase=r.basis==='已学范围'?'学过':r.basis.replace(/^进度·/,'')
 if(on>today||!phases.includes(phase))continue
 const old=latest.get(id),revision=Number(serial)||0
 if(!old||on>old.on||(on===old.on&&revision>old.revision))latest.set(id,{ref:r,on,revision,phase})
 }
 return latest
 }
 async function scope(db,owner,a){
 const {subject,topic,targets,phase,studiedOn}=normalizeScope(a)
 if(!owner||!db)throw Error('独立学习库尚未连接')
 const points=new Map(),refs=[]
 for(const name of targets)register(points,subject,name)
 const read=async()=>{
 const sql='SELECT '+schema.references.join(',')+" FROM learning_references WHERE owner=? AND subject=? AND source_id LIKE 'scope/%'"
 const [row]=await db.batch([db.prepare(sql).bind(owner,subject)])
 if(!Array.isArray(row?.results))throw Error('学习进度读取失败')
 return currentScopes(row.results,studiedOn)
 }
 const old=await read()
 if(a.firstReview===false&&[...points.keys()].some(id=>{
   const prev=old.get(id)
   return !prev||prev.phase!==phase||prev.ref.topic!==topic
 }))throw Error('请按原目标、范围和当前进度撤销首次复习，不改动其他进度')
 // An explicit first visit lives on the scope revision, never in the answer log.
 // Keep it through ordinary progress updates. A repeated request cannot postpone it.
 const requested=new Map()
 for(const id of points.keys()){
 const prev=old.get(id)
 const previous=prev?.ref.review_on||null
 const due=!learnedPhase(phase)||a.firstReview===false?null:
   previous||(a.firstReview?plus(studiedOn,1):null)
 requested.set(id,due)
 if(prev?.phase===phase&&(prev.ref.topic===topic||!a.phase)&&due===previous)continue
 const revision=prev?.on===studiedOn?prev.revision+1:1
 refs.push({source_id:'scope/'+id+'/'+studiedOn+'/'+revision,subject,seq_no:null,topic,basis:'进度·'+phase,review_on:due,points_json:JSON.stringify([id]),active:1})
 }
 if(refs.length){
 await persist(db,owner,empty(),{points:[...points.values()],references:refs,events:[]},true)
 const saved=await read()
 if([...points.keys()].some(id=>saved.get(id)?.phase!==phase||saved.get(id)?.ref.topic!==topic&&a.phase||
    saved.get(id)?.ref.review_on!==requested.get(id)))throw Error('进度记录同时有变动，请先核对进度')
 }
 const result={saved:refs.length>0,duplicate:!refs.length,added:refs.length,notebookChanged:false,graded:false,phase,note:'仅更新进度，不计作答或掌握。'}
 if(a.firstReview!==undefined){
   // A later correction or a real answer can supersede this request.
   const view=profile(await load(db,owner,subject))
   result.firstReview=view.items.filter(p=>points.has(p.point_id)).map(p=>({
     name:itemName(p),mode:p.mode,due:p.due,phase:p.phase
   }))
   result.note='首次复习按实际生效的日期列出，已有作答沿用原间隔。未增加作答或掌握记录。'
 }
 return result
 }
 function resultFor(event,saved,data){
 const names=new Set(JSON.parse(event.marks_json).map(m=>m.point_id))
 const updates=profile(data).items.filter(p=>names.has(p.point_id)).map(p=>({name:itemName(p),status:p.status,due:p.due,observations:p.observations}))
 return {saved,duplicate:!saved,eventId:event.event_id,source:event.origin,points:JSON.parse(event.marks_json).length,
 studiedOn:plus(event.observed_at,0),notebookChanged:false,updates}
 }
 // Compare direct observations with previously imported history
 // of the same subject, never a topic link, grade, or number-stripped context alone.
 function reviewEvent(a,eventId,on,context,evidence,id){
 const ref='ev/'+fingerprint(eventId)
 if(a.distinctFrom?.includes(ref))return
 const brief=(text,n)=>{const s=compact(text);return s.length>n?s.slice(0,n)+'…':s}
 return {saved:false,needsReview:true,candidate:{ref,studiedOn:on,context:brief(context,42),evidence:brief(evidence,48),...(id?{id}:{})},
   instruction:'未计次。仅确认另一次作答时，沿用本次标识并将 ref 放入 distinctFrom。'}
 }
 function overlap(l,r,size){
 const pieces=s=>new Set(Array.from({length:s.length-size+1},(_,i)=>s.slice(i,i+size)))
 const a=pieces(l),b=pieces(r)
 let hit=0
 for(const t of a)if(b.has(t))hit++
 return 2*hit/(a.size+b.size||1)
 }
 function checkObservation(data,a,subject,on,context,fromQuestion=false,steps){
 const m=steps||marks(new Map(),subject,a.skills?.length?a.skills:
   a.skill&&a.evidence?[{name:a.skill,evidence:a.evidence}]:[])
 if(!m.length)return
 const key=compact(a.attemptKey),label=normalized(context).slice(0,240)
 // Confirmation is about a new observation, never authority to reuse an
 // attempt key. Keep comparing across tools and against same-day replays.
 const explicit=!fromQuestion&&a.newAttempt===true&&
   ['独立作答','变式复练','订正','提示后完成'].includes(a.sourceType)
 const followup=!fromQuestion&&a.newAttempt!==false&&['变式复练','订正'].includes(a.sourceType)
 const incoming=new Map(m.map(x=>[x.point_id,{status:x.status,proof:normalized(x.evidence),name:JSON.parse(x.point_id)[2]}]))
 const adjacent=new Set([plus(on,-1),plus(on,1)])
 let best
 for(const prev of data.events){
   if(!prev.active||prev.subject!==subject||prev.source_type==='系统验证'||fromQuestion&&prev.origin!=='独立记录')continue
   const day=plus(prev.observed_at,0),today=day===on
   const keyed=key&&key!=='initial'&&prev.attempt_key===key
   if(!today&&!keyed&&!adjacent.has(day))continue
   const before=JSON.parse(prev.marks_json)
   if(keyed&&today){
     if(!fromQuestion&&prev.origin==='小马')return {saved:false,duplicate:true,id:prev.source_id,seqNo:data.references.find(r=>r.source_id===prev.source_id)?.seq_no,instruction:'已有该次作答，不重复记录。'}
     if(!fromQuestion&&(before.length!==m.length||!before.every(v=>incoming.get(v.point_id)?.proof===normalized(v.evidence)&&asStatus(v.status)===asStatus(incoming.get(v.point_id)?.status))))
       return {saved:false,needsReview:true,eventId:prev.event_id,notebookChanged:false,instruction:'同次作答的步骤、证据或评价不同，未新增。冲突本身不能证明误判。根据原作答确认本次录入有误时，用 get_learning_profile 核对 eventId 后自动用 correct_learning_evidence 更正，回读后告知。不确定不改。旧会话可按原学科和 keyword=核对作答·原eventId 查询。只有确实又做过才换标识。'}
     return resultFor(prev,false,data)
   }
   const oldLabel=normalized(prev.context_label).slice(0,240)
   const cross=fromQuestion||prev.origin==='小马'
   const sameContext=!!label&&oldLabel===label
   if(!cross&&!keyed&&key&&key!=='initial'){
     if(followup&&prev.source_type==='独立作答')continue
     if(explicit&&(!today||!sameContext))continue
   }
   for(const v of before){
     const x=incoming.get(v.point_id)
     if(!x||x.status&&v.status!==x.status)continue
     const proof=normalized(v.evidence),sameProof=proof===x.proof
     // Different exercises can expose exactly the same error. Only an overlap
     // in the task or a change of storage channel warrants clarification.
     if(!today&&!keyed&&!(sameProof&&sameContext))continue
     const task=label.replace(x.name,''),oldTask=oldLabel.replace(x.name,'')
     const shared=sameContext?1:overlap(task,oldTask,2)
     const sharedProof=sameProof?1:overlap(proof,x.proof,1)
     const close=sharedProof>=.30
     const paraphrase=shared>0&&!sameProof&&sharedProof>0&&overlap(task,oldTask,1)+sharedProof>=.50
     if(!(keyed&&(sameProof||sameContext)||sameContext&&close||
        today&&(cross&&sameProof||shared>=.55||shared>=.12&&close||paraphrase)))continue
     const score=(keyed?5:0)+(today?2:0)+(sameProof?1:0)+shared
     if(!best||score>best.score||score===best.score&&prev.observed_at>best.prev.observed_at)
       best={prev,day,evidence:v.evidence,score}
   }
 }
 if(best)return reviewEvent(a,best.prev.event_id,best.day,best.prev.context_label,best.evidence,best.prev.source_id)
 }
 async function record(db,owner,a){
 const today=date(Date.now()),when=a.studiedOn||today
 if(!/^\d{4}-\d{2}-\d{2}$/.test(when)||!Number.isFinite(Date.parse(when))||plus(when,0)!==when||when>today)throw Error('请核实学习日期')
 const subject=compact(a.subject).replace(/^高中/,''),key=compact(a.attemptKey)
 const source=a.sourceType||'学习反馈'
 if(!subject||subject.length>36||!key||key==='initial'||key.length>120||!a.skills?.length||!compact(a.context)||a.context.length>180)throw Error('需有学科、简短情境、稳定的记录标识与实际证据')
 if(source==='历史补录'&&!a.studiedOn)throw Error('历史补录需要真实学习日')
 if(!owner||source==='系统验证'&&!a.testOnly)throw Error('系统验证只能在隔离区运行')
 const old=await load(db,owner,subject),points=new Map()
 const notes=prepare({...a,sourceType:source,result:'observed'},false)
 const m=marks(points,subject,a.skills)
 if(!m.length||m.length!==a.skills.length)throw Error('请合并同一作答里的同义名称')
 const event_id='direct/'+JSON.stringify([subject,when,key]),context_label=compact(a.context)
 const event={event_id,subject,observed_at:stamp(when,subject,old.events),
 origin:'独立记录',source_id:null,source_type:source,context_label,context_id:contextId(context_label),result:'observed',attempt_key:key,marks_json:JSON.stringify(m),active:1}
 const checked=checkObservation(old,a,subject,when,context_label,false,m)
 if(checked)return checked
 const observation={points:[...points.values()],references:[],events:[event]}
 const next=merge(old,observation)
 let after
 try{
 await persist(db,owner,old,next,true)
 after=await load(db,owner,subject)
 }catch{
 const failure=Error('独立档案暂时未能确认写入')
 failure.storageFailure=true
 throw failure
 }
 const current=after.events.find(e=>e.event_id===event_id)
 if(!current||current.marks_json!==event.marks_json)return {saved:false,needsReview:true,notebookChanged:false}
 return {...resultFor(current,current.observed_at===event.observed_at,after),notes}
 }
 const gaps={'薄弱':1,'看懂':2,'提示':3,'订正':3,'独立':7,'待验证':3}
 const reviewOn=(on,status)=>plus(on,gaps[asStatus(status)]||3)
 const days=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/day)
 // Retain legacy evidence without using the old labels as a scheduling signal.
 const asStatus=s=>s==='迁移'||s==='稳定'?'独立':s
 const strong=s=>asStatus(s)==='独立'
 function rate(source,mark,result){
   const status=asStatus(mark.status)
   if(!Object.hasOwn(gaps,status)||status==='待验证')return '待验证'
   if(!strong(status))return source==='订正'&&status==='提示'?'订正':status
   if(['学习反馈','待确认'].includes(source)||result==='not_attempted')return '待验证'
   // When the final result is unclear, accept only a positively identified,
   // evidenced independent step. Never promote pending or legacy ratings.
   if(result==='unknown'&&!(mark.status==='独立'&&mark.unaided===true&&compact(mark.evidence)))return '待验证'
   if(mark.transfer?.independent===false||mark.transfer?.reasonValid===false)return '待验证'
   if(mark.unaided===false&&!['提示后完成','订正'].includes(source))return '待验证'
   if(!mark.unaided){
     if(source==='提示后完成')return '提示'
     if(source==='订正')return '订正'
   }
   return '独立'
 }
 // A coached response may include explicitly independent work on other steps.
 // An unqualified whole-response claim remains conservative. Never infer
 // independent steps from the answer text or upgrade historical coached marks.
 function prepare(a,whole=true){
   const notes=[],source=a.sourceType||'待确认',steps=a.skills||[]
   const mixed=['提示后完成','订正'].includes(source)&&steps.some(s=>s.status==='提示')
   for(const s of steps){
     if(mixed&&a.result!=='unknown'&&s.status==='独立'&&s.unaided!==false)s.unaided=true
     const rated=rate(source,s,a.result)
     const accepted=rated==='订正'?'提示':rated
     if(accepted!==s.status)notes.push({name:s.name,requested:s.status,accepted:rated})
     if(s.transfer?.sameSession===true)s.limited=true
     s.status=accepted
     delete s.transfer
   }
   if(whole&&a.level>=3){
     const raw=a.level
     if(!['独立作答','变式复练','历史补录'].includes(source)||a.result!=='correct'||steps.some(s=>!strong(s.status)))delete a.level
     else a.level=3
     if(a.level!==raw)notes.push({name:'整题',requested:raw,accepted:a.level??null})
   }
   return notes
 }
 function stamp(when,subject,events){
 const now=Date.now(),base=when===date(now)?now:Date.parse(when+'T12:00:00+08:00')
 let time=base
 for(const e of events)if(e.subject===subject&&plus(e.observed_at,0)===when)time=Math.max(time,Date.parse(e.observed_at)+1)
 return new Date(Math.min(time,Date.parse(when+'T23:59:59.999+08:00'))).toISOString()
 }
 function advice(p){
 if(p.mode==='首次复习')return '按约定的重点自主出题，未有可判断的表现。'
 if(!p.last&&p.confirmedScope)return '已确认学过，尚无作答证据。适时抽查能否主动回忆和使用。'
 if(!p.last)return p.hadError?'关联材料里有过失误，需要单独核实这一点。':'只有历史线索，先用短问核实，不预设有错。'
 if(p.last.status==='待验证')return '现有证据不足，等实际作答再判断。'
 if(p.recurrent)return '之前能独立完成，本次又卡住。先定位条件变化带来的影响。'
 if(p.last.status==='薄弱')return p.dimension==='知识点'?'先辨清概念和适用条件，换一个边界条件再判断。':'保留关键动作，换情境独立做，先看最早失去依据的一步。'
 if(['看懂','提示','订正'].includes(p.last.status))return '隔日撤去提示，换一个条件，核实能否独立想到并完成。'
 if(p.last.status==='独立')return '已经独立完成过。隔一段时间换表示或情境，看能否主动调用。'
 return '减少常规重复，遇到有价值的新情境再抽查。'
 }
 // Reconstructed at read time. Dates are original Beijing study dates.
 // No wall-clock decay changes a recorded grade, and reads never train the model.
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
 const fade=(age,half)=>2**(-Math.max(0,age)/half)
 // Derive spacing from observed recall only. A topic's pitfall is a teaching cue.
 function rhythm(m,elapsed,target){
   const reliable=1+Math.min(.12,.04*m.holds)
   const factor=clamp(reliable/(1+.23*m.recent),.65,1.5)
   const earned=elapsed<target?elapsed:target+.65*Math.min(2*target,elapsed-target)
   return clamp(Math.round(earned*1.45*factor),3,120)
 }
 function newMemory(){
   return {recent:0,history:0,holds:0,longest:0,natural:0,habit:false}
 }
 // One step across all its real uses, including uses inside larger tasks.
 // The next opportunity, verified retention and long-term checking need not coincide.
 function advance(m,prev,on,status,mark,fresh,recurrent,dimension){
   const s={on,status,gap:gaps[status]||3}
   if(status==='待验证')return s
   const dt=days(m.on||on,on)
   m.recent*=fade(dt,30)
   m.history*=fade(dt,150)
   m.on=on
   // Do not reinterpret legacy personal ratings as a property of the topic.
   if(clean(mark.pitfall,80))m.pitfall=compact(mark.pitfall)
   if(!strong(status)){
     // A hint, an explanation and a mistake on the same date are one episode.
     const miss=status==='薄弱'?1:status==='看懂' ? .25 : .45
     if(m.missOn!==on){m.missOn=on;m.dayWeight=0}
     const add=Math.max(0,miss-m.dayWeight)
     m.dayWeight+=add
     m.recent=Math.min(4,m.recent+add)
     if(status==='薄弱'){
       if(m.failOn!==on)m.history=Math.min(6,m.history+1)
       if(m.failOn&&m.failOn!==on&&days(m.failOn,on)<=60)m.pattern=true
       if(m.best&&!recurrent){
         // Immediate corrections cannot manufacture a long-term relapse.
         if(m.bestOn<on)m.relapseOn=on
         s.change='复发'
       }
       m.failOn=on
     }
     if(m.history>=1.7)m.habit=true
     m.target=0;m.holds=0;m.longest=0;m.natural=0
     m.appliedHold=false
     delete m.held
     return s
   }
   const start=!prev||!strong(prev.status)
   const elapsed=start?0:days(prev.on,on),target=m.target||prev?.gap||7
   const natural=mark.natural===true&&!mark.limited
   if(natural){s.natural=true;if(m.naturalOn!==on)m.natural++;m.naturalOn=on}
   if(start){
     if(prev&&prev.on<on&&prev.status!=='待验证')s.change='独立纠正'
     // A first recovery after a lapse or several missed days warrants an
     // earlier check. Do not treat correcting a problem as retention.
     const penalty=recurrent?Math.min(.67,.425+.13*Math.max(0,m.recent-1)):
       Math.min(.5,.17*m.recent)
     s.gap=clamp(Math.round(7*clamp(1-penalty,.35,1)),2,11)
     if(recurrent||m.pattern&&m.recent>1.35)s.gap=Math.min(5,s.gap)
     m.target=s.gap
   }else{
     // Spaced unaided recall of a fact can be tested by the very same prompt.
     // For a procedure, rehearsal of a familiar form can reduce immediate
     // repetition but cannot prove a longer hold or earn early retirement.
     const eligible=!mark.limited&&!mark.transfer?.sameSession&&(dimension==='知识点'||fresh)
     const measured=eligible&&elapsed>=Math.max(3,Math.ceil(target*.7))
     const remaining=Math.max(1,prev.gap-elapsed)
     if(measured){
       m.held=elapsed;m.longest=Math.max(m.longest,elapsed)
       s.heldDays=elapsed
       s.gap=Math.max(remaining,rhythm(m,elapsed,target))
       m.target=s.gap
       m.holds++
       // Only an actual spaced application can justify the early rest path.
       if(natural&&fresh)m.appliedHold=true
       if(m.relapseOn&&m.holds>=3&&m.longest>=21&&days(m.relapseOn,on)>=90)delete m.relapseOn
       m.recent*=.5;m.history*=.86
       if(m.holds>=3&&m.history<.65)m.habit=false
     }else if(elapsed>0){
       // Smoothly credit a useful early check without counting a full interval.
       const partial=eligible?rhythm(m,elapsed,target):Math.min(7,Math.max(3,elapsed))
       s.gap=Math.max(remaining,partial)
     }else s.gap=remaining
   }
   // A second genuine application can defer a standalone exercise, but cannot
   // retire the point without independent spaced evidence.
   if(natural&&m.natural>1&&!recurrent&&elapsed>0&&mark.training!=='高'){
     s.gap=Math.max(s.gap,Math.min(14,Math.round(target*.85)))
   }
   m.pattern=false
   m.best=true;m.bestOn=on
   if(m.holds>=2&&m.longest>=9||m.longest>=21)s.maintain=true
   return s
 }
 function decide(p,today,m){
   p.ready=false
   const choose=(mode,reason)=>{p.mode=mode;p.reviewReason=reason}
   if(p.phase==='预习'||p.phase==='未学')return choose('仅记录','该范围尚未确认学过')
   if(!p.last)return p.hadError||p.confirmedScope?choose('观察','缺少本项作答依据'):choose('仅记录','仅有历史线索')
   if(p.status==='待验证')return choose('观察','实际表现尚待核实')
   const risk=m.habit||!!m.relapseOn
   const protect=risk||p.important
   const easy=m.appliedHold&&!m.missOn&&!p.hadError&&!protect&&p.training!=='高'
   const held=strong(p.status)&&m.holds>=(protect?4:easy?2:3)&&m.longest>=(risk?42:protect?35:easy?14:21)
   const low=p.training==='低'&&!p.recurrent&&!protect
   const rest=low||held&&(p.last.training!=='高'||m.holds>=5&&m.longest>=60)
   if(rest){
     // Every resting item may reappear. A low-value one-off is not evidence of mastery.
     const floor=!strong(p.status)?30:risk?42:p.important?60:m.pitfall?90:low||p.important===false?150:120
     const quiet=Math.max(floor,Math.round((m.target||7)*(risk?1:1.35)))
     if(days(p.last.on,today)>=quiet)Object.defineProperty(p,'sampleAfter',{value:plus(p.last.on,quiet)})
     if(risk||m.pitfall||p.important)Object.defineProperty(p,'samplePriority',{value:true})
     return choose('休眠',held?'多次间隔后仍能独立完成':p.valueReason||'单独训练价值较低')
   }
   // A small early window fits the normal two- to three-day subject cadence.
   const ahead=strong(p.status)?Math.min(2,Math.floor(p.last.gap/9)):0
   p.ready=p.due<=plus(today,ahead)
   if(p.recurrent||p.woke)return choose('重新激活',p.recurrent?'独立完成后再次出现困难':'近期再次暴露困难')
   if(p.last.maintain)return choose('长期维护','有间隔保持证据，适合低频检验')
   if(p.last.natural&&p.training!=='高'&&!p.ready)return choose('自然覆盖','已有独立应用，可等待后续情境')
   if(!p.ready)return choose('延后检验','等待合适间隔')
   choose('主动训练',p.valueReason||(['薄弱','提示','订正','看懂'].includes(p.status)?'适合撤去提示后检验':'可检验间隔后的保持'))
 }
 // Waiting stands for elapsed opportunity, never an inference about a skipped
 // question or an answer we did not observe. A genuine relapse keeps its lead.
 function rank(p,today,m){
   if(p.mode==='首次复习')return 5
   if(p.recurrent)return 0
   const last=p.last
   let score=p.status==='薄弱'?1:['提示','看懂','订正'].includes(p.status)?2:last&&strong(p.status)?3:p.hadError?4:5
   if(p.training==='高')score=Math.max(.5,score-1)
   if(!p.ready)return score
   const age=days(last.on,today),late=days(p.due,today)
   const waited=Math.max(0,late)/Math.max(4,Math.min(21,last.gap))
   const recent=m.recent*fade(age,30)
   if(m.pattern&&age<=150&&p.status==='薄弱'){
     Object.defineProperty(p,'repeatedDifficulty',{value:true})
     score-=.43*fade(age,90)
   }
   if(strong(p.status)&&(m.habit||m.relapseOn))score-=.23
   if(last.natural)score+=.3*fade(age,14)
   if(['待确认','学习反馈'].includes(last.sourceType))score+=.16
   if(p.important)score-=.3
   if(late<0)score+=.25
   const boost=(p.status==='薄弱' ? .4 : 1.45)*waited/(1+waited)
   return Math.max(.1,score-Math.min(.4,recent*.14)-boost)
 }
 function profile(data,now=Date.now(),since=''){
 const today=date(now),map=new Map(),refs=new Map(),real=new Set(),direct=new Set()
 const timeline=[],scopes=currentScopes(data.references,today),progressGroups=new Map()
 const memories=new Map()
 for(const p of data.points)map.set(p.point_id,{...p,refs:[],history:[],seen:new Set(),changeCount:0,observations:0,hadError:false,best:null,recurrent:false,confirmedScope:false,
 training:'常规',natural:0,links:new Map()})
 for(const r of data.references){
 if(!r.active)continue
 const ids=JSON.parse(r.points_json)
 const scopeInfo=isScope(r)?scopes.get(ids[0]):null
 if(isScope(r)&&scopeInfo?.ref!==r)continue
 refs.set(r.source_id,r)
 for(const id of ids){
 const p=map.get(id)
 if(!p||p.subject!==r.subject)continue
 if(scopeInfo){
 p.phase=scopeInfo.phase
 p.phaseOn=scopeInfo.on||null
 p.confirmedScope=learnedPhase(p.phase)
 const group=JSON.stringify([r.subject,r.topic,p.phase,p.phaseOn])
 if(!progressGroups.has(group))progressGroups.set(group,{subject:r.subject,topic:r.topic,phase:p.phase,on:p.phaseOn,targets:[]})
 progressGroups.get(group).targets.push(itemName(p))
 }
 p.refs.push({id:r.source_id,seqNo:r.seq_no,topic:r.topic,basis:r.basis,due:r.review_on})
 if(r.basis==='历史失误')p.hadError=true
 }
 }
 // Avoid counting the same historical attempt twice when replaying imported observations.
 const active=data.events.filter(e=>e.active&&(!e.source_id||refs.has(e.source_id))&&e.source_type!=='系统验证'&&Number.isFinite(Date.parse(e.observed_at)))
 const dedup=e=>JSON.stringify([e.subject,plus(e.observed_at,0),compact(e.attempt_key)])
 const linkedKeys=new Set(active.filter(e=>e.origin==='小马'&&e.attempt_key&&e.attempt_key!=='initial').map(dedup))
 const events=active.filter(e=>e.origin!=='独立记录'||!linkedKeys.has(dedup(e))).sort((a,b)=>Date.parse(a.observed_at)-Date.parse(b.observed_at)||a.event_id.localeCompare(b.event_id))
 for(const e of events){
 const on=plus(e.observed_at,0)
 if(on>today)continue
 const ref=refs.get(e.source_id),bundle={eventId:e.event_id,subject:e.subject,on,origin:e.origin,sourceType:e.source_type,seqNo:ref?.seq_no||null,marks:[]}
 for(const mark of JSON.parse(e.marks_json)){
 const p=map.get(mark.point_id)
 if(!p||p.subject!==e.subject)continue
  const prev=p.last,status=rate(e.source_type,mark,e.result)
  if(!memories.has(p))memories.set(p,newMemory())
  const memory=memories.get(p)
  // For standalone feedback the label is the original context. Keep legacy
  // database keys intact. Merely adding a polite prefix cannot make it new.
  const key=e.origin==='独立记录'?recallKey(e.context_label):e.context_id
  const fresh=!!key&&p.seen.size>0&&!p.seen.has(key)
  if(key&&status!=='待验证')p.seen.add(key)
  const current=advance(memory,prev,on,status,mark,fresh,p.recurrent,p.dimension)
  Object.assign(current,{evidence:mark.evidence,origin:e.origin,context:e.context_label,
    sourceType:e.source_type,id:e.source_id,seqNo:ref?.seq_no||null,eventId:e.event_id})
  const {gap,change,heldDays}=current
  if(mark.first&&status==='薄弱')current.first=true
  if(mark.training)current.training=mark.training
  if(mark.reason)current.reason=mark.reason
  if(mark.related)for(const edge of mark.related)p.links.set(edge.name,edge)
  if(status!=='待验证'){
    if(typeof mark.important==='boolean')p.important=mark.important
    if(status==='薄弱'&&p.training==='低'&&!mark.training){
      p.training='常规';delete p.valueReason;p.woke=true
    }
    if(mark.training){p.training=mark.training;p.valueReason=mark.reason}
    if(mark.reason)p.valueReason=mark.reason
  }
  if(current.natural)p.natural++
  if(change==='复发')p.recurrent=true
  if(strong(status)){
    p.woke=false;p.recurrent=false
    if(!p.best||(heldDays||0)>=(p.best.heldDays||0))p.best=current
  }
 // Keep one prior confirmed state across a long run of inconclusive contacts.
 // This is transient, and never changes which observation sets the due date.
 if(prev&&status!=='待验证'&&prev.status!=='待验证'&&status!==prev.status)
   Object.defineProperty(p,'priorChange',{value:prev,configurable:true})
 p.history.push(current)
 if(status!=='待验证'||!prev)p.last=current
 bundle.marks.push({name:itemName(p),status,change,gap,...(mark.topic?{topic:mark.topic}:{}),...(current.natural?{natural:true}:{}),...(heldDays?{heldDays}:{}),...(current.maintain?{maintain:true}:{})})
 if(change)p.changeCount++
 p.observations++
 if(e.origin==='独立记录')direct.add(e.event_id);else real.add(e.event_id)
 }
 if(bundle.marks.length&&on>=since)timeline.push(bundle)
 }
 // A later chapter-level correction can suspend a specific request even
 // when it was recorded under another target name.
 const latestPhase=new Map()
 for(const g of progressGroups.values()){
   const key=JSON.stringify([g.subject,g.topic])
   const prev=latestPhase.get(key)
   if(!prev||prev.on<g.on||prev.on===g.on&&!learnedPhase(g.phase))latestPhase.set(key,g)
 }
 const items=[]
 for(const p of map.values()){
 if(!p.observations&&!p.refs.length)continue
 if(since&&!p.history.some(h=>h.on>=since))continue
 if(since){
 p.history=p.history.filter(h=>h.on>=since)
 p.observations=p.history.length
 }
 p.refs.sort((a,b)=>Number(a.id.startsWith('scope/'))-Number(b.id.startsWith('scope/'))||(a.due||'9999').localeCompare(b.due||'9999')||(a.seqNo||0)-(b.seqNo||0)||a.id.localeCompare(b.id))
 p.status=p.last?.status||'待验证'
 p.due=p.last?plus(p.last.on,p.last.gap):null
 p.basis=p.last?(p.last.sourceType==='学习反馈'?'本人反馈':p.last.sourceType==='待确认'?'来源待核实':'实际表现'):p.confirmedScope?'已学范围':p.phase?'学习进度':p.hadError?'历史失误':'待验证线索'
 const memory=memories.get(p)||{}
 // Repeated misses affect risk, never the educational importance of a topic.
 decide(p,today,memory)
 const request=scopes.get(p.point_id)?.ref
 if(request?.review_on&&p.confirmedScope&&p.status==='待验证'){
   const scope=latestPhase.get(JSON.stringify([p.subject,request.topic]))
   if(scope&&learnedPhase(scope.phase)){
     p.mode='首次复习'
     p.due=request.review_on
     p.ready=p.due<=today
     p.reviewReason='本人指定的复习重点，尚无可判断的作答。'
   }else{
     p.due=null
     p.reviewReason='这个范围后来标为预习或未学，暂不安排首次复习。'
   }
 }
 if(memory.pitfall)Object.defineProperty(p,'pitfall',{value:memory.pitfall})
 if(memory.relapseOn)Object.defineProperty(p,'relapseOn',{value:memory.relapseOn})
 if(memory.habit)Object.defineProperty(p,'pastErrors',{value:true})
 if(memory.held)Object.defineProperty(p,'heldDays',{value:memory.held})
 for(const edge of catalog.related?.(p.subject,itemName(p))||[])if(!p.links.has(edge.name))p.links.set(edge.name,edge)
 p.related=[...p.links.values()]
 delete p.links
 delete p.woke
 p.next=p.mode==='首次复习'?advice(p):catalog.check(p.subject,p.name)||advice(p)
 p.timing=advice(p)
 p.history=p.history.slice(-6).reverse()
 p.priority=rank(p,today,memory)
 p.contexts=p.seen.size
 Object.defineProperty(p,'contextIds',{value:p.seen})
 delete p.seen
 items.push(p)
 }
 items.sort((a,b)=>Number(b.ready)-Number(a.ready)||(a.ready?a.priority-b.priority:0)||(a.due||'9999').localeCompare(b.due||'9999')||a.priority-b.priority||a.name.localeCompare(b.name,'zh')||a.point_id.localeCompare(b.point_id))
 const summary={points:items.length,knowledge:items.filter(p=>p.dimension==='知识点').length,abilities:items.filter(p=>p.dimension==='能力').length,
 withEvidence:items.filter(p=>p.observations).length,scopeSources:scopes.size,linkedSources:[...refs.values()].filter(r=>!isScope(r)).length,linkedEvents:real.size,standaloneEvents:direct.size}
 const progress=[...progressGroups.values()]
 for(const g of progress)g.targets.sort()
 progress.sort((a,b)=>(b.on||'').localeCompare(a.on||'')||a.topic.localeCompare(b.topic,'zh')||a.subject.localeCompare(b.subject,'zh')||a.phase.localeCompare(b.phase,'zh'))
 const view={today,items,summary,progress,network:catalog.network?.()||[]}
 Object.defineProperty(view,'timeline',{value:timeline})
 return view
 }
 function briefMark(m){
 if(!m)return null
 const {on,eventId,status,change,sourceType,origin,id,seqNo,natural,first}=m
 return {on,eventId,status,change,sourceType,origin,id,seqNo,natural,first,evidence:compact(m.evidence).slice(0,80)}
 }
 const briefRef=r=>({seqNo:r.seqNo,id:r.id,topic:r.topic})
 function judgements(p){
   return {
     ...(p.pitfall?{pitfall:p.pitfall}:{}),
     ...(p.relapseOn?{relapseOn:p.relapseOn}:{}),
     ...(p.pastErrors?{pastErrors:true}:{})
   }
 }
 function entry(p,full=false){
 return {name:itemName(p),...judgements(p),dimension:p.dimension,subject:p.subject,status:p.status,basis:p.basis,due:p.due,observations:p.observations,
 mode:p.mode,ready:p.ready,training:p.training,reviewReason:p.reviewReason,phase:p.phase,phaseOn:p.phaseOn,natural:p.natural,related:p.related.slice(0,full?12:3),
 contexts:p.contexts,best:p.best?{on:p.best.on,status:p.best.status,eventId:p.best.eventId}:null,recurrent:p.recurrent,confirmedScope:p.confirmedScope,
 last:full?p.last||null:briefMark(p.last),refs:p.refs.slice(0,full?8:1).map(briefRef),
 ...(full?{next:p.next,recent:p.history,timing:p.timing,valueReason:p.valueReason,important:p.important,heldDays:p.heldDays}:{recent:p.history.slice(0,2).map(({on,status,change,natural})=>({on,status,change,natural}))})}
 }
 function progressBrief(view,subject,full){
 return view.progress.filter(g=>!subject||subject===g.subject).slice(0,full?12:4).map(({subject,topic,phase,on,targets})=>({subject,topic,phase,on,...(full?{targets:targets.slice(0,12)}:{})}))
 }
 function filter(view,args){
 const word=catalog.normalize(compact(args.keyword)).replace(/^知识·/,'')
 const query=normalized(word).toLowerCase(),subject=compact(args.subject).replace(/^高中/,'')
 return view.items.filter(p=>(!subject||subject===p.subject)&&(!args.dimension||args.dimension===p.dimension)&&(!args.observedOnly||p.observations>0)&&
 (!query||normalized(p.name).toLowerCase().includes(query)||p.refs.some(x=>normalized(x.topic).toLowerCase().includes(query)||String(x.seqNo)===query.replace(/^#/,''))))
 }
 function interval(view,subject,fromDay,toDay,limit=2,full=false){
 const events=view.timeline.filter(e=>(!subject||subject===e.subject)&&e.on>=fromDay&&e.on<=toDay)
 const linked=events.filter(e=>e.origin==='小马').length
 const changes=[]
 let natural=0,relapses=0,regained=0,held=0
 for(const e of events){
 if(e.marks.some(m=>m.heldDays>0))held++
 if(e.marks.some(m=>m.natural))natural++
 if(e.marks.some(m=>m.change==='复发'))relapses++
 if(e.marks.some(m=>m.change==='独立纠正'))regained++
 for(const m of e.marks)if(m.change)changes.push({subject:e.subject,name:m.name,change:m.change,on:e.on})
 }
 return {fromDay,toDay,events:events.length,linked,standalone:events.length-linked,natural,relapses,regained,held,
 changes:changes.slice(full?-6:-3).reverse(),recent:events.slice(-limit).reverse().map(({eventId,marks,...r})=>({...r,marks:marks.slice(0,full?12:3)}))}
 }
 function report(data,args){
 const current=date(Date.now()),{fromDay,toDay=current}=args
 for(const d of [fromDay,toDay])if(d!==undefined&&(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||plus(d,0)!==d||d>current))throw Error('日期应为北京时间的实际学习日')
 if(fromDay&&fromDay>toDay)throw Error('起始日不能晚于结束日')
 const subject=compact(args.subject).replace(/^高中/,'')
 const view=profile(forSubject(data,subject),Date.parse(toDay),fromDay||'')
 const only=!!(args.observedOnly||fromDay||args.toDay),full=args.full===true||!!args.keyword&&args.full!==false
 const all=filter(view,{...args,observedOnly:only}),start=Math.max(0,args.offset||0),n=Math.min(full?4:12,Math.max(1,args.limit||(full?2:4)))
 if(only)all.sort((a,b)=>b.history[0].on.localeCompare(a.history[0].on)||a.priority-b.priority)
 const range=fromDay&&!args.keyword&&!args.dimension?interval(view,subject,fromDay,toDay,full?4:2,full):undefined
 return {today:current,asOf:toDay,range,coverage:'按原学习日统计。linked 是已归档的历史作答。mode 和 ready 只指导选题。full 可查看依据。',
 matched:all.length,withEvidence:all.filter(x=>x.observations).length,ready:all.filter(p=>p.ready).length,
 sleeping:all.filter(p=>p.mode==='休眠').length,progress:progressBrief(view,subject,full),
 points:all.slice(start,start+n).map(p=>entry(p,full)),...(start+n<all.length?{nextOffset:start+n}:{})}
 }
 // No graph edges or lookup counters affect the rotating spot check.
 function optionalCheck(all,view,subject){
   const tick=Math.floor(Date.parse(view.today)/day)
   const salt=Array.from(subject).reduce((n,c)=>n+c.codePointAt(0),0)
   const week=Math.floor(tick/7)+salt,weekday=tick%7
   // Each weekday gets a turn once per seven weeks. On that weekday the
   // cursor advances by one EACH turn, even for pools divisible by seven.
   const pool=all.filter(p=>p.sampleAfter).sort((a,b)=>a.point_id.localeCompare(b.point_id))
   if(!pool.length)return
   // More eligible items open more optional slots, never extra assignments.
   // Each weekday advances continuously through its own round-robin sequence.
   const slots=Math.min(7,Math.ceil(pool.length/4)),slot=(week+7-weekday)%7
   if(slot>=slots)return
   const weighted=pool.concat(pool.filter(p=>p.samplePriority))
   const index=Math.floor((week-weekday)/7)*slots+slot+weekday
   const p=weighted[(index%weighted.length+weighted.length)%weighted.length]
   return {subject:p.subject,name:itemName(p),last:p.last.on,status:p.status,...judgements(p),note:'可随题观察，可略过。'}
 }
 // A historical label describes the age of a judgement, never the learner.
 function historical(p,today){
   return days(p.last.on,today)>=Math.max(30,2*p.last.gap)
 }
 function evidenceSummary(p,today){
   const last=p.last,contact=p.history[0],prior=p.priorChange
   const previous=p.recurrent&&p.best?p.best:prior
   return {
     ...(contact&&contact.eventId!==last.eventId?{latestContact:{on:contact.on,status:contact.status,
       sourceType:contact.sourceType,evidence:compact(contact.evidence).slice(0,80)}}:{}),
     ...(previous&&previous.status!==last.status?{previous:{on:previous.on,status:previous.status,
       ...(p.pastErrors&&previous.evidence?{evidence:compact(previous.evidence).slice(0,64)}:{})}}:{}),
     ...(historical(p,today)?{historical:true}:{}),
     ...(p.repeatedDifficulty?{repeatedDifficulty:true}:{}),
     ...judgements(p),
     ...(p.ready&&p.due>today?{near:true}:{}),
     ...(p.heldDays?{heldDays:p.heldDays}:{}),
     ...(p.important?{important:true}:{}),
     ...(p.training!=='常规'||last.training?{training:p.training}:{}),
     ...(p.valueReason?{valueReason:p.valueReason}:{})
   }
 }
 // Build one permutation per Beijing day BEFORE slicing. A given weekday
 // advances one window each week even with a weekly subject schedule.
 function rotateOverflow(ordered,today){
   if(ordered.length<=12)return ordered
   const pinned=ordered.slice(0,8),tail=ordered.slice(8)
   const tick=Math.floor(Date.parse(today)/day),weekday=new Date(today).getUTCDay()
   const week=Math.floor((tick+4)/7)
   const start=((week+weekday)*4)%tail.length
   return pinned.concat(tail.slice(start),tail.slice(0,start))
 }
 function digest(view,subject,n=12,options={}){
 const all=filter(view,{subject}),s=compact(subject).replace(/^高中/,'')
 const full=options.full===true||options.detail===true,start=Math.max(0,options.offset||0)
 const size=Math.max(1,Math.min(12,n))
 // Only steps from the same real answer can share a group.
 const groups=new Map(),dueNames=new Set(),initial=[]
 for(const p of all){
 if(p.mode==='首次复习'){
   if(p.ready){
     initial.push({request:p,kind:p.mode})
     dueNames.add(p.subject+'·'+itemName(p))
   }
   continue
 }
 if(!p.last||['休眠','仅记录','观察'].includes(p.mode))continue
 const key=p.last.eventId
 if(!groups.has(key))groups.set(key,[])
 groups.get(key).push(p)
 if(p.ready)dueNames.add(p.subject+'·'+itemName(p))
 }
 const ranked=[]
 for(const members of groups.values()){
   const due=members.filter(p=>p.ready)
   if(!due.length)continue
   const stale=due.every(p=>historical(p,view.today)&&!p.recurrent&&!p.repeatedDifficulty&&!p.important&&p.training!=='高')
   const kind=due.some(p=>p.recurrent)?'复发':stale?'历史待核实':
     due.some(p=>p.status==='薄弱')?'困难':due.some(p=>!strong(p.status))?'看懂、提示或订正':'间隔保持'
   ranked.push({members,due,kind,stale})
 }
 // Keep the ordinary priority order inside each band. Do not penalize a
 // learner for a missing answer or advance the clock by displaying a group.
 ranked.sort((a,b)=>Number(a.stale)-Number(b.stale))
 // Keep the priority of evidence-based reviews. First visits take part
 // in the same rotation and pagination, but have no fictional prior answer.
 const eligible=rotateOverflow(ranked.concat(initial),view.today)
 const otherGroups={}
 for(const {kind} of eligible.slice(start+size))otherGroups[kind]=(otherGroups[kind]||0)+1
 const proposals=eligible.slice(start,start+size).map(({members,due,kind,request})=>{
   if(request)return {subject:request.subject,name:itemName(request),kind,due:request.due,
     topic:request.refs.find(r=>r.id.startsWith('scope/')).topic,
     status:'待验证',last:null}
   const first=due.find(p=>p.last.first&&p.status==='薄弱')
   const main=first||due[0],ordered=first?[first,...due.filter(p=>p!==first)]:due
   const later=members.filter(p=>!p.ready)
   const brief=p=>({name:itemName(p),status:p.status,due:p.due,...(p.last.first?{first:true}:{}),
     ...(p.recurrent?{recurrent:true}:{}),...(p===main?{}:{
       evidence:compact(p.last.evidence).slice(0,80),...evidenceSummary(p,view.today)})})
   const detail=full?{recent:main.history,refs:main.refs.slice(0,8),observations:main.observations,
     phase:main.phase,best:main.best}:null
   return {name:itemName(main),subject:main.subject,status:main.status,due:main.due,kind,
     recurrent:main.recurrent,last:full?main.last:briefMark(main.last),...evidenceSummary(main,view.today),
     ...detail,primary:first?itemName(first):null,dueSteps:ordered.slice(0,full?12:6).map(brief),
     laterSteps:later.slice(0,full?12:5).map(brief),
     ...(ordered.length>6||later.length>5?{stepCounts:{due:ordered.length,later:later.length}}:{})}
 })
 // Confirmed scope may guide optional sampling. A lookup is not an observation.
 const known=all.filter(p=>p.confirmedScope),unseen=known.filter(p=>!p.observations)
 // Remove scope-only entries before sampling so they cannot displace specific targets.
 const untested=unseen.filter(p=>p.mode!=='首次复习').map(p=>({name:itemName(p),topic:p.refs.find(r=>r.id.startsWith('scope/'))?.topic,subject:p.subject}))
 const pool=options.canSuggest?untested.filter(c=>options.canSuggest(c,catalog.normalize)):untested
 const tick=Math.floor(Date.parse(view.today)/day)
 const skip=pool.length?(Math.floor(tick/7)+tick%7)%pool.length:0
 const candidates=Array.from({length:Math.min(full?4:start?0:2,pool.length)},(_,i)=>pool[(i+skip)%pool.length])
 const coverage={confirmedCount:known.length,untestedCount:unseen.length,candidates,
 historicalOnly:all.filter(p=>!p.phase&&!p.observations).length}
 if(!start){
   const spot=optionalCheck(all,view,s)
   if(spot)coverage.spot=spot
 }
 return {points:all.length,withEvidence:all.filter(p=>p.observations).length,proposals,coverage,
 active:dueNames.size,sleeping:all.filter(p=>p.mode==='休眠').length,progress:progressBrief(view,s,full),totalGroups:eligible.length,
 ...(start+size<eligible.length?{nextOffset:start+size,otherGroups}:{}),
 last7:interval(view,s,plus(view.today,-6),view.today,full?2:1,full),prior7:interval(view,s,plus(view.today,-13),plus(view.today,-7),full?2:1,full),
 note:judgementNote+'同组同次，primary 为首个失误。last 是上次可判断的表现，latestContact 是后续待验证的接触。historical 表示证据较早，当前掌握未知。候选可取舍。'}
 }
 // Compact the MCP first view only. The primary step and its status used to
 // occur up to three times. The full view keeps the detailed legacy grouping.
 const judgementNote='pitfall 是题目易错条件，不代表本人常错。pastErrors 为跨日反复失误，relapseOn 为复发日期。'
 function compactQueue(digest,subject){
   if(subject)digest.subject=compact(subject).replace(/^高中/,'')
   for(const part of [digest.last7,digest.prior7]){
     delete part.recent;delete part.changes
   }
   digest.proposals=digest.proposals.map(p=>{
     if(p.kind==='首次复习'){
       const {subject:s,...item}=p
       return subject?item:p
     }
     const {subject:s,status,primary,dueSteps,laterSteps,recurrent,...item}=p
     const [main,...others]=dueSteps
     if(!subject)item.subject=s
     if(main.first)item.first=true
     if(recurrent)item.recurrent=true
     if(others.length)item.otherDue=others
     if(laterSteps.length)item.laterSteps=laterSteps
     for(const [key,value] of Object.entries(item.last))if(value==null)delete item.last[key]
     return item
   })
   digest.note='每组同次作答，主项表现见 last。otherDue 同组到期，near 临近到期，laterSteps 未到期。first 首误，latestContact 后续待验证，historical 仅表示证据早。自主取舍。'+judgementNote
   return digest
 }
 return {schema,empty,project,merge,load,record,profile,report,digest,interval,rate,reviewOn,prepare,stamp,scope,newMemory,advance,recallKey,compactQueue,normalizeScope,forSubject}
}
