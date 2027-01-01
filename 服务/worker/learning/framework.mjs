// A read-only index. Classification never edits a point, scope, alias or observation.
// All identifiers, including topic aliases and bridge ids, are subject-local.
export function createFramework(data, normalize, edited=false) {
  const unique = a => [...new Set(a.filter(Boolean))]
  const plain = s => normalize(String(s || '')).replace(/^知识·/,'')
  const key = s => plain(s).normalize('NFKC').toLowerCase()
    .replace(/−/g,'-').replace(/[\s、，,。·“”]/g,'')
  const bySubject = new Map(), originals=new Map()
  function object(value,path,allowed){
    if(!value || typeof value!=='object' || Array.isArray(value))throw Error(path+' 应为对象')
    if(allowed)for(const k of Object.keys(value))if(!allowed.includes(k))throw Error(path+' 不识别字段 '+k)
    return value
  }
  function list(value,path,required=false){
    if(!Array.isArray(value)||(required&&!value.length))throw Error(path+' 需要'+(required?'非空':'')+'数组')
    return value
  }
  function text(value,path,max=Infinity){
    if(typeof value!=='string'||!value.trim()||value.length>max||value.includes('\0'))
      throw Error(path+' 需要有效文本'+(Number.isFinite(max)?'，最长 '+max+' 字符':''))
    return value.trim()
  }
  function labels(value,path){
    return list(value===undefined?[]:value,path).map(v=>text(v,path,100))
  }
  function identifier(value,path){
    return Number.isSafeInteger(value)?value:text(value,path,120)
  }
  for(const [subject,source] of Object.entries(object(data,'framework.json'))){
    const where='学科 '+subject
    if(text(subject,'学科名',36).replace(/\s+/g,' ')!==subject||/data:|https?:\/\/|base64,/i.test(subject))
      throw Error('请核对学科名 '+subject)
    object(source,where,['chapters','aliases','ranges','bridges','bridgeGroups','roundTitles','supplement'])
    const rounds=labels(source.roundTitles,where+'.roundTitles')
    const ids=new Set()
    function chapter(c,i){
      const path=where+'.chapters['+i+']'
      object(c,path,['title','items','id','book','unit','topics','lead','map','aside','option'])
      const title=text(c.title,path+'.title',100)
      if(!key(title))throw Error(path+' 需要可检索的章名')
      const id=c.id===undefined?i+1:identifier(c.id,path+'.id')
      if(ids.has(id))throw Error(path+' 章节 id 重复')
      ids.add(id)
      for(const field of ['book','unit','lead','map','aside','option'])if(c[field]!==undefined)text(c[field],path+'.'+field)
      const items=list(c.items,path+'.items',!edited).map((raw,j)=>{
        const at=path+'.items['+j+']'
        const it=typeof raw==='string'?{name:raw}:object(raw,at,
          ['id','name','under','body','base','tags','keywords','lab','round'])
        const name=normalize(text(it.name,at+'.name',80))
        if(!key(name))throw Error(at+' 请直接填写练习重点名称')
        const under=it.under===undefined?title:text(it.under,at+'.under',80)
        const base=labels(it.base,at+'.base')
        if(base.some(v=>!key(v)||v.length>80))throw Error(at+' 请核对基础名称')
        return {...it,id:it.id===undefined?'@'+i+'/'+j:identifier(it.id,at+'.id'),name,under,
          body:it.body===undefined?'':text(it.body,at+'.body'),base}
      })
      const topics=unique([...labels(c.topics,path+'.topics'),...items.map(it=>it.under)])
      return {...c,id,title,items,topics,unit:c.unit??''}
    }
    const chapters=list(source.chapters,where+'.chapters',!edited).map(chapter)
    if(source.aliases!==undefined)for(const [title,words] of Object.entries(object(source.aliases,where+'.aliases'))){
      if(!chapters.some(c=>c.title===title))throw Error(where+' 缺少别名所属章节 '+title)
      labels(words,where+'.aliases.'+title)
    }
    const titles = new Set(chapters.map(c=>key(c.title)))
    const terms = new Map(), rows = [], byId = new Map(), byName = new Map()
    const modules=new Map()
    function add(text,title,focus='',strong=false) {
      const k=key(text)
      if (!k) return
      if (!terms.has(k)) terms.set(k,{k,titles:new Set(),focus:new Set(),strong:false})
      const term=terms.get(k)
      if(strong&&!term.strong)term.titles.clear()
      term.titles.add(title)
      if(focus)term.focus.add(focus)
      term.strong ||= strong
    }
    // Search words can be broad (e.g. an experiment or a reagent). Only
    // designated tags are anchors for classifying a learner's own wording.
    // A review guide can divide one textbook chapter or span several books.
    // These labels are search-only. They never classify personal records.
    const guide=rounds.map((title,i)=>{
      const n=i+1,d='零一二三四五六七八九'
      const cn=n<10?d[n]:(n<20?'十':'二十')+(n%10?d[n%10]:'')
      return {title,label:'一轮第'+n+'章',alias:'一轮第'+cn+'章'}
    })
    const lookupTags=it=>unique([...(it.tags||[]),...(it.keywords||[]),
      ...(it.round||[]).flatMap(n=>[guide[n-1].label,guide[n-1].alias,guide[n-1].title]),
      ...(it.lab?['学生必做实验',it.lab.name]:[])])
    function indexItem(c,it){
      const place=where+' / '+c.title+' / '+it.name
      if(byId.has(it.id)||byName.has(key(it.name)))throw Error(place+' 的重点名称或 id 在同科重复')
      labels(it.tags,place+'.tags')
      labels(it.keywords,place+'.keywords')
      if(it.round!==undefined&&list(it.round,place+'.round').some(n=>!Number.isInteger(n)||!guide[n-1]))
        throw Error(place+' 的复习目录编号无效')
      if(it.lab!==undefined){
        object(it.lab,place+'.lab',['name','body'])
        text(it.lab.name,place+'.lab.name')
        text(it.lab.body,place+'.lab.body')
      }
      const tags=lookupTags(it)
      const row={c,it,name:it.name,tags,words:unique([it.name,it.under,...it.base,...tags])}
      byId.set(it.id,row)
      byName.set(key(it.name),row)
      modules.set(key(it.under),it.under)
      rows.push(row)
      add(it.name,c.title,it.name,true)
      if(it.lab)add(it.lab.name,c.title,it.name,true)
      for(const tag of it.tags||[])add(tag,c.title,it.name,true)
    }
    for(const c of chapters){
      const title=c.title
      add(title,title,'',true)
      for(const tag of [...c.topics,...(Object.hasOwn(source.aliases||{},title)?source.aliases[title]:[])])add(tag,title,'',true)
      for(const tag of c.topics)modules.set(key(tag),tag)
      for(const it of c.items){
        indexItem(c,it)
        // A foundation can help locate a chapter, but never implies the whole skill.
        for(const term of [it.under,...it.base])if(!terms.get(key(term))?.strong)add(term,title)
      }
    }
    if(titles.size!==chapters.length)throw Error(where+' 的章节重名')
    // Only infer a smaller module where the same-subject terms agree.
    for(const term of terms.values()){
      if(modules.has(term.k)||term.k.length<2||term.titles.size!==1)continue
      const [title]=term.titles
      const options=unique([...modules].filter(([k])=>k.includes(term.k)&&terms.get(k)?.titles.has(title)).map(([,m])=>m))
      if(options.length===1)modules.set(term.k,options[0])
    }
    const bridges=list(source.bridges??[],where+".bridges").map(b=>({
      name:text(b.name,where+'.bridges.name'),body:text(b.body,where+'.bridges.body'),items:list(b.items,where+'.bridges.items',true).map(id=>{
        if(!byId.has(id))throw Error('跨章联系缺少目标')
        return byId.get(id).name
      })
    }))
    // Some links are also complete, independently practicable problems. Keep
    // their dependencies as skills, outside the textbook's chapter count.
    const cross=[]
    for(const [under,lead] of Object.entries(source.bridgeGroups||{})){
      const c={title:'跨章重点',topics:[under],lead,cross:true}
      const group=source.bridges.filter(b=>b.under===under)
      if(!group.length||!lead)throw Error('请核实跨章重点分组')
      cross.push({under,count:group.length})
      add(under,c.title,'',true)
      for(const b of group)indexItem(c,{...b,base:b.items.map(id=>byId.get(id).name)})
    }
    if(cross.length&&source.bridges.some(b=>!byId.has(b.id)))throw Error('跨章重点缺少分组')
    const extra=source.supplement?chapter(source.supplement,'supplement'):null
    if(extra){
      for(const it of extra.items)indexItem(extra,it)
    }
    // Use complete anchors. A shorter word contained in a longer match adds no evidence.
    const anchors=[...terms.values()].filter(t=>t.titles.size===1 &&
      (t.strong || t.k.length>=4)).sort((a,b)=>b.k.length-a.k.length)
    const directory = chapters.map(c=>({chapter:c.title,...(c.book?{book:c.book,unit:c.unit}:{}),count:c.items.length}))
    // Volumes and broad topics are lookup scopes, never new study targets.
    const ranges=new Map()
    for(const [title,ids] of Object.entries(source.ranges||{})){
      list(ids,where+'.ranges.'+title,true)
      const selected=chapters.filter(c=>ids.includes(c.id))
      if(!selected.length||selected.length!==ids.length)throw Error('学科范围缺少章节 '+title)
      ranges.set(key(title),selected)
    }
    for(const book of unique(chapters.map(c=>c.book))){
      const part=chapters.filter(c=>c.book===book)
      ranges.set(key(book),part)
      for(const c of part){
        if(c.unit)ranges.set(key(book+c.unit),[c])
        ranges.set(key(book+c.title),[c])
      }
    }
    // Expand compact JSON shorthand once. Stable IDs survive moves and renames.
    const canonical=c=>({...c,unit:c.unit||undefined,items:c.items.map(i=>({...i,body:i.body||undefined}))})
    originals.set(subject,{...source,chapters:chapters.map(canonical),...(extra?{supplement:canonical(extra)}:{})})
    bySubject.set(subject,{chapters,rows,anchors,terms,bridges,cross,byName,directory,modules,ranges,guide,extra})
  }
  function classify(subject,name,topics=[]){
    const db=bySubject.get(subject)
    if(!db)return
    const match=(text,scope=false)=>{
      const value=key(text)
      if(!value)return []
      const range=db.ranges.get(value)
      if(range?.length>1)return []
      if(range?.length===1&&!db.terms.has(value))return [db.terms.get(key(range[0].title))]
      const direct=db.terms.get(value)
      if(direct?.titles.size===1&&(direct.strong||!scope))return [direct]
      if(direct?.titles.size>1&&data[subject]?.ranges)return []
      const found=[]
      for(const anchor of db.anchors){
        if(anchor.k.length<3)continue
        if(!value.includes(anchor.k)||found.some(a=>a.k.includes(anchor.k)))continue
        found.push(anchor)
      }
      return found
    }
    const own=match(name), scope=topics.flatMap(t=>match(t,true))
    const exact=db.byName.get(key(name))
    const context=scope.length?scope:own
    const selected=exact?[exact.c.title]:unique(context.flatMap(t=>[...t.titles]))
    if(!selected.length)return
    const applicable=[...own,...scope].filter(t=>selected.some(ch=>t.titles.has(ch)))
    const focus=exact?[exact.name]:unique(applicable.flatMap(t=>t.focus.size===1?[...t.focus]:[]))
    const modules=unique([...focus.map(x=>db.byName.get(key(x)).it.under),...applicable.map(t=>db.modules.get(t.k))])
    return {chapters:selected,...(modules.length?{modules}:{}),...(focus.length?{focus}:{}),...(exact&&normalize(name)===normalize(exact.name)?{sameName:true}:{})}
  }
  // Resolve at read time from the current revision and the original step's own topic.
  // This allows future curriculum updates to re-index the same records without migrations.
  function classifyView(view){
    const latest=new Map()
    for(const e of view.timeline||[])for(const step of e.marks){
      if(step.topic)latest.set(e.subject+'\0'+step.name,step.topic)
    }
    for(const p of view.items){
      const name=(p.dimension==='知识点'?'知识·':'')+p.name
      const topics=p.refs.filter(r=>r.id.startsWith('scope/')).map(r=>r.topic)
      if(!topics.length)topics.push(latest.get(p.subject+'\0'+name))
      const group=classify(p.subject,name,topics)
      if(group)p.group=group
    }
    return view
  }
  function connect(node,link){
    const k=n=>normalize('知识·'+plain(n))
    for(const [s,db] of bySubject){
      // Create every focus first so referenced skills resolve regardless of input order.
      for(const {c,it} of db.rows)node(s,it.name,c.title)
      for(const {c,it,tags} of db.rows){
        const parent=node(s,k(it.under),c.title),point=node(s,it.name,c.title)
        link(parent,point,'包含')
        point.frame={chapter:c.title,book:c.book,unit:c.unit,under:it.under,body:it.body,tags,
          ...(it.round?{round:it.round.map(n=>db.guide[n-1].label)}:{}),
          ...(c===db.extra?{lead:c.lead}:{}),
          ...(it.lab?{lab:it.lab}:{}),...(c.cross?{lead:c.lead}:{})}
        for(const name of it.base){
          // Keep existing skill nodes as skills instead of creating a knowledge twin.
          const base=node(s,normalize(name),c.title,true)||node(s,k(name),c.title)
          link(point,base,'前置','应用')
        }
      }
    }
  }
  function reader(view){
    classifyView(view)
    view.curriculum=[...bySubject].map(([subject,db])=>({
      subject,bridges:db.bridges,...(db.guide.length?{guide:db.guide}:{}),chapters:db.chapters.map(({book,unit,title,map,lead,aside,option})=>({book,unit,title,map,lead,aside,option}))
    }))
    return view
  }
  function search(subject,{keyword,offset=0,limit=8,full=false,forEdit=false}={},view){
    const db=bySubject.get(subject)
    if(!db)return {subject,configured:false,subjects:[...bySubject.keys()],chapters:[],items:[],total:0,
      note:'该学科尚未接入框架，仍可按个人学习记录复习。'}
    const q=db.guide.length?key(keyword).replace(/^一轮(?:书|复习)?第?([一二三四五六七八九十0-9]+)章$/,'一轮第$1章'):key(keyword)
    const info={subject,configured:true,level:'知识与练习框架',
      note:'按需选题和归纳，目录不代表已学、掌握或到期。结合实际进度自主命题。'}
    if(!q){
      if(view)throw Error('请指定要核对个人重点的关键词')
      return {...info,chapters:db.directory,...(db.cross.length?{cross:db.cross}:{}),
        ...(db.guide.length?{index:'可查一轮目录及对应章节。'}:{})}
    }
    if(db.guide.length&&['一轮','一轮书','一轮目录','一轮书目录'].includes(q))
      return {...info,guide:db.guide.map(({label,title})=>({label,title}))}
    const chapter=db.chapters.find(c=>key(c.title)===q)
    const range=db.ranges.get(q)
    const bridge=db.bridges.find(b=>key(b.name)===q)
    const match=classify(subject,keyword)
    const matches=word=>key(word).includes(q)
    const byModule=db.rows.filter(r=>r.it&&key(r.it.under)===q)
    let chosen=db.rows.filter(r=>chapter?r.c===chapter:range?range.includes(r.c):bridge?bridge.items.includes(r.name):byModule.length?byModule.includes(r):
      r.words.some(matches)||matches(r.c.title)||match?.focus?.includes(r.name))
    if(!chosen.length&&match?.modules)chosen=db.rows.filter(r=>match.modules.includes(r.it?.under))
    const fallback=!chosen.length&&match
    if(fallback)chosen=db.rows.filter(r=>match.chapters.includes(r.c.title))
    const exact=db.byName.get(q)
    const section=db.guide.find(g=>key(g.label)===q||key(g.alias)===q||
      (!chapter&&!range&&key(g.title)===q))
    if(section)chosen=db.rows.filter(r=>r.tags?.includes(section.label))
      .sort((a,b)=>Number(b.it.under===section.title)-Number(a.it.under===section.title))
    // Only explicit requests for extensions or their own terms surface them.
    if(db.extra)chosen=chosen.filter(r=>r.c!==db.extra||key(db.extra.title)===q||
      [r.name,...r.tags].some(w=>key(w)===q))
    if(exact)chosen=[exact]
    const names=new Set(fallback&&!section&&!exact?[]:chosen.map(r=>r.name))
    const groups=unique(chosen.map(r=>r.c))
    const whole=groups.filter(c=>c===chapter||range?.includes(c)||c.topics.some(s=>key(s)===q)).map(c=>c.title)
    const personalMatch=word=>range?db.ranges.get(key(word))?.every(c=>range.includes(c)):matches(word)
    const personal=[]
    if(view)for(const p of classifyView(view).items){
      if(p.subject!==subject)continue
      if(!personalMatch(p.name)&&!p.refs.some(r=>r.id.startsWith('scope/')&&personalMatch(r.topic))&&
         !p.group?.chapters.some(t=>whole.includes(t))&&!p.group?.modules?.some(personalMatch)&&!p.group?.focus?.some(n=>names.has(n)))continue
      personal.push({name:(p.dimension==='知识点'?'知识·':'')+p.name,
        ...(p.group||{chapters:[]}),phase:p.phase,status:p.status,mode:p.mode,due:p.due})
    }
    const end=offset+Math.min(Math.max(limit,1),12)
    const results=chosen.slice(offset,end)
    const items=results.map(({c,name,it})=>({chapter:c.title,name,...(it?{under:it.under}:{}),
      ...(full&&it?{body:it.body,base:it.base,...(it.lab?{lab:it.lab}:{})}:{})}))
    const extra={}
    if(forEdit){
      extra.details=results.map(({it})=>({name:it.name,tags:it.tags||[],keywords:it.keywords||[],round:it.round||[],
        ...(it.items?{links:it.items.map(id=>db.rows.find(r=>r.it.id===id)?.name)}:{})}))
      if(chapter)extra.chapterInfo={topics:chapter.topics,aliases:data[subject].aliases?.[chapter.title]||[]}
    }
    if(full){
      extra.overview=unique(results.map(r=>r.c)).map(({book,unit,title,lead,map,aside,option,cross,topics})=>
        ({book,unit,title,lead,map,aside,option,...(cross?{under:topics[0]}:{})}))
      extra.bridges=db.bridges.filter(b=>bridge?b===bridge:results.some(r=>b.items.includes(r.name)))
    }
    if(view)Object.assign(extra,{personal:personal.slice(offset,end),personalTotal:personal.length})
    return {...info,items,total:chosen.length,...extra,...(end<Math.max(chosen.length,personal.length)?{nextOffset:end}:{})}
  }
  return {original:s=>originals.get(s)||null,subjects:[...bySubject.keys()],classify,classifyView,reader,connect,search}
}
