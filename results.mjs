export function snapshot(){
  const text=document.body.innerText
  const verify=/请按顺序|请依次点击|请完成验证|安全验证|人工确认/.test(text) ||
    [...document.querySelectorAll('#clicaptcha,.clicaptcha,iframe[src*="captcha"]')].some(el=>el.getClientRects().length)
  const rows=[...document.querySelectorAll('#simpletable tbody tr.node_tr')].map(row=>{
    const cells=[...row.cells].map(c=>{
      const copy=c.cloneNode(true)
      copy.querySelectorAll('.hover-button,script,style').forEach(n=>n.remove())
      return copy.textContent.trim().replace(/\s+/g,' ')
    })
    const carrier=row.cells[0]?.querySelector('.badge')?.textContent.trim()||'其他'
    return {id:row.getAttribute('node'),carrier,cells}
  })
  const progress=document.querySelector('#complete_progress [aria-valuenow]')?.getAttribute('aria-valuenow')
  return {verify,text,rows,progress:progress==null?null:Number(progress)}
}

export function report(job,s){
  const fresh=s.rows.length>0 && JSON.stringify(s.rows)!==job.baseline
  const status=s.verify?'verification_required':fresh && s.progress===100?'completed':
    Date.now()-job.start>120000?'timeout':'running'
  const rows=fresh&&!s.verify?s.rows:[]
  const groups=new Map()
  for(const {id,carrier,cells} of rows){
    const key=['电信','移动','联通'].includes(carrier)?'中国'+carrier:carrier
    if(!groups.has(key)) groups.set(key,[])
    const [location,ip,ipLocation,...values]=cells
    const keys=job.tool==='http'?['status','total','dns','connect','download','redirect']:['loss','sent','latestMs','minMs','maxMs','avgMs']
    groups.get(key).push({id,location,ip,ipLocation,...Object.fromEntries(keys.map((k,i)=>[k,values[i]||null]))})
  }
  const operators=[...groups].map(([carrier,nodes])=>({carrier,count:nodes.length,nodes}))
  return {status,verificationHint:s.verify,progress:fresh?s.progress:null,
    rows:rows.map(r=>r.cells),operators,text:status==='completed'?s.text:''}
}
