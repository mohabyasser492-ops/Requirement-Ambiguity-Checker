import {serve,makeDb} from '../server.js'
import {emails,demoPass} from '../src/domain.js'
import assert from 'node:assert/strict'
import {once} from 'node:events'
export async function lab(file=':memory:'){
 const db=makeDb(file),server=serve(db)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const addr='http://127.0.0.1:'+server.address().port
 function client(path='/api'){
  const jar={}
  const call=async(op,params={},expected=200)=>{
   const response=await fetch(addr+path,{method:'POST',headers:{'Content-Type':'application/json','X-RAC':'1',Cookie:Object.entries(jar).map(k=>k.join('=')).join('; ')},body:JSON.stringify({op,project:'PRJ-001',...params})})
   for(let cookie of response.headers.getSetCookie()){
    const [k,v]=cookie.split(';')[0].split('=');jar[k]=v
   }
   const body=await response.json()
   assert.equal(response.status,expected,op+' got '+response.status+' '+(body.error||''))
   return body
  }
  return {call,jar,login:i=>call('login',{email:emails[i],password:demoPass})}
 }
 return {db,addr,client,...client(),stop(){server.close();db.close()}}
}

