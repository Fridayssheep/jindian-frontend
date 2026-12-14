import { spawn } from 'node:child_process'
import { loadEnv } from 'vite'
import { external, portalKey, ports } from '../config/portals.mjs'

const [command, target, ...args] = process.argv.slice(2)
if (!['dev', 'build'].includes(command)) throw new Error('请指定 dev 或 build')
const portals = target === 'all' ? Object.keys(ports) : [portalKey(target)]
const children = new Set()
function stop() { for (const child of children) child.kill('SIGTERM') }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
function start(portal) {
  const child = spawn('astro', [command, ...args], {
    stdio: 'inherit',
    env: { ...process.env, JINDIAN_PORTAL: portal },
  })
  children.add(child)
  return new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      children.delete(child)
      if (code && !signal) { stop(); reject(new Error(`${portal} ${command} 失败 (${code})`)) }
      else resolve()
    })
  })
}
if (command === 'dev') {
  const env = loadEnv('development', process.cwd(), '')
  const targetURL = env.EXTERNAL_ENTRUSTMENT_DEV_PROXY_TARGET?.replace(/\/$/, '')
  if (target === 'bid' && !args.includes('--port') && (!targetURL || targetURL === `http://127.0.0.1:${ports[external]}`)) portals.push(external)
  await Promise.all(portals.map(start))
} else {
  // 每个门户独立构建，控制同时驻留的 Rollup 模块图数量。
  for (const portal of portals) await start(portal)
}
