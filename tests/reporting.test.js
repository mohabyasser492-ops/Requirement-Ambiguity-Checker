import test from 'node:test'
import assert from 'node:assert/strict'
import {lab} from './lab.js'
import {emails,demoPass} from '../src/domain.js'
test('Export permissions, download snapshots, web pages and video streaming',async t=>{
 const l=await lab();t.after(()=>l.stop())
 const {call,login}=l
 for(let path of ['/','/prototype','/demo','/docs','/video','/app.js','/styles.css','/domain.js','/walk.js','/demo.js','/pdf.mjs','/pdf.worker.mjs']){
  const r=await fetch(l.addr+path);assert.equal(r.status,200,path);await r.arrayBuffer()
 }
 const clip=await fetch(l.addr+'/RAC_Demo.webm',{headers:{range:'bytes=0-3'}})
 assert.equal(clip.status,206)
 assert.equal(Buffer.from(await clip.arrayBuffer()).toString('hex'),'1a45dfa3')
 await login(4)
 let {download}=await call('export',{format:'CSV'})
 let {file}=await call('download',{id:download})
 assert.deepEqual(file.items,['REQ-001 v1'])
 await login(3);await call('download',{id:download},403)
 await login(2);await call('export',{id:'REQ-002',format:'CSV'},400)
 await login(5);await call('role',{uid:'U2',role:'No access'})
 const {data}=await login(2)
 assert.equal(data.projects.length,0)
 await call('download',{id:download},403)
})

