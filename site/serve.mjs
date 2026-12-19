// Local preview uses the same /starwake/ prefix as GitHub Pages.
import {createServer} from 'node:http'
import {readFile,stat,realpath} from 'node:fs/promises'
import {posix as path} from 'node:path'
import {home,out} from './paths.mjs'
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.avif':'image/avif','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.csv':'text/csv; charset=utf-8','.txt':'text/plain; charset=utf-8','.vtt':'text/vtt; charset=utf-8'}
const port=Number(process.argv[2]??4191)
const server=createServer(async(req,res)=>{
  if(!['HEAD','GET'].includes(req.method)){res.writeHead(405);res.end();return}
  try{
    const url=new URL(req.url,'http://127.0.0.1')
    const f=decodeURIComponent(url.pathname)
    if(f==='/'||f===home.slice(0,-1)){res.writeHead(302,{Location:home});res.end();return}
    if(!f.startsWith(home)||f.includes('\0')||f.split('/').some(n=>n.startsWith('.')))throw Error()
    const file=path.resolve(out,f.slice(home.length)+(f.endsWith('/')?'index.html':''))
    if(!file.startsWith(out+'/')||await realpath(file)!==file)throw Error()
    const details=await stat(file)
    if(details.isDirectory()){res.writeHead(301,{Location:url.pathname+'/'+url.search});res.end();return}
    if(!details.isFile())throw Error()
    const mime=types[path.extname(f.endsWith('/')?'index.html':file)]||'application/octet-stream'
    const body=req.method==='HEAD'?null:await readFile(file)
    res.writeHead(200,{'Content-Type':mime,'Content-Length':details.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
    res.end(body)
  }catch{
    res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'})
    res.end(await readFile(path.join(out,'404.html')).catch(()=>'Run npm run build first'))
  }
})
server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+home))
