const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { app, BrowserWindow } = require('electron')
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'traloom-settings-feedback-'))
app.setPath('userData', temporary)
const output = path.resolve('out/renderer')
const bundle = path.join(output, 'settings-feedback-check.mjs')
const html = path.join(output, 'settings-feedback-check.html')
let window
app.whenReady().then(async () => {
  await require('esbuild').build({
    stdin: { contents: `
      import React from 'react'; import {createRoot} from 'react-dom/client';
      window.testResult={ok:true,text:'Traloom 2468'};
      window.api={listLlmConfigs:async()=>[],getLlmAssignments:async()=>({}),recognizeVision:async()=>window.testResult};
      import('./src/renderer/src/pages/Settings/Settings').then(({default:Settings})=>createRoot(document.getElementById('root')).render(React.createElement(Settings,{onBack:()=>{}})));
    `, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, platform: 'browser', format: 'esm', outfile: bundle, jsx: 'automatic',
    alias: { '@renderer': path.resolve('src/renderer/src'), '@shared': path.resolve('src/shared') }
  })
  const css = fs.readdirSync(path.join(output, 'assets')).find(name => name.endsWith('.css'))
  fs.writeFileSync(html, `<html lang="zh"><meta charset="utf-8"><link rel="stylesheet" href="./assets/${css}"><div id="root"></div><script type="module" src="./settings-feedback-check.mjs"></script></html>`)
  window = new BrowserWindow({ show: false, width: 1100, height: 850, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } })
  await window.loadFile(html)
  const evaluate = code => window.webContents.executeJavaScript(code)
  const wait = async code => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(code)) return
      await new Promise(resolve => setTimeout(resolve, 30))
    }
    throw new Error('UI timeout: ' + code)
  }
  await wait(`[...document.querySelectorAll('button')].some(b=>b.textContent==='测试图片识别')`)
  for (const [result, expected] of [
    [{ ok: true, text: 'Traloom 2468' }, '测试通过：图片识别可用'],
    [{ ok: true, text: '2468' }, '测试未通过：识别内容不匹配'],
    [{ ok: false, error: 'HTTP 401' }, '测试失败'],
    [{ ok: false, error: '已取消，未发送图片。' }, '测试已取消']
  ]) {
    await evaluate(`window.testResult=${JSON.stringify(result)};[...document.querySelectorAll('button')].find(b=>b.textContent==='测试图片识别').click()`)
    await wait(`document.body.textContent.includes(${JSON.stringify(expected)})`)
    assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`), true)
    if (result.ok && result.text.includes('Traloom')) fs.writeFileSync('/tmp/traloom-settings-feedback.png', (await window.webContents.capturePage()).toPNG())
  }
  console.log('Settings UI: pass, mismatch, failure and cancellation feedback verified without model requests or project access.')
  window.destroy()
  app.quit()
}).catch(error => { console.error(error); app.exit(1) })
app.on('will-quit', () => {
  fs.rmSync(bundle, { force: true }); fs.rmSync(html, { force: true }); fs.rmSync(temporary, { recursive: true, force: true })
})
