import {createJsonstride} from './jsonstride.mjs'
const el=id=>document.getElementById(id)
const input=el('input'),output=el('preview'),status=el('status')
const initial=input.value,extra=el('extra'),initialExtra=extra.value
const lib=await createJsonstride()
let sequence=0
async function render(){
 const id=++sequence
 output.replaceChildren()
 status.textContent='Working…'
 try{
  const value=lib.select(input.value,extra.value,true)
  const summary='Selected JSON · '+new TextEncoder().encode(value).length+' bytes'
  if(sequence!==id)return
  output.textContent=typeof value==='string'?value:JSON.stringify(value,null,2)
  status.textContent=summary
 }catch(e){if(sequence===id)status.textContent=e.message}
}
el('run').disabled=false
el('run').onclick=render
el('reset').onclick=()=>{
 sequence++
 input.value=initial
 extra.value=initialExtra
 output.replaceChildren()
 status.textContent='Ready'
 render()
}
render()
