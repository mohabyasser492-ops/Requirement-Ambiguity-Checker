import test from 'node:test'
import assert from 'node:assert/strict'
import {lab} from './lab.js'
import {emails,demoPass} from '../src/domain.js'
test('English input, file limits, whole-phrase matching and job retries',async t=>{
 const l=await lab();t.after(()=>l.stop())
 const {call,login}=l
 await login(0)
 await call('import',{text:'مثال عربي'},400)
 await call('import',{text:'one',file:'test.pdf',size:10485761},400)
 await call('import',{text:'one',file:'test.exe',size:42},400)
 const {first:id}=await call('import',{text:'Breakfast should arrive FAST.',file:'timing.txt',size:29})
 await call('state')
 const {data}=await call('state')
 const r=data.projects[0].records.find(x=>x.id===id)
 assert.deepEqual(r.findings.map(f=>f.term),['FAST','should'])
 await call('scan',{id})
 await login(4);await call('archive')
 let job
 for(let i=0;i<6;i++)job=(await call('state')).data.jobs.at(-1)
 assert.equal(job.attempts,3)
 assert.equal(job.state,'Failed')
 await call('archive')
 await login(0)
 assert.ok((await call('state')).data.notices.some(n=>n.message.includes('failed')))
})

