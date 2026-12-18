import {execFile} from 'node:child_process'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import {api} from './src/api.js'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
export function makeDb(filename){
 const sql=new DatabaseSync(filename)
 sql.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;')
 sql.exec(readFileSync(new URL('./drizzle/0000_rac.sql',import.meta.url),'utf8'))
 return {
  get:key=>sql.prepare('SELECT rev,payload FROM workspaces WHERE id=?').get(key),
  insert:(key,payload)=>sql.prepare('INSERT INTO workspaces VALUES (?,0,?,datetime())').run(key,payload),
  update:(key,rev,payload)=>sql.prepare('UPDATE workspaces SET payload=?,rev=rev+1,updated_at=datetime() WHERE id=? AND rev=?').run(payload,key,rev).changes,
  inspect:key=>sql.prepare('SELECT project,requirement,version,status,text FROM requirements WHERE workspace=?').all(key),
  close:()=>sql.close()
 }
}
const files={'/video':'public/video.html','/':'public/index.html','/prototype':'public/index.html','/app.js':'public/app.js','/styles.css':'public/styles.css','/domain.js':'src/domain.js','/pdf.mjs':'vendor/pdf.mjs','/pdf.worker.mjs':'vendor/pdf.worker.mjs','/docs':'public/docs.html','/demo':'public/index.html','/walk.js':'public/walk.js','/demo.js':'public/demo.js'}
export function serve(db){
 return createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost')
   if(['/api','/demo-api'].includes(url.pathname)){
    let buf=[],size=0
    for await(const part of req){size+=part.length;if(size>1500000){res.writeHead(413);return res.end()}buf.push(part)}
    let response=await api(new Request(url,{headers:req.headers,method:req.method,body:req.method==='POST'?Buffer.concat(buf):undefined}),db)
    let h=Object.fromEntries(response.headers);h['set-cookie']=response.headers.getSetCookie()
    res.writeHead(response.status,h);return res.end(await response.text())
   }
   if(url.pathname==='/RAC_Demo.webm'){
    const data=readFileSync(new URL('./public/RAC_Demo.webm',import.meta.url))
    let m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
    let start=m?Number(m[1]):0,end=m&&m[2]?Math.min(data.length-1,Number(m[2])):data.length-1
    if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+data.length});return res.end()}
    const h={'Content-Type':'video/webm','Accept-Ranges':'bytes','Content-Length':end-start+1}
    if(m)h['Content-Range']='bytes '+start+'-'+end+'/'+data.length
    res.writeHead(m?206:200,h);return res.end(data.subarray(start,end+1))
   }
   let file=Object.hasOwn(files,url.pathname)?files[url.pathname]:null
   if(!file){res.writeHead(404);return res.end('Not found')}
   res.writeHead(200,{'Content-Type':(file.endsWith('html')?'text/html':file.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
   res.end(readFileSync(new URL(file,import.meta.url)))
  }catch(e){console.error(e.message);res.writeHead(500);res.end('Unable to complete operation.')}
 })
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 mkdirSync('data',{recursive:true})
 const port=Number(process.env.PORT||4173)
 serve(makeDb(process.env.RAC_DB||'data/rac.sqlite')).listen(port,process.env.HOST||'127.0.0.1',()=>{
  console.log('RAC running on port '+port)
  if(process.platform==='win32'&&process.env.RAC_OPEN==='1')
   execFile('rundll32.exe',['url.dll,FileProtocolHandler','http://127.0.0.1:'+port+'/'],{windowsHide:true},()=>{})
 })
}

