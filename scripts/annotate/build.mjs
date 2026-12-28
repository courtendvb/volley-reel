import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { parse } from './boxes.ts'
const dir = resolve(process.argv[2])
const assets = readdirSync(dir).filter(f => /\.(jpe?g|png)$/i.test(f)).sort((a,b) => a.localeCompare(b,'en',{numeric:true})).map(file => {
  const name = file.replace(/\.[^.]+$/,'')
  const label = join(dir,name+'.txt')
  const img = readFileSync(join(dir,file))
  return {name, file, src:'data:image/'+(/png$/i.test(file)?'png':'jpeg')+';base64,'+img.toString('base64'),
    id:createHash('sha256').update(img).digest('hex'), boxes:existsSync(label)?parse(readFileSync(label,'utf8')):[]}
})
if (!assets.length || new Set(assets.map(a=>a.name.toLowerCase())).size !== assets.length) throw Error('Missing images or duplicate names')
const manifest = join(dir,'manifest.json')
if (existsSync(manifest)) {
  const order = JSON.parse(readFileSync(manifest,'utf8'))
  if (Array.isArray(order) && order.length === assets.length && order.every(a => ['hit','touch'].includes(a.phase))) {
    const byName = new Map(assets.map(a=>[a.name,a]))
    const ordered = order.map(({name,phase})=>({...byName.get(name),phase}))
    if (ordered.some(a=>!a.id) || new Set(ordered.map(a=>a.name)).size!==assets.length) throw Error('Manifest mismatch')
    assets.splice(0,assets.length,...ordered)
  }
}
const bundle = await build({entryPoints:['scripts/annotate/editor.js'],bundle:true,write:false,minify:true})
const license = readFileSync('node_modules/fflate/LICENSE','utf8')
const html = readFileSync('scripts/annotate/index.html','utf8')
writeFileSync(join(dir,'annotate.html'),html+'\n<!-- fflate\n'+license+'-->\n<script>const assets='+JSON.stringify(assets).replaceAll('<','\\u003c')+';\n'+bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
console.log(assets.length, 'images')
