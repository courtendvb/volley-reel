import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
const out=process.argv[2]
const tasks=readFileSync(join(out,'tasks.json'),'utf8')
const key=createHash('sha256').update(tasks).digest('hex')
const code=await build({entryPoints:['scripts/moments/editor.js'],bundle:true,write:false,minify:true})
const html=readFileSync('scripts/moments/view.html','utf8')
writeFileSync(join(out,'index.html'),html+'<script>const tasks='+tasks.replaceAll('<','\\u003c')+',batch="'+key+'";'+code.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
