// Single-subject transport. Only framework data passes this boundary.
export function createPackageService(catalog,editor){
 const bad=message=>{throw Error(message)}
 const validName=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=36&&
   !/^(?:高中|__proto__$|constructor$|prototype$)|[\x00-\x1f]|https?:|data:|base64,|\s\s/i.test(s)
 function object(x,keys){
   if(!x||typeof x!=='object'||Array.isArray(x))bad('框架格式不正确')
   for(const k of Object.keys(x)){
     if(['__proto__','prototype','constructor'].includes(k)||keys&&!keys.split(' ').includes(k))
       bad('包含不支持的字段，请仅导入框架内容')
   }
   return x
 }
 function list(a,max=3000){
   if(!Array.isArray(a)||a.length>max)bad('列表缺失或过长')
   return a
 }
 function text(s,n=2400){
   if(typeof s!=='string'||!s.trim()||s.length>n||/[\x00-\x08\x0b\x0c\x0e-\x1f]|data:|https?:\/\/|base64,/i.test(s))bad('请检查框架文本、名称或长度')
   return s
 }
 const labels=a=>list(a).forEach(s=>text(s,120))
 const id=v=>Number.isSafeInteger(v)?v:text(v,120)
 function validate(d,legacy){
   object(d,'chapters aliases ranges bridges bridgeGroups roundTitles supplement graph')
   const ids=new Set(),chapterIds=new Set(),titles=new Set()
   function register(set,value){
     if(set.has(value))bad('存在重复名称或编号')
     set.add(value)
   }
   if(d.roundTitles)labels(d.roundTitles)
   function item(it,bridge=false){
     object(it,'id name under body tags keywords round lab '+(bridge?'items':'base'))
     text(it.name,80)
     if(it.id!==undefined)register(ids,id(it.id))
     if(it.under!==undefined)text(it.under,100)
     if(it.body!==undefined)text(it.body)
     for(const k of ['tags','keywords'])if(it[k]!==undefined)labels(it[k])
     if(it.lab!==undefined){
       object(it.lab,'name body')
       text(it.lab.name,100);text(it.lab.body)
     }
     if(it.round!==undefined)for(const n of list(it.round))if(!Number.isSafeInteger(n)||n<1||!d.roundTitles?.[n-1])bad('复习目录编号不正确')
     if(bridge){
       if(!it.items?.length)bad('跨章联系缺少重点')
       list(it.items).forEach(id)
       text(it.body)
     }else labels(it.base)
   }
   function chapter(ch,i){
     object(ch,'title id book unit lead map aside option topics items')
     register(titles,text(ch.title,100))
     if(legacy&&ch.id===undefined)ch.id=i+1
     if(ch.id!==undefined)register(chapterIds,id(ch.id))
     for(const k of ['book','unit','lead','map','aside','option'])if(ch[k]!==undefined)text(ch[k])
     if(legacy)ch.topics??=[]
     labels(ch.topics)
     ch.items=list(ch.items).map((v,j)=>{
       const it=legacy&&typeof v==='string'?{name:v}:v
       if(legacy){
         object(it)
         it.id??='@'+i+'/'+j
         it.under??=ch.title
         it.base??=[]
         it.body??=it.name
         if(!ch.topics.includes(it.under))ch.topics.push(it.under)
       }
       item(it)
       if(it.id===undefined||!it.body||!it.under)bad('重点缺少编号、主题或说明')
       return it
     })
   }
   list(d.chapters,300).forEach(chapter)
   if(d.supplement!==undefined)chapter(d.supplement,d.chapters.length)
   for(const b of list(d.bridges??[]))item(b,true)
   for(const [k,v] of Object.entries(object(d.aliases??{}))){text(k,100);labels(v)}
   for(const [k,v] of Object.entries(object(d.ranges??{}))){text(k,100);list(v).forEach(id)}
   for(const [k,v] of Object.entries(object(d.bridgeGroups??{}))){text(k,100);text(v)}
   if(d.graph!=null){
     const g=object(d.graph,'sets guidance sections foundations associations')
     for(const k of ['sets','sections','foundations','associations'])for(const row of list(g[k])){
       if(row.length<2)bad('知识关系缺少节点')
       labels(row)
     }
     for(const [k,v] of Object.entries(object(g.guidance))){text(k,150);text(v)}
   }else d.graph=null
   return d
 }
 const describe=d=>({chapters:d.chapters.length,points:d.chapters.reduce((n,c)=>n+c.items.length,0)})
 async function manage(db,owner,a){
   object(a,'action subject revision file preview')
   const {action,subject,revision,file,preview}=a
   if(action==='list'){
     const {subjects}=await editor.read(db,owner,{})
     for(const s of Object.keys(catalog.presets))if(!subjects.some(r=>r.subject===s))subjects.push({subject:s,configured:false,revision:0})
     return {subjects:subjects.map(r=>({...r,preset:Object.hasOwn(catalog.presets,r.subject)}))}
   }
   if(!validName(subject))bad('请核对学科名')
   const {revision:current,data}=await editor.inspect(db,owner,subject)
   if(action==='export'){
     if(!data)bad('该科尚未安装')
     return {format:'wengu/1',subject,framework:data}
   }
   if(!Number.isSafeInteger(revision)||revision!==current)bad('版本已变化，请刷新框架包列表')
   if(typeof preview!=='boolean')bad('请先预览')
   const args={subject,expectedRevision:revision,preview}
   let imported
   if(action==='install'&&Object.hasOwn(catalog.presets,subject))imported=catalog.presets[subject]
   else if(action==='import'){
     if(file?.format==='wengu/1'){
       object(file,'format subject framework')
       if(file.subject!==subject)bad('学科与框架包不一致')
       imported=validate(file.framework,false)
     }else{
       if(Object.keys(object(file)).length!==1||!Object.hasOwn(file,subject))bad('请选择单科框架包')
       imported=validate(file[subject],true)
     }
   }else if(action==='remove')args.changes=[{action:'remove_subject'}]
   else if(action==='undo'&&revision>0)args.restoreRevision=revision-1
   else bad('此操作不可用')
   const result=await editor.edit(db,owner,args,imported)
   return {...result,before:data?describe(data):null}
 }
 return async(req,db,owner)=>{
   const reply=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'private, no-store'}})
   if(req.method!=='POST'||req.headers.get('x-wengu-pack')!=='1'||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||'')||
      (req.headers.has('sec-fetch-site')&&req.headers.get('sec-fetch-site')!=='same-origin')||
      (req.headers.has('origin')&&req.headers.get('origin')!==new URL(req.url).origin))return reply({error:'请从温故档案页操作'},403)
   try{
     if(Number(req.headers.get('content-length'))>1600000)bad('文件过大')
     const bytes=await req.arrayBuffer()
     if(bytes.byteLength>1600000)bad('文件过大')
     return reply(await manage(db,owner,JSON.parse(new TextDecoder().decode(bytes))))
   }catch(e){
     const msg=String(e.message)
     return reply({error:/^[\u3400-\u9fff]/.test(msg)?msg.slice(0,150):'无法处理框架包，请核对文件格式并刷新后重试'},400)
   }
 }
}