import test from 'node:test'
import assert from 'node:assert/strict'
import {lab} from './lab.js'
import {emails,demoPass} from '../src/domain.js'
test('Project lifecycle, notices, access checks and audit visibility',async t=>{
 const l=await lab();t.after(()=>l.stop())
 const {call,login}=l
 await login(4)
 let {project}=await call('createProject',{name:'Library portal',threshold:85})
 await call('project',{project,name:'Library search',threshold:90})
 await call('archive',{project})
 await login(0)
 await call('import',{project,text:'Search shall be fast.'},400)
 await login(4);await call('archive',{project})
 await login(0)
 const {first:id}=await call('import',{project,text:'Search shall be fast.'})
 await call('state');await call('state')
 await call('assign',{project,id,v:1,uid:'U2'})
 await call('comment',{project,id,v:1,text:'Please review.',mention:'U2'})
 let {data}=await login(2)
 assert.equal(data.notices.length,2)
 assert.equal(data.events.length,0)
 await call('read',{id:data.notices[0].id})
 assert.equal((await call('state')).data.notices[0].read,true)
 await login(5)
 const before=(await call('database')).revision
 assert.equal(l.db.update(l.jar.racSpace,before-1,'ignored'),0)
 assert.equal((await call('database')).revision,before)
 assert.ok((await call('state')).data.events.some(e=>e.action==='Added comment'))
})

