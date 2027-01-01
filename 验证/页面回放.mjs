import {createRequire} from 'node:module'
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {bundle} from '../服务/scripts/bundle.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const executablePath=[chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const editor=new URL('../框架编辑器.html',import.meta.url).href
const browser=await chromium.launch({executablePath})
try{
  const page=await browser.newPage({acceptDownloads:true})
  const errors=[],requests=[]
  page.setDefaultTimeout(4500)
  page.on('pageerror',err=>errors.push(err.message))
  await page.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort()})
  page.on('dialog',d=>d.accept())
  const click=text=>page.getByRole('button',{name:text,exact:true}).click()
  const checkWidth=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
  async function download(){
    const [file]=await Promise.all([page.waitForEvent('download'),click('导出框架')])
    assert.equal(file.suggestedFilename(),'framework.json')
    return JSON.parse(await readFile(await file.path(),'utf8'))
  }
  const subject='阅读与表达',title='段落结构',name='找到中心句',changed='定位中心句'
  const body='保留原文中的符号 </script><em>test</em>。'
  await page.goto(editor)
  assert.deepEqual(await download(),{})
  await page.locator('#options summary').click()
  for(const [id,text] of Object.entries({subject,chapter:title,name,body,base:'段落\n关键词',tags:'中心'}))
    await page.fill('#'+id,text)
  await click('添加到目录')
  await click('编辑')
  await page.fill('#name',changed)
  await click('保存修改')
  const data=await download()
  assert.deepEqual(data[subject].chapters[0].items[0],{name:changed,body,base:['段落','关键词'],tags:['中心']})
  await click('移除学科')
  assert.deepEqual(await download(),{})
  await click('撤销')
  assert.deepEqual(await download(),data)
  await click('移除章节')
  assert.deepEqual(await download(),{})
  await page.setInputFiles('#file',{name:'framework.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  await page.getByText(changed,{exact:true}).waitFor()
  assert.deepEqual(await download(),data)
  for(const width of [320,390,760,1024,1366]){
    await page.setViewportSize({width,height:850})
    await checkWidth()
  }
  await click('移除')
  assert.deepEqual(await download(),{})
  const tab=await browser.newPage()
  tab.on('pageerror',e=>errors.push(e.message))
  await tab.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort()})
  await tab.setContent((await bundle({})).preview)
  assert.ok((await tab.innerText('body')).includes('暂无内容'))
  const {preview}=await bundle(data)
  for(const width of [320,390,760,1024,1366]){
    const view=await browser.newPage({viewport:{width,height:850}})
    view.setDefaultTimeout(4500)
    view.on('pageerror',e=>errors.push(e.message))
    await view.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort()})
    await view.setContent(preview)
    await view.getByRole('button',{name:subject,exact:true}).click()
    await view.locator('#chapter').selectOption(title)
    await view.locator('#find').fill('中心')
    await view.locator('.item').filter({hasText:changed}).click()
    assert.ok((await view.innerText('#detail')).includes(body))
    assert.equal(await view.locator('#detail em').count(),0)
    assert.ok(await view.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    await view.close()
  }
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
  console.log('✓ 离线编辑、导出、重载、删除与撤销。空白与自定义预览、五种屏宽、搜索与详情通过。')
}finally{await browser.close()}
