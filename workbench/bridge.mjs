const byteLength=value=>new TextEncoder().encode(value).length
export function processData(api,text,...paths){
  if(!paths.length||paths.length>32||new Set(paths).size!==paths.length||
     paths.some(path=>typeof path!=='string'||(path!==''&&!path.startsWith('/'))||/~(?![01])/.test(path)||
       path.split('/').length>129||byteLength(path)>16384))
    throw RangeError('Supply 1 to 32 distinct JSON Pointer paths')
  const records=[],errors=[]
  let bytes=0
  const lines=text.split(/\r?\n/)
  if(lines.length>100001)throw RangeError('Too many lines')
  if(lines.length*paths.length>500000)throw RangeError('Too many requested cells')
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue
    if(!api.valid(line)){
      errors.push({line:i+1,reason:'invalid JSON or parser limit'})
      continue
    }
    const tokens=paths.map(path=>{
      let token
      try{token=api.select(line,path,true)}catch(error){
        if(error.code!==-1&&error.code!==-3)throw error
        return null
      }
      bytes+=byteLength(token)
      if(bytes>32*1024*1024)throw RangeError('Projected tokens exceed 32 MiB')
      return token
    })
    records.push({line:i+1,tokens})
  }
  return {paths,records,errors}
}
