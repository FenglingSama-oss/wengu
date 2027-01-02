// Only the selected steps of a direct observation can change. History is
// deliberately absent from learning.load, weekly counts and desktop sync.
export function createCorrections(learning){
 const table='wengu_evidence_corrections'
 const conflict=()=>{throw Error('原作答或版本已变化。请重新核对该次作答，不要换标识重记。')}
 const clean=s=>s.trim().replace(/\s+/g,' ')
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const nameOf=p=>(p.dimension==='知识点'?'知识·':'')+p.name
 async function version(owner,event,revision){
   const bytes=new TextEncoder().encode(JSON.stringify([owner,event.event_id,event.observed_at,event.source_type,event.marks_json,revision]))
   const digest=await crypto.subtle.digest('SHA-256',bytes)
   return Array.from(new Uint8Array(digest,0,16),x=>x.toString(16).padStart(2,'0')).join('')
 }
 async function state(db,owner,subject,eventId){
   if(!subject||!eventId?.startsWith('direct/'))throw Error('请指定学科和独立记录的原 eventId，旧题库来源不支持此操作。')
   const data=await learning.load(db,owner,subject)
   const event=data.events.find(e=>e.event_id===eventId&&e.active&&e.origin==='独立记录'&&e.source_id===null&&e.source_type!=='系统验证')
   if(!event)throw Error('未找到该科有效的原作答，请核对原标识。')
   const [rows]=await db.batch([db.prepare('SELECT * FROM '+table+' WHERE owner=? AND event_id=? ORDER BY revision DESC LIMIT 1').bind(owner,eventId)])
   const latest=rows.results[0],revision=latest?.revision||0
   if(latest&&latest.after_json!==event.marks_json)conflict()
   const view=learning.profile(data)
   const bundle=view.timeline.find(b=>b.eventId===eventId)
   const marks=JSON.parse(event.marks_json)
   if(!bundle||bundle.marks.length!==marks.length)throw Error('这条记录未完整参与当前复习，无法更正。')
   const items=new Map(view.items.map(p=>[p.point_id,p]))
   const names=marks.map(m=>nameOf(items.get(m.point_id)))
   if(new Set(names).size!==marks.length)throw Error('原作答步骤不唯一，请先核对。')
   const token=await version(owner,event,revision)
   const info={subject,eventId,studiedOn:bundle.on,attemptKey:event.attempt_key,context:event.context_label,
     sourceType:event.source_type,revision,token,canUndo:!!latest}
   return {event,data,marks,names,latest,info}
 }
 function describe(marks,names){
   return marks.map(({status,evidence,first,unaided,natural,topic,pitfall,training,important,reason},i)=>
     ({name:names[i],status,evidence,first,unaided,natural,topic,pitfall,training,important,reason}))
 }
 async function inspect(db,owner,a){
   const {info,marks,names}=await state(db,owner,a.subject,a.eventId)
   const result={...info,skills:describe(marks,names),
     instruction:'确认本次录入有误时，自动更正对应步骤并回读告知。证据或归属不确定就不改。其他记录按本人明确指令处理。'}
   if(info.revision){
     const offset=a.offset||0
     const [rows]=await db.batch([db.prepare('SELECT revision,action,reason,created_at,before_json,after_json FROM '+table+
       ' WHERE owner=? AND event_id=? AND revision<=? ORDER BY revision DESC LIMIT 6 OFFSET ?').bind(owner,a.eventId,info.revision,offset)])
     result.history=rows.results.slice(0,5).map(r=>{
       const before=JSON.parse(r.before_json),after=JSON.parse(r.after_json)
       return {revision:r.revision,action:r.action,reason:r.reason,time:new Date(r.created_at).toISOString(),
         changes:before.flatMap((m,i)=>same(m,after[i])?[]:[{name:names[i],from:m.status,to:after[i].status}])}
     })
     if(rows.results.length>5)result.nextOffset=offset+5
   }
   return result
 }
 function amend(event,marks,names,skills){
   const next=structuredClone(marks)
   for(const s of skills){
     const i=names.indexOf(s.name)
     if(i<0)throw Error('只能更正本次作答已有的步骤，请沿用回执中的完整原名。')
     const m=next[i]
     if(!['薄弱','看懂','提示','独立','待验证'].includes(s.status)||
       Object.keys(s).some(k=>!['name','status','evidence','first','unaided','natural'].includes(k))||
       /https?:\/\/|data:|base64,/i.test(s.evidence))throw Error('仅提供本步的评价、简短文字依据和必要的判断标记。')
     m.status=s.status
     m.evidence=clean(s.evidence)
     for(const k of ['first','unaided','natural']){
       const allowed=k==='first'?s.status==='薄弱':s.status==='独立'
       if(s[k]&&!allowed)throw Error('请核实首误、独立完成及自然运用标记。')
       if(!allowed||s[k]===false)delete m[k]
       else if(s[k])m[k]=true
     }
     const effective=learning.rate(event.source_type,m,event.result)
     if(effective!==m.status&&!(m.status==='提示'&&effective==='订正'))
       throw Error('原来源与本步判断不符。提示或订正中的独立步骤须有明确依据并标 unaided，来源未明不能升为独立。')
   }
   if(next.filter(m=>m.first).length>1)throw Error('同次作答只能有一个首误，请一起核对涉及的步骤。')
   return next
 }
 async function correct(db,owner,a){
   if(!!a.undo===!!a.skills||(!a.undo&&!a.skills?.length))throw Error('请提供需要更正的步骤，或单独指定 undo 撤销上一次更正。')
   if(!a.reason?.trim()||a.reason.length>120||/data:|https?:\/\/|base64,/i.test(a.reason))throw Error('请简记误判或撤销原因。')
   const {event,data,marks,names,latest,info}=await state(db,owner,a.subject,a.eventId)
   if(a.expectedToken!==info.token)conflict()
   if(a.undo&&!latest)throw Error('本次没有可撤销的更正。')
   const after=a.undo?latest.before_json:JSON.stringify(amend(event,marks,names,a.skills))
   const next=JSON.parse(after),changed=names.filter((_,i)=>!same(marks[i],next[i]))
   const result={...info,saved:false,preview:!!a.preview,changed,addedAttempts:0}
   if(!changed.length)return result
   // Recompute the entire timeline, including any later attempts, before writing.
   const view=learning.profile({...data,events:data.events.map(e=>e===event?{...e,marks_json:after}:e)})
   result.updates=view.items.filter(p=>changed.includes(nameOf(p))).map(p=>({
     name:nameOf(p),status:p.status,due:p.due,observations:p.observations
   }))
   result.skills=describe(next,names).filter(s=>changed.includes(s.name))
   if(a.preview)return result
   const id=event.event_id,revision=info.revision+1,writeId=crypto.randomUUID()
   // In one D1 transaction, append only against the exact prior state, then
   // let only the writer that appended this revision change the observation.
   const saved=await db.batch([
     db.prepare('INSERT INTO '+table+' (owner,event_id,revision,action,reason,before_json,after_json,write_id,created_at) '+
       'SELECT owner,event_id,?,?,?,marks_json,?,?,? FROM learning_events WHERE owner=? AND event_id=? AND subject=? AND active=1 '+
       'AND origin=? AND source_type=? AND observed_at=? AND marks_json=? AND ?=(SELECT COALESCE(MAX(revision),0) FROM '+table+' WHERE owner=? AND event_id=?)')
       .bind(revision,a.undo?'undo':'correct',clean(a.reason),after,writeId,Date.now(),owner,id,a.subject,'独立记录',event.source_type,event.observed_at,event.marks_json,info.revision,owner,id),
     db.prepare('UPDATE learning_events SET marks_json=? WHERE owner=? AND event_id=? AND EXISTS '+
       '(SELECT 1 FROM '+table+' WHERE owner=? AND event_id=? AND revision=? AND write_id=?)')
       .bind(after,owner,id,owner,id,revision,writeId)
   ])
   if(saved.some(r=>r.meta?.changes!==1))conflict()
   const token=await version(owner,{...event,marks_json:after},revision)
   const changes=marks.flatMap((m,i)=>same(m,next[i])?[]:[{name:names[i],from:m.status,to:next[i].status}])
   return {...result,saved:true,revision,token,canUndo:true,changes,
     instruction:'用 get_learning_profile 回读同一 eventId，核对版本和步骤后，在当前回复主动告诉本人更正了什么、原因及未新增作答。若仅改证据请说明具体变化。未核实不能声称已更正。'}
 }
 return {inspect,correct}
}
