import {roles,emails,demoPass} from './domain.js'

// The same sequence drives the live walkthrough and a reproducible integration test.
export async function walk(api,show){
 let data=null,project='PRJ-001',source='The portal shall load reports quickly.'
 const step=async(op,b={})=>{
  let res=await api(op,{project,...b})
  if('data' in res)data=res.data
  return res
 }
 const frame=(page,title,caption,extra={})=>show({data,page,title,caption,...extra})
 const as=async(i,caption)=>{
  if(data)await step('logout')
  await frame('','Sign in as '+roles[i],emails[i]+' opens the '+roles[i]+' workspace.',{account:i,seconds:3})
  await step('login',{email:emails[i],password:demoPass})
  await frame('dashboard',roles[i]+' dashboard',caption)
 }
 await step('startDemo')
 await as(0,'The analyst starts with six requirements. The dashboard counts unresolved findings and shows the review queue.')
 await frame('requirements','Locate the source','Each record keeps its original paragraph number, a persistent ID and a version. Search by ID or filter by status.')
 await frame('analysis','Enter a requirement','Paste one requirement per paragraph or extract text from TXT, DOCX or PDF. The preview shows what will be sent to the API.',{input:source})
 const {first:id}=await step('import',{text:source})
 let item={id,v:1},review='review/'+id
 await step('state')
 await frame('jobs','Scan the new text','Import creates a job. The next poll moves it into Processing. A failed scan can retry twice.',{code:'src/domain.js   work(s, j)\nif (j.state === "Pending") {\n  j.state = "Processing"\n  j.attempts++\n  return\n}'})
 await step('state')
 await frame(review,'Find the missing limit','The active rule flags “quickly” as high severity. The reviewer can accept, edit, reject with a reason or defer the proposed change.',{filter:{query:id}})
 await step('assign',{...item,uid:'U1'})
 await step('comment',{...item,text:'Can we commit to a two-second limit?',mention:'U1'})
 await frame(review,'Ask the stakeholder','Assign the review to Omar and mention him in a comment. Both actions create notifications tied to the requirement.',{scroll:'[data-op=comment]',filter:{query:id}})
 await step('decision',{...item,finding:'F-001',choice:'Accepted'})
 item.v=2
 await frame('history/'+id,'Compare versions','Accepting the suggestion creates v2 and reruns the rules. The earlier wording remains available for comparison or restoration.')
 await step('submit',item)
 await frame('approval','Request a baseline','There are no open findings on this record. Submitting locks the wording while the stakeholder considers version 2.')
 await as(1,'The stakeholder sees a pending decision in the approval inbox. The analyst cannot approve this request.')
 await frame('notifications','Follow the request','The assignment, comment and approval request all appear here. Optional reminders can be muted.')
 await step('read',{id:data.notices[0].id})
 await frame('approval','Review the exact wording','The stakeholder can reject the version for another review or approve the two-second target with a decision comment.')
 await step('vote',{...item,choice:'Approved',comment:'The two-second target is measurable.'})
 await frame('approval','Approve version 2','Decision history records the stakeholder, time, version and comment. QA can now generate acceptance criteria.')
 await as(2,'The QA queue contains approved versions. Opening a requirement exposes its Given, When and Then criteria.')
 await step('criteria',{...item,action:'generate'})
 await frame('criteria/'+id,'Generate a test scenario','RAC proposes a precondition, action and outcome. QA can add, reorder, edit and delete draft criteria.',{scroll:'[data-op=criteria]'})
 await step('criteria',{...item,action:'approve',ac:'AC-001',given:'A signed-in reader has access to a saved report.',when:'The reader opens the report.',then:'The report is visible within 2 seconds.'})
 await frame('criteria/'+id,'Validate the outcome','QA makes the test concrete. The API checks all three fields and binds the approved criterion to version 2.',{scroll:'[data-op=criteria]'})
 let blocked=''
 try{await step('export',{id,format:'PDF'})}catch(e){blocked=e.message}
 if(!blocked)throw Error('Expected trace validation.')
 await frame('trace/'+id,'Try an incomplete export','The server refuses to export. '+blocked,{code:'src/domain.js   gaps(r)\nfor (let k of ["br","cr","fr"])\n  if (!r.links[k])\n    issues.push(k.toUpperCase()+" link")'})
 await as(3,'The developer follows a requirement from its business goal through the customer need to the functional specification.')
 await step('links',{...item,br:'BR-02',cr:'CR-QA-01',fr:'FR-13'})
 await frame('trace/'+id,'Complete the trace','Link BR-02, CR-QA-01 and FR-13 to the approved version. The readiness check now passes.')
 await as(4,'The project manager monitors severity, quality history and export readiness. Two records are ready to export.')
 let x=await step('createProject',{name:'Accessibility review',description:'Review keyboard navigation and focus order.',threshold:90})
 await step('archive',{project:x.project})
 await frame('projects','Manage a project','Create a project with a 90-point target and archive it. Archived records stay read-only until the manager restores the project.')
 await step('archive',{project:x.project})
 await frame('projects','Restore the workspace','Restoring reopens the workspace. Settings let the manager change its name, description or quality target.')
 let exports=[]
 for(let format of ['PDF','CSV']){
  let {download}=await step('export',{format,id})
  exports.push((await step('download',{id:download})).file)
 }
 await frame('exports','Export approved work','PDF and CSV packages contain the text, version, reviewer, criterion and trace IDs. Each download uses the snapshot saved at export time.',{exports})
 await frame('audit','Inspect the audit trail','The manager can filter review and export events by actor, date, action or entity. Project event history is read-only.')
 await as(5,'The administrator manages project access and rules, monitors scans and can inspect the SQLite view.')
 await step('role',{uid:'U3',role:'QA',project:x.project})
 await frame('roles','Apply project permissions','A role change in Accessibility review leaves the original project unchanged. The server checks the selected project on every write.',{selected:x.project})
 await step('rule',{pattern:'promptly',category:'Performance',severity:'High',reason:'A response deadline is missing.',replacement:'within 5 seconds',active:true})
 await frame('rules','Add a detection rule','Add “promptly” with a five-second suggestion. Active rules match complete phrases, ignoring case. A rescan applies changes to drafts.',{scroll:'table tbody tr:last-child'})
 await frame('jobs','Inspect scan history','The administrator sees completed jobs and retry counts. Review opens a record and Audit finds the related events.')
 const before=await step('database')
 await frame('database','Read SQLite before a change','The requirements view currently returns seven rows. Watch the row count and revision after we insert another requirement.',{sql:before})
 const next='The portal shall show the latest report promptly.'
 await frame('analysis','Write one more record','Run analysis again with the new phrase. The API appends the record and queues a scan in the same database revision.',{input:next})
 const last=await step('import',{text:next})
 const after=await step('database')
 await frame('database','Read the committed change','SQLite now returns '+after.rows.length+' rows. '+last.first+' contains the new text. The revision changed from '+before.revision+' to '+after.revision+'.',{sql:after})
 await step('state');await step('state')
 await frame('review/'+last.first,'Check the new rule','The eighth requirement now has a high-severity finding from the administrator’s rule. The suggested deadline is five seconds.',{filter:{query:last.first}})
 await frame('audit','How the API handles a write','The browser sends an operation to the API. The session identifies the actor. The domain layer checks the role before recording an event.',{code:'src/api.js   api(request, db)\nresult = act(s, user, op, b)\nchanged = true\nif (reminders(s) || changed) await save()\nreturn send({data:view(s,user), ...result})',seconds:9})
 await frame('database','How SQLite preserves edits','An update succeeds only when the saved revision still matches the one the client read. The SQL view expands project records into rows.',{sql:await step('database'),code:'server.js   makeDb(filename)\nUPDATE workspaces\nSET payload=?, rev=rev+1, updated_at=datetime()\nWHERE id=? AND rev=?',seconds:9})
 await frame('dashboard','Review the outcome','The team replaced an ambiguous deadline, approved a testable version and exported it with its trace links. The new draft remains in review.')
}

