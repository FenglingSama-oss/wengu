import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
export function sandbox(){
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec(fs.readFileSync(new URL('../drizzle/0000_learning.sql',import.meta.url),'utf8'))
 sqlite.exec(fs.readFileSync(new URL('../drizzle/0001_name_lookup.sql',import.meta.url),'utf8'))
 sqlite.exec(fs.readFileSync(new URL('../drizzle/0002_wengu_activity.sql',import.meta.url),'utf8'))
 sqlite.exec(fs.readFileSync(new URL('../drizzle/0003_framework_versions.sql',import.meta.url),'utf8'))
 sqlite.exec(fs.readFileSync(new URL('../drizzle/0004_evidence_corrections.sql',import.meta.url),'utf8'))
 const db={
  prepare(sql){if(sql.includes(';'))throw Error('one statement required')
   return {bind(...args){if(args.length>100||args.some(a=>a===undefined))throw Error('invalid values')
    return {sql,args}}}},
  async batch(statements){
   sqlite.exec('BEGIN')
   try{
    const result=statements.map(({sql,args})=>{
     const s=sqlite.prepare(sql)
     if(sql.startsWith('SELECT '))return {results:s.all(...args),success:true,meta:{changes:0}}
     const out=s.run(...args)
     return {success:true,results:[],meta:{changes:out.changes}}
    })
    sqlite.exec('COMMIT')
    return result
   }catch(e){sqlite.exec('ROLLBACK');throw e}
  }
 }
 const store=new Map()
 let revision=0
 const bucket={
  async head(key){const obj=store.get(key);return obj?{etag:obj.etag}:null},
  async get(key){const obj=store.get(key)
   return obj?{etag:obj.etag,json:async()=>JSON.parse(obj.content)}:null},
  async put(key,content,{onlyIf}={}){
   if(onlyIf?.etagMatches&&store.get(key)?.etag!==onlyIf.etagMatches)return null
   if(onlyIf?.etagDoesNotMatch==='*'&&store.has(key))return null
   const r={etag:String(++revision),content}
   store.set(key,r)
   return r
  }
 }
 return {sqlite,env:{DB:db,BUCKET:bucket},store}
}
// Default framework queries may only read the framework table, never personal learning records.
export const frameworkOnly=env=>({DB:{
 prepare(sql){
   if(!sql.startsWith('SELECT ')||!sql.includes('wengu_framework_versions')||/learning_|wengu_activity/i.test(sql))throw Error('Unexpected personal read')
   return env.DB.prepare(sql)
 },
 batch:ops=>env.DB.batch(ops)
}})
export const localCall=(worker,env,user='demo')=>async(path,data)=>{
 const headers={'oai-authenticated-user-id':user,'Content-Type':'application/json','x-pony':'1'}
 const request=new Request('https://preview.invalid/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined})
 return worker.fetch(request,env)
}
