import {createJsonstride} from '../jsonstride.mjs'
import {processData} from './bridge.mjs'
async function load(url){
  const response=await fetch(url)
  if(!response.ok)throw Error('Cannot load the library')
  return response.arrayBuffer()
}

export async function execute(input,read=load){
  const bytes=await read(new URL('../jsonstride.wasm',import.meta.url))
  const api=await createJsonstride(bytes)
  const paths=input.paths.split(/\r?\n/).filter(Boolean)
  const report=processData(api,input.doc,...paths)
  const rows=report.records.map(({line,tokens})=>Object.fromEntries([['line',line],...paths.map((p,i)=>[p,tokens[i]])]))
  const absent=report.records.reduce((sum,r)=>sum+r.tokens.filter(x=>x===null).length,0)
  const message=report.errors.length?'Skipped input lines: '+report.errors.slice(0,12).map(e=>e.line).join(', ')+'. See JSON for all errors.':'All nonblank lines parsed.'
  return {rows,report,message,stats:{Records:rows.length,'Missing fields':absent,'Invalid lines':report.errors.length}}
}
