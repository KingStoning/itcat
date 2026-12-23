import {snapshot,report} from './results.mjs'
import http from 'node:http'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {chromium} from 'playwright-core'

const {API_KEY, TARGETS='', DEMO} = process.env
if (!API_KEY || API_KEY.length < 24) throw Error('Set API_KEY (24+ characters)')
const tools = {http:'http', itping:'ping', ping:'ping', tcping:'tcping', dns:'dns', trace:'traceroute'}
const jobs = new Map()
const browser = await chromium.launch({proxy:process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY}:undefined,executablePath:'/usr/bin/chromium',args:['--disable-dev-shm-usage']})
browser.on('disconnected',()=>process.exit(1))
const fail = (status,message)=>{throw Object.assign(Error(message),{status})}
async function close(id){
  const job = jobs.get(id)
  jobs.delete(id)
  if(job?.page) await job.page.close().catch(()=>{})
}
async function submitJob(job){
    const {page,target}=job
    const input=page.locator('input#host:visible,input[name=host]:visible,input#url:visible,input[name=url]:visible,input[placeholder*="域名"]:visible').first()
    const initial=await page.evaluate(snapshot)
    job.baseline=JSON.stringify(initial.rows)
    job.start=Date.now()
    if(initial.verify) return
      const submit=page.getByRole('button',{name:/^(单次测试|快速测试|快速检测|开始测试|开始查询|查询|测试|追踪)$/}).first()
      if(!await input.isVisible()||!await submit.isVisible()) fail(502,'test form unavailable')
      await input.fill(target)
      await submit.click()
      job.submitted=true
}
async function create({tool,target}){
  if(!Object.hasOwn(tools,tool) || typeof tool!=='string') fail(400,'unknown tool')
  if(!target || typeof target!=='string' || !TARGETS.split(',').includes(target)) fail(403,'target not allowed')
  if(jobs.size>=3) fail(429,'too many jobs')
  const id=randomUUID(), job={busy:true,tool,target}
  jobs.set(id,job)
  try{
    const page=job.page=await browser.newPage({viewport:{width:1280,height:900},locale:'zh-CN'})
    page.setDefaultTimeout(5000)
    if(DEMO==='1'){
      const data=tool==='http'?['200','0.4s','0.1s','0.1s','0.2s','0']:['0%','4','12','10','15','12']
      await page.setContent(`<input id="host"><button id="run">快速测试</button>
      <dialog id="verify" style="position:absolute;inset:0;margin:0;width:250px;height:90px">
      <button style="width:180px;height:60px" onclick="verify.close();finish()">人工确认</button></dialog><output></output>
      <div id="complete_progress"><span aria-valuenow="100"></span></div>
      <table id="simpletable"><tbody></tbody></table>
      <script>
      function finish(){
        document.querySelector('output').textContent='DEMO OK '+document.querySelector('input').value
        for(const name of ['电信','移动','联通']){
          const row=document.querySelector('tbody').insertRow()
          row.className='node_tr'
          row.insertCell().innerHTML='<span class="badge">'+name+'</span> 上海'
          for(const value of ['192.0.2.1','示例',...${JSON.stringify(data)}])row.insertCell().textContent=value
        }
      }
      document.querySelector('#run').onclick=()=>${tool==='http'?'verify.showModal()':'finish()'}
      </script>`)
    }else{
      const result=await page.goto('https://www.itdog.cn/'+tools[tool]+'/',{waitUntil:'domcontentloaded',timeout:25000})
      if(!result?.ok()) fail(502,'ITDOG HTTP '+result?.status())
    }
    await submitJob(job)
    job.busy=false
    setTimeout(()=>close(id),300000).unref()
    return {id,tool,target,demo:DEMO==='1',expiresIn:300}
  }catch(e){await close(id); throw e}
}
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  function send(code,data,type='application/json'){
    res.writeHead(code,{'Content-Type':type})
    res.end(type==='application/json'?JSON.stringify(data):data)
  }
  try{
    const {url,method}=req
    if(url==='/' && method==='GET') return send(200,readFileSync('index.html'),'text/html; charset=utf-8')
    if(url==='/health') return send(200,{browser:browser.isConnected(),demo:DEMO==='1'})
    if(req.headers.authorization!=='Bearer '+API_KEY) fail(401,'unauthorized')
    let raw=''
    for await(const chunk of req){raw+=chunk;if(raw.length>4096) fail(413,'body too large')}
    const body=JSON.parse(raw||'{}')
    if(url==='/jobs' && method==='POST') return send(201,await create(body))
    const [,id,action]=url.match(/^\/jobs\/([a-f0-9-]+)(?:\/(screen|click|scroll))?$/)||[]
    const job=jobs.get(id)
    if(!job) fail(404,'unknown or expired job')
    if(job.busy) fail(409,'busy')
    job.busy=true
    try{
      const p=job.page
      if(method==='DELETE'&&!action){await close(id);return send(200,{closed:true})}
      if(method==='GET'&&action==='screen') return send(200,await p.screenshot(),'image/png')
      if(method==='POST'&&action==='click'){
        const {x,y}=body
        if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=1280||y<0||y>=900) fail(400,'invalid point')
        await p.mouse.click(x,y)
        return send(200,{clicked:true})
      }
      if(method==='POST'&&action==='scroll'){
        await p.mouse.wheel(0,body.up?-600:600)
        return send(200,{scrolled:true})
      }
      if(method==='GET'&&!action){
        if(!job.submitted) await submitJob(job)
        const s=await p.evaluate(snapshot)
        if(job.tool==='dns'||job.tool==='trace'){
          const rows=await p.locator('table tr').evaluateAll(rs=>rs.map(r=>Array.from(r.cells,c=>c.innerText)))
          return send(200,{id,text:s.text,verificationHint:s.verify,rows})
        }
        return send(200,{id,tool:job.tool,target:job.target,demo:DEMO==='1',...report(job,s)})
      }
      fail(405,'unsupported method')
    }finally{job.busy=false}
  }catch(e){send(e.status|| (e instanceof SyntaxError?400:502),{error:e.status?e.message:e.name})}
}).listen(3000,'0.0.0.0')
