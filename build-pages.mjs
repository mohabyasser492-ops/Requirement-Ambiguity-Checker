// Run after npm install --no-save --ignore-scripts sql.js@1.13.0
// Build a separate offline-first edition for static hosting. The Node server stays intact.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import initSqlJs from 'sql.js'
const dbWorker=function(){
  importScripts('sql-wasm.js')
  const storage = new Promise((resolve,reject)=>{
    const ref=indexedDB.open('RAC-CSE251-SQLite',1)
    ref.onupgradeneeded=()=>ref.result.createObjectStore('workspaces')
    ref.onsuccess=()=>resolve(ref.result)
    ref.onerror=()=>reject(ref.error)
  })
  const ready=Promise.all([initSqlJs({locateFile:f=>new URL(f,self.location.href).href}),import('./api.js'),storage])
  function memory(idb,slot,value){
    return new Promise((resolve,reject)=>{
      const tx=idb.transaction('workspaces',value?'readwrite':'readonly')
      const store=tx.objectStore('workspaces')
      const req=value?store.put(value,slot):store.get(slot)
      tx.oncomplete=()=>resolve(req.result)
      tx.onerror=tx.onabort=()=>reject(tx.error||new Error('Cannot save the SQLite workspace.'))
    })
  }
  async function request({slot,body}){
    const [SQL,{api},idb]=await ready
    const entry=body.op==='startDemo'&&slot==='demo'?{}:await memory(idb,slot)||{}
    const sql=new SQL.Database(entry.bytes)
    try {
      if(!entry.bytes)sql.run(schema)
      const cookies=entry.cookies||{}
      let dirty=false
      function query(statement,params){
        const s=sql.prepare(statement),rows=[]
        try{s.bind(params);while(s.step())rows.push(s.getAsObject());return rows}finally{s.free()}
      }
      const db={
        setCookie(k,v){cookies[k]=v;dirty=true},
        get:key=>query('SELECT rev,payload FROM workspaces WHERE id=?',[key])[0],
        insert(key,payload){sql.run('INSERT INTO workspaces VALUES (?,0,?,datetime())',[key,payload]);dirty=true},
        update(key,rev,payload){sql.run('UPDATE workspaces SET payload=?,rev=rev+1,updated_at=datetime() WHERE id=? AND rev=?',[payload,key,rev]);dirty=true;return sql.getRowsModified()},
        inspect:key=>query('SELECT project,requirement,version,status,text FROM requirements WHERE workspace=?',[key])
      }
      const headers={'Content-Type':'application/json','X-RAC':'1','X-Workspace':Object.entries(cookies).map(([k,v])=>k+'='+v).join('; ')}
      const req=new Request(new URL(slot==='demo'?'/demo-api':'/api',self.location.href),{method:'POST',headers,body:JSON.stringify(body)})
      const response=await api(req,db)
      if(dirty)await memory(idb,slot,{bytes:sql.export(),cookies})
      return {status:response.status,body:await response.text()}
    } finally {sql.close()}
  }
  let chain=Promise.resolve()
  self.onmessage=({data})=>{
    chain=chain.then(async()=>{
      try{
        const run=()=>request(data)
        const response=navigator.locks?await navigator.locks.request('rac-sql-'+data.slot,run):await run()
        self.postMessage({id:data.id,...response})
      }catch(e){self.postMessage({id:data.id,error:e.message})}
    })
  }
}
const dbClient=function(){
  const worker=new Worker(new URL('./worker.js',import.meta.url))
  let next=0,failed=false
  const tasks=new Map()
  worker.onmessage=({data})=>{
    const job=tasks.get(data.id);tasks.delete(data.id)
    if(data.error)job.reject(new Error(data.error))
    else job.resolve(new Response(data.body,{status:data.status}))
  }
  worker.onerror=()=>{
    failed=true
    for(const job of tasks.values())job.reject(new Error('Failed to start SQLite. Reload the page in a current browser.'))
    tasks.clear()
  }
  return (op,b)=>new Promise((resolve,reject)=>{
    if(failed)return reject(new Error('Reload the SQLite workspace.'))
    const id=++next;tasks.set(id,{resolve,reject})
    worker.postMessage({id,slot:isTour?'demo':'app',body:{op,...b}})
  })
}
const dir='docs/app/'
mkdirSync(dir,{recursive:true})
const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n')
const write=(p,data)=>writeFileSync(dir+p,data)
const copy=(p,name=p.split('/').at(-1))=>copyFileSync(p,dir+name)
const sqlDir='node_modules/sql.js/'
for(let name of ['sql-wasm.wasm','sql-wasm.js'])copy(sqlDir+'dist/'+name)
copy(sqlDir+'LICENSE','LICENSE-sql.js.txt')
for(let p of ['src/domain.js','public/styles.css','public/walk.js','vendor/pdf.mjs','vendor/pdf.worker.mjs','vendor/LICENSE-PDFJS'])copy(p)
const schema=read('drizzle/0000_rac.sql')
const SQL=await initSqlJs(),sql=new SQL.Database()
sql.run(schema)
sql.run('INSERT INTO workspaces VALUES (?,0,?,datetime())',['test',JSON.stringify({projects:[{id:'P',records:[{id:'R',v:2,status:'Approved',text:'Test'}]}]})])
assert.deepEqual(sql.exec('SELECT project,requirement,version,status,text FROM requirements')[0].values[0],['P','R',2,'Approved','Test'])
sql.close()
const page=read('public/index.html').replace('href="/styles.css"','href="./styles.css"').replace('src="/app.js"','src="./app.js"').replace('RAC ·','RAC · SQLite ·')
write('index.html',page);write('demo.html',page)
const links=s=>s.replaceAll('href="/docs"','href="./guide.html"').replaceAll('href="/demo"','href="./demo.html"').replaceAll('href="/video"','href="../video.html"').replaceAll('href="/prototype"','href="../"').replaceAll('href="/"','href="./"').replaceAll('href="/styles.css"','href="./styles.css"')
write('guide.html',links(read('public/docs.html')).replace('Follow one requirement','Follow one requirement').replace('<h1>Follow one requirement</h1>','<h1>Follow one requirement</h1><div class="notice">This web edition runs the same domain logic and API in a Web Worker. SQLite runs via sql.js and the database file stays in IndexedDB on this browser. The Node.js edition uses server-side SQLite. Use only sample data.</div>'))
write('demo.js',links(read('public/demo.js')))
const handler=read('src/api.js').replace("request.headers.get('cookie')","request.headers.get('X-Workspace')").replace(/^ const cookie=.*$/m," const cookie=(key,v)=>db.setCookie((demo?'demo_':'')+key,v)")
assert.ok(handler.includes('db.setCookie'))
write('api.js',handler)
const browserCode=links(read('public/app.js'))
  .replaceAll("location.pathname==='/demo'",'isTour')
  .replaceAll("location.pathname!=='/demo'",'!isTour')
  .replace("import('/demo.js')","import('./demo.js')")
  .replace("'/pdf.mjs'","'./pdf.mjs'").replace("'/pdf.worker.mjs'","'./pdf.worker.mjs'")
  .replace(/^  let res=await fetch\(.*$/m,'  let res=await sqliteApi(op,b)')
  .replace('Project workspace','SQLite workspace')
  .replace('All six demo accounts share one database workspace in this browser.','All six accounts share a SQLite database saved in this browser.')
  .replace('Read-only SQL view.','Read-only SQLite view in this browser.')
assert.ok(browserCode.includes('await sqliteApi(op,b)'))
write('worker.js','const schema='+JSON.stringify(schema)+';\n('+dbWorker.toString()+')()\n')
write('app.js',"const isTour=location.pathname.endsWith('/demo.html')\nconst sqliteApi=("+dbClient.toString()+')()\n'+browserCode)
