import { catalog } from './learning/catalog.js'
import { createPackageService } from './learning/packages.js'
import { createFrameworkEditor } from './learning/edit.js'
import { createCorrections } from './learning/corrections.js'
import { createLearning } from './learning/engine.js'
import { learningPage } from './learning/page.js'
import { createNameLookup } from './learning/names.js'
import { createChapterPlan } from './review/chapters.js'
import { createReviewService } from './review/service.js'
import { createActivity } from './review/activity.js'
import { studySummary } from './review/summary.js'
const editor=createFrameworkEditor(catalog)
const packages=createPackageService(catalog,editor)
const activity=createActivity()
const learning=createLearning(catalog)
const corrections=createCorrections(learning)
// The routine path deliberately does not build the archive's display graph.
const reviewService=createReviewService(createLearning({normalize:catalog.normalize,check:()=>null}),createChapterPlan)
const nameLookup=createNameLookup(catalog.normalize)
const str={type:'string'},num={type:'integer'},schema=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
const sourceTypes=['独立作答','订正','提示后完成','变式复练','历史补录','系统验证','待确认','学习反馈']
const steps=['薄弱','看懂','提示','独立','迁移','稳定','待验证']
const transferKinds=['条件','表示方式','任务目标','方法选择']
const bool={type:'boolean'},offset={...num,minimum:0},full={...bool,description:'需要分步详情时才展开。'}
const pageFields={limit:num,offset,full}
const studiedDay={...str,description:'北京时间原学习日 YYYY-MM-DD。'}
const progressFields={
 topic:{...str,maxLength:100},phase:{...str,enum:['在学','学过','预习','未学']},
 targets:{type:'array',items:str,maxItems:12},studiedOn:studiedDay,
 sourceType:{...str,enum:['本人进度','已学材料']}
}
const progress={...schema(progressFields,['topic','phase']),description:'仅附明确变化，默认本人进度。'}
const relationTypes=['前置','包含','应用','关联']
const nameChoices={type:'array',maxItems:18,description:'仅收到 nameCandidates 时，由你结合当前对话判断并按原参数重交。use 填等价旧名，不确定填原名。仅跨情境同义才记住。',items:schema({
 name:{...str,maxLength:84},use:{...str,maxLength:84},remember:bool
},['name','use'])}
const stepFields={
 topic:{...str,maxLength:100,description:'本步确实练到已知章节时可附 progress 中的章节原名。不会改变进度。'},
 name:str,status:{type:'string',enum:steps.filter(t=>!['迁移','稳定'].includes(t))},evidence:{...str,description:'分步记实际表现，区分自纠与提示。仅本步未借助提示才算独立。新难点单列，原因不明保留事实。'},
 first:{...bool,description:'仅在唯一确定的首个薄弱步骤上标 true。'},
 pitfall:{...str,maxLength:80,description:'仅对后续出题有用时，简记本步易漏的条件或易混区别。勿给个人贴标签，偶发笔误略过。'},
 unaided:{...bool,description:'整题有提示或结果不明时，已确认独立做对的步骤标 true 并写依据。'},
 training:{...str,enum:['低','常规','高'],description:'继续单独练这一步的收益，常规可省略。'},
 important:{...bool,description:'对后续理解或独立得分长期重要时标明。'},
 natural:{...bool,description:'其他任务中自然独立用到本步时标明。'},reason:{...str,maxLength:120}
}
const learningFields={
 sourceType:{...str,enum:sourceTypes,description:'有手写等解答时按实际作答来源填，纯自述用学习反馈。来源不明不认定独立。'},
 skills:{type:'array',maxItems:6,description:'同次合并，沿用知识·名称或能力短名。综合练习可直接记整体能力和实际表现，沿用复习目标原名，只另列值得复习的步骤。会子步骤不代表独立完成整体。只看清部分时逐步判断。等价写法认可。',items:schema(stepFields,['name','status','evidence'])},
 progress
}
function validSteps(x){
 if(!Array.isArray(x)||x.length>6)throw Error('每次记录至多六个关键步骤')
 const seen=new Set()
 for(const p of x){
 // Older clients can still replay validated relations, without advertising them for new writes.
 if(!p||Object.keys(p).some(k=>!['related','transfer','effort','slip'].includes(k)&&!Object.hasOwn(stepFields,k))||!steps.includes(p.status)||
 [p.name,p.evidence].some(v=>typeof v!=='string'||!v.trim()||/data:image|base64,/i.test(v))||p.name.length>80||p.evidence.length>400||!stepName(p.name).replace(/^知识·/,'').trim()||seen.has(stepKey(p.name)))throw Error('请核对步骤名、表现及证据')
 if(p.topic!==undefined&&(typeof p.topic!=='string'||!p.topic.trim()||p.topic.length>100||/data:|https?:\/\/|base64,/i.test(p.topic)))throw Error('请核实本步对应的章节')
 if(p.pitfall!==undefined&&(typeof p.pitfall!=='string'||!p.pitfall.trim()||p.pitfall.length>80||/data:|https?:\/\/|base64,/i.test(p.pitfall)))throw Error('请简记易错条件')
 if(p.effort!==undefined&&!['轻松','一般','费力'].includes(p.effort)||
    ['slip','unaided'].some(k=>p[k]!==undefined&&typeof p[k]!=='boolean'))throw Error('请核对步骤依据')
 if(p.training!==undefined&&!stepFields.training.enum.includes(p.training)||
    p.natural!==undefined&&typeof p.natural!=='boolean'||p.important!==undefined&&typeof p.important!=='boolean'||
    p.reason!==undefined&&(typeof p.reason!=='string'||!p.reason.trim()||p.reason.length>120||/data:|https?:\/\/|base64,/i.test(p.reason)))throw Error('请核实训练价值与实际运用依据')
 if(p.related!==undefined&&(!Array.isArray(p.related)||p.related.length>6||p.related.some(r=>!r||Object.keys(r).some(k=>!['name','type'].includes(k))||
    !relationTypes.includes(r.type)||typeof r.name!=='string'||!r.name.trim()||r.name.length>80||/data:|https?:\/\/|base64,/i.test(r.name)||
    !stepName(r.name).replace(/^知识·/,'').trim()||stepKey(p.name)===stepKey(r.name))))throw Error('请核实同科知识关联')
 if(p.first!==undefined&&(typeof p.first!=='boolean'||p.first&&p.status!=='薄弱'))throw Error('最早失分只标在确证的薄弱步骤')
 if(x.filter(p=>p?.first===true).length>1)throw Error('最早失分需有唯一依据，无法判断请省略')
 const t=p.transfer
 if(t!==undefined&&(!t||typeof t!=='object'||Array.isArray(t)||!transferKinds.includes(t.kind)||
 Object.keys(t).some(k=>!['comparedTo','kind','basis','independent','reasonValid','sameSession'].includes(k))||
 ['reasonValid','independent','sameSession'].some(k=>typeof t[k]!=='boolean')||
 [t.comparedTo,t.basis].some(s=>typeof s!=='string'||!s.trim()||s.length>400||/data:image|base64,/i.test(s))))throw Error('请核实迁移对照和前次独立事件编号')
 seen.add(stepKey(p.name))
 }
}
const newAttempt={...bool,description:'根据本次对话确认另做一次或订正时才传 true，并用新标识。重发沿用原日期和原标识。'}
const distinctFrom={type:'array',items:str,description:'仅确认另一次作答后，按本次核对回执传入 ref。'}
const attemptKey={...str,maxLength:120,description:'同次重发沿用原学习日和原标识。'}
const eventId={...str,maxLength:1100,description:'原作答 eventId，从 get_learning_profile 的 full 详情原样取得。'}
const correctionFields={subject:str,eventId,expectedToken:{...str,maxLength:32,description:'用 subject 和 eventId 核对原作答后，原样填入 token。'},
 reason:{...str,maxLength:120,description:'简记误判或撤销原因，不传原题、图片、身份信息。'},
 preview:bool,undo:{...bool,description:'仅撤销该次作答最近一次更正，省略 skills。'},
 skills:{type:'array',maxItems:6,description:'只列误判步骤，沿用完整原名。省略的步骤保持不变。',
 items:schema({name:str,status:stepFields.status,evidence:{...stepFields.evidence,maxLength:400},
 first:stepFields.first,unaided:stepFields.unaided,natural:stepFields.natural},['name','status','evidence'])}}
