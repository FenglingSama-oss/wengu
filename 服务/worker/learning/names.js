// Only point names are indexed. A cold isolate reads a subject and dimension once.
// learning_points is append-only. The D1 category index is ordered by rowid within each group.
export function createNameLookup(normalize){
 const caches=new WeakMap()
 const field=n=>n.startsWith('知识·')?'知识点':'能力'
 const label=(dimension,name)=>dimension==='知识点'?'知识·'+name:name
 const key=n=>n.replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/−/g,'-').replace(/\$|\s+/g,'').replace(/[。?]+$/,'')
 const idFor=(s,n)=>JSON.stringify([s,field(n),key(n.replace(/^知识·/,''))])
 const symbols={sin:'正弦',cos:'余弦',tan:'正切',log:'对数',ln:'自然对数',sqrt:'平方根'}
 function terms(name){
   const words=name.replace(/^知识·/,'').toLowerCase().replace(/\b(sin|cos|tan|log|ln|sqrt)\b/g,s=>symbols[s])
   const chars=[...words.replace(/[^\p{L}0-9]/gu,'')]
   return new Set([...chars,...chars.slice(1).map((c,i)=>chars[i]+c)])
 }
 function bucket(db,owner,subject,dimension){
   let cache=caches.get(db)
   if(!cache)caches.set(db,cache=new Map())
   const k=JSON.stringify([owner,subject,dimension])
   const b=cache.get(k)||{seq:0,names:new Map(),ids:new Map(),postings:new Map()}
   cache.delete(k)
   if(cache.size>=16)cache.delete(cache.keys().next().value)
   cache.set(k,b)
   return b
 }
 function extend(b,dimension,rows){
   for(const r of rows){
     if(r.seq<=b.seq)continue
     const name=label(dimension,r.name),words=terms(name)
     const entry={id:r.point_id,name,size:words.size}
     b.names.set(key(name),entry)
     b.ids.set(r.point_id,entry)
     for(const word of words){
       let list=b.postings.get(word)
       if(!list)b.postings.set(word,list=[])
       list.push(entry)
     }
     b.seq=r.seq
   }
 }
 function rank(b,name){
   const q=terms(name),score=new Map()
   const common=Math.max(8,Math.min(128,Math.ceil(b.names.size/8)))
   for(const word of q){
     const hits=b.postings.get(word)
     if(!hits)continue
     const width=[...word].length
     if(hits.length>common&&width===1)continue
     // A very frequent pair is a weak clue, but may be all we have. Bound its
     // work even when thousands of labels share every pair in the query.
     const shortlist=hits.length>common?hits.slice(-32):hits
     const power=(width===1?1:3)/Math.sqrt(hits.length)
     for(const e of shortlist){
       let t=score.get(e)
       if(!t)score.set(e,t={e,sum:0,overlap:0})
       t.sum+=power
       t.overlap+=width
     }
   }
   const matches=[...score.values()].map(({e,sum,overlap})=>({name:e.name,weight:sum/Math.sqrt(q.size+e.size),overlap}))
   matches.sort((x,y)=>y.weight-x.weight||y.overlap-x.overlap||(x.name<y.name?-1:1))
   return matches
 }
 function targets(a,scope){
   const raw=[...(a.skills||[]).map(p=>p.name),...(scope?.targets||[])]
   return [...new Set(raw.map(normalize))]
 }
 async function consult(db,owner,subject,a,scope,browse=false){
   const names=browse?[...new Set(a.matchNames.map(normalize))]:targets(a,scope)
   const choices=new Map((a.nameChoices||[]).map(c=>[normalize(c.name),c]))
   if(choices.size!==(a.nameChoices||[]).length||[...choices.keys()].some(n=>!names.includes(n)))throw Error('名称决定必须逐一对应本次提交的名称')
   if(!names.length&&!browse)return {}
   if(!subject||subject.length>36||!names.length||names.some(n=>!n.replace(/^知识·/,'').trim()))throw Error('请核实学科和步骤名称')
   const dimensions=[...new Set(names.map(field))]
   const groups=new Map()
   let aliases
   try{
     const statements=dimensions.map(d=>{
       const b=bucket(db,owner,subject,d)
       groups.set(d,b)
       return db.prepare('SELECT rowid AS seq,point_id,name FROM learning_points WHERE owner=? AND subject=? AND dimension=? AND rowid>? ORDER BY rowid').bind(owner,subject,d,b.seq)
     })
     statements.push(db.prepare('SELECT alias_id,point_id FROM learning_name_aliases WHERE owner=? AND alias_id IN ('+names.map(()=>'?').join(',')+')').bind(owner,...names.map(n=>idFor(subject,n))))
     const loaded=await db.batch(statements)
     if(loaded.length!==statements.length||loaded.some(r=>!Array.isArray(r.results)))throw Error('incomplete')
     dimensions.forEach((d,i)=>extend(groups.get(d),d,loaded[i].results))
     aliases=new Map(loaded.at(-1).results.map(r=>[r.alias_id,r.point_id]))
   }catch{
     if(browse||choices.size)throw Error('名称核对暂不可用，本次未写入。请稍后用原标识再试')
     return {unavailable:true}
   }
   const reviews=[],use=new Map(),remember=[]
   const limit=browse?Math.min(24,Math.max(1,a.limit??12)):12,offset=browse?(a.offset||0):0
   for(const name of names){
     const b=groups.get(field(name)),id=idFor(subject,name)
     const exact=b.names.get(key(name))
     const known=b.ids.get(aliases.get(id))
     const decision=choices.get(name)
     if(browse){
       const ranked=rank(b,name).map(m=>m.name)
       const all=[...new Set([exact?.name,known?.name,...ranked,...[...b.names.values()].map(e=>e.name)].filter(Boolean))]
       reviews.push({name,...(exact?{exact:exact.name}:known?{confirmed:known.name}:{}),
         candidates:all.slice(offset,offset+limit),...(offset+limit<all.length?{nextOffset:offset+limit}:{})})
       continue
     }
     if(decision){
       const target=normalize(decision.use)
       if(key(name)===key(target))continue
       const selected=b.names.get(key(target))
       if(exact||!selected||field(target)!==field(name))throw Error('只能沿用同科同类已有名称，不能改写已建档的名称')
       if(decision.remember){
         if(known&&known.id!==selected.id)throw Error('该名称已有不同的长期对应，请核实后只作本次选择')
         if(!known)remember.push({id,point:selected.id})
       }
       use.set(name,selected.name)
       continue
     }
     if(exact)continue
     if(known){use.set(name,known.name);continue}
     const matches=rank(b,name).filter(x=>x.overlap>=2)
     // Don't force weak one-character hits. Widen the list when the cut would split close matches.
     if(matches.length){
       const take=matches.length>8&&matches[8].weight>=.85*matches[7].weight?limit:8
       reviews.push({name,candidates:matches.slice(0,take).map(m=>m.name),...(matches.length>take?{more:true}:{})})
     }
   }
   if(browse)return {reply:{subject,nameCandidates:reviews,instruction:'按当前解题过程判断。列表也包含仅同科同类的名称，均可不选。'}}
   if(reviews.length)return {reply:{saved:false,needsReview:true,nameCandidates:reviews,
     instruction:'名称待核对，本次尚未写入。你结合本轮作答判断，不询问学生。原样重交并为每项附 nameChoices，name 为提交名，use 填等价旧名或填原名另存。仅跨情境始终同义时加 remember=true。保留原标识、日期及其他决定。核对名称不代表另做了一次。'}}
   if(use.size){
     const replace=n=>use.get(normalize(n))||n
     for(const s of a.skills||[])s.name=replace(s.name)
     if(scope)scope.targets=scope.targets.map(replace)
   }
   return {use,remember}
 }
 async function finish(db,owner,state,out){
   if(state.unavailable)out.nameNotice='本次名称检索暂不可用，保留所提交名称。'
   if(!out.saved||out.duplicate||out.needsReview)return
   if(state.use?.size)out.usedNames=[...state.use].map(([name,use])=>({name,use}))
   if(!state.remember?.length)return
   if(out.pending||out.progress?.unconfirmed){
     out.nameNotice='暂未保存长期别名，勿重交作答。'
     return
   }
   try{
     const statements=state.remember.map(({id,point})=>db.prepare('INSERT INTO learning_name_aliases(owner,alias_id,point_id) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM learning_points WHERE owner=? AND point_id=?) ON CONFLICT(owner,alias_id) DO NOTHING').bind(owner,id,point,owner,id))
     const done=await db.batch(statements)
     if(done.some(r=>r.meta?.changes!==1))throw Error('alias not added')
     out.rememberedNames=done.length
   }catch{out.nameNotice='本次已记录，长期别名未全部确认。请勿重交作答。'}
 }
 return {consult,finish}
}
