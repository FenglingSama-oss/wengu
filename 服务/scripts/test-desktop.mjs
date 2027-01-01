import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {sandbox,localCall} from './mock-store.mjs'
const {env,store,sqlite}=sandbox()
const gen=async()=>crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
const pair=await gen(),other=await gen()
const publicKey=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64')
const binding=JSON.stringify({owner:'demo',publicKey})
const now=Date.now()
const body=JSON.stringify({format:'WenguMirror1'})
const headers=async(time=now,key=pair,payload=body)=>{
 const data=new TextEncoder().encode('PonySync/v1 POST /desktop-sync\n'+time+'\n'+payload)
 const sign=Buffer.from(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,data)).toString('base64')
 return {'x-pony':'1','x-pony-time':String(time),'x-pony-signature':sign,'content-type':'application/json'}
}
const run=(h,payload=body,path='desktop-sync')=>worker.fetch(new Request('https://preview.invalid/'+path,{method:'POST',headers:h,body:payload}),env)
const good=await headers()
assert.equal((await run(good)).status,403)
env.PONY_DESKTOP_BINDING=binding
for(const h of [{},await headers(now,other),await headers(now-300000),await headers(now+300000),
 {...good,origin:'https://untrusted.invalid'},{...good,'oai-authenticated-user-id':'different'},
 {...good,'x-pony-signature':'a'.repeat(88)},{...good,'x-pony-time':String(now+1)}])assert.equal((await run(h)).status,403)
assert.equal((await run(good,body+' ')).status,403)
assert.equal((await run(good,body,'sync')).status,401)
assert.equal((await run(good,body,'learning/data')).status,401)
assert.equal(store.size,0)
const ok=await run(good)
assert.equal(ok.status,200)
const v=await ok.json()
assert.ok(v.learning.full)
assert.deepEqual(v.learning.counts,{events:0,references:0,points:0})
assert.equal((await run(good)).status,409)
assert.equal((await run(await headers(now+2))).status,200)
const old=JSON.stringify({format:'PonyStudy1',rows:[]})
assert.equal((await run(await headers(now+3,pair,old),old)).status,403)
assert.equal((await localCall(worker,env)('sync',{rows:[]})).status,410)
assert.equal(store.size,0)
sqlite.close()
console.log('Mirror checks passed: signed scope, expiry, replay, old upload denied.')
