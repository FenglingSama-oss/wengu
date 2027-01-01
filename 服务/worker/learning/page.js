// Same reader for the authenticated site and an optional local snapshot. No third-party assets.
export function learningPage(snapshot=null){
const payload=snapshot?JSON.stringify(snapshot).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029'):'null'
return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>温故 · 间隔复习</title>
<style>
:root{--ink:#172e3e;--green:#07665b;--muted:#536977;--faint:#70838c;--rule:#dee5e7;--bg:#f5f8fa;--leaf:#e5f5ef;--gold:#935014;--warm:#fff2df;color-scheme:light}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.65 "Segoe UI","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
button,input,select{font:inherit;color:inherit}button,select{cursor:pointer}button{background:none;border:0}button:hover{color:var(--green)}button:focus-visible,input:focus-visible,select:focus-visible,a:focus-visible{outline:3px solid #55ae99;outline-offset:3px}
h1,h2,h3,p{margin:0}a{color:var(--green);text-decoration:none}a:hover{text-decoration:underline}
[hidden]{display:none!important}.wrap{width:min(1120px,93%);margin:auto}header{background:white;border-bottom:1px solid var(--rule)}header .wrap,.brand,.links,.countline,.tabs,.searchbox,.tools,.records,.meta,.pill,.topline{display:flex;align-items:center}
header .wrap,.topline{justify-content:space-between}header .wrap{min-height:70px}.brand{font-size:18px;font-weight:700;gap:12px}.links{gap:20px;font-size:14px}
.action{display:inline-flex;align-items:center;gap:8px;border:1px solid #b9d2cd;border-radius:9px;color:var(--green);padding:8px 13px;background:white;font-weight:600}.action:hover{background:var(--leaf)}.action:disabled{opacity:.6}
main{padding:36px 0 50px}.intro{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:25px}
h1{font-size:32px;letter-spacing:.04em;line-height:1.35}.subtitle{color:var(--muted);margin-top:7px;font-size:14px}.records{gap:28px}.records p{display:flex;gap:10px;align-items:baseline;font-size:14px;color:var(--muted)}.records b{font-variant-numeric:tabular-nums;color:var(--ink);font-size:25px}.records p+p{border-left:1px solid #d4dfe1;padding-left:26px}
.topline{gap:18px;flex-wrap:wrap;padding-bottom:17px}.tabs{gap:4px;flex-wrap:wrap}.tabs button{padding:7px 16px;border-radius:9px;color:var(--muted);font-weight:600}.tabs button:hover{background:#eaf1f1}.tabs button[aria-pressed=true]{background:#115c55;color:white}
.tools{gap:10px}.searchbox,select{background:white;border:1px solid #d7e1e4;border-radius:9px;height:42px;font-size:14px}.searchbox{padding:0 12px;gap:8px;color:var(--muted)}input{border:0;min-width:0;width:192px;background:none;color:var(--ink);outline:0}input::placeholder{color:#728490}select{padding:5px 9px}
.grid{display:grid;grid-template-columns:minmax(380px,1.02fr) minmax(0,1fr);align-items:start;gap:20px}
.panel{border-radius:16px;border:1px solid var(--rule);box-shadow:0 4px 14px #162a3a04;background:white;min-width:0}
.countline{padding:0 18px;border-bottom:1px solid var(--rule);gap:22px}.countline button{font-weight:600;position:relative;white-space:nowrap;font-size:14px;padding:16px 0 14px;color:var(--muted)}
.countline button[aria-pressed=true]{color:var(--green)}.countline button[aria-pressed=true]:after{content:'';position:absolute;inset:auto 0 -1px;height:3px;background:var(--green);border-radius:2px}
.item{display:grid;text-align:left;gap:7px;width:100%;position:relative;padding:17px 20px}.row+.row{border-top:1px solid #e9eef0}.item[aria-pressed=true]{background:#eff9f6;box-shadow:inset 3px 0 var(--green)}
.item:hover{background:#f5fbf9}.line{display:flex;gap:12px;justify-content:space-between;align-items:center}.line strong{font-size:16px;overflow-wrap:anywhere;line-height:1.5}.rowinfo{color:var(--muted);font-size:13px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 11px}.rowinfo .date{margin-left:auto;font-variant-numeric:tabular-nums}
.pill{display:inline-flex;align-items:center;color:#546877;background:#edf2f5;font-size:13px;font-weight:600;gap:6px;border-radius:6px;padding:3px 9px;white-space:nowrap}
.pill.good{color:#126558;background:var(--leaf)}.pill.warn{color:var(--gold);background:var(--warm)}.pill::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}
.meta{font-size:13px;font-weight:600;gap:8px;color:var(--green)}#detail{position:sticky;top:18px;padding:26px;overflow-wrap:anywhere}h2{font-size:24px;line-height:1.45;margin:10px 0 5px}h3{font-size:16px;margin:23px 0 9px}.small{color:var(--muted);font-size:13px;line-height:1.7}.hint{background:#edf7f5;border-radius:12px;padding:15px 17px;color:#1f4b46;margin-top:20px}.hint b{font-size:14px;color:var(--green)}.hint p{margin-top:4px}
.timeline{border-left:2px solid #dceae7;margin:16px 0 0 5px;padding-left:18px}.entry{position:relative;padding:0 0 16px}.entry:last-child{padding-bottom:0}.entry:before{position:absolute;content:'';width:9px;height:9px;background:#26917c;border-radius:50%;left:-23.5px;top:.5em;box-shadow:0 0 0 3px white}.entry p{margin:5px 0}.refs{padding:9px 0;font-size:14px;border-top:1px solid #edf0f1;display:flex;gap:8px;align-items:baseline}.num{font-size:13px;color:#537685;font-variant-numeric:tabular-nums}.refs small{font-size:12px;color:var(--muted);margin-left:auto;white-space:nowrap}
.empty{padding:30px 18px;color:var(--muted);line-height:1.8}.more{border-top:1px solid var(--rule);color:var(--green);text-align:center;width:100%;padding:15px}footer{color:var(--muted);font-size:13px;padding:20px 3px 0}
#notice:not(:empty){padding:12px 16px;background:var(--warm);color:var(--gold);border-radius:9px;margin-bottom:15px}
@media(max-width:900px){.intro{align-items:flex-start;flex-direction:column;gap:10px}.records{gap:16px}.records p+p{padding-left:16px}.records b{font-size:21px}.grid{grid-template-columns:minmax(0,1fr) minmax(0,.95fr);gap:12px}.countline{gap:15px;padding:0 12px}.countline button{font-size:13px}.item{padding:15px}#detail{padding:18px}}
@media(max-width:740px){.wrap{width:92%}main{padding:22px 0}header .wrap{min-height:60px}.brand{font-size:16px;gap:8px}.brand svg{width:29px}.links{gap:10px;font-size:13px}.action{padding:6px 8px;gap:5px}.grid{display:block}h1{font-size:26px}.intro{margin-bottom:14px}.records{flex-wrap:wrap;gap:10px}.records p{font-size:12px;gap:5px}.records p+p{padding-left:10px}.tools{width:100%}.searchbox{flex:1;min-width:0}.searchbox input{width:100%}.tabs{width:100%;gap:2px;justify-content:flex-start}.tabs button{padding:7px 12px;font-size:14px}#detail{position:static;border:0;border-radius:0;box-shadow:none;padding:14px 16px 24px}.countline{justify-content:space-around;gap:6px}.line strong{font-size:15px}.rowinfo{font-size:12px}.topline{gap:10px}h2{font-size:19px}.panel{border-radius:12px}}
.along{display:grid;gap:6px;margin-top:10px}.along button{padding:8px 10px;border:1px solid var(--rule);border-radius:9px;text-align:left;display:flex;justify-content:space-between;align-items:center;gap:12px}.along button:hover{background:var(--bg)}.along button span:first-child{overflow-wrap:anywhere;min-width:0;font-size:14px}
.contrast{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:15px;border-top:1px solid var(--rule);padding-top:12px}
.contrast>div+div{border-left:1px solid var(--rule);padding-left:14px}.contrast strong{font-size:16px;color:var(--green)}
.risk,.contrast strong.risk{color:var(--gold);font-weight:600}.rowinfo .risk{white-space:nowrap}.refs .num{flex-shrink:0}
.countline.extended{justify-content:space-between;column-gap:8px;flex-wrap:wrap}
@media(max-width:980px) and (min-width:741px),(max-width:395px){.countline.extended{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}.countline.extended button{padding:10px 0}}
@media(max-width:740px){.searchbox input,select{font-size:16px}.hint p,.entry p{font-size:16px}.line strong{font-size:16px}}
.switcher{display:flex;align-items:center;gap:26px;box-shadow:inset 0 -1px var(--rule)}
.switcher button{font-size:16px;font-weight:600;padding:10px 1px;color:var(--muted);border-bottom:3px solid transparent}
.switcher [aria-pressed=true]{border-color:var(--green);color:var(--green)}
#caption{font-size:14px;color:var(--muted);margin:12px 0 17px}
.tools{flex-wrap:wrap;max-width:100%}select{max-width:100%}#chapter{width:175px}
.rowinfo .state{color:var(--green);font-weight:600}.rowinfo span{overflow-wrap:anywhere}
.mutedBox{background:#f5f7fa;padding:12px 14px;border-radius:10px;margin-top:14px;color:var(--muted);font-size:14px}
.mutedBox b{color:var(--ink);font-size:15px}.mutedBox p{margin-top:4px}
.map{padding:4px 0 0;display:grid;gap:9px}
.guide{border-left:3px solid var(--green);padding-left:14px;margin:14px 0 18px;line-height:1.75;overflow-wrap:anywhere}
.guide p{margin:6px 0}.guide summary{font-size:14px;color:var(--green);cursor:pointer;padding:4px 0}
.guide details p{font-size:14px;color:var(--muted)}.guide details .edges{padding:4px 0 10px}
.map .edge{display:flex;gap:10px;align-items:baseline}
.edge>span{flex:0 0 4.2em;font-weight:600;font-size:13px;color:var(--green)}
.edges{display:flex;flex-wrap:wrap;min-width:0;gap:6px}
.edges button{border:1px solid var(--rule);border-radius:8px;min-width:0;max-width:100%;text-align:left;font-size:14px;padding:5px 10px;overflow-wrap:anywhere}
.edges button:hover{border-color:var(--green);background:var(--leaf)}
.pager{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-top:1px solid var(--rule);font-size:14px}
.pager button{padding:6px;color:var(--green)}.pager button:disabled{color:var(--faint);cursor:auto}
.pager span{font-variant-numeric:tabular-nums;color:var(--muted)}
.refs .num{min-width:2em}.refs small{max-width:36%;white-space:normal;text-align:right}
@media(max-width:740px){.switcher{gap:0;justify-content:space-between}.switcher button{font-size:14px;padding:8px 0}
#chapter{width:100%;flex-basis:100%}.tools{gap:8px}.searchbox{flex-basis:120px}.searchbox input{min-width:0}
#caption{margin:9px 0 13px}.wrap{max-width:100%}.tabs{justify-content:space-between}.tabs button{padding:7px min(2.7vw,12px)}}
#packPanel{border:none;border-radius:18px;width:min(510px,94vw);max-height:88dvh;margin:auto;padding:clamp(16px,4vw,28px);color:var(--ink);overflow-wrap:anywhere;box-shadow:0 16px 64px #102e3930}
#packPanel::backdrop{background:#102e3959}
.packHead,.packRow,.packButtons{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.packHead,.packRow{justify-content:space-between}
.packHead h2{font-size:21px;margin:0}.packHelp,#packNote{font-size:14px;line-height:1.7;color:var(--muted);margin:12px 0}
#packNote{color:var(--green)}#packNote.problem{color:#923519}#packNote:empty{margin:0}
#packList{margin:18px 0;border-top:1px solid var(--rule)}.packRow{padding:13px 0;border-bottom:1px solid var(--rule)}
.packRow small{display:block;color:var(--muted);margin-top:3px}
#packPanel .action{font-size:14px;padding:8px 11px}
#packPanel .primary{background:var(--green);color:white}
#packPanel[aria-busy=true] button{opacity:.6;pointer-events:none}
#packSubject{max-width:70%}#packSummary{margin-top:20px}
@media(max-width:380px){header .links{gap:5px}header .action{font-size:12px;padding:6px}#refresh svg{display:none}}
</style></head><body>
<header><div class="wrap"><div class="brand"><svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#0b655a"/><path d="M8 10q5-2 10 2 5-4 10-2v16q-5-2-10 2-5-4-10-2z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><path d="M18 12v16" stroke="#fff" stroke-width="1.6"/><circle cx="25" cy="10" r="4.5" fill="#a6edbe" stroke="#0b655a" stroke-width="1.6"/></svg>温故</div>
<div class="links"><button class="action" id="packs" hidden>框架包</button><a id="home" hidden href="/learning">打开在线档案</a><button class="action" id="refresh"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6v5h-5M4 18v-5h5M20 11a8 8 0 0 0-15-3M4 13a8 8 0 0 0 15 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>刷新记录</button></div></div></header>
<dialog id="packPanel" aria-labelledby="packTitle">
<div class="packHead"><h2 id="packTitle">框架包</h2><form method="dialog"><button class="action">关闭</button></form></div>
<div id="packMain">
<p class="packHelp">按学科管理知识目录。导出只包含框架内容，不含学习记录。卸载后可以撤销。</p>
<div id="packList"></div>
<input id="packFile" hidden type="file" accept=".json,application/json">
<button class="action primary" id="packUpload">导入框架包</button>
<p class="packHelp">支持温故单科 JSON 和旧版 framework.json</p>
<div id="packPick" hidden><select id="packSubject" aria-label="选择要导入的学科"></select> <button class="action" id="packPreview">预览</button></div>
</div>
<div id="packConfirm" hidden><h3 id="packSummary"></h3><p class="packHelp" id="packImpact"></p>
<div class="packButtons"><button class="action primary" id="packApply"></button><button class="action" id="packCancel">取消</button></div></div>
<p id="packNote" role="status"></p>
</dialog>
<main class="wrap">
<section class="intro"><div><h1>知识与能力</h1><p class="subtitle" id="overview">正在读取个人学习记录…</p></div><div class="records">
<p><b id="nk">—</b>知识点</p><p><b id="na">—</b>具体能力</p><p><b id="ne">—</b>有表现记录</p></div></section>
<div id="notice" role="status"></div>
<nav class="switcher" aria-label="档案视图" id="views"></nav>
<p id="caption"></p>
<div class="topline"><nav class="tabs" aria-label="学科" id="subjects"></nav>
<div class="tools"><select hidden id="chapter" aria-label="章节"></select><select id="kind" aria-label="追踪维度"><option value="">全部维度</option><option>知识点</option><option>能力</option></select>
<label class="searchbox"><svg width="18" height="18" viewBox="0 0 22 22" aria-hidden="true"><circle cx="9" cy="9" r="6.3" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m14 14 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
<input type="search" id="find" aria-label="搜索学习档案" placeholder="搜知识、能力或题号"></label></div></div>
<div class="grid"><section class="panel" aria-label="学习目标"><div class="countline" id="modes"></div><div id="rows"></div></section>
<aside class="panel" id="detail" aria-label="当前目标" hidden></aside></div>
<footer>同一次作答可以提供多项证据。档案只涵盖部分学习经历，复查日期供选题参考。</footer>
</main><script>
const offline=${payload}
const $=id=>document.getElementById(id)
function element(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const small=matchMedia('(max-width:740px)')
let view,subject='',mode='全部',active='',start=0,open=false,section='学习记录'
const params=new URLSearchParams(location.search)
if(params.get('view')==='focus'){section='知识网络';mode='练习重点';subject=params.get('subject')||'数学'}
const pageSize=12
const sections=['学习记录','复习安排','知识网络','学习进度']
const full=p=>p.dimension==='知识点'?'知识·'+p.name:p.name
const idFor=(s,n)=>JSON.stringify([s,n])
const graph=new Map(),cohorts=new Map()
const passive=p=>['仅记录','观察','休眠','自然覆盖'].includes(p.mode)
const hasDate=p=>p.due&&(!p.mode||!passive(p))
const hasPhase=p=>p.phase==='未学'||p.phase==='预习'
function makeIndex(d){
 graph.clear();cohorts.clear()
 function ensure(s,n,chapter=''){
 const key=idFor(s,n)
 if(!graph.has(key))graph.set(key,{subject:s,name:n.replace(/^知识·/,''),dimension:n.startsWith('知识·')?'知识点':'能力',point_id:key,chapter,edges:new Map(),catalogOnly:true,history:[],refs:[]})
 return graph.get(key)
 }
 for(const n of d.network||[]){
 const node=ensure(n.subject,n.name,n.chapter)
 node.frame=n.frame;node.listed=true
 }
 for(const p of d.items){
 const node=ensure(p.subject,full(p))
 Object.assign(node,p,{catalogOnly:false})
 for(const h of p.history){
 const id=idFor(p.subject,h.eventId)
 if(!cohorts.has(id))cohorts.set(id,[])
 cohorts.get(id).push(p)
 }
 }
 function edges(node,links){
 for(const edge of links||[]){
 if(!edge?.name)continue
 const n=ensure(node.subject,edge.name)
 if(n!==node)node.edges.set(n,edge.type)
 }
 }
 for(const n of d.network||[])edges(ensure(n.subject,n.name),n.related)
 for(const p of d.items){
 const node=ensure(p.subject,full(p))
 edges(node,p.related)
 for(const focus of p.group?.focus||(!node.listed&&p.group?.modules||[]).map(x=>'知识·'+x)){
 const other=graph.get(idFor(p.subject,focus))
 if(other&&node!==other&&!node.edges.has(other))node.edges.set(other,'关联')
 }
 if(!node.chapter)node.chapter=p.group?.chapters[0]||'独立保留'
 }
 for(const p of graph.values()){
 for(const [other,t] of p.edges)if(!other.edges.has(p))other.edges.set(p,t==='前置'?'应用':'关联')
 if(!p.chapter)p.chapter='其他关联'
 p.areas=[...new Set([p.chapter,...(p.group?.chapters||[])])]
 }
}
function goTo(p,where='知识网络'){
 subject=p.subject;section=where;mode=where==='学习记录'?'有记录':'全部'
 $('kind').value='';$('find').value='';$('chapter').value=''
 active=p.point_id;open=true;start=0;render(true)
 focusSelected()
}
function focusSelected(){
 const el=document.querySelector('.item[aria-pressed=true]')
 if(el){el.focus({preventScroll:true});el.scrollIntoView({block:small.matches?'start':'nearest'})}
}
function showEdges(p,host){
 const n=graph.get(idFor(p.subject,full(p)))
 if(!n||!n.edges.size)return
 host.append(element('h3','关联知识与能力'))
 const links=element('div',null,'map')
 for(const [type,title] of [['前置','基础'],['包含','包含'],['应用','用在'],['关联','相关']]){
 const children=[...n.edges].filter(([,t])=>t===type)
 if(!children.length)continue
 const row=element('div',null,'edge'),group=element('div',null,'edges')
 row.append(element('span',title),group)
 for(const [node] of children){
 const b=element('button',node.name)
 b.onclick=()=>goTo(node);b.title=node.dimension+' · '+node.chapter
 group.append(b)
 }
 links.append(row)
 }
 host.append(links)
}
const niceDate=d=>d?d.slice(5).replace('-','月')+'日':'待安排'
function setTab(label,value,selected,fn){
 const b=element('button',label)
 b.setAttribute('aria-pressed',String(value===selected));b.onclick=()=>fn(value)
 return b
}
const untested=p=>!hasPhase(p)&&!p.observations&&!p.last&&(p.confirmedScope||p.basis==='已学范围')
function pill(p){
 if(p.catalogOnly)return element('span','未记录','pill')
 if(p.mode==='首次复习')return element('span','首次复习','pill')
 if(p.progress||!p.last&&hasPhase(p))return element('span',p.phase,'pill')
 const good=['独立','稳定','迁移'].includes(p.status),warning=['薄弱','提示','看懂','订正'].includes(p.status)
 const label=p.last?p.status:untested(p)?'已学未测':p.hadError?'关联旧题':'待验证'
 return element('span',label,'pill '+(good?'good':warning?'warn':''))
}
function performance(title,e,warning=false){
 const group=element('div')
 group.append(element('p',title,'small'),element('strong',e.status,warning?'risk':''),element('p',e.on,'small'))
 return group
}
function showGuide(p,detail){
 const node=graph.get(idFor(p.subject,full(p)))
 if(!node)return
 const guide=element('div',null,'guide'),f=node.frame
 if(f){
 const course=view.curriculum?.find(c=>c.subject===p.subject)
 const chapter=course?.chapters.find(c=>c.title===f.chapter)
 guide.append(element('b',[f.book,f.unit,f.under].filter(Boolean).join(' · '),'small'),element('p',f.body))
 if(f.round)guide.append(element('p',f.round.map(label=>[label,course?.guide?.find(g=>g.label===label)?.title].join('　')).join('　/　'),'small'))
 if(f.lead)guide.append(element('p',f.lead,'small'))
 if(f.lab)guide.append(element('b','学生必做实验 · '+f.lab.name),element('p',f.lab.body))
 const links=course?.bridges.filter(b=>b.items.includes(full(node)))||[]
 if(chapter?.map||chapter?.lead||chapter?.aside||chapter?.option||links.length){
 const more=element('details')
 more.append(element('summary',links.length?'本章思路与跨章联系':'本章思路'))
 for(const text of [chapter?.lead,chapter?.map,chapter?.aside])if(text)more.append(element('p',text))
 if(chapter?.option)more.append(element('p','选学　'+chapter.option))
 for(const link of links){
 more.append(element('b',link.name),element('p',link.body))
 const buttons=element('div',null,'edges')
 for(const name of link.items){
 const target=graph.get(idFor(node.subject,name))
 if(!target||target===node)continue
 const b=element('button',target.name)
 b.onclick=()=>goTo(target);buttons.append(b)
 }
 more.append(buttons)
 }
 guide.append(more)
 }
 }else if(!node.catalogOnly&&(!node.listed||node.group?.focus?.length)){
 guide.append(element('b',node.group?[...new Set([...node.group.chapters,...(node.group.modules||[])])].join(' · '):'独立保留','small'))
 if(node.group?.focus?.length)guide.append(element('p','相关练习重点　'+node.group.focus.join('、')))
 }
 if(guide.childElementCount)detail.append(guide)
}
function showDetail(p,host){
 const detail=$('detail')
 detail.replaceChildren()
 if(!p||small.matches&&!open){detail.hidden=true;return}
 const meta=element('div',null,'line')
 meta.append(element('span',p.subject+'　/　'+(p.progress?'进度':p.chapter||p.dimension),'meta'),pill(p))
 detail.append(meta,element('h2',p.name))
 if(!p.progress)showGuide(p,detail)
 if(p.progress){
 detail.append(element('p',p.on?'确认于 '+p.on:'原有进度未注明日期','small'))
 detail.append(element('p','按最后确认的内容展示。可以同时学习多个章节，进度不计作答或掌握。','mutedBox'))
 const links=element('div',null,'edges')
 for(const name of p.targets){
 const node=graph.get(idFor(p.subject,name))
 if(!node)continue
 const b=element('button',node.name)
 b.onclick=()=>goTo(node);links.append(b)
 }
 if(links.childElementCount)detail.append(element('h3','涉及的知识与能力'),links)
 }else if(p.catalogOnly){
 detail.append(element('p',p.frame?'框架参考项，尚未记录个人表现或安排复习。':'只有知识关联。尚未记录相应的进度或表现。','subtitle'))
 showEdges(p,detail)
 }else{
 const count=p.observations?'有 '+p.observations+' 次记录':'尚无分项表现记录'
 detail.append(element('p',count+(p.phase?'　·　'+p.phase+(p.phaseOn?' '+p.phaseOn:''):'')+(hasDate(p)?'　·　'+(p.mode==='首次复习'?'首次复习 ':p.last?'建议复查 ':'历史参考日 ')+p.due:''),'small'))
 if(section==='知识网络')showEdges(p,detail)
 if(p.mode){
 const box=element('div',null,'mutedBox')
 box.append(element('b',p.mode+(p.ready?' · 已到复查日':'')))
 if(p.reviewReason)box.append(element('p',p.reviewReason))
 if(p.natural>0)box.append(element('p','在其他问题中独立运用 '+p.natural+' 次'))
 detail.append(box)
 }
 if(p.best&&p.last&&(p.best.eventId!==p.last.eventId||p.best.status!==p.last.status)){
 const pair=element('div',null,'contrast')
 pair.append(performance('最佳独立表现',p.best),performance('最近表现',p.last,p.recurrent))
 detail.append(pair)
 }
 if(p.recurrent&&!passive(p))detail.append(element('p','复发后还需独立验证。','risk'))
 if(!passive(p)&&!hasPhase(p)&&p.next){
 const hint=element('div',null,'hint')
 hint.append(element('b','下次怎么检验'),element('p',p.next));detail.append(hint)
 if(p.last&&p.timing&&p.timing!==p.next&&p.status!=='薄弱')detail.append(element('p',p.timing,'subtitle'))
 }
 if(p.history.length){
 detail.append(element('h3','表现与依据'))
 const timeline=element('div',null,'timeline')
 for(const e of p.history){
 const entry=element('div',null,'entry')
 entry.append(element('div',[e.on,e.sourceType,e.status,e.change,e.natural?'自然运用':''].filter(Boolean).join('　·　'),'small'))
 if(e.first||p.last?.first&&p.last.eventId===e.eventId)entry.append(element('span','最早失分的一步','risk'))
 entry.append(element('p',e.evidence))
 entry.append(element('div',(e.seqNo?'#'+e.seqNo+'　':'')+e.context,'small'));timeline.append(entry)
 }
 detail.append(timeline)
 if(p.observations>p.history.length)detail.append(element('p','显示最近六次表现。','small'))
 const latest=p.history[0].eventId
 const cohort=(cohorts.get(idFor(p.subject,latest))||[]).filter(x=>x.point_id!==p.point_id)
 if(cohort.length){
 detail.append(element('h3','最近一次记录中的其他步骤'))
 const links=element('div',null,'along')
 for(const x of cohort){
 const e=x.history.find(h=>h.eventId===latest)
 const b=element('button')
 b.append(element('span',x.name+(e.first?' · 最早失分':'')),pill({status:e.status,last:e}))
 b.onclick=()=>goTo(x,'学习记录')
 links.append(b)
 }
 detail.append(links)
 }
 }else detail.append(element('p',untested(p)?'已确认学过，还没有作答证据。暂不判断掌握程度。':hasPhase(p)?'保留进度，尚未确认学过。':'仅有历史线索，等待新的作答证据。','subtitle'))
 if(section!=='知识网络')showEdges(p,detail)
 if(p.refs.length){
 detail.append(element('h3','关联材料'))
 for(const r of p.refs.slice(0,12)){
 const row=element('div',null,'refs')
 row.append(element('span',r.seqNo?'#'+r.seqNo:r.basis==='已学范围'||r.id?.startsWith('scope/')?'进度':'历史','num'),element('span',r.topic),element('small',r.basis));detail.append(row)
 }
 if(p.refs.length>12)detail.append(element('p','显示前 12 份材料。','small'))
 }
 }
 if(small.matches)host.append(detail)
 detail.hidden=false
}
function reset(){active='';open=false;start=0;render()}
function chooseSection(value){
 section=value;mode='全部';$('kind').value='';$('find').value='';$('chapter').value='';reset()
}
function label(p){
 if(p.progress)return p.on||'暂无日期'
 if(p.catalogOnly)return p.chapter
 if(p.mode==='首次复习')return ''
 return p.mode||''
}
function showRow(p,list){
 const row=element('div',null,'row'),b=element('button',null,'item')
 const selected=p.point_id===active&&(!small.matches||open)
 b.setAttribute('aria-pressed',String(selected))
 const line=element('div',null,'line')
 line.append(element('strong',p.name),pill(p))
 const meta=element('div',null,'rowinfo')
 meta.append(element('span',p.subject+(p.progress?'':' · '+(p.frame?'练习重点':p.dimension))))
 if(section==='知识网络')meta.append(element('span',p.edges.size+' 项关联'))
 else if(!p.progress)meta.append(element('span',p.observations?p.observations+' 次记录':p.refs.length+' 份材料'))
 if(label(p))meta.append(element('span',label(p),p.catalogOnly||p.progress?'':'state'))
 if(p.recurrent||p.last?.first)meta.append(element('span',[p.recurrent?'复发':'',p.last?.first?'最早失分':''].filter(Boolean).join(' · '),'risk'))
 if(hasDate(p))meta.append(element('span',(p.ready?'已到期 ':p.mode==='首次复习'?'首次 ':p.last?'复查 ':'参考 ')+niceDate(p.due),'date'))
 b.append(line,meta)
 b.onclick=()=>{active=p.point_id;open=!selected||!small.matches;render();focusSelected()}
 row.append(b);list.append(row)
 if(p.point_id===active)showDetail(p,row)
}
function render(jump=false){
 if(!view)return
 const detail=$('detail'),grid=document.querySelector('.grid')
 if(detail.parentElement!==grid)grid.append(detail)
 const list=$('rows');list.replaceChildren()
 const network=section==='知识网络',schedule=section==='复习安排',progress=section==='学习进度'
 const all=network?[...graph.values()]:progress?progressRows:view.items
 const available=new Set([...graph.values()].map(p=>p.subject).concat(progressRows.map(p=>p.subject)))
 const order=(view.curriculum||[]).map(c=>c.subject)
 if(network)for(const s of order)available.add(s)
 const options=[...new Set([...order.filter(s=>available.has(s)),...available])]
 if(!available.has(subject))subject=''
 $('views').replaceChildren(...sections.map(k=>setTab(k,k,section,chooseSection)))
 $('subjects').replaceChildren(...['',...options].map(s=>setTab(s||'全部',s,subject,x=>{subject=x;mode='全部';$('chapter').value='';reset()})))
 $('kind').hidden=progress
 const chapters=$('chapter')
 chapters.hidden=!network
 if(network){
 const before=chapters.value
 const courses=(view.curriculum||[]).filter(c=>!subject||c.subject===subject)
 const ordered=courses.flatMap(c=>c.chapters.map(x=>x.title))
 const choices=[...new Set([...ordered,...all.filter(p=>!subject||p.subject===subject).flatMap(p=>p.areas)])]
 chapters.replaceChildren(new Option('全部章节',''))
 const remaining=new Set(choices)
 for(const course of courses){
  const books=new Map()
  for(const c of course.chapters){
   if(!c.book||!remaining.delete(c.title))continue
   if(!books.has(c.book)){
    const group=document.createElement('optgroup')
    group.label=(subject?'':course.subject+' · ')+c.book
    books.set(c.book,group);chapters.append(group)
   }
   books.get(c.book).append(new Option(c.title,c.title))
  }
 }
 for(const c of remaining)chapters.append(new Option(c,c))
 const guide=courses.find(c=>c.subject===subject)?.guide
 if(guide){
  const group=document.createElement('optgroup')
  group.label='一轮复习'
  for(const {label,title} of guide){
   group.append(new Option(label+'　'+title,label))
   choices.push(label)
  }
  chapters.append(group)
 }
 chapters.value=choices.includes(before)?before:''
 }
 const focusSearch=network&&mode==='练习重点'
 $('find').placeholder=focusSearch?'搜重点或用到的基础':network?'搜章节、知识或能力':progress?'搜章节或学习内容':'搜知识、能力或题号'
 const searchable=value=>{
  const text=String(value).toLowerCase()
  return network?text.normalize('NFKC').replace(/−/g,'-').replace(/[\\s、，,。·“”]/g,''):text
 }
 const raw=searchable($('find').value.trim().replace(/^#/,''))
 const kw=network&&view.curriculum?.some(c=>c.subject===subject&&c.guide)?raw.replace(/^一轮(?:书|复习)?第?([一二三四五六七八九十0-9]+)章$/,'一轮第$1章'):raw
 const base=all.filter(p=>(!subject||p.subject===subject)&&(progress||!$('kind').value||$('kind').value===p.dimension)&&
 (!network||!chapters.value||p.areas.includes(chapters.value)||p.frame?.round?.includes(chapters.value))&&(!kw||[
 p.name,...(p.areas||[]),p.frame?.book,p.frame?.under,...(p.frame?.tags||[]),
 ...(focusSearch&&p.frame?[...p.edges].filter(([,type])=>type==='前置').map(([n])=>n.name):[]),
 ...(p.group?.modules||[]),...(p.group?.focus||[]),...(p.targets||[]),...p.refs.flatMap(r=>[r.topic,r.seqNo]),...p.history.map(x=>x.evidence)
 ].some(x=>x!=null&&searchable(x).includes(kw))))
 const yes=()=>true
 let filters
 if(network){
 const hasFramework=(view.curriculum||[]).some(c=>!subject||c.subject===subject)
 $('caption').textContent=subject==='生物'&&hasFramework?'按教材或一轮书选章，也可搜“一轮第8章”“实验专题”。拔高拓展按需选用，各项分别复习。':subject==='化学'&&hasFramework?'按教材选章，或搜“跨章重点”“学生必做实验”。每项根据个人记录单独计算复习日期。':hasFramework?'按章节查练习重点。可在 GPT 对话中增删改框架，刷新后查看。个人复习日期单独计算。':'按章节浏览知识与能力。关联只说明它们可能一起使用，未记录的内容不计入个人档案。'
 filters={'全部':yes,...(hasFramework?{'练习重点':p=>!!p.frame}:{}),'已入档':p=>!p.catalogOnly,'个人补充':p=>!p.catalogOnly&&!p.listed,'未记录':p=>p.catalogOnly}
 }else if(progress){
 $('caption').textContent='显示每项内容最近确认的进度，可能滞后。预习和未学内容暂不进入主动复习。'
 filters={'全部':yes}
 for(const phase of ['在学','学过','预习','未学'])if(base.some(p=>p.phase===phase))filters[phase]=p=>p.phase===phase
 }else if(schedule){
 $('caption').textContent='到期项目供选题时参考。已自然巩固或训练价值低的内容可以休眠，出现新困难时再考虑复查。'
 filters={'主动复习':p=>!!p.mode&&!passive(p),'已到期':p=>p.ready,'观察':p=>['观察','仅记录','自然覆盖'].includes(p.mode),'休眠':p=>p.mode==='休眠'}
 }else{
 $('caption').textContent='查看实际作答、独立进步和待验证线索。点开一项可对照当时的依据。'
 filters={'全部':yes,'有记录':p=>p.observations>0,'仅线索':p=>!p.observations&&!untested(p)&&!hasPhase(p)}
 if(base.some(untested))filters['已学未测']=untested
 }
 if(!Object.hasOwn(filters,mode))mode=Object.keys(filters)[0]
 $('modes').classList.toggle('extended',Object.keys(filters).length>=4)
 $('modes').replaceChildren(...Object.entries(filters).map(([name,fn])=>setTab(name+' '+base.filter(fn).length,name,mode,x=>{mode=x;reset()})))
 const result=base.filter(filters[mode])
 if(!result.length){
 detail.hidden=true
 list.append(element('p',progress&&!progressRows.length?'暂无明确的进度记录。':schedule&&mode==='主动复习'?'当前范围内没有需要主动复习的项目。':!view.items.length&&!network?'还没有学习资料。':'没有匹配的项目。','empty'))
 return
 }
 if(jump)start=Math.max(0,Math.floor(result.findIndex(p=>p.point_id===active)/pageSize)*pageSize)
 if(start>=result.length)start=0
 const page=result.slice(start,start+pageSize)
 if(!page.some(p=>p.point_id===active))active=page[0].point_id
 for(const p of page)showRow(p,list)
 if(result.length>pageSize){
 const pager=element('nav',null,'pager')
 pager.setAttribute('aria-label','翻页')
 const previous=element('button','上一页'),next=element('button','下一页')
 previous.disabled=!start;next.disabled=start+pageSize>=result.length
 function turn(step){
 start+=step*pageSize;open=false;active='';render()
 const item=list.querySelector('.item')
 item.focus({preventScroll:true});$('modes').scrollIntoView({block:'start'})
 }
 previous.onclick=()=>turn(-1);next.onclick=()=>turn(1)
 pager.append(previous,element('span',(start+1)+'–'+(start+page.length)+' / '+result.length),next)
 list.append(pager)
 }
}
let progressRows=[]
function show(d){
 view=d
 makeIndex(d)
 progressRows=(d.progress||[]).map((p,i)=>({...p,name:p.topic,point_id:'progress-'+i,progress:true,refs:[],history:[]})).sort((a,b)=>(b.on||'').localeCompare(a.on||''))
 const s=d.summary
 $('overview').textContent=(offline?'本机快照　'+d.today+'　·　':'')+'已记录 '+(s.linkedEvents+s.standaloneEvents)+' 次作答与反馈，涉及 '+s.withEvidence+' 个知识点和能力'+(s.scopeSources?'，另有 '+s.scopeSources+' 条'+(d.progress?'进度记录':'已学范围'):'')
 $('nk').textContent=s.knowledge;$('na').textContent=s.abilities;$('ne').textContent=s.withEvidence
 render()
}
async function load(sync=false){
 $('refresh').disabled=true;$('notice').textContent=sync?'正在核对学习资料…':''
 try{
 const r=await fetch('/learning/data',{cache:'no-store'})
 if(!r.ok)throw Error()
 const payload=await r.json();show(payload);$('notice').textContent=payload.notice||(sync?'已同步学习资料，复习安排已经刷新。':'')
 }catch{
 if(!view)$('overview').textContent='档案暂不可用'
 $('notice').textContent='未能完成读取。'+(view?'当前仍显示上一次成功读取的资料。':'请检查登录状态后刷新。')
 }finally{$('refresh').disabled=false}
}
$('find').oninput=()=>{if(section!=='知识网络')mode='全部';reset()};$('kind').onchange=reset
$('chapter').onchange=reset
small.addEventListener('change',()=>{open=false;render()})
const panel=$('packPanel'),packList=$('packList'),packNote=$('packNote')
let packRows=[],pending=null,filesBySubject=null
const message=(s,error=false)=>{packNote.textContent=s;packNote.classList.toggle('problem',error)}
async function packCall(body){
 const res=await fetch('/learning/packages',{method:'POST',headers:{'Content-Type':'application/json','X-Wengu-Pack':'1'},body:JSON.stringify(body)})
 const result=await res.json()
 if(!res.ok)throw Error(result.error||'请刷新后重试')
 return result
}
function packButton(label,fn){
 const b=element('button',label,'action')
 b.onclick=()=>work(fn)
 return b
}
async function work(fn){
 if(panel.getAttribute('aria-busy')==='true')return
 panel.setAttribute('aria-busy','true')
 try{await fn()}catch(err){message(err.message||'操作失败，请重试',true)}
 finally{panel.removeAttribute('aria-busy')}
}
function resetPacks(){
 pending=null;filesBySubject=null
 $('packConfirm').hidden=true;$('packPick').hidden=true
 $('packFile').value=''
 $('packMain').hidden=false
 message('')
}
async function displayPacks(note=''){
 resetPacks()
 packList.replaceChildren()
 message('正在读取目录…')
 const {subjects}=await packCall({action:'list'})
 packRows=subjects
 for(const row of subjects){
   const {subject:s,configured,preset,revision}=row
   const line=element('div',null,'packRow'),title=element('div'),buttons=element('div',null,'packButtons')
   title.append(element('strong',s),element('small',(configured?'已启用':'未启用')+' · '+(revision?'版本 '+revision:preset?'预设':'自定义')))
   if(configured)buttons.append(packButton('导出',async()=>{
     const file=await packCall({action:'export',subject:s})
     const link=element('a')
     link.href=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}))
     link.download='温故-'+s+'.json'
     link.click()
     setTimeout(()=>URL.revokeObjectURL(link.href),60000)
     message('已生成「'+s+'」框架包。分享前请核对自填文字。')
   }))
   if(revision)buttons.append(packButton('撤销',()=>stage('undo',s)))
   if(configured)buttons.append(packButton('卸载',()=>stage('remove',s)))
   else if(preset)buttons.append(packButton('安装',()=>stage('install',s)))
   line.append(title,buttons);packList.append(line)
 }
 message(note)
}
async function stage(action,s,file){
 const row=packRows.find(r=>r.subject===s)
 const request={action,subject:s,revision:row?.revision||0,file}
 const result=await packCall({...request,preview:true})
 if(!result.changed){message('内容与当前版本相同，无需更新。');return}
 const label={import:row?.configured?'替换':'导入',install:'安装',remove:'卸载',undo:'撤销上次修改'}[action]
 const prior=result.before?'当前有 '+result.before.chapters+' 章。':'当前未启用。'
 const after=result.configured?'操作后有 '+result.chapters+' 章、'+result.items+' 个重点（含拓展）。':'操作后将停用本学科框架。'
 pending=request
 $('packMain').hidden=true;$('packPick').hidden=true;$('packConfirm').hidden=false
 $('packSummary').textContent=label+' · '+s
 $('packImpact').textContent=prior+after+' 只影响这门学科的框架，已有作答与复习日期保留。'
 $('packApply').textContent='确认'+label
 message('')
 $('packCancel').focus()
}
$('packs').onclick=()=>{panel.showModal();work(()=>displayPacks())}
$('packCancel').onclick=resetPacks
$('packApply').onclick=()=>work(async()=>{
 if(!pending)return
 const saved=await packCall({...pending,preview:false})
 if(!saved.saved)throw Error('未更改框架，请刷新后重试')
 await displayPacks('「'+saved.subject+'」已更新到版本 '+saved.revision+'。')
 await load()
})
$('packUpload').onclick=()=>{$('packFile').value='';$('packFile').click()}
$('packFile').onchange=()=>work(async()=>{
 const file=$('packFile').files[0]
 if(!file)return
 resetPacks()
 if(file.size>1600000)throw Error('文件过大，请按学科拆分。')
 let obj
 try{obj=JSON.parse(await file.text())}catch{throw Error('无法读取，请选用 JSON 格式的框架包。')}
 if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('请选用有效的框架包。')
 if(obj.format==='wengu/1')return stage('import',obj.subject,obj)
 const names=Object.keys(obj)
 if(!names.length||names.length>100)throw Error('没有可导入的学科，或学科数量过多。')
 if(names.length===1)return stage('import',names[0],obj)
 filesBySubject=obj
 const pick=$('packSubject')
 pick.replaceChildren(...names.map(n=>new Option(n,n)))
 $('packPick').hidden=false
 message('旧版文件包含多个学科，请逐科预览和导入。')
})
$('packPreview').onclick=()=>work(()=>{
 const s=$('packSubject').value
 return stage('import',s,{[s]:filesBySubject[s]})
})

$('packs').hidden=!!offline
$('refresh').onclick=()=>load(true)
if(offline){$('refresh').hidden=true;$('home').hidden=true;show(offline)}
else load()
</script></body></html>`
}
