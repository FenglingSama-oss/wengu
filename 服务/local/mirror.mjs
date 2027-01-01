// Local projection of the signed-in site's learning snapshot. Never contacts a remote service.
import {DatabaseSync} from 'node:sqlite'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFileSync,writeFileSync,existsSync,renameSync,unlinkSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {createCatalog} from './catalog.mjs'
import config from './framework.json' with { type: 'json' }
const catalog=createCatalog(config)
import {createLearning} from './engine.mjs'
import {learningPage} from './page.mjs'
const home=dirname(fileURLToPath(import.meta.url)),engine=createLearning(catalog)
const owner='self',schema=engine.schema
const str=x=>typeof x==='string'&&!!x.trim()
function verify(snapshot){
 const at=Date.parse(snapshot?.syncedAt)
 if(snapshot?.version!==1||!str(snapshot.syncedAt)||!Number.isFinite(at)||at>Date.now()+86400000)throw Error('Unsupported learning snapshot')
 const data=snapshot.data
 if(snapshot.full!==undefined&&typeof snapshot.full!=='boolean')throw Error('Invalid snapshot type')
 for(const [key,fields] of Object.entries(schema)){
  if(!Array.isArray(data?.[key]))throw Error('Incomplete snapshot')
  if((snapshot.full||snapshot.counts!==undefined)&&snapshot.counts?.[key]!==data[key].length)throw Error('Learning snapshot count mismatch')
  const seen=new Set()
  for(const row of data[key]){
   if(!row||Object.keys(row).some(f=>!fields.includes(f))||fields.some(f=>!(f in row))||seen.has(row[fields[0]])||!str(row[fields[0]])||!str(row.subject))throw Error('Invalid learning record')
   if(fields.some(f=>typeof row[f]==='string'&&/data:image/i.test(row[f])))throw Error('Image data is not allowed')
   if(key!=='points'&&![0,1].includes(row.active))throw Error('Invalid archive flag')
   seen.add(row[fields[0]])
  }
 }
 const pointIds=new Map(data.points.map(r=>[r.point_id,r.subject]))
 const references=new Map(data.references.map(r=>[r.source_id,r]))
 for(const ref of data.references){
  const ids=JSON.parse(ref.points_json)
  if(!Array.isArray(ids)||!ids.length||ids.some(id=>pointIds.get(id)!==ref.subject))throw Error('Unknown point')
 }
 for(const e of data.events){
  const marks=JSON.parse(e.marks_json)
  const ref=references.get(e.source_id)
  if(e.source_type==='系统验证'||(e.origin==='小马'?(ref?.subject!==e.subject||e.active&&!ref.active):e.origin!=='独立记录'||e.source_id!==null)||
     !str(e.observed_at)||!Number.isFinite(Date.parse(e.observed_at))||!Array.isArray(marks)||!marks.length||
     marks.some(x=>pointIds.get(x?.point_id)!==e.subject||!str(x.evidence))||
     new Set(marks.map(x=>x.point_id)).size!==marks.length)throw Error('Invalid learning observation')
 }
 return data
}

function actualData(db){
 const actual=engine.empty()
 for(const [key,cols] of Object.entries(schema)){
  actual[key]=db.prepare('SELECT '+cols.join(',')+' FROM learning_'+key+' WHERE owner=?').all(owner)
 }
 return actual
}

function resolveFramework(overrides){
 if(!overrides||typeof overrides!=='object'||Array.isArray(overrides))throw Error('Invalid framework snapshot')
 for(const [s,v] of Object.entries(overrides)){
   if(!str(s)||s.length>36||v!==null&&!Array.isArray(v?.chapters))throw Error('Invalid framework subject')
 }
 return catalog.resolve(overrides)
}
function publish(root,view,active){
 const target=join(root,'我的学习档案.html'),html=learningPage(active.framework.reader(view))
 if(existsSync(target)&&readFileSync(target,'utf8')===html)return false
 const tmp=target+'.'+randomUUID()+'.writing'
 try{
  writeFileSync(tmp,html,{encoding:'utf8',flush:true,flag:'wx'})
  renameSync(tmp,target)
 }finally{if(existsSync(tmp))unlinkSync(tmp)}
 return true
}
const status=(db,key)=>db.prepare('SELECT value FROM local_status WHERE key=?').get(key)?.value
const saveStatus=(db,key,value)=>db.prepare('INSERT INTO local_status(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE value IS NOT excluded.value').run(key,value)

// Refresh the reader after an upgrade or an interrupted HTML write. Leave the DB untouched.
export function renderLocalLearning(root=dirname(home),now){
 const db=new DatabaseSync(join(root,'学习档案.sqlite'),{readOnly:true})
 try{
  db.exec('PRAGMA busy_timeout=5000; BEGIN')
  const last=status(db,'last'),at=now??Date.parse(last)
  if(!Number.isFinite(at))throw Error('No local learning snapshot')
  const active=resolveFramework(JSON.parse(status(db,'framework')||'{}'))
  const view=createLearning(active).profile(actualData(db),at)
  const rendered=publish(root,view,active)
  db.exec('COMMIT')
  return {ok:true,rendered,syncedAt:last,...view.summary}
 }finally{db.close()}
}

