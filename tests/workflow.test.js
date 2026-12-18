import test from 'node:test'
import assert from 'node:assert/strict'
import {lab} from './lab.js'
import {emails,demoPass} from '../src/domain.js'
test('Import, scan, review, baseline, QA, trace, export and database views',async t=>{
 const l=await lab();t.after(()=>l.stop())
 const {call,login}=l
 await login(0)
 let {first:id}=await call('import',{text:'The portal shall load reports quickly.'})
 assert.equal(id,'REQ-007')
 let req={id,v:1}
 assert.equal((await call('state')).data.jobs.at(-1).state,'Processing')
 assert.equal((await call('state')).data.jobs.at(-1).state,'Completed')
 await call('submit',req,400)
 await call('decision',{...req,finding:'F-001',choice:'Rejected'},400)
 await call('decision',{...req,finding:'F-001',choice:'Accepted'})
 await call('submit',req,400)
 req.v=2
 await call('submit',req)
 await call('vote',{...req,choice:'Approved'},400)
 await login(1)
 await call('vote',{...req,choice:'Approved'})
 await login(2)
 await call('criteria',{...req,action:'generate'})
 let data={...req,ac:'AC-001',action:'approve',given:'A report exists',when:'A reader opens it'}
 await call('criteria',data,400)
 await call('criteria',{...data,then:'The report opens within 2 seconds.'})
 assert.match((await call('export',{id,format:'PDF'},400)).error,/BR link/)
 await login(3)
 await call('links',{...req,br:'BR-02',cr:'CR-QA-01',fr:'FR-13'})
 await login(4)
 for(let format of ['CSV','PDF']){
  let {download}=await call('export',{id,format})
  let {file}=await call('download',{id:download})
  assert.equal(file.snapshot[0].v,2);assert.equal(file.snapshot[0].criteria[0].approved,true)
 }
 await login(5)
 let {rows}=await call('database')
 assert.equal(rows.length,7);assert.equal(rows.at(-1).status,'Approved')
 assert.match(rows.at(-1).text,/within 2 seconds/)
 await call('restore',{...req,version:1})
 assert.equal((await call('database')).rows.at(-1).version,3)
 assert.equal((await call('download',{id:'EXP-001'})).file.snapshot[0].status,'Approved')
 await call('export',{id,format:'PDF'},400)
})

