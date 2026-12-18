import {walk} from './walk.js'
export function play(api,drawScene){
 const app=document.querySelector('#app')
 const style=document.createElement('style')
 style.textContent=`
 body{background:#0b2037}
 #app{background:#f4f7fa;height:calc(100vh - 152px);overflow:auto}
 #app .sidebar{height:calc(100vh - 152px);bottom:auto}
 #app .login{min-height:calc(100vh - 152px)}
 #controls{color:#fff;background:#0b2037;position:fixed;z-index:5;bottom:0;left:0;right:0;padding:18px 4%;height:152px;display:flex;gap:26px;align-items:center;justify-content:space-between;border-top:4px solid #66d7bd}
 #controls strong{color:#7ce0c7;font-size:21px} #controls p{color:#fff;margin:6px 0;max-width:990px;font-size:17px}
 #codeSlide{position:fixed;top:13%;left:24%;right:7%;box-shadow:0 0 0 100vmax #05192796;z-index:6;background:#122c47;color:white;padding:36px;font:clamp(14px,1.6vw,27px)/1.6 Consolas,monospace;border:2px solid #72dbc5;white-space:pre-wrap}
 .playing{outline:4px solid #0aa990;background:#ccf7ea}
 #startScreen{max-width:740px;margin:9vh auto;padding:44px;background:white;border-radius:16px}
 @media(max-width:780px){#controls p{font-size:13px}#controls strong{font-size:16px}#controls{gap:8px;height:195px}#app,#app .sidebar{height:calc(100vh - 195px)}}
 `
 document.head.append(style)
 app.innerHTML='<main id="startScreen" class="stack"><h1>RAC live walkthrough</h1><p>Run a guided review with six accounts and a fresh SQLite workspace. Your normal project stays separate. Allow about four minutes.</p><p>For a video, open this page on a desktop in full screen. Choose <b>Record this tab</b> and share only this RAC tab. The browser saves a captioned WebM when the tour ends. No microphone or camera is used.</p><div class="flex"><button id="start" class="primary">Play live demo</button><button id="record">Record this tab</button><a href="./">Return to RAC</a></div><p id="filmError" role="alert"></p></main>'
 const record=document.querySelector('#record')
 if(!navigator.mediaDevices?.getDisplayMedia||!window.MediaRecorder)record.disabled=true
 let stream,recorder,chunks=[],paused=false
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 async function start(capture){
  if(capture){
   try{
    stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:15,displaySurface:'browser'},audio:false,preferCurrentTab:true})
    if(stream.getVideoTracks()[0].getSettings().displaySurface!=='browser')throw Error('Select just the RAC browser tab.')
    recorder=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:3000000})
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    recorder.onstop=()=>{
     const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}))
     a.download='RAC_Live_Demo.webm';a.textContent='Save video';a.className='btn';panel.append(a);a.click()
    }
    recorder.start(1000)
   }catch(e){stream?.getTracks().forEach(t=>t.stop());document.querySelector('#filmError').textContent=e.message;return}
  }
  app.inert=true
  const panel=document.createElement('div');panel.id='controls'
  panel.innerHTML='<div><strong></strong><p></p></div><button>Pause</button><a class="btn" href="./">Exit</a>'
  document.body.append(panel)
  const pause=panel.querySelector('button')
  pause.onclick=()=>{paused=!paused;pause.textContent=paused?'Resume':'Pause'}
  let number=0
  try{
   await walk(api,async scene=>{
    await drawScene(scene)
    panel.querySelector('strong').textContent=String(++number).padStart(2,'0')+'   /   '+scene.title
    panel.querySelector('p').textContent=scene.caption
    app.scrollTop=0
    if(scene.account!==undefined)app.querySelectorAll('[data-action=demo]')[scene.account].classList.add('playing')
    if(scene.scroll)app.querySelector(scene.scroll)?.scrollIntoView({block:'center'})
    if(scene.code){
     const el=document.createElement('div');el.id='codeSlide';el.textContent=scene.code;app.append(el)
    }
    let left=(scene.seconds||6)*10
    while(left>0){await wait(100);if(!paused)left--}
   })
   panel.querySelector('strong').textContent='Walkthrough complete'
   panel.querySelector('p').textContent='All six accounts used the same demonstration database.'
  }catch(e){
   panel.querySelector('strong').textContent='Demo stopped'
   panel.querySelector('p').textContent=e.message
  }finally{
   pause.remove()
   if(recorder?.state==='recording')recorder.stop()
   stream?.getTracks().forEach(t=>t.stop())
  }
 }
 document.querySelector('#start').onclick=()=>start(false)
 record.onclick=()=>start(true)
}

