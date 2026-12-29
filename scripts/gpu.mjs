import { chromium } from './navigateur.mjs'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--ignore-gpu-blocklist'] })
const p = await b.newPage(); await p.goto('http://localhost:3150/', { waitUntil: 'domcontentloaded' }).catch(() => p.goto('chrome://gpu'))
console.log(await p.evaluate(async () => { const a = await navigator.gpu?.requestAdapter(); return a ? { v: a.info?.vendor, arch: a.info?.architecture, f: [...a.features], tex: a.limits.maxTextureDimension2D, buf: a.limits.maxStorageBuffersPerShaderStage } : 'pas de WebGPU' }))
await b.close()
