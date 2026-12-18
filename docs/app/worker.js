const schema="CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL);\n--> statement-breakpoint\nCREATE VIEW IF NOT EXISTS requirements AS SELECT w.id AS workspace, p.value ->> 'id' AS project, r.value ->> 'id' AS requirement, r.value ->> 'v' AS version, r.value ->> 'status' AS status, r.value ->> 'text' AS text FROM workspaces w, json_each(w.payload, '$.projects') p, json_each(p.value,'$.records') r;\n--> statement-breakpoint\nCREATE VIEW IF NOT EXISTS audit_events AS SELECT w.id AS workspace, e.value ->> 'id' AS event, e.value ->> 'user' AS actor, e.value ->> 'action' AS action, e.value ->> 'at' AS created_at FROM workspaces w, json_each(w.payload,'$.events') e;\n\n";
(function(){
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
})()
