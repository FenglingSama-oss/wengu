import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises'
import { bundle } from './bundle.mjs'

const root = new URL('../', import.meta.url)
const file = path => new URL(path, root)
try {
  const config = JSON.parse((await readFile(file('framework.json'), 'utf8')).replace(/^\uFEFF/, ''))
  const {source, preview} = await bundle(config)
  await Promise.all(['dist/server/','dist/.openai/'].map(dir=>mkdir(file(dir),{recursive:true})))
  await writeFile(file('dist/server/index.js'),source)
  await copyFile(file('.openai/hosting.json'),file('dist/.openai/hosting.json'))
  // The offline preview stays outside the deployment folder.
  await writeFile(file('框架预览.html'),preview)
  console.log('已构建 '+Object.keys(config).length+' 门学科。双击服务目录下的「框架预览.html」查看。')
} catch (error) {
  console.error('构建失败，请核对 framework.json 和项目文件。'+error.message)
  process.exitCode = 1
}
