import { readFile } from 'node:fs/promises'
import { createCatalog } from '../worker/learning/catalog.js'
import { createLearning } from '../worker/learning/engine.js'
import { learningPage } from '../worker/learning/page.js'

const root = new URL('../', import.meta.url)
const read = path => readFile(new URL(path, root), 'utf8')
const modules = {
  'learning/edit.js': 'createFrameworkEditor',
  'learning/catalog.js': 'createCatalog',
  'learning/engine.js': 'createLearning',
  'learning/page.js': 'learningPage',
  'learning/names.js': 'createNameLookup',
  'review/chapters.js': 'createChapterPlan',
  'review/service.js': 'createReviewService',
  'review/activity.js': 'createActivity',
  'review/summary.js': 'studySummary'
}

// Keep JSON separate from the ESM transformations. No user value is interpreted as code.
export async function bundle(config) {
  const catalog = createCatalog(config)
  let source = await read('worker/index.js')
  const insert = async (target, path, symbol, specifier) => {
    const line = "import { "+symbol+" } from './"+specifier+"'"
    const code = await read('worker/'+path)
    if (!target.includes(line) || !code.includes('export function '+symbol+'('))
      throw Error('无法打包模块 '+path)
    return target.replace(line, () => code.replace(/^export /m, ''))
  }
  for (const [path, symbol] of Object.entries(modules))
    source = await insert(source, path, symbol, path)
  source = await insert(source, 'learning/framework.mjs', 'createFramework', 'framework.mjs')
  const marker = "import config from '../framework.json' with { type: 'json' }"
  if (!source.includes(marker)) throw Error('缺少框架配置入口')
  source = source.replace(marker, () => 'const config = JSON.parse('+JSON.stringify(JSON.stringify(config))+')')
  if (/^import /m.test(source)) throw Error('服务仍依赖未打包的模块')
  const engine = createLearning(catalog)
  const preview = learningPage({...catalog.framework.reader(engine.profile(engine.empty())), preview:true})
  return { source, preview }
}
