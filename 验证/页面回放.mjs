// Synthetic-only UI check. No account or production connection. Pass the module path as argv[2] to verify a mirror.
import {createRequire} from 'node:module'
import {existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {learningPage}=await import(process.argv[2]?pathToFileURL(process.argv[2]):new URL('../服务/worker/learning/page.js',import.meta.url))
const {chromium}=createRequire(import.meta.url)('playwright')
const binary=[chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const today='2026-12-20'
const prior={eventId:'prev',on:'2026-12-10',status:'迁移',sourceType:'变式复练',evidence:'独立选择正确的参照点。',context:'检验条件'}
const first={eventId:'shared',on:'2026-12-19',status:'薄弱',change:'复发',sourceType:'独立作答',evidence:'混淆两个基准。',context:'新的任务',first:true}
const companion={eventId:'shared',on:'2026-12-19',status:'独立',sourceType:'独立作答',evidence:'方程列对。',context:'新的任务'}
const seed={subject:'物理',dimension:'能力',name:'判断运动轨迹与受力方向',status:'待验证',observations:0,history:[],last:null,best:null,refs:[{id:'x',seqNo:101,topic:'课堂例题',basis:'历史失误'}],next:'换一个参照点，看能否独立分析运动。',timing:'隔日再检验。',hadError:true,point_id:'old'}
const sample={
 today,summary:{knowledge:1,abilities:3,withEvidence:2,linkedSources:1,linkedEvents:2,standaloneEvents:0,scopeSources:1},
 items:[
 {...seed,name:'选取参照点并说明选择依据',point_id:'a',status:'薄弱',due:today,best:prior,last:first,recurrent:true,observations:2,history:[first,prior]},
 {...seed,name:'列方程',point_id:'b',status:'独立',due:'2026-12-26',best:companion,last:companion,observations:1,history:[companion]},
 {...seed,name:'抛体运动',point_id:'c',dimension:'知识点',basis:'已学范围',hadError:false,confirmedScope:true,refs:[{id:'scope/p',topic:'课堂进度 </script><i id="injected">foo</i>',basis:'已学范围'}]},
 seed]
}
const legacy=structuredClone(sample)
legacy.items.splice(2,1)
legacy.summary.knowledge=0
delete legacy.summary.scopeSources
for(const p of legacy.items){delete p.best;delete p.recurrent;for(const h of p.history)delete h.first}
const server=createServer((req,res)=>{
  const path=req.url
  if(path==='/learning/data'||path==='/learning/sync'&&req.method==='POST'&&req.headers['x-pony']==='1'){
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(sample))
  }else if(['/learning','/offline','/old'].includes(path)){
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'});res.end(learningPage(path==='/offline'?sample:path==='/old'?legacy:null))
  }else{res.writeHead(404);res.end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const host='http://127.0.0.1:'+server.address().port
let browser
try{
  browser=await chromium.launch({headless:true,executablePath:binary})
  const page=await browser.newPage()
  page.setDefaultTimeout(3000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(host+'/')?r.continue():r.abort())
  const detail=page.locator('#detail'),list=page.locator('#rows .item')
  const fit=async()=>assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.panel:not([hidden]),.item,.countline,.along button')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth])),[])
  for(const width of [320,390,400,430,741,900,991,1120,1440]){
    await page.setViewportSize({width,height:810})
    assert.ok((await page.goto(host+'/learning')).ok())
    await list.first().waitFor()
    assert.equal(await list.count(),4)
    await fit()
    assert.match(await list.first().textContent(),/复发.*最早失分/)
    assert.match(await page.locator('#overview').textContent(),/1 条已学范围/)
    if(width<=740){assert.ok(await detail.isHidden());await list.first().click()}
    assert.match(await detail.textContent(),/最佳独立表现迁移2026-12-10最近表现薄弱2026-12-19/)
    assert.match(await detail.textContent(),/最早失分的一步/)
    await fit()
    if(process.env.PONY_UI_SHOT&&[390,1440].includes(width))await page.screenshot({path:process.env.PONY_UI_SHOT+'-'+width+'.png',fullPage:true})
    await page.locator('.along button').click()
    assert.equal(await detail.locator('h2').textContent(),'列方程')
    assert.equal(await detail.locator('.contrast').count(),0)
    assert.match(await page.locator('.along button').textContent(),/最早失分/)
    await page.locator('#modes').getByText('已学未测 1').click()
    assert.equal(await list.count(),1)
    assert.match(await list.first().textContent(),/抛体运动.*已学未测/)
    if(width<=740)await list.first().click()
    assert.match(await detail.textContent(),/暂不判断掌握程度/)
    assert.equal(await detail.locator('.refs .num').textContent(),'进度')
    assert.equal(await page.locator('#injected').count(),0)
    await fit()
    await page.locator('#kind').selectOption('能力')
    assert.equal(await list.count(),3)
    await page.locator('#modes').getByText('仅线索 1').click()
    assert.equal(await list.count(),1)
    await page.locator('#find').fill('列方程')
    assert.equal(await list.count(),1)
    await page.locator('#refresh').click()
    await page.locator('#notice').getByText(/已同步学习资料/).waitFor()
    console.log(width+'px OK')
  }
  for (const path of ['/offline','/old']){
    await page.goto(host+path)
    await list.first().waitFor()
    assert.ok(await page.locator('#refresh').isHidden())
    assert.equal(await page.locator('#injected').count(),0)
    assert.equal(await detail.locator('.contrast').count(),path==='/old'?0:1)
    assert.equal(await list.count(),path==='/old'?3:4)
  }
  assert.deepEqual(errors,[])
  console.log('PASS cohort links, first step, prior vs current, confirmed scope, filters, sync, offline payload, legacy reader')
}finally{
  if(browser)await browser.close()
  server.close()
}