// All three tables and the last-sync marker commit together. Missing rows only imply
// withdrawal in a complete, count-checked snapshot. Keep historical data recoverable.
function applyRows(db,data,full){
 let changes=0,retired=0
 for(const [key,cols] of Object.entries(schema)){
  const pk=cols[0],placeholders=cols.map(()=>'?').join(',')
  if(!full&&key!=='points'){
   const inactive=new Set(db.prepare('SELECT '+pk+' FROM learning_'+key+' WHERE owner=? AND active=0').all(owner).map(r=>r[pk]))
   if(data[key].some(row=>row.active&&inactive.has(row[pk])))throw Error('Full learning snapshot required to restore an archived record')
  }
  const update=cols.slice(1).map(c=>c+'=excluded.'+c).join(',')
  const diff=cols.slice(1).map(c=>c+' IS NOT excluded.'+c).join(' OR ')
  const stmt=db.prepare('INSERT INTO learning_'+key+' (owner,'+cols.join(',')+') VALUES (?,'+placeholders+') ON CONFLICT(owner,'+pk+') DO UPDATE SET '+update+' WHERE '+diff)
  for(const row of data[key])changes+=Number(stmt.run(owner,...cols.map(c=>row[c])).changes)
  if(!full||key==='points')continue
  const incoming=new Set(data[key].map(r=>r[pk]))
  const absent=db.prepare('SELECT '+pk+' FROM learning_'+key+' WHERE owner=? AND active=1').all(owner)
  const retire=db.prepare('UPDATE learning_'+key+' SET active=0 WHERE owner=? AND '+pk+'=? AND active=1')
  for(const row of absent)if(!incoming.has(row[pk]))retired+=Number(retire.run(owner,row[pk]).changes)
 }
 return {changes:changes+retired,retired}
}

function assertSame(data,actual,full){
 for(const [key,cols] of Object.entries(schema)){
  const pk=cols[0],byId=new Map(actual[key].map(row=>[row[pk],row]))
  for(const row of data[key]){
   const old=byId.get(row[pk])
   if(!old||cols.some(c=>old[c]!==row[c]))throw Error('Conflicting learning snapshots at same time')
   byId.delete(row[pk])
  }
  if(full&&key!=='points'&&[...byId.values()].some(row=>row.active))throw Error('Incomplete learning replay')
 }
}

export function mirrorLearning(snapshot,root=dirname(home)){
 const data=verify(snapshot),full=snapshot.full===true
 const db=new DatabaseSync(join(root,'学习档案.sqlite'))
 try{
  db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
  const version=db.prepare('PRAGMA user_version').get().user_version
  if(version===0){
   db.exec(readFileSync(join(home,'schema.sql'),'utf8'))
   db.exec('CREATE TABLE local_status (key TEXT PRIMARY KEY, value TEXT NOT NULL);PRAGMA user_version=1;')
  }else if(version!==1)throw Error('Unknown learning database version')
  const before=status(db,'last'),previousFull=status(db,'full')
  const when=Date.parse(snapshot.syncedAt),prior=Date.parse(before)
  if(when<prior){db.exec('ROLLBACK');return {ok:true,stale:true}}
  // After upgrade, a legacy response is never authoritative over archived observations.
  if(!full&&previousFull)throw Error('Full learning snapshot required')
  if(full&&!data.points.length&&db.prepare('SELECT 1 FROM learning_points WHERE owner=? LIMIT 1').get(owner))throw Error('Unexpected empty learning snapshot')
  const same=when===prior&&(!full||previousFull===before)
  const applied=same?{changes:0,retired:0}:applyRows(db,data,full)
  const actual=actualData(db)
  if(same)assertSame(data,actual,full)
  const priorFramework=status(db,'framework')
  const encoded=snapshot.framework===undefined?priorFramework:JSON.stringify(snapshot.framework)
  if(same&&priorFramework&&encoded!==priorFramework)throw Error('Conflicting framework snapshots at same time')
  const active=resolveFramework(JSON.parse(encoded||'{}'))
  const view=createLearning(active).profile(actual,when)
  if(encoded!==priorFramework)saveStatus(db,'framework',encoded)
  if(!same){
   saveStatus(db,'last',snapshot.syncedAt)
   if(full)saveStatus(db,'full',snapshot.syncedAt)
  }
  db.exec('COMMIT')
  // Rebuild the file even on an equal-timestamp retry after a previous disk failure.
  return {ok:true,...applied,rendered:publish(root,view,active),...view.summary}
 }catch(err){if(db.isTransaction)db.exec('ROLLBACK');throw err}
 finally{db.close()}
}