const tools=[
 ['study_summary','周报传 completeWeek=true 比较北京上两个完整周。省略时含今天，按最近七天滚动统计。',{subject:str,completeWeek:{...bool,description:'按北京原学习日，周日至周六，排除本周。'},...pageFields}],
 ['review_queue','温故按科获取已学范围 progress 和复习候选。即使无错题也可自主出题。在学只用已接触部分。需要梳理重难点时可另查 study_framework。按需用 nextOffset 续查。',{subject:str,...pageFields}],
 ['study_framework','省略 subject 列学科。按需查本人当前知识框架和 revision。编辑前查该科，可加 forEdit 和关键词查原名及字段。无关键词看目录，可按章节、基础或练习重点查。四科支持册次，物化可查“学生必做实验”，化学和生物可查“跨章重点”。生物可查“一轮目录”“一轮第8章”“实验专题”，拔高拓展按需查。按 nextOffset 续查。在在线档案的“框架包”中可以分科导入、导出、安装和卸载。辅助集中出题和归纳，结合已学范围自主命题。目录不表示已学或到期。',{subject:{...str,maxLength:36},forEdit:{...bool,description:'编辑前展开内容及标签。'},history:{...bool,description:'仅查该科历次修改摘要，最新在前。'},keyword:{...str,maxLength:100},limit:{...num,minimum:1,maximum:12},offset,full:{...bool,description:'需要练习内容、基础和跨章联系时展开。'},includePersonal:{...bool,description:'仅按本人明确要求核对个人重点时使用，需提供关键词。'}},[]],
 ['edit_framework','仅当本人明确要求修改温故知识框架时使用。学习记录、个人重点、出题或普通答疑不用此工具。先用 study_framework 核对学科、原名及版本，将 revision 原样作为 expectedRevision。同科批量增删改章节、重点和跨章联系。新科先加章。只传通用知识，不放身份、原题、个人表现或凭据。删除整科须明确指名，影响不确定时先 preview。撤销用 restoreRevision。改框架不改进度或复习排期。',editor.fields,['subject','expectedRevision']],
 ['get_learning_profile','按需查知识、能力或原学习日区间。按 subject 和 matchNames 查名称。更正前用本次录入回执的 eventId 和 subject 核对步骤与 token。按要求查旧记录时可用 full 找 eventId，历史用 nextOffset 翻页。',{subject:str,eventId,matchNames:{type:'array',items:str,maxItems:6},dimension:{...str,enum:['知识点','能力']},keyword:str,observedOnly:bool,fromDay:studiedDay,toDay:studiedDay,...pageFields}],
 ['correct_learning_evidence','确认自己把本次按本人指令或定时任务录入的步骤记错时，自动更正该步，无需再问。其他记录仅按本人明确要求更正。先用 get_learning_profile 按学科和 eventId 核对原作答及 token，证据或对应记录不确定就不改。只改误判步骤，不增加次数。保存后回读并主动告知改动和原因。版本变化须重查。按本人要求可 preview 预览或 undo 撤销。学生重做另记。',correctionFields,['subject','eventId','expectedToken','reason']],
 ['record_learning_evidence','本次录入确认记错时直接用 correct_learning_evidence 更正。按要求记关键表现，综合任务可整体记，基础点只记有独立依据的表现。延续同一目标原名，可附所属 topic 和明确进度。不传原题、原图或身份信息。另做或订正时传 newAttempt=true 和实际来源。',{subject:str,context:{...str,maxLength:180},skills:learningFields.skills,sourceType:learningFields.sourceType,studiedOn:studiedDay,attemptKey,newAttempt,distinctFrom,progress},['subject','context','skills','attemptKey']],
 ['record_study_scope','按要求记录明确进度及个人重点。topic 填所属范围，targets 保留具体要求，按科自动归类，只有同一能力才沿用原名。本人明确要求日后考已接触的重点时加 firstReview=true。仅记进度或方法不排期。实际作答用 record_learning_evidence。',{subject:str,...progressFields,alreadyLearned:bool,
 firstReview:{...bool,description:'仅按明确要求传。true 为具体 targets 约首次复习（学习次日起），false 撤销首次预约。沿用原目标名，可用综合能力短名。已有表现按原间隔。整章、预习和未学不约。'}
 },['subject','topic','sourceType']]
].map(([name,description,props,required])=>({name,description,
 inputSchema:schema({...props,...(name.startsWith('record_')?{nameChoices}:{}),testOnly:{...bool,description:'仅隔离联调设 true。'}},required),
 annotations:{readOnlyHint:!['edit_framework','correct_learning_evidence'].includes(name)&&!name.startsWith('record_'),destructiveHint:['edit_framework','correct_learning_evidence'].includes(name),openWorldHint:false}}))
