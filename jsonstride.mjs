// Typed-array adapter for the same Blood exports used by native callers.
export async function createJsonstride(source = new URL('./jsonstride.wasm', import.meta.url)) {
  if (source instanceof URL || typeof source === 'string') {
    const response = await fetch(source)
    if (!response.ok) throw Error('Failed to load Jsonstride: ' + response.status)
    source = await response.arrayBuffer()
  }
  const wasm = await WebAssembly.instantiate(source)
  const e = (wasm.instance ?? wasm).exports
  e.__wasm_call_ctors?.()

  const encoder = new TextEncoder()
  const decoder = new TextDecoder('utf-8',{fatal:true})
  function bytes(text) {
    if (typeof text !== 'string' || !text.isWellFormed()) throw TypeError('Expected valid text')
    return encoder.encode(text)
  }
  function invoke(parts, capacity, evaluate) {
    const size = parts.reduce((n,p)=>n+p.length+1,capacity+1)
    if(size>32*1024*1024) throw RangeError('Input is too large')
    const base=e.blood_alloc(size,16)
    if(!base) throw RangeError('WebAssembly memory unavailable')
    try {
      const args=[]
      let cursor=base
      for(const p of parts) {
        new Uint8Array(e.memory.buffer,cursor,p.length).set(p)
        args.push(cursor,p.length)
        cursor+=p.length+1
      }
      const n=evaluate(args,cursor,capacity)
      if(n<0) throw Object.assign(new RangeError('Invalid input or limit exceeded (code '+n+')'),{code:n})
      if(capacity===0) return n
      if(n>capacity) throw RangeError('Invalid output size')
      return decoder.decode(new Uint8Array(e.memory.buffer,cursor,n))
    } finally {e.blood_free(base,size)}
  }
  function select(text,path='',compact=false) {
    const doc=bytes(text), pointer=bytes(path)
    if(!doc.length || typeof compact!=='boolean')throw TypeError('Expected a JSON document and boolean flag')
    return invoke([doc,pointer],doc.length,(args,p,n)=>e.js_select(...args,Number(compact),p,n))
  }

  function compile(paths){
    if(!Array.isArray(paths)||!paths.length||paths.length>32)throw RangeError('Expected 1 to 32 pointers')
    const nodes=new Map(),plan=[],edges=[]
    let size=0
    const indexes=Array.from(paths,path=>{
      if(typeof path!=='string'||(path!==''&&!path.startsWith('/'))||/~(?![01])/.test(path)||
        bytes(path).length>16384||path.split('/').length>129)throw TypeError('Invalid JSON pointer')
      let parent=-1,prefix=''
      for(const edge of path===''?['']:path.split('/').slice(1).map(key=>'/'+key)){
        prefix+=edge
        if(!nodes.has(prefix)){
          size+=bytes(edge).length
          nodes.set(prefix,nodes.size)
          edges.push(edge);plan.push(parent,size)
        }
        parent=nodes.get(prefix)
      }
      return parent
    })
    const packed=bytes(edges.join('')),n=nodes.size
    return function project(text){
      const doc=bytes(text)
      if(!doc.length||doc.length>4194304)throw RangeError('Invalid document size')
      const offset=Math.ceil((doc.length+size)/4)*4,capacity=offset+16*n
      const p=e.blood_alloc(capacity,16)
      if(!p)throw RangeError('Cannot allocate projection')
      try{
        const buffer=e.memory.buffer
        new Uint8Array(buffer,p,doc.length).set(doc)
        new Uint8Array(buffer,p+doc.length,size).set(packed)
        new Int32Array(buffer,p+offset,2*n).set(plan)
        const dest=p+offset+8*n
        if(e.js_project(p,doc.length,p+doc.length,size,p+offset,2*n,dest,2*n)!==n)
          throw SyntaxError('Invalid JSON document or parser limit')
        const spans=new Int32Array(e.memory.buffer,dest,2*n)
        return indexes.map(i=>{
          const start=spans[i*2],end=spans[i*2+1]
          return start<0?{status:start,raw:null}:{status:0,start,end,raw:decoder.decode(doc.subarray(start,end))}
        })
      }finally{e.blood_free(p,capacity)}
    }
  }
  return {select,compile,compact:text=>select(text,'',true),
    valid(text){try{select(text);return true}catch{return false}}}
}
