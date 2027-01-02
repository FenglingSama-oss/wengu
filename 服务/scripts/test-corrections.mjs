import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
globalThis.fetch=()=>{throw Error('offline')}
Date.now=()=>Date.parse('2027-02-14T10:00:00+08:00')
const {env,sqlite}=sandbox()
async function call(name,args,error=false,user='demo'){
 const request=localCall(worker,env,user)
 const {result}=await (await request('mcp',{method:'tools/call',id:1,params:{name,arguments:args}})).json()
 const value=result.content[0].text
 assert.equal(result.isError,error,value)
 return JSON.parse(value)
}
const subject='物理',read='get_learning_profile',write='record_learning_evidence',fix='correct_learning_evidence'
const step={name:'统一单位',status:'待验证',evidence:'换算过程尚不清楚',topic:'运动描述',training:'高'}
const other={name:'选择方向',status:'薄弱',first:true,evidence:'正方向未统一'}
const attempt={subject,studiedOn:'2027-02-01',sourceType:'变式复练',context:'模拟直线运动',attemptKey:'trial-a',skills:[step,other]}
const right={name:step.name,status:'独立',evidence:'自行核对单位后正确换算'}
const {eventId}=await call(write,attempt)
assert(eventId)
const lookup={subject,eventId}
const before=await call(read,lookup)
const info=()=>call(read,{subject,keyword:step.name,full:true})
const initial=await info()
const row=()=>sqlite.prepare('SELECT * FROM learning_events WHERE event_id=?').get(eventId)
const original=row()
const count=table=>sqlite.prepare('SELECT COUNT(*) AS n FROM '+table).get().n
const edits=()=>count('wengu_evidence_corrections')
const identity=()=>[count('learning_events'),count('learning_points'),count('learning_references')]
const totals=identity()
const update={...lookup,expectedToken:before.token,reason:'原评价漏看换算步骤',skills:[right]}
const cached={subject,studiedOn:attempt.studiedOn,attemptKey:attempt.attemptKey,skills:[right],
 context:'误判更正·预览·'+before.token+'·'+update.reason}
assert.equal(before.revision,0)
assert.match(before.instruction,/自动更正.*回读告知.*不确定就不改/)
const {note,...legacy}=await call(read,{subject,keyword:'核对作答·'+eventId})
assert.match(note,/误判更正/)
assert.deepEqual(legacy,before)
assert.equal((await call(write,{...attempt,skills:[{...step,status:'独立'},other]})).needsReview,true)
const preview=await call(fix,{...update,preview:true})
assert.deepEqual(preview,await call(write,cached))
assert.equal(preview.saved,false)
assert.deepEqual(preview.changed,[step.name])
assert.equal(preview.updates[0].status,'独立')
assert.equal(preview.updates[0].observations,1)
assert.notEqual(preview.updates[0].due,initial.points[0].due)
for(const bad of [{subject:'化学'},{eventId:'pony/demo'},{eventId:'direct/other'},{expectedToken:'bad'},{testOnly:true},
 {studiedOn:attempt.studiedOn},{sourceType:'独立作答'},{newAttempt:true},{undo:true},{skills:[]},
 {skills:[right,right]},{skills:[{...right,name:'新目标'}]},{skills:[{...right,evidence:'https://example.invalid'}]},
 {skills:[{...right,status:'薄弱',first:true}]},{skills:[{...right,first:true}]},{skills:[{...right,status:'提示',natural:true}]},
 {skills:[{...right,training:'低'}]},{skills:[{...right,topic:'换章'}]}])await call(fix,{...update,...bad},true)
await call(fix,{...lookup,expectedToken:before.token,undo:true,reason:'无历史'},true)
await call(read,lookup,true,'other')
await call(fix,update,true,'other')
for(const bad of [{attemptKey:'bad'},{context:'误判更正·保存·bad'},{progress:{topic:'运动',phase:'在学'}},{newAttempt:true}])
 await call(write,{...cached,...bad},true)