const json=x=>Response.json(x,{headers:{'Cache-Control':'no-store'}})
const norm=x=>String(x||'').trim().replace(/\s+/g,' ')
const keyText=x=>norm(x).replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/−/g,'-').replace(/\$/g,'').replace(/(?<!\d)\s+|\s+(?!\d)/g,'').replace(/[。?]+$/,'')
const subjectKey=x=>norm(x).replace(/^高中/,'')
function stepName(name){return catalog.normalize(name)}
function stepKey(name){return keyText(stepName(name))}
function validate(a,tool){
 for(const k of tool.inputSchema.required)if(a[k]==null||a[k]==='')throw Error('缺少 '+k)
 for(const [k,v] of Object.entries(a)){
 const p=Object.hasOwn(tool.inputSchema.properties,k)&&tool.inputSchema.properties[k]
 if(p?.type==='boolean'&&typeof v!=='boolean')throw Error('请检查布尔字段 '+k)
 if(k==='skills'&&p){
   validSteps(v)
   // Cached clients may send retired personal attributes. Never persist them on new calls.
   for(const s of v){delete s.effort;delete s.slip}
   continue
 }
 if(k==='changes'&&p){
   if(!Array.isArray(v)||!v.length||v.length>p.maxItems)throw Error('每次提交 1 到 24 项同科框架修改')
   for(const change of v){
     if(!change||typeof change!=='object'||Array.isArray(change))throw Error('请核对框架修改项')
     validate(change,{inputSchema:p.items})
   }
   continue
 }
 if(k==='round'&&p){
   if(!Array.isArray(v)||v.length>p.maxItems||v.some(n=>!Number.isSafeInteger(n)||n<1))throw Error('请核对一轮章号')
   continue
 }
 if(k==='nameChoices'&&p){
   if(!Array.isArray(v)||v.length>p.maxItems)throw Error('请按名称核对回执逐项处理')
   for(const c of v){
     if(!c||typeof c!=='object'||Array.isArray(c))throw Error('请提供名称及对应决定')
     validate(c,{inputSchema:p.items})
   }
   continue
 }
 if(k==='progress'&&p){
   if(!v||typeof v!=='object'||Array.isArray(v))throw Error('请核实进度')
   validate(v,{inputSchema:p})
   continue
 }
 if(!p||p.type==='string'&&(typeof v!=='string'||!v.trim()||v.length>(p.maxLength||30000)||/data:image|base64,/i.test(v))||
    p.type==='integer'&&(!Number.isInteger(v)||v<p.minimum||v>p.maximum)||p.enum&&!p.enum.includes(v)||
    p.type==='array'&&(!Array.isArray(v)||v.length>(p.maxItems??20)||v.some(t=>typeof t!=='string'||!t.trim()||t.length>80||/data:image|base64,/i.test(t))))throw Error('请检查 '+k)
 }
}
const pageSize=(a,defaultSize=3,max=12)=>Math.min(max,Math.max(1,a.limit??defaultSize))
async function mirrorRequest(req,env){
 if(!env.PONY_DESKTOP_BINDING||req.method!=='POST'||req.headers.has('origin')||
    req.headers.has('sec-fetch-site')||req.headers.get('x-pony')!=='1'||
    !/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return null
 const time=req.headers.get('x-pony-time'),signature=req.headers.get('x-pony-signature')
 if(!/^\d{13}$/.test(time)||Math.abs(Date.now()-Number(time))>180000||
    !signature||signature.length!==88||Number(req.headers.get('content-length'))>256)return null
 try{
 const pairing=JSON.parse(env.PONY_DESKTOP_BINDING)
 const caller=req.headers.get('oai-authenticated-user-id')
 if(typeof pairing.owner!=='string'||!pairing.owner||(caller&&caller!==pairing.owner))return null
 const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 const pub=await crypto.subtle.importKey('raw',bytes(pairing.publicKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
 const body=await req.text()
 if(body.length>256||!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pub,bytes(signature),
   new TextEncoder().encode('PonySync/v1 POST /desktop-sync\n'+time+'\n'+body)))return null
 if(body!==JSON.stringify({format:'WenguMirror1'}))return null
 return {owner:pairing.owner,time:Number(time)}
 }catch{return null}
}

export default {async fetch(req,env){
 const path=new URL(req.url).pathname
 const uid=req.headers.get('oai-authenticated-user-id')
 const owner=(id,isolated=false)=>JSON.stringify([isolated?'sandbox':'personal',id])
 if(path==='/desktop-sync'){
   const device=await mirrorRequest(req,env)
   if(!device)return new Response(null,{status:403})
   try{
     const key=owner(device.owner)
     if(!await activity.mirror(env.DB,key,device.time))return new Response(null,{status:409})
     const data=await learning.load(env.DB,key)
     const counts=Object.fromEntries(['points','references','events'].map(k=>[k,data[k].length]))
     const framework=await editor.overrides(env.DB,key)
     return json({learning:{version:1,full:true,counts,syncedAt:new Date().toISOString(),data,framework}})
   }catch{return new Response(null,{status:503})}
 }
 if(!uid)return new Response('请登录',{status:401})
 const account=owner(uid)
 if(path==='/learning/packages')return packages(req,env.DB,account)
 if(path==='/mcp'&&req.method==='POST'){
   let rpc
   try{rpc=await req.json()}catch{return new Response(null,{status:400})}
   return handleRpc(rpc||{},env,account,owner(uid,true))
 }
 if(['/','/learning','/learning/'].includes(path)&&req.method==='GET')
   return new Response(learningPage(),{headers:{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'private, no-store'}})
 if(path==='/learning/data'&&req.method==='GET'){
   try{
     const active=catalog.resolve(await editor.overrides(env.DB,account))
     const view=createLearning(active).profile(await learning.load(env.DB,account))
     return json(active.framework.reader(view))
   }
   catch{return new Response('暂时未能连接温故',{status:503})}
 }
 if(['/sync','/duplicates','/duplicates/list','/learning/sync','/abilities','/status'].includes(path))
   return new Response(null,{status:410})
 return new Response(null,{status:404})
}}

// Read aliases let a cached client finish the switch. They never open an old store.
async function handleRpc({id,method,params},env,account,sandbox){
 const ok=result=>json({id,jsonrpc:'2.0',result})
 const forReview=['review_queue','pony_review_queue'].includes(params?.name)
 const projectField=(key,value)=>forReview&&['id','eventId','seqNo','origin','refs','context','contextId'].includes(key)?undefined:
   ['related','next','timing','transfer','notebookChanged'].includes(key)?undefined:
   key==='origin'&&value==='小马'?'历史记录':
   key==='status'&&['迁移','稳定'].includes(value)?'独立':value
 const reply=(x,isError=false)=>ok({isError,content:[{type:'text',text:JSON.stringify(x,projectField)}]})
 if(method==='server/discover')return ok({supportedVersions:['2026-07-28'],capabilities:{tools:{}}})
 if(method==='initialize')return ok({protocolVersion:params?.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'wengu',title:'温故',version:'10.2.0'}})
 if(typeof method==='string'&&method.startsWith('notifications/'))return new Response(null,{status:202})
 if(method==='tools/list')return ok({tools})
 if(method!=='tools/call')return json({id,jsonrpc:'2.0',error:{code:-32601,message:'Unknown method'}})
 const name=params?.name==='pony_review_queue'?'review_queue':params?.name==='pony_study_summary'?'study_summary':params?.name
 const tool=tools.find(t=>t.name===name)
 if(!tool)return reply('温故不提供该工具。只在有复习价值时用 record_learning_evidence 记简短表现。',true)
 try{
   const a=params.arguments||{}
   validate(a,tool)
   const isolated=a.testOnly===true||a.sourceType==='系统验证'||/隔离测试题|模拟联调题/.test(JSON.stringify(a))
   if(isolated&&a.sourceType!=='系统验证')delete a.testOnly
   const owner=isolated?sandbox:account
   // Exact event lookup is read-only. Older clients can carry the id in keyword.
   if(name==='get_learning_profile'&&(a.eventId||a.keyword?.startsWith('核对作答·'))){
     if(Object.keys(a).some(k=>!['subject',a.eventId?'eventId':'keyword','offset','testOnly'].includes(k)))throw Error('核对原作答请单独指定学科、eventId 及可选的历史偏移量。')
     const eventId=a.eventId||a.keyword.slice('核对作答·'.length)
     const checked=await corrections.inspect(env.DB,owner,{subject:subjectKey(a.subject),eventId,offset:a.offset})
     if(a.keyword)checked.note='已确认误判且缺少 correct_learning_evidence 时，用 record_learning_evidence 传原 subject、studiedOn、attemptKey、仅误判步骤 skills，以及 context 为“误判更正·预览·原token·原因”。核对后将预览改为保存。不要附进度、来源或新作答标记。'
     return reply({...checked,isolated})
   }
   if(name==='correct_learning_evidence'){
     return reply({...await corrections.correct(env.DB,owner,{...a,subject:subjectKey(a.subject)}),isolated})
   }
   // A cached record schema can send an explicit correction command. Never
   // fall through to append, name resolution or progress on a malformed edit.
   if(name==='record_learning_evidence'&&/^误判更正·/.test(norm(a.context))){
     const cmd=/^误判更正·(预览|保存)·([0-9a-f]{32})·(.+)$/u.exec(norm(a.context))
     if(!cmd||!a.studiedOn||Object.keys(a).some(k=>!['subject','studiedOn','attemptKey','context','skills','testOnly'].includes(k)))throw Error('请核对误判更正指令、原学习日和标识，不能附带其他操作。')
     const subject=subjectKey(a.subject),eventId='direct/'+JSON.stringify([subject,a.studiedOn,norm(a.attemptKey)])
     const edit={subject,eventId,preview:cmd[1]==='预览',expectedToken:cmd[2],reason:cmd[3],skills:a.skills}
     return reply({...await corrections.correct(env.DB,owner,edit),isolated})
   }
   if(name==='edit_framework')return reply({...await editor.edit(env.DB,owner,{...a,subject:subjectKey(a.subject)}),isolated})
   // Only read the active framework. Personal records require a separate explicit option.
   const legacy=name==='get_learning_profile'&&/^框架·(.+)$/.exec(norm(a.keyword))
   if(name==='study_framework'||legacy){
     if(legacy&&Object.keys(a).some(k=>!['subject','keyword','offset','limit','full','testOnly'].includes(k)))throw Error('框架检索请单独使用学科、关键词和分页参数')
     const keyword=legacy?(legacy[1]==='目录'?'':legacy[1]):a.keyword
     const subject=subjectKey(a.subject)
     const result=await editor.read(env.DB,owner,{...a,keyword,subject},
       async()=>learning.profile(await learning.load(env.DB,owner,subject)))
     return reply({...result,isolated})
   }
   if(!env.DB)throw Error('温故学习库暂不可用。未能确认的记录请沿用原学习日和标识重试。')
   if(name==='review_queue'){
     const {view}=await reviewService.load(env.DB,owner,a.subject)
     const digest=reviewService.queue(view,a,pageSize(a,12,12))
     if(!isolated)await activity.note(env.DB,account,subjectKey(a.subject),digest.proposals.length)
     return reply({today:view.today,learning:{...digest,path:'review'},isolated,
       ...(digest.nextOffset!=null?{nextOffset:digest.nextOffset}:{})})
   }
   if(name==='study_summary'){
     const data=await learning.load(env.DB,owner,subjectKey(a.subject))
     const out=studySummary(learning,data,a,pageSize(a,8,12))
     if(!a.completeWeek&&!isolated){
       try{out.recentQueueReads=await activity.recent(env.DB,account,subjectKey(a.subject))}catch{}
     }
     return reply({...out,isolated})
   }
 if(name==='get_learning_profile'&&a.matchNames){
   if(Object.keys(a).some(k=>!['subject','matchNames','offset','limit','testOnly'].includes(k)))throw Error('名称检索单独使用学科、matchNames 及分页参数')
   const result=await nameLookup.consult(env.DB,owner,subjectKey(a.subject),a,null,true)
   return reply({...result.reply,isolated})
 }
 if(name==='get_learning_profile'){
   const data=await learning.load(env.DB,owner,subjectKey(a.subject))
   return reply({...learning.report(data,a),isolated})
 }
 let scopeUpdate
 if(a.progress){
 scopeUpdate=learning.normalizeScope({sourceType:'本人进度',studiedOn:a.studiedOn,...a.progress,subject:a.subject})
 delete a.progress
 }
 if(name==='record_study_scope'){
   // Some conversations retain the old schema and drop new optional fields.
   // Accept an explicit operation on the scope label, never on ordinary answers.
   const op=/^(首次复习|取消首次复习)·(.+)$/.exec(norm(a.topic))
   if(op){
     const book=op[1]==='首次复习'
     if(a.firstReview!==undefined&&a.firstReview!==book)throw Error('首次复习指令互相矛盾，请核对')
     a.topic=op[2]
     a.firstReview=book
   }
   scopeUpdate=learning.normalizeScope(a)
 }
 const resolution=await nameLookup.consult(env.DB,owner,subjectKey(a.subject),a,scopeUpdate)
 if(resolution.reply)return reply({...resolution.reply,isolated})
 delete a.nameChoices
 if(resolution.use?.size&&a.skills)validSteps(a.skills)
 if(name==='record_study_scope'){
   const current=a.targets?.length?await editor.resolve(env.DB,owner,scopeUpdate.subject):null
   const out=await learning.scope(env.DB,owner,{...a,targets:scopeUpdate.targets})
   if(a.targets&&a.firstReview===undefined&&['在学','学过'].includes(a.phase)){
     out.note+='仅当本人明确要求以后考或取消首次复习且缺少 firstReview 回执时，沿用原参数给 topic 加“首次复习·”或“取消首次复习·”前缀重交，核对回执。'
   }
   await nameLookup.finish(env.DB,owner,resolution,out)
   if(a.targets?.length)out.classification=scopeUpdate.targets.map(name=>({name,...(current.active.framework.classify(scopeUpdate.subject,name,[scopeUpdate.topic])||{chapters:[]})}))
   return reply({...out,isolated})
 }
 async function finishWrite(out){
 if(scopeUpdate&&(!out.saved||out.duplicate||out.needsReview)){
   out.progress={saved:false,skipped:true,note:'作答未新增，未改动进度。'}
 }else if(scopeUpdate){
   try{out.progress=await learning.scope(env.DB,owner,scopeUpdate)}
   catch{out.progress={saved:false,unconfirmed:true,note:'进度尚未确认，勿重交作答。可单独核对 record_study_scope。'}}
 }
 await nameLookup.finish(env.DB,owner,resolution,out)
 return reply({...out,isolated})
 }
 // Existing clients can also send an explicitly confirmed learning boundary as ungraded feedback.
 const learned=/^(本人已学|已学材料)·(.+)$/.exec(norm(a.context))
 if(learned&&a.sourceType==='学习反馈'&&a.skills.length&&a.skills.every(s=>s.status==='待验证')){
 if(scopeUpdate)throw Error('请将进度单独提交或随实际证据提交')
 const note=await learning.scope(env.DB,owner,{subject:a.subject,studiedOn:a.studiedOn,sourceType:learned[1]==='本人已学'?'本人进度':'已学材料',alreadyLearned:true,topic:learned[2],targets:a.skills.map(s=>s.name)})
 await nameLookup.finish(env.DB,owner,resolution,note)
 return reply({...note,isolated})
 }
 return await finishWrite(await reviewService.record(env.DB,owner,a))
 }catch(e){
   if(e.storageFailure)return reply('写入尚未确认，请用同一学习日和原标识重试，勿重复计次。',true)
   return reply(/^[\u4e00-\u9fff]/u.test(e.message)?e.message:'温故暂时未能确认操作。若需重试，请沿用原学习日和标识。',true)
 }
}
