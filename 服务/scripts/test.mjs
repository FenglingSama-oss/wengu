import {execFileSync} from 'node:child_process'
import {readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const folder=new URL('./',import.meta.url)
for(const name of ['build.mjs','validate-artifact.mjs',...readdirSync(folder).filter(f=>/^test-.*\.mjs$/.test(f)).sort()]){
 execFileSync(process.execPath,['--no-warnings',fileURLToPath(new URL(name,folder))],{stdio:'inherit'})
}
