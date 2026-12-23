import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
const base='http://127.0.0.1:3300'
const headers={Authorization:'Bearer '+process.env.API_KEY}
const post=(path,data)=>fetch(base+path,{headers,method:'POST',body:JSON.stringify(data)})
assert.equal((await (await fetch(base+'/health')).json()).demo,true)
assert.equal((await fetch(base+'/jobs')).status,401)
assert.equal((await post('/jobs',{tool:'http',target:randomUUID()})).status,403)
const job=await post('/jobs',{tool:'http',target:'example.org'})
assert.equal(job.status,201)
const path='/jobs/'+(await job.json()).id
try {
 assert.equal((await (await fetch(base+path,{headers})).json()).status,"verification_required")
 const screen=await fetch(base+path+'/screen',{headers})
 assert.equal(Buffer.from(await screen.arrayBuffer()).toString('ascii',1,4),'PNG')
 assert.equal((await post(path+'/click',{x:90,y:45})).status,200)
 const result=await (await fetch(base+path,{headers})).json()
 assert.equal(result.operators[0].nodes[0].total,"0.4s")
 assert.match(result.text,/DEMO OK example.org/)
} finally {
 assert.equal((await fetch(base+path,{method:'DELETE',headers})).status,200)
}
assert.equal((await fetch(base+path,{headers})).status,404)
for(const tool of ['ping','itping','tcping']){
 const job=await (await post('/jobs',{tool,target:'example.org'})).json()
 const url=base+'/jobs/'+job.id
 const r=await (await fetch(url,{headers})).json()
 assert.equal(r.status,'completed')
 assert.equal(r.operators.length,3)
 assert.equal(r.operators[0].nodes[0].avgMs,'12')
 await fetch(url,{method:'DELETE',headers})
}
console.log('Demo smoke passed')
