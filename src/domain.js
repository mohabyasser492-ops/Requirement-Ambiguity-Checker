// Pure domain operations shared by the API and the isolated, offline UI prototype.
export const roles=['Analyst','Stakeholder','QA','Developer','Project Manager','Administrator']
export const emails=['analyst','stakeholder','qa','developer','manager','admin'].map(x=>x+'@rac.test')
export const demoPass='Review2026!'
const now=()=>new Date().toISOString()
const need=(value,msg)=>{if(!value) throw Error(msg)}
const str=(v,n=300)=>String(v??'').trim().slice(0,n)
const required=(v,label,n)=>{let s=str(v,n);need(s,label+' is required.');return s}
const one=(a,id)=>{let o=a.find(t=>t.id===id);need(o,'Record not found in this project.');return o}
const id=(list,key)=>key+'-'+String(list.length+1).padStart(3,'0')
export function initial(){
 const s={users:roles.map((role,i)=>({id:'U'+i,name:['Maya Ali','Omar Nabil','Lina Adel','Samir Ali','Nour Hassan','Adam Tarek'][i],role,email:emails[i],alerts:true})),projects:[],rules:[],events:[],notices:[],jobs:[]}
 const rules=[
 ['fast','Performance','High','No response-time target is specified.','within 2 seconds for 95% of requests under 50 concurrent users'],
 ['quickly','Performance','High','The permitted delay is missing.','within 2 seconds of the request'],
 ['easy to use','Usability','Medium','No user task or success rate is defined.','usable without help by 80% of new users within 12 minutes'],
 ['secure','Security','High','The required protection is unspecified.','protected by TLS 1.2 or higher'],
 ['user-friendly','Usability','Medium','The user group and success condition are missing.','usable by at least 90% of first-time users without help'],
 ['should','Weak verb','Low','An optional verb makes the obligation unclear.','shall'],
 ['it','Pronoun','Medium','Name the entity that performs the action.','the selected report'],
 ['several','Quantity','Medium','The required count is missing.','at least 3'],
 ['as soon as possible','Testability','High','A deadline is needed to test this promise.','within 30 seconds'],
 ['reliable','Availability','Medium','Define an availability target and period.','available 99.5% of each month'],
 ['efficient','Performance','Medium','Specify a resource budget.','limited to 512 MB of memory per worker'],
 ['many','Quantity','Medium','Define the supported population.','at least 50']
 ]
 for(const [pattern,category,severity,reason,replacement] of rules)
  s.rules.push({id:id(s.rules,'RULE'),pattern,category,severity,reason,replacement,active:true})
 const p=newProject(s,'Research Reporting Portal','Review the requirements for searching, reading and exporting research reports.',80,'U4')
 let r=addRequirement(p,'The system shall display the requested report within 2 seconds for 95% of requests under 50 concurrent users.','Portal brief',1)
 scan(r,s.rules);r.status='Approved';r.approval={by:'U1',at:now(),decision:'Approved',comment:'Baseline agreed',version:1};r.votes.push(r.approval)
 let c=criterion(r);c.approved=true;c.by='U2';r.criteria.push(c)
 for(let [i,line] of ['The system should be fast and easy to use.','Reports shall load quickly for several users.','The portal shall provide secure access to research reports.','The search page shall show 20 results per page.','The dashboard shall be user-friendly.'].entries()){
  let t=addRequirement(p,line,'Portal brief',i+2);scan(t,s.rules)
 }
 p.trend.push({at:now(),value:metrics(p).score})
 s.jobs.push({id:'JOB-001',project:p.id,actor:'U0',ids:p.records.map(o=>o.id),state:'Completed',attempts:1,error:'',at:now()})
 audit(s,s.users[0],p,'Imported and scanned sample requirements','JOB-001')
 return s
}
function newProject(s,name,description,threshold,owner){
 const p={id:id(s.projects,'PRJ'),name,description,threshold,owner,archived:false,members:Object.fromEntries(s.users.map(u=>[u.id,u.role])),records:[],exports:[],trend:[],at:now()}
 s.projects.push(p);return p
}
function addRequirement(p,text,source,line){
 const r={id:id(p.records,'REQ'),text,source,line,status:'Draft',v:1,versions:[{v:1,text,at:now(),reason:'Import'}],approval:null,votes:[],criteria:[],findings:[],comments:[],assignee:'',deadline:'',links:{br:'',cr:'',fr:''},scanned:false}
 if(source==='Portal brief')r.links={br:'BR-02',cr:'CR-QA-01',fr:'FR-13'}
 p.records.push(r);return r
}
export function scan(r,rules){
 const findings=[]
 for(const rule of rules.filter(x=>x.active)){
  const escaped=rule.pattern.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
  for(const hit of r.text.matchAll(new RegExp('(?<![\\p{L}\\p{N}])'+escaped+'(?![\\p{L}\\p{N}])','giu'))){
   need(findings.length<400,'Too many matches. Split this requirement into smaller items.')
   let replacement=rule.replacement
   if(rule.pattern.toLowerCase()==='fast'&&/be $/i.test(r.text.slice(0,hit.index)))replacement='responsive '+replacement
   findings.push({id:id(findings,'F'),rule:rule.id,term:hit[0],start:hit.index,severity:rule.severity,category:rule.category,reason:rule.reason,replacement,state:'Open',note:''})
  }
 }
 r.findings=findings;r.scanned=true
}
function revise(r,text,reason,actor,rules){
 need(r.text!==text,'The new text matches the current version.')
 r.versions.at(-1).findings=structuredClone(r.findings)
 r.v++;r.text=text;r.status='Draft';r.approval=null
 r.versions.push({v:r.v,text,reason,actor,at:now()});scan(r,rules)
}
function criterion(r){
 const reports=/\breports?\b/i.test(r.text),search=/\bsearch\b/i.test(r.text)
 const given=reports?'An authorized user can access an existing report':search?'At least 21 records match the search query':'A user has permission to use the feature in '+r.id
 const when=reports?'The user requests the report':search?'The user opens the first page of results':'The user starts the workflow described in '+r.id
 const next=Math.max(0,r.nextAc||0,...r.criteria.map(c=>Number(c.id.slice(3))))+1
 r.nextAc=next
 return {id:'AC-'+String(next).padStart(3,'0'),v:r.v,given,when,then:r.text.replace(/^The system shall /i,'The system must '),approved:false}
}
export const current=r=>r.criteria.filter(x=>x.v===r.v)
export const open=r=>r.findings.filter(f=>['Open','Deferred'].includes(f.state))
export function gaps(r){
 const issues=[]
 if(!r.scanned)issues.push('Scan required')
 if(r.status!=='Approved'||r.approval?.version!==r.v)issues.push('Baseline approval')
 for(let k of ['br','cr','fr'])if(!r.links[k])issues.push(k.toUpperCase()+' link')
 if(!current(r).length||current(r).some(a=>!a.approved||![a.given,a.when,a.then].every(v=>v.trim())))issues.push('Approved criteria')
 return issues
}
export function metrics(p){
 const findings=p.records.flatMap(open),penalty=findings.reduce((n,f)=>n+({High:10,Medium:5,Low:2}[f.severity]||0),0)
 return {score:p.records.length?Math.max(0,100-Math.round(5*penalty/p.records.length)):0,open:findings.length,high:findings.filter(f=>f.severity==='High').length,ready:p.records.filter(r=>!gaps(r).length).length}
}
export function audit(s,u,p,action,entity){
 s.events.push({id:id(s.events,'EV'),user:u.id,project:p?.id||'',action,entity,at:now()})
}
function notify(s,uid,p,message,critical=false){
 let u=one(s.users,uid)
 if(!critical&&!u.alerts)return
 s.notices.unshift({id:id(s.notices,'N'),uid,project:p.id,message,at:now(),read:false})
}
export function reminders(s){
 let n=s.notices.length
 for(let p of s.projects.filter(p=>!p.archived))for(let r of p.records){
  if(!r.assignee||!r.deadline||r.status==='Approved'||!p.members[r.assignee])continue
  let delta=Date.parse(r.deadline+'T23:59:59Z')-Date.now()
  if(delta<0||delta>48*3600000)continue
  let msg=r.id+' is due '+r.deadline
  if(!s.notices.some(t=>t.project===p.id&&t.message===msg&&t.uid===r.assignee))notify(s,r.assignee,p,msg)
 }
 return s.notices.length>n
}
export function work(s,j){
 if(!['Pending','Processing'].includes(j.state))return
 let p=one(s.projects,j.project),u=one(s.users,j.actor)
 if(j.state==='Pending'){j.state='Processing';j.attempts++;return}
 try{
  need(!p.archived&&['Analyst','Administrator'].includes(p.members[u.id]),'Access changed')
  const targets=j.ids.map(x=>one(p.records,x))
  const snapshots=targets.map(r=>{let t={text:r.text};scan(t,s.rules);return t.findings})
  targets.forEach((r,i)=>{
   if(r.status==='Draft'){
    r.findings=snapshots[i].map(f=>{
     let prior=r.findings.find(t=>t.rule===f.rule&&t.start===f.start&&t.term===f.term&&t.severity===f.severity)
     return prior?{...f,state:prior.state,note:prior.note}:f
    })
    r.scanned=true
   }
  })
  j.state='Completed';p.trend.push({at:now(),value:metrics(p).score})
 }catch{
  j.state=j.attempts<3?'Pending':'Failed'
  if(j.state==='Failed'){j.error='Scan failed after three attempts. Check project access, input size and rules.';notify(s,u.id,p,j.error,true)}
 }
 audit(s,u,p,'Scan '+j.state,j.id)
}
export function view(s,u){
 let projects=s.projects.filter(p=>p.members[u.id]).map(p=>{
  let member=p.members[u.id],canReport=['QA','Project Manager','Administrator'].includes(member)
  return {...p,records:p.records.map(r=>({...r,exportIds:p.exports.filter(e=>e.items.includes(r.id+' v'+r.v)).map(e=>e.id)})),exports:canReport?p.exports.map(({snapshot,...e})=>e):[]}
 })
 const allowed=new Set(projects.map(x=>x.id))
 return {me:u,users:s.users,projects,rules:s.rules,jobs:s.jobs.filter(j=>allowed.has(j.project)&&(['Administrator','Project Manager'].includes(one(s.projects,j.project).members[u.id])||j.actor===u.id)),events:s.events.filter(e=>e.project?allowed.has(e.project)&&['Administrator','Project Manager'].includes(one(s.projects,e.project).members[u.id]):u.role==='Administrator').slice().reverse(),notices:s.notices.filter(n=>n.uid===u.id&&allowed.has(n.project))}
}
export function act(s,u,op,b){
 const p=s.projects.find(x=>x.id===b.project),admin=u.role==='Administrator'
 const role=p?.members[u.id]
 const allow=(...rr)=>need(role&&(role==='Administrator'||rr.includes(role)),'Your role cannot perform this action.')
 let entity=b.id||p?.id||u.id,info='',result={}
 if(op==='createProject'){
  need(admin||u.role==='Project Manager','Project Manager access required.')
  let name=required(b.name,'Project name',90)
  need(!s.projects.some(x=>x.name.toLowerCase()===name.toLowerCase()),'Choose a unique project name.')
  let x=newProject(s,name,str(b.description,400),threshold(b.threshold),u.id)
  audit(s,u,x,'Created project',x.id);return {project:x.id}
 }
 if(op==='rule'){
  need(admin,'Administrator access required.')
  let o=b.id?one(s.rules,b.id):{id:id(s.rules,'RULE'),active:true}
  const pattern=required(b.pattern,'Phrase',90)
  need(!s.rules.some(t=>t!==o&&t.pattern.toLowerCase()===pattern.toLowerCase()),'A rule already covers this phrase.')
  need(['Low','Medium','High'].includes(b.severity),'Choose a severity.')
  Object.assign(o,{pattern,severity:b.severity,category:required(b.category,'Category',60),reason:required(b.reason,'Explanation'),replacement:required(b.replacement,'Replacement'),active:b.active===true})
  if(!b.id)s.rules.push(o)
  audit(s,u,null,'Saved rule',o.id);return {}
 }
 if(op==='alerts'){u.alerts=!!b.enabled;return {}}
 if(op==='read'){let n=one(s.notices,b.id);need(n.uid===u.id,'Access denied.');n.read=true;return {}}
 need(p&&role,'Project access denied.')
 if(op==='archive'){allow('Project Manager');p.archived=!p.archived;info=p.archived?'Archived project':'Restored project'}
 else{
  need(!p.archived,'Restore this project before editing.')
  const req=()=>one(p.records,b.id)
  if(op==='project'){
   allow('Project Manager');let name=required(b.name,'Project name',90)
   need(!s.projects.some(x=>x!==p&&x.name.toLowerCase()===name.toLowerCase()),'Choose a unique project name.')
   Object.assign(p,{name,description:str(b.description,400),threshold:threshold(b.threshold)});info='Updated project'
  }else if(op==='role'){
   allow();let target=one(s.users,b.uid)
   need(target.id!==u.id,'You cannot change your own administrative access.')
   need(roles.includes(b.role)||b.role==='No access','Invalid role.')
   p.members[target.id]=b.role==='No access'?null:b.role;info='Set role to '+b.role;entity=target.id
  }else if(op==='import'||op==='scan'){
   allow('Analyst');let records
   if(op==='import'){
    let text=required(b.text,'English requirements',1000001)
    need(text.length<=1000000&&text.split(/\s+/).length<=20000,'Use at most 20,000 words per import.')
    need(/[A-Za-z]/.test(text)&&!/[\u0600-\u06ff\u4e00-\u9fff\u0400-\u04ff]/u.test(text),'This release analyzes English requirements only.')
    if(b.file)need(/\.(pdf|docx|txt)$/i.test(b.file)&&Number(b.size)<=10485760,'Choose a PDF, DOCX or TXT of up to 10 MB.')
    let lines=text.split(/\r?\n/).map(x=>x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/,'').trim()).filter(Boolean)
    need(lines.length&&lines.length<=100&&lines.every(x=>x.length<=10000),'Use 1–100 paragraphs, each under 10,001 characters.')
    records=lines.map((t,i)=>addRequirement(p,t,str(b.file,120)||'Pasted text',i+1))
   }else records=p.records.filter(t=>t.status==='Draft'&&(!b.id||t.id===b.id))
   need(records.length,'No editable requirements to scan.')
   let j={id:id(s.jobs,'JOB'),ids:records.map(r=>r.id),project:p.id,state:'Pending',attempts:0,actor:u.id,at:now(),error:''}
   s.jobs.push(j);result={job:j.id,first:j.ids[0]};entity=j.id;info=op==='import'?'Imported '+records.length+' requirements':'Queued scan'
  }else if(op==='export'){
   allow('QA','Project Manager')
   let selected=b.id?[req()]:p.records.filter(r=>r.status==='Approved')
   need(selected.length,'Select an approved requirement.')
   for(let r of selected)need(!gaps(r).length,r.id+' needs '+gaps(r).join(', ')+'.')
   need(['PDF','CSV'].includes(b.format),'Unsupported export format.')
   const e={id:id(p.exports,'EXP'),format:b.format,at:now(),by:u.id,items:selected.map(r=>r.id+' v'+r.v),snapshot:structuredClone(selected.map(r=>({...r,versions:undefined,comments:undefined,criteria:current(r)}))),name:p.name}
   p.exports.push(e);info='Exported '+b.format;entity=e.id;result={download:e.id}
  }else{
   const r=req()
   need(b.v===r.v,'The requirement has changed. Refresh before editing.')
   if(['edit','decision','restore'].includes(op)){
    allow('Analyst');need(r.status!=='Pending','Wait for a stakeholder decision.')
    if(op==='decision'){
     need(r.status==='Draft','Create a new version before reviewing.')
     let f=one(r.findings,b.finding),choice=b.choice
     need(['Accepted','Edited','Rejected','Deferred'].includes(choice),'Choose a review action.')
     if(choice==='Rejected'&&f.severity==='High')required(b.reason,'A reason for rejecting a high-severity finding')
     f.state=choice;f.note=str(b.reason);info=choice+' '+f.term+(f.note?' · '+f.note:'')
     if(['Accepted','Edited'].includes(choice)){
      let rep=choice==='Edited'?required(b.replacement,'Replacement'):f.replacement
      revise(r,r.text.slice(0,f.start)+rep+r.text.slice(f.start+f.term.length),info,u.id,s.rules)
     }
    }else{
     let old=op==='restore'?r.versions.find(x=>x.v===Number(b.version)):null
     info=old?'Restored v'+old.v:'Revised text'
     revise(r,old?old.text:required(b.text,'Requirement',10000),info,u.id,s.rules)
    }
    p.trend.push({at:now(),value:metrics(p).score})
   }else if(op==='assign'){
    allow('Analyst','Project Manager');need(p.members[b.uid],'Choose a project member.')
    need(!b.deadline||/^\d{4}-\d\d-\d\d$/.test(b.deadline),'Invalid date.')
    r.assignee=b.uid;r.deadline=b.deadline||'';info='Assigned '+r.id+' to '+one(s.users,b.uid).name;notify(s,b.uid,p,info)
   }else if(op==='comment'){
    let text=required(b.text,'Comment',1200)
    if(b.mention)need(p.members[b.mention],'Choose a project member.')
    r.comments.push({by:u.id,text,v:r.v,at:now(),mention:b.mention||'',finding:b.finding||''})
    for(let uid of new Set([b.mention,r.assignee].filter(Boolean)))if(p.members[uid])notify(s,uid,p,u.name+' commented on '+r.id+': '+text.slice(0,100))
    info='Added comment'
   }else if(op==='submit'){
    allow('Analyst');need(r.status==='Draft'&&r.scanned,'Wait for the scan to finish.')
    need(!open(r).length,'Resolve open and deferred findings before submission.')
    r.status='Pending';r.requester=u.id;info='Requested approval'
    for(const [key,value] of Object.entries(p.members))if(value==='Stakeholder')notify(s,key,p,r.id+' awaits approval.',true)
   }else if(op==='vote'){
    allow('Stakeholder');need(r.status==='Pending','This request is no longer pending.')
    need(['Approved','Rejected'].includes(b.choice),'Choose a decision.')
    r.approval={decision:b.choice,at:now(),by:u.id,version:r.v,comment:str(b.comment,600)}
    r.votes.push(r.approval);r.status=b.choice==='Approved'?'Approved':'Draft';info=b.choice+' v'+r.v
    for(let uid of new Set([r.requester,r.assignee].filter(Boolean)))notify(s,uid,p,r.id+' was '+b.choice.toLowerCase(),true)
   }else if(op==='criteria'){
    allow('QA');need(r.status==='Approved','A stakeholder must approve this version first.')
    let a=current(r),item=a.find(x=>x.id===b.ac)
    if(['generate','add'].includes(b.action)){
     let t=criterion(r);if(b.action==='add')Object.assign(t,{given:'',when:'',then:''})
     r.criteria.push(t)
    }else{
     need(item,'Select a criterion in the current version.')
     if(b.action==='delete')r.criteria.splice(r.criteria.indexOf(item),1)
     else if(['up','down'].includes(b.action)){
      let other=a[a.indexOf(item)+(b.action==='up'?-1:1)]
      need(other,'Already at the edge.')
      let x=r.criteria.indexOf(item),y=r.criteria.indexOf(other);[r.criteria[x],r.criteria[y]]=[other,item]
     }else{
      need(['save','approve'].includes(b.action),'Invalid criterion action.')
      const fields={given:str(b.given,1000),when:str(b.when,1000),then:str(b.then,10000)}
      if(b.action==='approve')need(Object.values(fields).every(Boolean),'Given, When and Then are all required.')
      Object.assign(item,fields,{approved:b.action==='approve',by:u.id})
     }
    }
    info='Criteria · '+b.action
   }else if(op==='links'){
    allow('Developer','QA','Project Manager')
    for(let [k,n] of [['br',2],['fr',20]])if(b[k])need(new RegExp('^'+k.toUpperCase()+'-\\d{2}$').test(b[k])&&Number(b[k].slice(-2))>0&&Number(b[k].slice(-2))<=n,'Unknown '+k.toUpperCase()+' link.')
    need(!b.cr||/^CR-(BA|CL|QA|DV|PM)-0[12]$/.test(b.cr),'Unknown customer requirement.')
    r.links={br:str(b.br),cr:str(b.cr),fr:str(b.fr)};info='Updated trace links'
   }else throw Error('Unknown operation.')
  }
 }
 audit(s,u,p,info,entity);return result
}
function threshold(v){let n=Number(v);need(Number.isInteger(n)&&n>=0&&n<=100,'Quality target must be 0–100.');return n}

