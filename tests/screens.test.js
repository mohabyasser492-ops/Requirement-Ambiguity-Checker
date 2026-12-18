import test from 'node:test'
import '../build.js'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {lab} from './lab.js'
import * as domain from '../src/domain.js'
import {Script} from 'node:vm'
const text=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const bind=src=>src.replace(/^import (.*) from .*$/m,'const $1 = domain')
const walk=new Function('domain',bind(text('public/walk.js')).replace('export async','async')+'\nreturn walk')(domain)
function renderer(){
 const nodes={},location={hash:'',protocol:'http:',pathname:'/demo'}
 const document={addEventListener(){},querySelector:k=>nodes[k]??={innerHTML:'',value:''}}
 const window={addEventListener(){}},localStorage={getItem(){},setItem(){}}
 const history={replaceState(a,b,s){location.hash=s}}
 const js=bind(text('public/app.js')).split("if(location.pathname==='/demo'){")[0]
 const client=new Function('domain','document','window','location','localStorage','history',js+'\nreturn {drawScene,pdfReport,exportRows}')(domain,document,window,location,localStorage,history)
 return {client,nodes}
}
test('Every tour scene renders from actual HTTP responses and SQL queries',async t=>{
 const l=await lab();t.after(()=>l.stop())
 const {call}=l.client('/demo-api'),{client,nodes}=renderer(),frames=[],routes=new Set()
 await walk(async(op,b)=>{
  const bad=op==='export'&&frames.at(-1)?.page.startsWith('criteria')
  const r=await call(op,b,bad?400:200)
  if(r.error)throw Error(r.error)
  return r
 },async scene=>{
  await client.drawScene(scene)
  let html=nodes['#app'].innerHTML
  assert.ok(html.includes('<h1>'),scene.page)
  assert.ok(!html.includes('[object Object]'))
  if(scene.page)assert.ok(html.includes('class="active" href="#'+scene.page.split('/')[0]+'"'),scene.page)
  if(scene.sql)html=html.replace('Loading…',nodes['#dbRows'].innerHTML)
  if(scene.input)html=html.replace('</textarea>',scene.input+'</textarea>').replace('<p>Numbered records appear here as you type.</p>',nodes['#preview'].innerHTML)
  if(scene.exports){
   const f=scene.exports[0],rows=client.exportRows(f),pdf=client.pdfReport(f,rows)
   assert.match(pdf,/%PDF-1.4/);assert.match(pdf,/REQ-007/);assert.equal(rows[1][8],'BR-02')
   if(process.env.RAC_CAPTURE){mkdirSync('dist',{recursive:true});writeFileSync('dist/sample.pdf',pdf)}
  }
  const {data,exports,...rest}=scene
  frames.push({...rest,role:data?.me.role,html})
  routes.add(scene.page.split('/')[0])
 })
 assert.equal(routes.size,17)
 assert.deepEqual(frames.filter(f=>f.sql).map(f=>f.sql.rows.length),[7,8,8])
 if(process.env.RAC_CAPTURE)writeFileSync('dist/screens.json',JSON.stringify(frames))
})
test('Standalone prototype boots and changes roles using local state',async()=>{
 const html=text('dist/RAC_Prototype.html')
 const script=html.split('<script type="module">')[1].split('</script>')[0]
 assert.ok(script.includes('const offline=true'))
 new Script(script)
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 const location={hash:'',protocol:'file:',pathname:'/prototype.html'}
 const dom={addEventListener(){},querySelector(){return {innerHTML:''}}}
 const history={replaceState(a,b,s){location.hash=s}}
 const sandbox=new Function('window','document','location','localStorage','sessionStorage','history',script+'\nreturn {api,drawScene}')({addEventListener(){}},dom,location,storage,storage,history)
 for(let email of domain.emails){
  let {data}=await sandbox.api('login',{email,password:domain.demoPass})
  assert.equal(data.me.email,email)
  await sandbox.drawScene({data,page:'dashboard'})
  await sandbox.api('logout')
 }
})

