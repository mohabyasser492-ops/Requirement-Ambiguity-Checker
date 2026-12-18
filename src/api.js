import {roles,emails,demoPass,initial,act,audit,work,view,reminders} from './domain.js'
const enc=new TextEncoder()
const hex=buffer=>Array.from(new Uint8Array(buffer),n=>n.toString(16).padStart(2,'0')).join('')
async function digest(password,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),hash:'SHA-256',iterations:100000},key,256))
}
async function hash(s){return hex(await crypto.subtle.digest('SHA-256',enc.encode(s)))}
const indexes=v=>v.match(/^[a-f0-9-]{36}$/)?v:null
export async function api(request,db){
 const url=new URL(request.url)
 const demo=url.pathname==='/demo-api'
 const cookies=Object.fromEntries((request.headers.get('cookie')||'').split(';').map(v=>v.trim().split('=')))
 const headers=new Headers({'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
 const send=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers})
 const error=(message,status=400)=>send({error:message},status)
 const cookie=(key,v,age)=>headers.append('Set-Cookie',(demo?'demo_':'')+key+'='+v+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(url.protocol==='https:'?'; Secure':''))
 if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json')||request.headers.get('x-rac')!=='1')return error('Use the RAC client.',405)
 let b
 try{let raw=await request.text();if(raw.length>1150000)return error('Payload too large.',413);b=JSON.parse(raw)}catch{return error('Invalid JSON.')}
 if(!b||typeof b.op!=='string')return error('Choose an operation.')
 const op=b.op
 let key=demo&&op==='startDemo'?null:indexes((demo?cookies.demo_racSpace:cookies.racSpace)||'')
 let row=key?await db.get(key):null
 if(!row){
  key=crypto.randomUUID();const s=initial(),salt=crypto.randomUUID()
  s.auth={salt,digest:await digest(demoPass,salt),sessions:[],failures:{}}
  row={rev:0,payload:JSON.stringify(s)}
  await db.insert(key,row.payload);cookie('racSpace',key,2592000)
 }
 const s=JSON.parse(row.payload),auth=s.auth,t=Date.now()
 const token=await hash((demo?cookies.demo_racSession:cookies.racSession)||'')
 let session=auth.sessions.find(x=>x.token===token&&x.until>t),user=s.users.find(x=>x.id===session?.uid)
 const save=async()=>{
  const payload=JSON.stringify(s)
  if(enc.encode(payload).length>1850000)throw Error('Demo storage is full. Use a fresh workspace or smaller document.')
  if(!await db.update(key,row.rev,payload))throw Error('A concurrent change was saved. Refresh and try again.')
 }
 try{
  if(op==='login'){
   const u=s.users.find(x=>x.email===String(b.email).toLowerCase().trim())
   const id=u?.id||'unknown',f=auth.failures[id]||{times:[],until:0}
   if(f.until>t)return error('Too many attempts. Try again in 15 minutes.',429)
   if(!u||await digest(String(b.password),auth.salt)!==auth.digest){
    f.times=f.times.filter(time=>time>t-600000);f.times.push(t)
    if(f.times.length>=5)f.until=t+900000
    auth.failures[id]=f;audit(s,u||{id:'guest'},null,'Sign-in failed',id);await save()
    return error(f.until>t?'Account locked for 15 minutes.':'Invalid email or password.',f.until>t?429:401)
   }
   delete auth.failures[id];const secret=crypto.randomUUID()
   auth.sessions=auth.sessions.filter(x=>x.until>t&&x.token!==token).slice(-8)
   auth.sessions.push({uid:u.id,token:await hash(secret),until:t+28800000})
   audit(s,u,null,'Signed in',u.id);await save();cookie('racSession',secret,28800)
   return send({data:view(s,u)})
  }
  if(!user)return op==='state'||(demo&&op==='startDemo')?send({data:null}):error('Please sign in.',401)
  if(op==='logout'){
   auth.sessions=auth.sessions.filter(x=>x.token!==token);await save();cookie('racSession','',0);return send({data:null})
  }
  if(op==='database'){
   if(user.role!=='Administrator')return error('Administrator access required.',403)
   const allowed=s.projects.filter(p=>p.members[user.id]==='Administrator').map(p=>p.id)
   return send({rows:(await db.inspect(key)).filter(r=>allowed.includes(r.project)),revision:row.rev})
  }
  if(op==='download'){
   let p=s.projects.find(o=>o.id===b.project)
   if(!['Administrator','QA','Project Manager'].includes(p?.members[user.id]))return error('Access denied.',403)
   let e=p.exports.find(x=>x.id===b.id);return e?send({file:e}):error('Export not found.',404)
  }
  let result={},changed=false
  if(op==='state'){
   // Workers advance durably one state per poll, so a refresh resumes the queue.
   let job=s.jobs.find(x=>['Pending','Processing'].includes(x.state))
   if(job){work(s,job);changed=true}
  }else{
   try{result=act(s,user,op,b);changed=true}
   catch(e){
    if(/access|role cannot/i.test(e.message)){let original=JSON.parse(row.payload);audit(original,user,null,'Access denied',op);await db.update(key,row.rev,JSON.stringify(original))}
    return error(e.message)
   }
  }
  if(reminders(s)||changed)await save()
  return send({data:view(s,user),...result})
 }catch(e){return error(e.message,409)}
}

