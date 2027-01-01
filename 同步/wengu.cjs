'use strict'
// Receives a signed-in, complete learning snapshot on stdin. Never opens the old notebook.
const {join,dirname}=require('node:path')
const {pathToFileURL}=require('node:url')
async function apply(){
 let text=''
 process.stdin.setEncoding('utf8')
 for await(const chunk of process.stdin){text+=chunk;if(text.length>50000000)throw Error()}
 const {learning}=JSON.parse(text)
 if(!learning?.full||!learning.counts||!learning.data)throw Error()
 const root=join(dirname(dirname(__dirname)),'知识与能力档案')
 const {mirrorLearning}=await import(pathToFileURL(join(root,'程序','mirror.mjs')).href)
 const result=mirrorLearning(learning)
 if(!result.ok||result.stale)throw Error()
 process.stdout.write(JSON.stringify({cloudTime:learning.syncedAt,points:result.points,scope:result.scopeSources,
  linkedEvents:result.linkedEvents,standaloneEvents:result.standaloneEvents}))
}
apply().catch(()=>{process.exitCode=1})
