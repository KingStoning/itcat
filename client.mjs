const [tool,target]=process.argv.slice(2)
const base='http://127.0.0.1:3300'
const headers={Authorization:'Bearer '+process.env.API_KEY,'Content-Type':'application/json'}
async function api(path,options){
  const response=await fetch(base+path,{headers,...options})
  const data=await response.json()
  if(!response.ok) throw Error(data.error)
  return data
}
if(!['http','ping','itping','tcping'].includes(tool)||!target) throw Error('node client.mjs ping example.org')
const job=await api('/jobs',{method:'POST',body:JSON.stringify({tool,target})})
const path='/jobs/'+job.id
let last
for(;;){
  await new Promise(resolve=>setTimeout(resolve,2000))
  const r=await api(path)
  if(r.status==='verification_required'&&last!==r.status) console.error('请在 '+base+' 人工验证，任务 ID '+job.id)
  last=r.status
  if(['completed','timeout'].includes(last)){
    console.log(JSON.stringify({tool,target,status:last,demo:r.demo,operators:r.operators},null,2))
    if(last==='timeout') process.exitCode=1
    await api(path,{method:'DELETE'})
    break
  }
}
