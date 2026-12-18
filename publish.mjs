import {execFileSync,spawn} from 'node:child_process'
import {existsSync,mkdtempSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createInterface} from 'node:readline/promises'
import {stdin,stdout} from 'node:process'
const base=fileURLToPath(new URL('./',import.meta.url))
const ask=createInterface({input:stdin,output:stdout})
const bundle=join(base,'RAC.bundle')
const name='RAC-CSE251'
const run=(app,args,cwd=base,quiet=false)=>execFileSync(app,args,{cwd,encoding:'utf8',stdio:quiet?['ignore','pipe','pipe']:'inherit',windowsHide:true})?.trim()
const available=(app,args)=>{try{run(app,args,base,true);return true}catch{return false}}
function browser(url){
 console.log(url)
 if(process.platform==='win32')spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'}).unref()
}
async function publish(){
 if(!existsSync(bundle))throw Error('Use the extracted course ZIP with RAC.bundle next to this tool.')
 if(!available('git',['--version']))throw Error('Install Git from https://git-scm.com/download/win and try again.')
 const dir=mkdtempSync(join(tmpdir(),'RAC-publication-'))
 run('git',['clone','-b','main',bundle,dir])
 const git=(args,quiet=false)=>run('git',args,dir,quiet)
 const refs=git(['for-each-ref','--format=%(refname:short)','refs/remotes/origin/team/'],true).split(/\r?\n/)
 if(refs.length!==6)throw Error('The bundle should contain six team branches.')
 for(let ref of refs)git(['branch','--no-track',ref.slice(7),ref])
 git(['remote','remove','origin'])
 git(['fsck','--full'])
 run(process.execPath,['--test','tests/*.test.js'],dir)
 if(process.argv.includes('--check')){console.log('Offline verification complete.');return}
 console.log('This publishes the bundled snapshot, the demo video, all six team names and all seven Git branches. Local edits, IDs, emails of the team and local databases stay out.')
 console.log('For a new repository press Enter. To resume a previous upload, paste its GitHub HTTPS URL.')
 let url=(await ask.question('Repository URL or Enter > ')).trim()
 if(!url&&available('gh',['--version'])){
  if(!available('gh',['auth','status','--hostname','github.com']))run('gh',['auth','login','--hostname','github.com','--web','--git-protocol','https'])
  const owner=run('gh',['api','user','--jq','.login'],dir,true)
  url='https://github.com/'+owner+'/'+name
  if((await ask.question('Create '+url+' as a PUBLIC repository? Type YES > ')).trim()!=='YES')return
  run('gh',['repo','create',owner+'/'+name,'--public','--description','CSE251 Requirements Ambiguity Checker'],dir)
  git(['config','credential.https://github.com.helper','!gh auth git-credential'])
 }else if(!url){
  console.log('Create an empty public repository in GitHub. Leave README, .gitignore and license unselected. Sign in on GitHub only.')
  browser('https://github.com/new?name='+name+'&visibility=public')
  url=(await ask.question('Paste the new repository URL > ')).trim()
 }
 url=url.replace(/\/$/,'').replace(/\.git$/,'')
 if(!/^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(url))throw Error('Expected https://github.com/OWNER/REPO')
 console.log('Uploading to '+url+'. Git may open a browser sign-in prompt.')
 git(['remote','add','origin',url+'.git'])
 git(['push','--atomic','origin','--all'])
 const remote=git(['ls-remote','--heads','origin'],true)
 for(let branch of ['main',...refs.map(r=>r.slice(7))]){
  let sha=git(['rev-parse',branch],true)
  if(!remote.includes(sha+'\trefs/heads/'+branch))throw Error('Could not verify '+branch)
 }
 console.log('All seven branch heads match. Connect Render to this repo, choose the free plan and approve the Blueprint. Wait for the Live status.')
 browser('https://render.com/deploy?repo='+encodeURIComponent(url))
 const site=(await ask.question('Paste the deployed https://...onrender.com URL > ')).trim().replace(/\/$/,'')
 if(!/^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(site))throw Error('Use the public onrender.com root URL, without a page name.')
 const links=['Demo video  '+site+'/video','GitHub  '+url,'Working website  '+site+'/','Clickable prototype  '+site+'/prototype']
 console.log(links.join('\n'))
 for(let endpoint of [url,site+'/',site+'/video',site+'/prototype',site+'/demo',site+'/RAC_Demo.webm']){
  const r=await fetch(endpoint,{signal:AbortSignal.timeout(90000)})
  if(!r.ok)throw Error('Check public access for '+endpoint)
  await r.body?.cancel()
 }
 const r=await fetch(site+'/api',{method:'POST',headers:{'Content-Type':'application/json','X-RAC':'1'},body:JSON.stringify({op:'state'})})
 if(!r.ok||(await r.json()).data!==null)throw Error('Hosted API check failed.')
 const target=join(base,'Submission_links_'+Date.now()+'.txt')
 writeFileSync(target,links.join('\r\n')+'\r\n')
 console.log('Public HTTP checks passed. Review the links in a private window before submission. Saved '+target)
}
try{await publish()}catch(e){console.error(e.message);process.exitCode=1}finally{ask.close()}

