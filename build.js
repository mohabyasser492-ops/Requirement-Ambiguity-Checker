import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
const text=path=>read(path,'utf8').replace(/\r\n?/g,'\n')
const domain=text('src/domain.js').replace(/^export /gm,'')
const client=text('public/app.js').replace(/^import .*\n/,'').replace(/^const offline=.*$/m,'const offline=true').replace(/if\(location.pathname==='\/demo'\)\{\s*import\('\/demo.js'\)[\s\S]*$/,"run('state')")
function embed(name,path){
 return 'window.'+name+'=URL.createObjectURL(new Blob([Uint8Array.from(atob("'+read(path).toString('base64')+'"),c=>c.charCodeAt(0))],{type:"text/javascript"}))\n'
}
const js=embed('racPdf','vendor/pdf.mjs')+embed('racWorker','vendor/pdf.worker.mjs')+domain+'\n'+client
const html=text('public/index.html')
 .replace('<link rel="stylesheet" href="/styles.css">',()=>'<style>'+text('public/styles.css')+'</style>')
 .replace('<script type="module" src="/app.js"></script>',()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
 .replace('</body>',()=>'<template id="license">'+text('vendor/LICENSE-PDFJS').replaceAll('<','&lt;')+'</template></body>')
mkdirSync('dist',{recursive:true})
write('dist/RAC_Prototype.html',html)
console.log('Created dist/RAC_Prototype.html')

