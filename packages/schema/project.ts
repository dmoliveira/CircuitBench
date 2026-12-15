import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate'
import {compile,type Circuit} from '../topology'
import {examples,type Example} from '../topology/examples'
import type {Stimulus} from '../runtime'
import {parseHex} from '../board-uno/hex'
import {TeachingC3} from '../board-c3'
import {lessons} from '../lessons'

export type Project={
  schema:1
  key:Example
  lesson:number
  circuit:Circuit
  source:string
  image:string
  end:number
  events:Stimulus[]
}
export async function sha(s:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
}
async function lock(c:Circuit,image:string){
  const t=compile(c)
  const pads=Object.keys(t.holes).sort().map(k=>[k,t.net(k)])
  return {schema:1,profile:c.board,parts:'cb01',topology:await sha(JSON.stringify([pads,c.parts])),image:await sha(image)}
}
export async function pack(p:Project){
  const {source,image,...main}=p
  const partLock=await lock(p.circuit,image)
  return zipSync({
    'project.json':strToU8(JSON.stringify(main)),
    'part-lock.json':strToU8(JSON.stringify(partLock)),
    'Sketch.ino':strToU8(source),
    [p.circuit.board==='uno'?'application.hex':'teaching.txt']:strToU8(image),
  })
}
export async function unpack(data:Uint8Array):Promise<Project>{
  if(data.length>600000)throw Error('Bench archive too large')
  const allow=new Set(['project.json','part-lock.json','Sketch.ino','application.hex','teaching.txt'])
  const files=unzipSync(data,{filter:file=>{
    if(!allow.delete(file.name)||file.originalSize>180000)throw Error('Invalid archive entry')
    return true
  }})
  const item=(k:string)=>{
    if(!files[k]||files[k].length>180000)throw Error(`Invalid ${k}`)
    return strFromU8(files[k])
  }
  const p:Project=JSON.parse(item('project.json'))
  if(p.schema!==1||!Object.hasOwn(examples,p.key)||!Number.isInteger(p.lesson)||!lessons[p.lesson]||
     !['uno','c3'].includes(p.circuit?.board))throw Error('Unsupported project version, board or example')
  const uno=p.circuit.board==='uno'
  const image=item(uno?'application.hex':'teaching.txt')
  const expected=await lock(p.circuit,image)
  const recorded=JSON.parse(item('part-lock.json'))
  for(const [key,value] of Object.entries(expected))if(recorded[key]!==value)throw Error('Project lock mismatch; check the board, netlist and firmware')
  if(uno)parseHex(image);else new TeachingC3(image,()=>{})
  if(!Number.isSafeInteger(p.end)||p.end<0||p.end>16e6*1800||!Array.isArray(p.events)||p.events.length>4096)throw Error('Invalid replay duration')
  let at=0
  for(const event of p.events){
    if(!Number.isSafeInteger(event.cycle)||event.cycle<at||event.cycle>p.end||!Number.isFinite(event.value)||Math.abs(event.value)>100000||
      !p.circuit.parts.some(x=>x.id===event.id))throw Error('Invalid stimulus')
    at=event.cycle
  }
  return {...p,image,source:item('Sketch.ino')}
}
export async function localProject(write?:Uint8Array):Promise<Uint8Array>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('circuitbench',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('projects')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  try{
    return await new Promise<Uint8Array>((resolve,reject)=>{
      const transaction=db.transaction('projects',write?'readwrite':'readonly')
      const store=transaction.objectStore('projects')
      const req=write?store.put(write,'bench'):store.get('bench')
      transaction.oncomplete=()=>write||req.result?resolve(write??req.result):reject(Error('No saved project in this browser yet.'))
      transaction.onabort=()=>reject(transaction.error)
    })
  }finally{db.close()}
}
