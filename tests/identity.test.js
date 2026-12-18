import test from 'node:test'
import assert from 'node:assert/strict'
import {lab} from './lab.js'
import {emails,demoPass} from '../src/domain.js'
test('Sign-in, isolation, permissions, logout and lockout',async t=>{
 const l=await lab();t.after(()=>l.stop())
 const {call,login}=l
 assert.equal((await call('state')).data,null)
 await call('import',{text:'Example'},401)
 for(let i=0;i<6;i++)assert.equal((await login(i)).data.me.email,emails[i])
 await login(0);await call('database',{},403)
 await call('role',{uid:'U5',role:'No access'},400)
 await call('import',{text:'The app shall load quickly.'})
 const b=l.client()
 assert.equal((await b.login(0)).data.projects[0].records.length,6)
 await call('logout');assert.equal((await call('state')).data,null)
 for(let i=1;i<=5;i++)await call('login',{email:emails[0],password:'wrong'},i===5?429:401)
 await call('login',{email:emails[0],password:demoPass},429)
 await login(1)
})

