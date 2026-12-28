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
  return {select,compact:text=>select(text,'',true),
    valid(text){try{select(text);return true}catch{return false}}}
}
