import { copyFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const ports = { bid: 5180, admin: 5181, brand: 5182, public: 5183, operations: 5185, 'external-entrustment': 5186 }
export const internal = ['bid', 'admin', 'brand', 'operations']
export const external = 'external-entrustment'

export function portalKey(value) {
  if (value && !Object.hasOwn(ports, value)) throw new Error(`未知门户 ${value}`)
  return value || ''
}

export function outputDir(portal) {
  return `./dist/${portal || 'site'}`
}

/** 独立门户只编译自身页面。聚合站点则采用 src/pages 的文件路由。 */
export function portalEntries(portal, bidEnabled) {
  const login = portal !== external && (portal !== 'bid' || bidEnabled)
  return {
    name: 'jindian-portal-entries',
    hooks: {
      'astro:config:setup'({ injectRoute, command }) {
        if (!portal) return
        const page = (pattern, path) => injectRoute({
          pattern,
          entrypoint: fileURLToPath(new URL(`../src/pages/${path}.astro`, import.meta.url)),
        })
        if (portal === external) {
          page('/', 'external/entrustment/index')
          return
        }
        page('/', `${portal}/index`)
        if (login || command === 'dev') page('/login', portal === 'public' ? 'public/login/index' : '[portal]/login')
        if (portal === 'public') page('/projects', 'public/projects')
      },
      async 'astro:build:done'({ dir }) {
        const bases = portal ? (login ? [''] : []) : ['', ...[...internal, 'public'].map(key => `${key}/`)]
        for (const base of bases) {
          await copyFile(new URL(`${base}login/index.html`, dir), new URL(`${base}login.html`, dir))
        }
        if (portal && portal !== external) {
          await writeFile(new URL('.jindian-portal', dir), `${portal}\n`, { encoding: 'ascii', flag: 'wx' })
        }
      },
    },
  }
}

/** 只改服务器查找的文件，保留地址栏中的邀请码、OAuth 查询参数和 hash。 */
export function entryMiddleware(portal, preview = false) {
  return (req, _res, next) => {
    const url = req.url || '/'
    const [path] = url.split('?', 1)
    const query = url.slice(path.length)
    const invite = /^\/e\/[\w-]{8,10}\/?$/.test(path)
    if (portal === external) {
      if (invite || /^\/e\/preview\/?$/.test(path) || /^\/external\/entrustment\/?$/.test(path)) req.url = `/${query}`
      else if (path.startsWith('/external/')) req.url = url.slice('/external'.length)
    } else if (!portal && invite) {
      req.url = `/external/entrustment/${query}`
    } else if (!preview && /^\/(?:(?:admin|bid|brand|operations|public)\/)?login\.html$/.test(path)) {
      req.url = path.replace(/\.html$/, '/') + query
    }
    next()
  }
}

const tender = '^/api/public/tender/(context|entrustments)(?:\\?|$)'
export function proxies(portal, env) {
  const api = env.VITE_INTERNAL_API_PROXY_TARGET || 'http://127.0.0.1:8080'
  const intake = {
    target: env.EXTERNAL_ENTRUSTMENT_PROXY_TARGET || api,
    changeOrigin: false,
    configure(proxy) {
      proxy.on('proxyReq', request => {
        request.removeHeader('cookie')
        request.removeHeader('authorization')
      })
      proxy.on('proxyRes', response => { delete response.headers['set-cookie'] })
    },
  }
  if (portal === external) return { [tender]: intake }
  const catalog = {
    target: env.VITE_PUBLIC_API_PROXY_TARGET || env.VITE_PUBLIC_API_BASE_URL || 'https://catalog-api-test.zheyi.in:31627',
    changeOrigin: true,
    secure: false,
    configure(proxy) { proxy.on('proxyReq', request => request.removeHeader('origin')) },
  }
  if (portal === 'public') return { '/api': catalog }
  const proxy = {}
  if (portal === 'bid') {
    const target = env.EXTERNAL_ENTRUSTMENT_DEV_PROXY_TARGET || `http://127.0.0.1:${ports[external]}`
    Object.assign(proxy, { '/e/': { target }, '/external/': { target, ws: true }, [tender]: { target } })
  } else if (!portal) {
    proxy[tender] = intake
    if (env.VITE_PUBLIC_API_PROXY_TARGET) proxy['/api/public/'] = catalog
  }
  proxy['/api'] = { target: api, changeOrigin: false, xfwd: false }
  return proxy
}