assert.deepEqual(row(),original)
assert.equal(edits(),0)
assert.deepEqual(identity(),totals)
// A failing second statement must also roll back its audit row.
sqlite.exec("CREATE TRIGGER reject_update BEFORE UPDATE ON learning_events BEGIN SELECT RAISE(ABORT,'offline'); END")
await call(fix,update,true)
sqlite.exec('DROP TRIGGER reject_update')
assert.equal(edits(),0)
assert.deepEqual(row(),original)
const saved=await call(write,{...cached,context:cached.context.replace('预览','保存')})
assert(saved.saved&&saved.canUndo&&!saved.preview)
assert.equal(saved.revision,1)
assert.deepEqual(saved.changes,[{name:step.name,from:step.status,to:right.status}])
assert.match(saved.instruction,/回读.*主动告诉本人/)
assert.equal(preview.instruction,undefined)
assert.equal(preview.changes,undefined)
assert.deepEqual(saved.updates,preview.updates)
assert.deepEqual(identity(),totals)
assert.deepEqual({...row(),marks_json:original.marks_json},{...original})
const current=await call(read,lookup)
assert.deepEqual(current.skills[1],before.skills[1])
assert.deepEqual(current.skills[0],{...step,...right})
assert.equal(current.history[0].changes[0].from,step.status)
assert.equal(current.history[0].changes[0].to,right.status)
assert.equal(current.token,saved.token)
assert.equal((await info()).points[0].due,saved.updates[0].due)
assert.equal((await call(write,attempt)).needsReview,true)
assert.equal((await call(fix,{...update,expectedToken:saved.token})).saved,false)
await call(fix,update,true)
assert.equal(edits(),1)
const undo=await call(fix,{...lookup,expectedToken:current.token,undo:true,reason:'恢复原判断'})
assert.equal(undo.revision,2)
assert.deepEqual(row(),original)
assert.deepEqual(await info(),initial)
await call(fix,update,true) // rollback to the same content must not revive an old token
const race=[right,{...right,status:'提示',evidence:'经提醒后换算'}]
const results=await Promise.allSettled(race.map(s=>call(fix,{...update,expectedToken:undo.token,skills:[s]})))
assert.equal(results.filter(r=>r.status==='fulfilled'&&r.value.saved).length,1)
assert.equal(edits(),3)
assert.deepEqual(identity(),totals)
// Correct an older observation with a later real attempt in the timeline.
const second={...attempt,studiedOn:'2027-02-10',attemptKey:'trial-b',context:'模拟加速过程',skills:[{...right,evidence:'独立检查时间单位'}],newAttempt:true}
const later=await call(write,second)
assert(later.saved)
const last=await call(read,lookup)
const changed=await call(fix,{...update,expectedToken:last.token,skills:[{...right,status:'看懂',evidence:'讲解后看懂'}]})
const p=(await info()).points[0]
assert.equal(p.observations,2)
assert.equal(p.last.eventId,later.eventId)
assert.equal(p.status,'独立')
assert.equal(p.recent[1].status,'看懂')
assert.equal(p.due,changed.updates[0].due)
assert.equal(changed.addedAttempts,0)
const range=await call(read,{subject,fromDay:attempt.studiedOn,full:true})
assert.equal(range.range.events,2)
const sequence=await call(fix,{...update,expectedToken:changed.token,skills:[{...right,status:'薄弱',first:true},
 {name:other.name,status:'独立',evidence:'能独立确定方向'}]})
assert.equal(sequence.skills[0].first,true)
assert.equal(sequence.skills[1].first,undefined)
const again=await call(fix,{...lookup,expectedToken:sequence.token,undo:true,reason:'恢复'})
assert.equal(again.revision,6)
assert.equal((await call(read,lookup)).nextOffset,5)
assert.equal((await call(read,{...lookup,offset:5})).history[0].revision,1)
assert.equal((await call(read,lookup)).skills[1].first,true)
assert.equal(count('learning_events'),2)
// The same event id in another account or test partition cannot use our version.
for(const [user,testOnly,sourceType] of [['other',false,'提示后完成'],['demo',true,'待确认']]){
 const entry={...attempt,testOnly,sourceType}
 assert((await call(write,entry,false,user)).saved)
 const check=await call(read,{...lookup,testOnly},false,user)
 assert.equal(check.revision,0)
 assert.notEqual(check.token,before.token)
 await call(fix,{...update,testOnly},true,user)
 await call(fix,{...update,testOnly,expectedToken:check.token},true,user)
 const unaided={...update,testOnly,expectedToken:check.token,skills:[{...right,unaided:true}]}
 const r=await call(fix,unaided,testOnly,user)
 if(!testOnly)assert(r.saved)
}
assert.equal((await call(read,lookup)).revision,6)
sqlite.close()
console.log('误判更正通过分步预览、冲突回滚、撤销、并发、账户隔离、来源约束、历史重算与旧会话检查。')
