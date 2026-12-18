const isTour=location.pathname.endsWith('/demo.html')
const sqliteApi=(function(){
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
})()
import {roles,emails,demoPass,initial,act,audit,work,view,reminders,metrics,current,open,gaps} from './domain.js'

const offline=location.protocol==='file:'||location.pathname==='/prototype'
const q=s=>document.querySelector(s), root=q('#app'), dialog=q('dialog')
let state=null,project,role,me,route='',params=[],noticeTimer,poll,dbTimer,busy=false
let selected=localStorage.getItem('rac.active.'+(isTour?'demo':offline)),filters={},activeJob='',focusId='',proto,protoUser
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const when=t=>new Date(t).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})
const who=id=>state?.users.find(u=>u.id===id)?.name||id
const byId=(arr,id)=>arr.find(r=>r.id===id)
const can=(...roles)=>role==='Administrator'||roles.includes(role)
const toast=(msg,err=false)=>{let t=q('#toast');clearTimeout(noticeTimer);t.textContent=msg;t.className=err?'error':'';t.hidden=false;noticeTimer=setTimeout(()=>t.hidden=true,4500)}
const icons={dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',projects:'M3 6h7l2 2h9v12H3z M3 11h18',analysis:'M12 4v16 M4 12h16',review:'M4 4h16v16H4z M8 12l3 3 5-6',requirements:'M5 3h10l4 4v14H5z M9 11h6 M9 15h6',history:'M4 9a9 9 0 1 1 0 7 M4 4v5h5 M12 7v6l4 2',approval:'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',criteria:'M8 4h12v16H4V4h4 M8 2h8v5H8z M8 12h8 M8 16h5',trace:'M10 14l4-4 M7 10l-3 3a5 5 0 0 0 7 7l3-3 M17 14l3-3a5 5 0 0 0-7-7l-3 3',exports:'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5',roles:'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-3q6-7 12 0v3 M17 4q6 4 0 8M17 15q5 1 5 6',jobs:'M2 12h5l3-9 4 18 3-9h5',audit:'M4 5h16M4 12h16M4 19h12',rules:'M3 6h10m4 0h4M3 17h3m5 0h10M13 3h4v6h-4zM6 14h5v6H6z',notifications:'M5 16V9a7 7 0 0 1 14 0v7l2 2H3zM10 21h4',database:'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0',logout:'M10 3H4v18h6M9 12h12m-5-5 5 5-5 5',menu:'M3 5h18M3 12h18M3 19h18',quality:'M3 20V4M3 20h18M6 15l4-5 4 3 6-8'}
function icon(n,size=18){return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[n]||icons.review}"/></svg>`}
const brand=`<div class="logo"><svg height="40" width="40" viewBox="0 0 40 40" fill="none"><rect width="40" height="40" rx="12" fill="#72dbc5"/><path d="M10 10h17M10 17h11M10 24h5m4 2 4 4 9-12" fill="none" stroke="#112944" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg> RAC</div>`
const badge=s=>`<span class="badge ${h(s).toLowerCase().replace(/[^a-z]/g,'')}">${h(s)}</span>`
const btn=(l,action,id='',cl='')=>`<button type="button" class="${cl}" data-action="${action}" data-id="${h(id)}">${l}</button>`
const link=(href,title,cl='btn')=>`<a class="${cl}" href="#${href}">${title}</a>`
const field=(label,name,value='',type='text',attrs='')=>`<label>${label}<input name="${name}" type="${type}" value="${h(value)}" ${attrs}></label>`
const area=(label,name,value='',rows=3,attrs='')=>`<label>${label}<textarea name="${name}" rows="${rows}" ${attrs}>${h(value)}</textarea></label>`
const options=(list,val)=>list.map(i=>{let [x,l]=Array.isArray(i)?i:[i,i];return `<option value="${h(x)}" ${String(x)===String(val)?'selected':''}>${h(l)}</option>`}).join('')
const select=(label,name,list,val='',more='')=>`<label>${label}<select name="${name}" ${more}>${options(list,val)}</select></label>`
const submit=(text,action='',cl='primary')=>`<button class="${cl}" type="submit" value="${action}">${text}</button>`
const form=(name,contents,id='',cl='stack')=>`<form data-op="${name}" data-id="${h(id)}" class="${cl}">${contents}</form>`
const box=(inside,cl='')=>`<section class="box stack ${cl}">${inside}</section>`
const empty=t=>`<div class="empty">${h(t)}</div>`
const header=(title,desc,actions='')=>`<div class="intro"><div><div class="kicker">${h(role)} workspace</div><h1>${title}</h1><p>${desc}</p></div><div class="flex">${actions}</div></div>`
const grid=(a,b,cl='')=>`<div class="grid ${cl}">${a}${b}</div>`
const both=(a,b)=>`<div class="between">${a}${b}</div>`
const table=(heads,rows,none='No matching records.')=>rows.length?`<div class="scroller"><table><thead><tr>${heads.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(t=>`<td>${t}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty(none)
const people=()=>state.users.filter(t=>project.members[t.id]).map(t=>[t.id,t.name])
const records=()=>project.records
const record=()=>byId(records(),params[0])||records()[0]
const selector=(r,screen=route,list=records())=>`<select aria-label="Requirement" data-nav="${screen}">${options(list.map(x=>[x.id,`${x.id}  ·  ${x.text.slice(0,82)}`]),r?.id)}</select>`
const list=(a,fn,none='No records yet.')=>a.length?`<div>${a.map(o=>`<div class="listitem">${fn(o)}</div>`).join('')}</div>`:empty(none)
function go(path){if(location.hash==='#'+path)render();else location.hash=path}
async function api(op,b={}){
 if(!offline){
  let res=await sqliteApi(op,b)
  let o=await res.json();if(!res.ok){if(res.status===401&&op!=='login'){state=null;render()}throw Error(o.error||'Request failed.')}return o
 }
 proto=JSON.parse(localStorage.getItem('rac.proto')||'null')||initial()
 protoUser=byId(proto.users,sessionStorage.getItem('rac.protoUser'))
 let result={}
 if(op==='login'){
  protoUser=proto.users.find(t=>t.email===b.email&&b.password===demoPass)
  if(!protoUser)throw Error('Select a demo account.');sessionStorage.setItem('rac.protoUser',protoUser.id)
  audit(proto,protoUser,null,'Signed in',protoUser.id)
 }else if(op==='logout'){sessionStorage.removeItem('rac.protoUser');protoUser=null}
 else if(op==='state'){let j=proto.jobs.find(x=>['Pending','Processing'].includes(x.state));if(j)work(proto,j);reminders(proto)}
 else if(op==='download')return {file:byId(byId(proto.projects,b.project).exports,b.id)}
 else if(op==='database')return {rows:proto.projects.flatMap(p=>p.records.map(r=>({project:p.id,requirement:r.id,version:r.v,status:r.status,text:r.text}))),revision:proto.events.length}
 else result=act(proto,protoUser,op,b)
 localStorage.setItem('rac.proto',JSON.stringify(proto));return {data:protoUser?view(proto,protoUser):null,...result}
}
function login(){
 return `<main class="login"><section class="cover">${brand}<div class="stack"><div class="kicker">Requirements Ambiguity Checker</div><h1>Make every<br> requirement<br> <span class="sea">testable.</span></h1><p>Find vague language, agree on measurable targets and keep every decision linked to its source.</p></div><div class="proof stack gap"><div class="kicker">Example revision</div><p>“The report should load <s>quickly</s>.”</p><p>“The report shall load <b class="sea">within 2 seconds</b> for 95% of requests.”</p></div><p class="small">Software Engineering &nbsp; / &nbsp; CSE251</p></section>
 <section class="gate"><div class="stack"><div class="stack gap"><div class="kicker">${offline?'Interactive prototype':'SQLite workspace'}</div><h1>Sign in to RAC</h1><p>Choose a demo role to explore its workspace.</p></div>
 <div class="demoGrid">${roles.map((r,i)=>btn(`<span class="avatar">${['BA','ST','QA','DV','PM','AD'][i]}</span>${r}`,'demo',i)).join('')}</div>
 <div class="rule"></div>
 ${form('login',field('Email address','email',emails[0],'email','required autocomplete="username"')+field('Password','password',demoPass,'password','required autocomplete="current-password"')+`<label class="check"><input type="checkbox" id="reveal">Show password</label>`+submit('Sign in'),'','signin')}
 <p class="small">Demo password <b>${demoPass}</b>. ${offline?'Changes stay in this browser.':'All six accounts share a SQLite database saved in this browser. Use sample data only.'}</p>
 ${offline?btn('Reset prototype','reset','','link'):`<div class="flex"><a href="../">Explore prototype</a><a href="./demo.html">Live demo</a><a href="../video.html">Video</a><a href="./guide.html">Code walkthrough</a></div>`}</div></section></main>`
}
const names={dashboard:'Dashboard',projects:'Projects',requirements:'Requirements',analysis:'New analysis',review:'Findings',history:'Version history',approval:'Approvals',criteria:'Acceptance criteria',trace:'Traceability',exports:'Exports',roles:'Team access',rules:'Rule library',jobs:'Scan jobs',audit:'Audit history',notifications:'Notifications',database:'Database'}
const homes={'Analyst':['Analysis desk','Find and resolve ambiguous wording.','analysis','New analysis'],Stakeholder:['Approval inbox','Decide which versions become the project baseline.','approval','Review decisions'],QA:['Quality assurance','Turn approved wording into testable scenarios.','criteria','Review criteria'],Developer:['Trace explorer','Follow each requirement from business goal to export.','trace','Check links'],'Project Manager':['Project dashboard','Track unresolved risks, coverage and review progress.','projects','Manage projects'],Administrator:['Operations overview','Manage project access, active rules and scan jobs.','roles','Team access']}
function render(){
 clearTimeout(poll);clearInterval(dbTimer)
 if(!state?.me){root.innerHTML=login();return}
 me=state.me;project=byId(state.projects,selected)||state.projects.find(p=>!p.archived)||state.projects[0];selected=project?.id
 if(!project){root.innerHTML=box('<h2>No project access</h2><p>Ask an administrator to assign a project role.</p>'+btn('Sign out','logout'));return}
 localStorage.setItem('rac.active.'+(isTour?'demo':offline),selected);role=project.members[me.id]
 ;[route,...params]=location.hash.slice(1).split('/')
 let links=['dashboard','projects','requirements',...(can('Analyst')?['analysis']:[]),'review','history','approval','criteria','trace',...(can('QA','Project Manager')?['exports']:[]),...(can()?['roles']:[]),...(me.role==='Administrator'?['rules','database']:[]),...(can('Analyst','Project Manager')?['jobs']:[]),...(can('Project Manager')?['audit']:[]),'notifications']
 if(!links.includes(route))route='dashboard'
 let unread=state.notices.filter(n=>!n.read).length
 const side=links.map((x,i)=>(x==='dashboard'||x==='requirements'||x==='exports'||(x==='roles'&&!links.includes('exports'))?`<div class="kicker">${x==='dashboard'?'Overview':x==='requirements'?'Review':'Management'}</div>`:'')+`<a class="${route===x?'active':''}" href="#${x}">${icon(x)}${names[x]}</a>`).join('')
 let content=({dashboard,projects,requirements,analysis,review,history:versions,approval,criteria,trace,exports:reports,roles:team,rules:library,jobs,audit:events,notifications,database})[route]()
 let job=state.jobs.find(j=>['Pending','Processing'].includes(j.state))
 root.innerHTML=`<aside class="sidebar">${brand}<nav>${side}</nav><div class="profile"><div class="flex gap"><div class="avatar">${me.name.split(' ').map(n=>n[0]).join('')}</div><div><b>${h(me.name)}</b><br><small>${role}</small></div></div>${btn(icon('logout')+'Sign out','logout','','signout')}</div></aside><div class="shell">
 ${offline?'<div class="proto">Interactive prototype · Local sample data &nbsp; '+btn('Reset','reset','','link')+'</div>':''}
 <div class="bar"><button type="button" id="menu" aria-label="Menu" data-action="menu">${icon('menu')}</button>${icon('projects',20)}<select id="projectPicker" aria-label="Current project">${options(state.projects.map(p=>[p.id,p.name+(p.archived?' · archived':'')]),selected)}</select><div class="push">${offline?'':`<a href="./guide.html" class="small"><span>Code guide</span></a>`}<a aria-label="Notifications" class="btn" href="#notifications">${icon('notifications')} ${unread||''}</a><div class="avatar">${me.name.split(' ').map(n=>n[0]).join('')}</div></div></div>
 <main class="main">${project.archived?'<div class="notice warn">Archived project · Read only</div>':''}${job?`<div class="job">${job.id} · ${job.state} · ${job.ids.length} requirements</div>`:''}${content}</main></div>`
 if(job&&!isTour)poll=setTimeout(async()=>{try{let v=await api('state');state=v.data;let j=state?.jobs.find(x=>x.id===activeJob)
 if(j&&['Completed','Failed'].includes(j.state)){activeJob='';if(route==='jobs')return go(j.state==='Completed'?'review/'+focusId:'jobs')}
 if(!document.activeElement.closest('form'))render();else poll=setTimeout(render,2200)}catch(e){toast(e.message,true)}},750)
 if(route==='database'&&!isTour){loadRows();dbTimer=setInterval(loadRows,2000)}
}
function dashboard(){
 let [title,desc,dest,action]=homes[role],m=metrics(project),rr=records()
 const waiting=rr.filter(r=>r.status==='Pending'),total=rr.length
 const cards=[['Quality score',m.score,'Target '+project.threshold+' / 100','quality'],['Requirements',total,rr.filter(r=>r.status==='Approved').length+' approved','requirements'],['Open findings',m.open,m.high+' high severity','review'],['Export ready',m.ready,waiting.length+' waiting for approval','exports']]
 let focus=role==='Stakeholder'?waiting:role==='QA'?rr.filter(r=>r.status==='Approved'):role==='Analyst'?rr.filter(r=>open(r).length):rr.slice().reverse()
 let stats=`<div class="stats">${cards.map(([k,v,t,i])=>`<section class="box stat"><p>${k}</p>${icon(i,21)}<strong>${v}</strong><span></span><small>${t}</small></section>`).join('')}</div>`
 let distribution=['High','Medium','Low'].map(k=>{let n=rr.flatMap(open).filter(f=>f.severity===k).length;return `<div class="stack gap">${both(badge(k),'<b>'+n+'</b>')}<div class="track"><i style="background:${{High:'#d96659',Medium:'#d7a047',Low:'#159580'}[k]};width:${100*n/Math.max(m.open,1)}%"></i></div></div>`}).join('')
 let trend=project.trend.slice(-12)
 const chart=trend.length>1?`<svg viewBox="0 0 320 78" width="100%" role="img" aria-label="Recent quality scores ${trend.map(t=>t.value)}"><polyline fill="none" stroke="#048678" stroke-width="3" points="${trend.map((v,i)=>`${8+i*304/(trend.length-1)},${69-.6*v.value}`).join(' ')}"/>${trend.map((v,i)=>`<circle cx="${8+i*304/(trend.length-1)}" cy="${69-.6*v.value}" r="4" fill="#048678"><title>${v.value}</title></circle>`).join('')}</svg>`:'<p class="small">Scan or review another requirement to see a trend.</p>'
 let queue=box(both('<h2>'+({Stakeholder:'Awaiting your decision',Analyst:'Review queue',QA:'Approved versions'}[role]||'Latest requirements')+'</h2>',link('requirements','View all','link'))+list(focus.slice(0,5),r=>`<div class="stack gap">${link((['projects','roles','analysis'].includes(dest)?'review':dest)+'/'+r.id,r.id+' · v'+r.v,'')}<div>${h(r.text.slice(0,120))}</div></div>${badge(r.status)}`,'No items need attention.'))
 return header(title,desc,link(dest,icon(dest)+action,'btn primary'))+stats+grid(queue,box('<h2>Findings by severity</h2>'+distribution+'<div class="rule"></div><h3>Quality history</h3>'+chart+`<p class="small">Unresolved findings cost 10, 5 or 2 points by severity. The score scales the penalty to five requirements.</p>`),'cols')+
 grid(box('<h2>Review status</h2>'+['Draft','Pending','Approved'].map(t=>both(badge(t),'<b>'+rr.filter(r=>r.status===t).length+'</b>')).join('')),box('<h2>Active categories</h2>'+([...new Set(rr.flatMap(open).map(f=>f.category))].map(t=>both(h(t),'<b>'+rr.flatMap(open).filter(f=>f.category===t).length+'</b>')).join('')||empty('No open findings.'))))
}
function projects(){
 let canNew=['Administrator','Project Manager'].includes(me.role)
 return header('Projects','Select a workspace or review its settings.',canNew?btn('Create project','new','','primary'):'')+`<div class="grid">${state.projects.map(p=>box(both(`<span class="kicker">${p.id}</span>`,badge(p.archived?'Archived':p.id===project.id?'Current':'Active'))+`<h2>${h(p.name)}</h2><p>${h(p.description)}</p><div class="small">Owner · ${h(who(p.owner))}</div><p>${p.records.length} requirements · Quality ${metrics(p).score} / 100 · Target ${p.threshold}</p><div class="flex">${btn('Open','switch',p.id,'primary')}${['Administrator','Project Manager'].includes(p.members[me.id])?(!p.archived?btn('Settings','settings',p.id):'')+btn(p.archived?'Restore':'Archive','archive',p.id):''}</div>`)).join('')}</div>`
}
function requirements(){
 let rr=records().filter(r=>(!filters.query||[r.id,r.text].join(' ').toLowerCase().includes(filters.query.toLowerCase()))&&(!filters.status||r.status===filters.status))
 return header('Requirements','Each imported paragraph has a stable ID and version.',can('Analyst')?link('analysis','New analysis','btn primary'):'')+box(form('filter',field('Keyword','query',filters.query)+select('Status','status',[['','All statuses'],'Draft','Pending','Approved'],filters.status)+submit('Filter')+btn('Clear','clear'),'','row')+table(['Source','Requirement','Status','Open','Assignee','History'],rr.map(r=>[link('review/'+r.id,r.id,'')+`<br><small>v${r.v} · §${r.line}</small>`,h(r.text.slice(0,170)),badge(r.status),open(r).length,h(who(r.assignee)||'Unassigned'),link('history/'+r.id,'Versions','link')]),'No matching requirements.'))
}
function analysis(){
 return header('New analysis','Import English text or a document. Check the preview before scanning.')+grid(box(form('import',`<h2>Requirement source</h2><label>Upload a document<input type="file" id="upload" accept=".docx,.txt,.pdf"></label><small id="fileInfo">DOCX, PDF or TXT · Maximum 10 MB</small>`+area('Paste or edit requirements','text','',8,'id="sourceText" placeholder="Enter one requirement per paragraph." required')+both(btn('Use sample text','sample','','link'),submit('Run analysis')))),`<div class="stack">${box('<h2>Extraction preview</h2><div id="preview" class="stack"><p>Numbered records appear here as you type.</p></div>')}${box('<h2>Scan settings</h2><p>'+state.rules.filter(t=>t.active).length+' active rules · Up to 100 requirements and 20,000 words.</p><p>Suggested targets need human review. A scan never changes the source text.</p>')}</div>`,'cols')
}

function review(){
 const choices=records(),opt=arr=>[...new Set(arr)].filter(Boolean)
 let entries=choices.flatMap(r=>r.findings.map(f=>({r,f}))).filter(({r,f})=>(!filters.severity||f.severity===filters.severity)&&(!filters.category||f.category===filters.category)&&(!filters.state||filters.state===f.state)&&(!filters.assignee||filters.assignee===r.assignee)&&(!filters.query||[r.id,r.text,f.term,f.reason].join(' ').toLowerCase().includes(filters.query.toLowerCase())))
 let filtered=Object.values(filters).some(Boolean)
 let r=byId(choices,params[0])||entries[0]?.r||choices[0]
 let selected=entries.find(x=>x.r===r&&x.f.id===params[1])?.f||entries.find(x=>x.r===r)?.f
 let bar=form('filter',`<input name="query" placeholder="Keyword" aria-label="Keyword" value="${h(filters.query)}">`+[['severity','Severity',['High','Medium','Low']],['category','Category',opt(state.rules.map(x=>x.category))],['state','Status',['Open','Deferred','Rejected']],['assignee','Assignee',people()]].map(([k,n,ls])=>`<select name="${k}" aria-label="${n}">${options([['',n],...ls],filters[k])}</select>`).join('')+submit('Filter')+btn('Clear','clear'),'','filters')
 let top=header('Findings workspace','Review the highlighted phrase and its proposed revision.',can('Analyst')?link('analysis','New analysis'):'')
 if(!r)return top+empty('Import a requirement to start a review.')
 if(filtered&&!entries.length)return top+bar+empty('No findings match. Clear filters to show all results.')
 let body='',idx=0
 for(let f of r.findings.slice().sort((a,b)=>a.start-b.start||b.term.length-a.term.length)){
  if(f.start<idx)continue
  body+=h(r.text.slice(idx,f.start))+link('review/'+r.id+'/'+f.id,`<mark class="${f===selected?'focus':''}">${h(f.term)}</mark>`,'');idx=f.start+f.term.length
 }
 body+=h(r.text.slice(idx))
 const editable=can('Analyst')&&r.status!=='Pending'
 let left=box(selector(r)+both(`<b>${r.id} · v${r.v}</b>`,badge(r.status))+`<div class="source">${body}</div><small>${h(r.source)} · Paragraph ${r.line}</small>
 <div class="flex">${link('history/'+r.id,'Versions')}${editable?btn('Revise text','edit',r.id):''}${editable&&r.status==='Draft'?btn('Rescan','scan',r.id)+btn('Request approval','submit',r.id,'primary'):''}${r.status==='Pending'?link('approval/'+r.id,'View approval'):''}</div>`)
 let findings=box(`<h2>Detected findings · ${entries.length}</h2><div class="stack gap scrolllist">${entries.map(({r:x,f})=>link('review/'+x.id+'/'+f.id,both(`<b>${x.id} · ${h(f.term)}</b>`,badge(f.severity))+`<small>${h(f.category)} · ${f.state} · ${h(who(x.assignee)||'Unassigned')}</small>`, 'finding '+(selected===f?'selected':''))).join('')||empty('No findings.')}</div>`)
 let f=selected
 let right=f?box(both(badge(f.severity),badge(f.state))+`<h2>“${h(f.term)}”</h2><p>${h(f.reason)}</p><small>${f.rule} · ${h(f.category)} · Characters ${f.start+1}–${f.start+f.term.length}</small>
 <h3>Suggested wording</h3><div class="proposal">${h(r.text.slice(0,f.start))}<b>${h(f.replacement)}</b>${h(r.text.slice(f.start+f.term.length))}</div>`+
 (editable&&r.status==='Draft'?form('decision',`<input type="hidden" name="finding" value="${f.id}">`+area('Replacement phrase for Edit','replacement',f.replacement,2)+field('Reason for rejection','reason',f.note||'','text',f.severity==='High'?'placeholder="Required for high severity"':'')+`<div class="flex">${submit('Accept','Accepted')}${submit('Apply edit','Edited','')}${submit('Reject','Rejected','danger')}${submit('Defer','Deferred','')}</div>`,r.id):`<small>${h(f.note)}</small>`)):box('<h2>No flagged text</h2><p>Review the wording and request a stakeholder decision when ready.</p>')
 let comments=box('<h2>Collaboration</h2>'+ (can('Analyst','Project Manager')?form('assign',select('Assign to','uid',people(),r.assignee)+field('Due','deadline',r.deadline,'date')+submit('Assign'),r.id,'row'):'' )+
 list(r.comments,t=>`<div><b>${h(who(t.by))}</b> <small>v${t.v} ${h(t.finding)} · ${when(t.at)}</small><p>${t.mention?'@'+h(who(t.mention))+' ':''}${h(t.text)}</p></div>`,'No comments yet.')+form('comment',area('Comment','text','',2,'required')+`<input type="hidden" name="finding" value="${h(f?.id||'')}"><div class="row">${select('Mention','mention',[['','No mention'],...people()])}${submit('Post comment')}</div>`,r.id))
 return top+bar+grid(`<div class="stack">${left}${findings}</div>`,`<div class="stack">${right}${comments}</div>`)
}
function versions(){
 let r=record(),top=header('Version history','Compare any two revisions. Restoring creates a new current version.')
 if(!r)return top+empty('No versions yet.')
 let opts=r.versions.map(v=>[v.v,'Version '+v.v])
 let a=r.versions.find(x=>x.v===+params[1])||r.versions.at(-2)||r.versions[0],b=r.versions.find(x=>x.v===+params[2])||r.versions.at(-1)
 function diff(a,b,c){let set=new Set(b.text.split(/\s+/));return a.text.split(/\s+/).map(w=>set.has(w)?h(w):`<span class="${c}">${h(w)}</span>`).join(' ')}
 return top+selector(r)+form('compare',select('Earlier','before',opts,a.v)+select('Later','after',opts,b.v)+submit('Compare'),r.id,'row')+grid(...[[a,b,'prev'],[b,a,'diff']].map(([x,y,k])=>box('<h2>Version '+x.v+'</h2><div>'+diff(x,y,k)+'</div><small>'+when(x.at)+' · '+h(x.reason)+'</small>')))+box(table(['Version','Change','By','Time','Action'],r.versions.slice().reverse().map(t=>['v'+t.v,h(t.reason),h(who(t.actor)||'Import'),when(t.at),t.v===r.v?badge('Current'):can('Analyst')?btn('Restore','restore',r.id+'/'+t.v):'—'])))+link('review/'+r.id,'Back to findings','link')
}
function approval(){
 let pending=records().filter(r=>r.status==='Pending')
 let votes=records().flatMap(r=>r.votes.map(v=>[r.id+' v'+v.version,badge(v.decision),h(who(v.by)),when(v.at),h(v.comment)]))
 return header('Baseline approvals','Stakeholders review each submitted version before QA generates criteria.')+`<h2>Awaiting decision · ${pending.length}</h2>`+
 (pending.map(r=>box(both(`<b>${r.id} · v${r.v}</b>`,link('review/'+r.id,'Source and comments','link'))+`<div class="source">${h(r.text)}</div>`+
 (can('Stakeholder')?form('vote',area('Decision comment','comment','',2)+`<div class="flex">${submit('Approve baseline','Approved')}${submit('Reject','Rejected','danger')}</div>`,r.id):'<p>Waiting for a stakeholder.</p>'))).join('')||empty('The inbox is clear. Submit reviewed drafts from Findings.'))+box('<h2>Decision history</h2>'+table(['Version','Decision','Reviewer','Date','Comment'],votes))
}
function criteria(){
 let rr=records().filter(x=>x.status==='Approved'),r=byId(rr,params[0])||rr[0]
 let top=header('Acceptance criteria','Review Given, When and Then against the exact approved source version.')
 if(!r)return top+empty('No approved requirements yet.')
 let qa=can('QA')
 return top+selector(r,'criteria',rr)+box(both(`<h2>${r.id} · v${r.v}</h2>`,badge('Approved'))+`<div>${h(r.text)}</div>`+both(qa?`<div class="flex">${btn('Generate draft','generate',r.id,'primary')}${btn('Add criterion','add',r.id)}</div>`:'',link('trace/'+r.id,'Verify links','link')))+
 (current(r).map((a,i)=>box(both(`<h2>${i+1}. ${a.id}</h2>`,badge(a.approved?'Approved':'Draft'))+(qa?form('criteria',`<input type="hidden" name="ac" value="${a.id}">`+area('Given','given',a.given,2)+area('When','when',a.when,2)+area('Then','then',a.then,2)+`<div class="flex">${submit('Validate & approve','approve')}${submit('Save draft','save','')}${submit('Move up','up','')}${submit('Move down','down','')}${submit('Delete','delete','danger')}</div>`,r.id):`<p><b>Given</b> ${h(a.given)}</p><p><b>When</b> ${h(a.when)}</p><p><b>Then</b> ${h(a.then)}</p>`))).join('')||empty('No criteria for this version. QA can generate a draft.'))
}
function trace(){
 let r=record(),tt=header('Traceability matrix','Connect business, customer and functional IDs to versioned criteria and exports.')
 let ids=(type,n)=>Array.from({length:n},(_,i)=>type+'-'+String(i+1).padStart(2,'0'))
 if(!r)return tt+empty('No requirements yet.')
 return tt+box(selector(r)+`<h2>${r.id} · v${r.v}</h2><p>${h(r.text)}</p>`+(can('QA','Developer','Project Manager')?form('links',select('Business','br',['',...ids('BR',2)],r.links.br)+select('Customer','cr',['',...['BA','CL','PM','QA','DV'].flatMap(k=>ids('CR-'+k,2))],r.links.cr)+select('Functional','fr',['',...ids('FR',20)],r.links.fr)+submit('Save links'),r.id,'row'):'')+
 (gaps(r).length?`<div class="notice warn">Needed · ${gaps(r).join(' · ')}</div>`:`<div class="proposal">All required links and approvals are present.</div>`))+
 box(table(['Requirement','Business','Customer','Functional','Criteria','Exports','Check'],records().map(t=>[link('trace/'+t.id,t.id+' v'+t.v,'link'),t.links.br||'—',t.links.cr||'—',t.links.fr||'—',current(t).map(a=>a.id).join(', ')||'—',(t.exportIds||[]).join(', ')||'—',gaps(t).length?h(gaps(t).join(' · ')):badge('Ready')])))+(can('QA','Project Manager')?link('exports','Open exports'):'')
}
function reports(){
 let approved=records().filter(x=>x.status==='Approved')
 return header('Review packages','Export approved requirements, findings, acceptance criteria and trace links.')+
 box(form('export',select('Scope','id',[['','All approved versions'],...approved.map(r=>[r.id,r.id+' v'+r.v+(gaps(r).length?' · Missing links':' · Ready')])])+select('Format','format',['PDF','CSV'])+submit('Verify & export'),'','row')+'<small>Each package is saved as a frozen snapshot. A missing approval, criterion or trace link blocks the export.</small>')+
 box('<h2>Saved packages</h2>'+table(['Package','Content','Format','Created by','Date','File'],project.exports.slice().reverse().map(o=>[o.id,o.items.join(', '),o.format,h(who(o.by)),when(o.at),btn('Download','download',o.id)])))
}
function team(){
 return header('Team access','Set a role for each person in this project. Changes apply on the next request.')+box(table(['Member','Email','Project role'],state.users.map(t=>[h(t.name),h(t.email),t.id===me.id?badge('Administrator'):form('role',`<input type="hidden" name="uid" value="${t.id}"><label><select aria-label="Role for ${h(t.name)}" name="role">${options([...roles,'No access'],project.members[t.id]||'No access')}</select></label>`+submit('Apply'),'','row')])))
}
function library(){
 return header('Rule library','Literal phrase matching ignores case. Rescan drafts to apply changed rules.',btn('Add rule','rule','','primary'))+
 box(table(['Phrase','Category','Severity','Suggested replacement','Status',''],state.rules.map(r=>[h(r.pattern),h(r.category),badge(r.severity),h(r.replacement),badge(r.active?'Active':'Inactive'),btn('Edit','rule',r.id,'tiny')])))
}
function jobs(){
 return header('Scan jobs','A failed scan retries twice before it stops.',can('Analyst')?btn('Scan all drafts','scan','','primary'):'')+
 box(form('filter',select('Job status','status',[['','All jobs'],'Pending','Processing','Completed','Failed'],filters.status)+submit('Filter')+btn('Clear','clear'),'','row')+
 table(['Job','Created','Status','Records','Retries','Error','Details'],state.jobs.filter(j=>j.project===selected&&(!filters.status||filters.status===j.state)).reverse().map(j=>[j.id,when(j.at),badge(j.state),j.ids.length,Math.max(0,j.attempts-1)+' / 2',h(j.error||'—'),link('review/'+j.ids[0],'Review','link')+(can('Project Manager')?' '+btn('Audit','showAudit',j.id,'link'):'')])))
}
function events(){
 let f=filters,rows=state.events.filter(t=>(!t.project||t.project===selected)&&(!f.actor||t.user===f.actor)&&(!f.action||t.action.toLowerCase().includes(f.action.toLowerCase()))&&(!f.entity||t.entity.includes(f.entity))&&(!f.from||t.at.slice(0,10)>=f.from)&&(!f.to||t.at.slice(0,10)<=f.to))
 return header('Audit history','Read-only project events, newest first.')+box(form('filter',select('User','actor',[['','All users'],...state.users.map(u=>[u.id,u.name])],f.actor)+field('Action','action',f.action)+field('Entity ID','entity',f.entity)+field('From','from',f.from,'date')+field('Through','to',f.to,'date')+submit('Filter')+btn('Clear','clear'),'','row')+
 table(['Event','Time','User','Action','Entity'],rows.map(t=>[t.id,when(t.at),h(who(t.user)),h(t.action),h(t.entity)])))
}
function notifications(){
 return header('Notifications','Assignments, mentions, decisions and upcoming deadlines.')+box(form('alerts',`<label class="check"><input type="checkbox" name="enabled" ${me.alerts?'checked':''}>Receive optional updates and reminders</label>`+submit('Save preference'),'','row'))+
 box(list(state.notices,n=>`<div><b>${h(n.message)}</b><br><small>${n.project} · ${when(n.at)}</small></div>`+(n.read?badge('Read'):btn('Mark read','read',n.id)),'No notifications yet.'))
}
function database(){
 return header(offline?'Prototype records':'Live database',offline?'This is the local prototype data.':'Read-only SQLite view in this browser. Refreshes every two seconds.',btn('Refresh','reload'))+box(`<pre>SELECT project, requirement, version, status, text
FROM requirements WHERE workspace = ?</pre><div id="dbRows">Loading…</div>`)
}
async function loadRows(result){
 try{let {rows,revision}=result||await api('database')
 if(q('#dbRows'))q('#dbRows').innerHTML=`<p>Revision ${revision} · ${rows.length} rows · ${new Date().toLocaleTimeString()}</p>`+table(['Project','ID','Version','Status','Text'],rows.reverse().map(x=>[x.project,x.requirement,x.version,badge(x.status),h(x.text)]))
 }catch(e){toast(e.message,true);clearInterval(dbTimer)}
}

let fileMeta={}
function modal(title,content){
 dialog.innerHTML=`<div class="stack">${both('<h2>'+title+'</h2>',btn('Close','close','','link'))}<div id="error" role="alert" hidden></div>${content}</div>`
 dialog.showModal()
}
function updatePreview(){
 let lines=q('#sourceText').value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean)
 q('#preview').innerHTML=`<strong>${lines.length} records</strong>`+lines.slice(0,8).map((v,i)=>`<p>${i+1}. ${h(v.slice(0,185))}</p>`).join('')
}
async function extract(file){
 if(!file||!/\.(docx|pdf|txt)$/i.test(file.name)||file.size>10485760)throw Error('Select a TXT, DOCX or PDF up to 10 MB.')
 if(/\.txt$/i.test(file.name))return file.text()
 if(/\.pdf$/i.test(file.name)){
  const mod=await import(window.racPdf||'./pdf.mjs')
  mod.GlobalWorkerOptions.workerSrc=window.racWorker||'./pdf.worker.mjs'
  let pdf=await mod.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true}).promise
  let lines=[]
  for(let n=1;n<=pdf.numPages;n++){
   let text=await (await pdf.getPage(n)).getTextContent(),line=''
   for(let item of text.items){line+=item.str||'';if(item.hasEOL){lines.push(line);line=''}}
   if(line)lines.push(line)
  }
  await pdf.destroy();return lines.join('\n')
 }
 const bytes=new Uint8Array(await file.arrayBuffer()),dv=new DataView(bytes.buffer),u16=n=>dv.getUint16(n,true),u32=n=>dv.getUint32(n,true)
 let pos=bytes.length-22
 while(pos>=0&&u32(pos)!==0x06054b50)pos--
 if(pos<0)throw Error('Invalid DOCX archive.')
 let idx=u32(pos+16)
 while(idx<bytes.length-46&&u32(idx)===0x02014b50){
  let size=u32(idx+20),length=u16(idx+28),name=new TextDecoder().decode(bytes.slice(idx+46,idx+46+length))
  if(name==='word/document.xml'){
   if(u32(idx+24)>24000000)throw Error('The unpacked document is too large.')
   let local=u32(idx+42),start=local+30+u16(local+26)+u16(local+28)
   let data=new Blob([bytes.slice(start,start+size)])
   let stream=u16(idx+10)===0?data.stream():data.stream().pipeThrough(new DecompressionStream('deflate-raw'))
   let reader=stream.getReader(),parts=[],total=0
   for(;;){let v=await reader.read();if(v.done)break;total+=v.value.length;if(total>24000000){await reader.cancel();throw Error('Document too large.')}parts.push(v.value)}
   let xml=new DOMParser().parseFromString(await new Blob(parts).text(),'application/xml')
   return [...xml.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(v=>v.textContent).join('')).join('\n')
  }
  idx+=46+length+u16(idx+30)+u16(idx+32)
 }
 throw Error('The document has no readable body.')
}
function exportRows(e){
 let rows=[['Project','Export ID','Date','Requirement','Version','Text','Status','Approved by','Business','Customer','Functional','Findings','Criterion','Given','When','Then']]
 for(let r of e.snapshot)for(let ac of r.criteria)rows.push([e.name,e.id,e.at,r.id,r.v,r.text,r.status,who(r.approval.by),r.links.br,r.links.cr,r.links.fr,r.findings.map(f=>f.term+' ('+f.severity+', '+f.state+')').join('; ')||'None',ac.id,ac.given,ac.when,ac.then])
 return rows
}
function pdfReport(e,rows){
 let lines=[]
 function wrap(str){
  let s=String(str).replace(/[“”]/g,'"').replace(/[’‘]/g,"'").replace(/[^\x20-\x7e]/g,'?')
  while(s.length>86){let i=s.lastIndexOf(' ',86);if(i<15)i=86;lines.push(s.slice(0,i));s=s.slice(i).trimStart()}lines.push(s)
 }
 for(let row of rows.slice(1)){
  row.forEach((v,i)=>wrap(rows[0][i]+': '+v));lines.push('','')
 }
 let pages=[];while(lines.length)pages.push(lines.splice(0,43))
 let objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>(4+2*i)+' 0 R').join(' ')}] >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
 for(let [i,lines] of pages.entries()){
  let s='BT /F1 17 Tf 44 786 Td (RAC    /    Approved review package) Tj /F1 10 Tf 0 -24 Td (Page '+(i+1)+' of '+pages.length+') Tj 15 TL 0 -12 Td\n'
  for(let l of lines)s+='T* ('+l.replace(/[\\()]/g,'\\$&')+') Tj\n'
  s+='ET\n'
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5+2*i} 0 R >>`,`<< /Length ${s.length} >>\nstream\n${s}endstream`)
 }
 let out='%PDF-1.4\n',xref='0000000000 65535 f \n'
 objects.forEach((s,i)=>{xref+=String(out.length).padStart(10,'0')+' 00000 n \n';out+=(i+1)+' 0 obj\n'+s+'\nendobj\n'})
 return out+`xref\n0 ${objects.length+1}\n${xref}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${out.length}\n%%EOF`
}
async function download(id){
 const {file:e}=await api('download',{id,project:selected})
 const rows=exportRows(e),csv=e.format==='CSV'
 let bytes=csv?'\ufeff'+rows.map(row=>row.map(s=>'"'+String(s).replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n'):pdfReport(e,rows)
 let a=document.createElement('a');a.download=e.id+'.'+e.format.toLowerCase();a.href=URL.createObjectURL(new Blob([bytes],{type:csv?'text/csv':'application/pdf'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
async function run(op,body={},next=''){
 if(busy)return
 busy=true
 try{
  let r=byId(project?.records||[],body.id)
  let res=await api(op,{project:selected,v:r?.v,...body})
  state=res.data
  if(res.project){selected=res.project;next='dashboard'}
  if(res.job){activeJob=res.job;focusId=res.first;next='jobs'}
  if(op==='login'||op==='logout'){filters={};next='dashboard'}
  if(op==='decision'){filters={};next='review/'+r.id}
  if(op==='import')fileMeta={}
  if(dialog.open)dialog.close()
  if(next&&location.hash!=='#'+next){history.replaceState(null,'','#'+next);window.scrollTo(0,0)}
  render()
  if(res.download)await download(res.download)
  if(!['state','login','logout'].includes(op))toast(res.job?'Scan queued':op==='export'?'Package saved':'Changes saved')
 }catch(e){
  if(dialog.open&&q('#error')){q('#error').hidden=false;q('#error').className='notice warn';q('#error').textContent=e.message}else toast(e.message,true)
 }finally{busy=false}
}
document.addEventListener('submit',e=>{
 const el=e.target;e.preventDefault()
 const op=el.dataset.op,d=Object.fromEntries(new FormData(el)),id=el.dataset.id,choice=e.submitter?.value
 if(op==='filter'){filters=d;history.replaceState(null,'','#'+route);return render()}
 if(op==='compare')return go('history/'+id+'/'+d.before+'/'+d.after)
 if(op==='decision'||op==='vote')d.choice=choice
 if(op==='criteria'){d.action=choice;if(choice==='delete'&&!confirm('Delete this criterion?'))return}
 if(op==='import')Object.assign(d,fileMeta)
 if(op==='rule')d.active=!!d.active
 if(op==='project')d.project=id
 run(op,{id,...d})
})
document.addEventListener('click',async e=>{
 let el=e.target.closest('[data-action]')
 if(!el){if(!e.target.closest('.sidebar'))q('.sidebar')?.classList.remove('shown');return}
 const {action:a,id}=el.dataset
 if(a==='menu')return q('.sidebar').classList.toggle('shown')
 if(a==='close')return dialog.close()
 if(a==='demo')return run('login',{email:emails[Number(id)],password:demoPass})
 if(a==='logout')return run(a)
 if(a==='reset'&&confirm('Reset all prototype changes?')){localStorage.removeItem('rac.proto');sessionStorage.removeItem('rac.protoUser');location.reload();return}
 if(a==='clear'){filters={};return render()}
 if(a==='switch'){selected=id;return go('dashboard')}
 if(a==='sample'){q('#sourceText').value='The portal shall load reports quickly.\nThe search page shall display 20 results per page.';q('#upload').value='';q('#fileInfo').textContent='Sample requirements';fileMeta={};return updatePreview()}
 if(a==='new'||a==='settings'){
  const x=byId(state.projects,id)||{}
  return modal(id?'Project settings':'Create project',form(id?'project':'createProject',field('Project name','name',x.name,'text','required maxlength="90"')+area('Description','description',x.description)+field('Quality target','threshold',x.threshold??80,'number','required min="0" max="100"')+submit(id?'Save project':'Create project'),id))
 }
 if(a==='archive'){if(confirm('Change archive status for this project?'))run('archive',{project:id});return}
 if(a==='edit')return modal('Revise '+id,form('edit',area('New version','text',byId(records(),id).text,6,'required')+submit('Save new version'),id))
 if(a==='restore'){let [rid,v]=id.split('/');if(confirm('Restore as a new version?'))run(a,{id:rid,version:v},'history/'+rid);return}
 if(a==='rule'){
  let r=byId(state.rules,id)||{active:true}
  return modal(id?'Edit rule':'New rule',form('rule',field('Phrase','pattern',r.pattern)+field('Category','category',r.category)+select('Severity','severity',['High','Medium','Low'],r.severity)+area('Explanation','reason',r.reason,2)+area('Suggested replacement','replacement',r.replacement,2)+`<label class="check"><input name="active" type="checkbox" ${r.active?'checked':''}>Active</label>`+submit('Save rule'),id))
 }
 if(['generate','add'].includes(a))return run('criteria',{id,action:a})
 if(a==='download'){try{await download(id)}catch(e){toast(e.message,true)}return}
 if(a==='showAudit'){filters={entity:id};history.replaceState(null,'','#audit');return render()}
 if(a==='reload')return loadRows()
 if(['submit','read','scan'].includes(a))return run(a,{id},a==='submit'?'approval':'')
})
document.addEventListener('change',async e=>{
 let el=e.target
 if(el.id==='projectPicker'){selected=el.value;filters={};go('dashboard')}
 if(el.dataset.nav)go(el.dataset.nav+'/'+el.value)
 if(el.id==='reveal')q('[name=password]').type=el.checked?'text':'password'
 if(el.id==='upload'){
  const f=el.files[0];fileMeta={}
  let box=q('#sourceText'),info=q('#fileInfo'),submitButton=el.form.querySelector('button[type=submit]')
  box.value='';info.textContent='Reading file…';submitButton.disabled=true
  try{let text=await extract(f);if(!text.trim())throw Error('No text found. Paste the text of scanned documents.')
   box.value=text;fileMeta={file:f.name,size:f.size};info.textContent=f.name+' · Review the extracted text before scanning.'
  }catch(err){el.value='';info.textContent=err.message;toast(err.message,true)}
  finally{submitButton.disabled=false;updatePreview()}
 }
})
document.addEventListener('input',e=>{if(e.target.id==='sourceText')updatePreview()})
window.addEventListener('hashchange',()=>{if(!location.hash.startsWith('#'+route+'/'))filters={};fileMeta={};render();scrollTo(0,0)})
window.addEventListener('focus',()=>{if(!isTour&&!busy&&state&&!dialog.open&&!document.activeElement.closest('form')&&route==='database')loadRows()})
async function drawScene(scene){
 state=scene.data;selected=scene.selected||'PRJ-001';filters=scene.filter||{}
 history.replaceState(null,'','#'+scene.page)
 render()
 if(scene.sql)await loadRows(structuredClone(scene.sql))
 if(scene.input){
  q('#sourceText').value=scene.input
  updatePreview()
 }
}
if(isTour){
 import('./demo.js').then(m=>m.play(api,drawScene))
}else run('state')

