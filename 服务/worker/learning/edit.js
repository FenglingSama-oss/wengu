// One private, immutable snapshot per changed subject and revision. Never writes learning tables.
export function createFrameworkEditor(catalog) {
  const str = (maxLength,description) => ({type:'string',maxLength,...(description?{description}:{})})
  const list = description => ({type:'array',items:str(80),maxItems:40,description})
  const revision = {type:'integer',minimum:0,maximum:2147483646}
  const acts = ['add_chapter','update_chapter','remove_chapter','add_item','update_item','remove_item',
    'add_bridge','update_bridge','remove_bridge','remove_subject']
  const fields = {
    subject:str(36,'学科原名。新科从 add_chapter 开始。'),
    expectedRevision:{...revision,description:'先用 study_framework 查该科的 revision，原版或从未创建为 0。'},
    changes:{type:'array',minItems:1,maxItems:24,description:'同科按顺序一次提交。先建章再加重点。仅给需修改的字段，列表整体替换，清空用 []。',items:{
      type:'object',additionalProperties:false,required:['action'],properties:{
        action:{type:'string',enum:acts},
        chapter:str(100,'章节原名。add_item 必填，update_item 可传要移到的章。'),
        name:str(80,'重点或跨章联系的精确名称，改名时填旧名。知识点可用“知识·名称”。'),
        newName:str(100,'改名时的新章名或新重点名。'),
        book:str(80),unit:str(60),lead:str(500),map:str(1200),aside:str(500),option:str(500),
        topics:list('章内主题'),aliases:list('章节的其他叫法'),
        under:str(80,'所属主题，新增时默认章名。跨章重点使用已有分组。'),
        body:str(1600,'练习思路或跨章联系说明，新增重点或联系时必填。'),
        base:list('前置知识或方法'),tags:list('检索和归类词'),keywords:list('仅检索用词'),
        links:list('跨章联系引用的同科章内重点原名'),
        round:{type:'array',items:{type:'integer',minimum:1},maxItems:40,description:'已有一轮目录的章号。'},
        labName:str(80,'实验名称'),labBody:str(800,'实验说明'),clearLab:{type:'boolean'}
      }
    }},
    restoreRevision:{...revision,description:'恢复该科指定历史版本，0 为内置初始状态。与 changes 二选一。'},
    preview:{type:'boolean',description:'true 只检查并预览，不写入。'}
  }
  const clean=s=>typeof s==='string'&&s.trim().length>0&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]|data:|https?:\/\/|base64,/i.test(s)
  const label=s=>s.trim().replace(/\s+/g,' ')
  const key=s=>catalog.normalize(s).replace(/^知识·/,'').normalize('NFKC').toLowerCase().replace(/图象/g,'图像').replace(/−/g,'-').replace(/[\s、，,。·“”]/g,'')
  const copy=x=>JSON.parse(JSON.stringify(x))
  const own=(obj,k)=>Object.hasOwn(obj,k)?obj[k]:undefined
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  const unique=xs=>[...new Set(xs)]
  const required=(x,k)=>{if(x[k]===undefined)throw Error('缺少 '+k);return x[k]}
  const chapterFields=['book','unit','lead','map','aside','option','topics']
  const itemFields=['under','body','tags','keywords','round','labName','labBody','clearLab']
  const allowed={
    add_chapter:['chapter','aliases',...chapterFields], update_chapter:['chapter','newName','aliases',...chapterFields],
    remove_chapter:['chapter'],add_item:['chapter','name','base',...itemFields],
    update_item:['chapter','name','newName','base',...itemFields],remove_item:['name','chapter'],
    add_bridge:['name','links',...itemFields],update_bridge:['name','newName','links',...itemFields],
    remove_bridge:['name'],remove_subject:[]
  }
  function prepare(change) {
    const op=change.action
    if(!acts.includes(op))throw Error('请核对框架操作类型')
    for(const [k,v] of Object.entries(change)){
      if(k==='action')continue
      if(!allowed[op].includes(k))throw Error('本操作不支持 '+k)
      if(typeof v==='string'){
        if(!clean(v))throw Error('框架只收简短学习文本，请核对 '+k)
        change[k]=label(v)
      }else if(Array.isArray(v)&&k!=='round'){
        if(v.some(x=>!clean(x)))throw Error('请核对列表内容 '+k)
        change[k]=unique(v.map(label))
      }
    }
    return change
  }
  const sections=d=>[...d.chapters,...(d.supplement?[d.supplement]:[])]
  const entries=d=>sections(d).flatMap(ch=>ch.items.map(item=>({ch,item})))
  const allNames=d=>[...entries(d).map(r=>r.item.name),...(d.bridges||[]).map(b=>b.name)]
  function checkName(d,name,current) {
    if(name===undefined)return
    if(!key(name)||name.length>80||catalog.normalize(name)!==name)throw Error('请使用规范的重点名称，最多 80 字。可用 '+catalog.normalize(name))
    if(allNames(d).some(n=>n!==current&&key(n)===key(name)))throw Error('同科已有同名重点或联系，请用原名修改。')
  }
  const chapter=(d,title)=>{
    const ch=sections(d).find(c=>c.title===title)
    if(!ch)throw Error('没有此章节，请按目录原名指定或先建章。')
    return ch
  }
  const assign=(target,op,keys)=>{for(const k of keys)if(op[k]!==undefined)target[k]=op[k]}
  function fill(item,op,d){
    if(op.newName)item.name=op.newName
    assign(item,op,['under','body','base','tags','keywords','round'])
    if(op.round?.some(n=>!d.roundTitles?.[n-1]))throw Error('一轮目录没有对应章号')
    if(op.clearLab){
      if(op.labName||op.labBody)throw Error('请勿同时清除和设置实验')
      delete item.lab
    }else if(op.labName||op.labBody){
      item.lab={name:op.labName||item.lab?.name,body:op.labBody||item.lab?.body}
      if(!item.lab.name||!item.lab.body)throw Error('新增实验需提供 labName 和 labBody')
    }
  }
  function apply(d,op,impact){
    const {action,name,newName}=op
    if(action==='remove_subject'){
      if(!d)throw Error('此学科尚无框架')
      impact.push('移除该科目录及关联。个人记录不变。')
      return null
    }
    if(!d&&action==='add_chapter')d={chapters:[],graph:null}
    if(!d)throw Error('此科还没有框架，请先用 add_chapter 添加章节')
    if(action.endsWith('_chapter')){
      const title=required(op,'chapter'),dest=newName||title
      if(!key(dest)||['跨章重点','__proto__','prototype','constructor'].includes(dest))throw Error('请换用明确章名')
      if(sections(d).some(c=>(action==='add_chapter'||c.title!==title)&&key(c.title)===key(dest)))throw Error('同科已有此章节')
      let ch
      if(action==='add_chapter'){
        ch={id:'chapter-'+crypto.randomUUID(),title,topics:[],items:[]}
        d.chapters.push(ch)
      }else ch=chapter(d,title)
      if(action==='remove_chapter'){
        if(ch===d.supplement)delete d.supplement
        else d.chapters.splice(d.chapters.indexOf(ch),1)
        if(d.aliases)delete d.aliases[title]
        for(const [range,ids] of Object.entries(d.ranges||{})){
          d.ranges[range]=ids.filter(id=>id!==ch.id)
          if(!d.ranges[range].length)delete d.ranges[range]
        }
        impact.push('移除「'+title+'」及 '+ch.items.length+' 个章内重点')
        return d
      }
      if(newName&&newName!==title){
        ch.title=newName
        if(d.aliases&&Object.hasOwn(d.aliases,title)){
          d.aliases[newName]=d.aliases[title]
          delete d.aliases[title]
        }
        ch.topics=ch.topics.map(t=>t===title?newName:t)
        for(const i of ch.items)if(i.under===title)i.under=newName
      }
      assign(ch,op,chapterFields)
      if(op.aliases)(d.aliases??={})[dest]=op.aliases
      return d
    }
    required(op,'name')
    checkName(d,action.startsWith('add_')?name:newName,action.startsWith('add_')?undefined:name)
    const bridge=d.bridges?.find(it=>it.name===name)
    if(action.endsWith('_bridge')||bridge){
      if(action.endsWith('_item'))throw Error('这是跨章联系，请使用 update_bridge 或 remove_bridge')
      if(!bridge&&action!=='add_bridge')throw Error('找不到指定的跨章联系')
      if(action==='remove_bridge'){
        d.bridges.splice(d.bridges.indexOf(bridge),1)
        return d
      }
      const it=bridge||{id:'bridge-'+crypto.randomUUID(),name}
      if(!bridge){required(op,'body');required(op,'links');(d.bridges??=[]).push(it)}
      if(op.links){
        if(!op.links.length)throw Error('跨章联系需要引用重点')
        const byName=new Map(d.chapters.flatMap(c=>c.items.map(x=>[x.name,x.id])))
        it.items=op.links.map(n=>{
          if(!byName.has(n))throw Error('跨章联系缺少章内重点「'+n+'」')
          return byName.get(n)
        })
      }
      fill(it,op,d)
      if(d.bridgeGroups&&!own(d.bridgeGroups,it.under))throw Error('请用已有跨章分组 '+Object.keys(d.bridgeGroups).join('、'))
      if(!d.bridgeGroups&&['under','tags','keywords','round','labName','labBody'].some(k=>k in op))
        throw Error('本学科的跨章联系仅使用名称、说明和引用重点')
      return d
    }
    if(action==='add_item'){
      const ch=chapter(d,required(op,'chapter'))
      required(op,'body')
      const it={id:'item-'+crypto.randomUUID(),name,under:op.under||ch.title,base:[]}
      fill(it,op,d)
      ch.items.push(it)
      return d
    }
    const found=entries(d).find(({item})=>item.name===name)
    if(!found)throw Error('找不到此重点，请查询后沿用精确原名')
    const {ch,item}=found
    if(action==='remove_item'){
      if(op.chapter&&ch.title!==op.chapter)throw Error('重点所属章节不匹配')
      ch.items.splice(ch.items.indexOf(item),1)
      return d
    }
    if(op.chapter&&op.chapter!==ch.title){
      const target=chapter(d,op.chapter)
      ch.items.splice(ch.items.indexOf(item),1)
      target.items.push(item)
      if(!op.under&&item.under===ch.title)item.under=target.title
    }
    fill(item,op,d)
    return d
  }
  function finish(d,impact){
    if(!d)return
    const ids=new Set(d.chapters.flatMap(c=>c.items.map(i=>i.id)))
    if(d.bridges)d.bridges=d.bridges.filter(b=>{
      const valid=b.items.filter(id=>ids.has(id))
      if(valid.length!==b.items.length)impact.push((valid.length?'缩减关联「':'移除无引用的关联「')+b.name+'」')
      b.items=valid
      return valid.length
    })
    if(d.bridgeGroups){
      for(const group of Object.keys(d.bridgeGroups))if(!d.bridges.some(b=>b.under===group))delete d.bridgeGroups[group]
      if(!Object.keys(d.bridgeGroups).length)delete d.bridgeGroups
    }
  }
  const table='wengu_framework_versions'
  async function run(db,sql,...args){
    const [r]=await db.batch([db.prepare(sql).bind(...args)])
    if(!r?.success)throw Error('框架版本未能确认，请先重新查询。')
    return r
  }
  async function current(db,owner,subject,version){
    if(version===0)return null
    const suffix=version===undefined?' ORDER BY revision DESC LIMIT 1':' AND revision=?'
    const r=await run(db,'SELECT revision,snapshot,request_tag,summary FROM '+table+' WHERE owner=? AND subject=?'+suffix,
      owner,subject,...(version===undefined?[]:[version]))
    if(version!==undefined&&!r.results.length)throw Error('该科没有这个历史版本')
    return r.results[0]||null
  }
  function decode(s,row){
    return !row||row.snapshot==='base'?catalog.original(s):catalog.upgrade(s,JSON.parse(row.snapshot))
  }
  async function latest(db,owner,columns) {
    // One consistent read. The owner and the revision are part of every join key.
    const sql='SELECT v.subject,v.revision,'+columns+' FROM '+table+' v JOIN '+
      '(SELECT subject,MAX(revision) AS rev FROM '+table+' WHERE owner=? GROUP BY subject) h '+
      'ON h.subject=v.subject AND v.revision=h.rev WHERE v.owner=? ORDER BY v.subject'
    return (await run(db,sql,owner,owner)).results
  }
  async function overrides(db,owner) {
    const rows=await latest(db,owner,'v.snapshot')
    return Object.fromEntries(rows.filter(r=>r.snapshot!=='base').map(r=>[r.subject,JSON.parse(r.snapshot)]))
  }
  async function resolve(db,owner,subject) {
    const row=await current(db,owner,subject)
    const data=decode(subject,row)
    const active=!row||row.snapshot==='base'?catalog:catalog.resolve({[subject]:data},subject)
    return {active,configured:!!data,revision:row?.revision||0}
  }
  async function read(db,owner,a,personal) {
    const {subject,keyword,forEdit,history}=a
    if(!subject){
      if(keyword||history||a.includePersonal||forEdit)throw Error('请先指定学科')
      const subjects=new Map(catalog.subjects.map(s=>[s,{subject:s,revision:0,configured:true}]))
      for(const r of await latest(db,owner,"v.snapshot='null' AS removed,v.snapshot='base' AS original")){
        subjects.set(r.subject,{subject:r.subject,revision:r.revision,configured:r.original?!!catalog.original(r.subject):!r.removed})
      }
      return {subjects:[...subjects.values()],note:'可用 edit_framework 增删改，框架与个人记录分开。'}
    }
    if(history){
      if(keyword||a.includePersonal||forEdit)throw Error('查版本时只指定学科和分页')
      const size=a.limit||8,offset=a.offset||0
      const rows=(await run(db,'SELECT revision,summary,created_at FROM '+table+
        ' WHERE owner=? AND subject=? ORDER BY revision DESC LIMIT ? OFFSET ?',owner,subject,size+1,offset)).results
      return {subject,history:rows.slice(0,size).map(r=>({revision:r.revision,summary:r.summary,time:new Date(r.created_at).toISOString()})),
        ...(rows.length>size?{nextOffset:offset+size}:{}),note:'按新到旧排列。用 restoreRevision 恢复指定版本，0 为初始状态。'}
    }
    if(a.includePersonal&&!keyword)throw Error('请指定要核对个人重点的关键词')
    const {active,revision,configured}=await resolve(db,owner,subject)
    if(!configured)return {subject,revision,configured,chapters:[],note:'本学科没有启用框架，可从 add_chapter 开始。个人档案不受影响。'}
    const view=a.includePersonal?await personal():undefined
    const out=active.framework.search(subject,{...a,full:a.full||forEdit},view)
    return {...out,revision,configured}
  }

  async function edit(db,owner,a,imported){
    const {subject,expectedRevision,restoreRevision,preview=false}=a
    if(!clean(subject)||subject.startsWith("高中")||['__proto__','prototype','constructor'].includes(subject))throw Error('请核对学科名')
    const changes=a.changes?.map(prepare)
    if([restoreRevision!==undefined,!!changes,!!imported].filter(Boolean).length!==1||changes?.length===0)throw Error('请提供非空 changes 或 restoreRevision，二选一')
    if(changes?.length>1&&changes.some(c=>c.action==='remove_subject'))throw Error('删除整科需单独操作')
    if(restoreRevision!==undefined&&restoreRevision>=expectedRevision)throw Error('请指定较早的版本')
    const signature=JSON.stringify({changes,restoreRevision,imported},(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
      Object.fromEntries(Object.entries(v).sort(([x],[y])=>x.localeCompare(y))):v)
    if(new TextEncoder().encode(signature).length>(imported?610000:100000))throw Error('单次改动过长，请分批提交')
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature))
    const tag=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
    function retry(row){
      if(!preview&&row?.revision===expectedRevision+1&&row.request_tag===tag)
        return {subject,saved:true,duplicate:true,revision:row.revision,summary:row.summary}
      throw Error('框架版本已变化，未覆盖。先用 study_framework 重新核对该科和目标。')
    }
    const row=await current(db,owner,subject)
    const revision=row?.revision||0
    if(revision!==expectedRevision)return retry(row)
    const prev=decode(subject,row)
    const impact=[]
    let next,summary,snapshot
    if(imported){
      next=imported
      snapshot=JSON.stringify(next)
      summary='导入框架包 · '+subject
    }else if(restoreRevision!==undefined){
      const target=await current(db,owner,subject,restoreRevision)
      next=decode(subject,target)
      snapshot=target?.snapshot||'base'
      summary='恢复到版本 '+restoreRevision
    }else{
      next=copy(prev)
      for(const change of changes)next=apply(next,change,impact)
      finish(next,impact)
      const verbs={add:'添加',remove:'移除',update:'修改'}
      summary=changes.map(c=>verbs[c.action.split('_')[0]]+(c.name||c.chapter||subject)+(c.newName?' → '+c.newName:'')).join('、').slice(0,320)
      snapshot=JSON.stringify(next)
    }
    if(new TextEncoder().encode(snapshot).length>600000)throw Error('本学科框架过大，请精简后重试。')
    // Validate the whole derived index (including bridge references) before any mutation.
    if(next)catalog.resolve({[subject]:next},subject)
    const changed=!same(prev,next)
    const receipt={subject,revision,summary,changed,impact,configured:!!next,
      chapters:next?.chapters.length||0,items:next?entries(next).length:0,bridges:next?.bridges?.length||0}
    if(preview||!changed)return {...receipt,saved:false,preview}
    const result=await run(db,'INSERT INTO '+table+' (owner,subject,revision,snapshot,summary,request_tag,created_at) '+
      'VALUES (?,?,?,?,?,?,?) ON CONFLICT(owner,subject,revision) DO NOTHING',
      owner,subject,revision+1,snapshot,summary,tag,Date.now())
    if(result.meta?.changes!==1)return retry(await current(db,owner,subject))
    return {...receipt,saved:true,revision:revision+1,previousRevision:revision,
      note:'框架已更新，未变更个人记录或复习日期。撤销时恢复 previousRevision。'}
  }
  async function inspect(db,owner,subject){
    const row=await current(db,owner,subject)
    return {revision:row?.revision||0,data:decode(subject,row)}
  }
  return {fields,read,edit,overrides,resolve,inspect}
}