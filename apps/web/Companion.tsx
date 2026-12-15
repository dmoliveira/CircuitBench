import {useEffect,useState} from 'react'
import {solve} from '../../packages/electrical'
import {compile} from '../../packages/topology'
import {example} from '../../packages/topology/examples'
import {current,voltage} from './Guide'

export const local=location.origin==='http://127.0.0.1:4397'
export async function request<T>(path:string,payload?:object):Promise<T>{
  if(!local)throw Error('Start the companion to use this tool')
  const response=await fetch('/api/'+path,{method:payload?'POST':'GET',body:payload&&JSON.stringify(payload),
    headers:{'Content-Type':'application/json','X-CircuitBench':'1'},signal:AbortSignal.timeout(45000)})
  const data=await response.json()
  if(!response.ok)throw Error(data.error??'Companion unavailable')
  return data
}
type Pads={in:number;out:number;enable:number;low:number;'input-ns':number;'output-ns':number}
export function NativePads(){
  const [pads,Pads]=useState<Pads>(),[open,Open]=useState(false),[error,ErrorText]=useState(''),[busy,Busy]=useState(false)
  const [history,History]=useState<Pads[]>([])
  const c=example(open?'open':'button')
  c.board='c3';c.wires[0].pins[0]='IO4';c.wires.find(w=>w.id==='W3')!.pins[0]='IO5'
  const t=compile(c)
  const measure=(down:boolean,pad?:Pads)=>solve(c,t,{IO4:pad&&(pad.enable&16)?pad.out?1:0:'Z',IO5:'pull'},{SW1:Number(down)})
  const r=measure(Boolean(pads?.low),pads)
  async function change(down:boolean){
    Busy(true)
    try{
      const low=measure(down,pads).logic.IO5===0
      const state=await request<Pads>('pads',{low})
      Pads(state);History(h=>[state,...h.slice(0,7)])
    }catch(e){ErrorText(String(e))}finally{Busy(false)}
  }
  useEffect(()=>{void change(false);return()=>{void request('pads',{stop:true}).catch(()=>{})}},[])
  return <div className="modalBody">
    <p>Experimental · native PadC3 image, patched Espressif QEMU. A fixed button circuit drives the IO5 contact. The solver loads the observed IO4 output. No hardware timing calibration.</p>
    <button className="run" disabled={busy||!pads||!!error} onClick={()=>change(!pads?.low)}>{busy?'Sampling…':pads?.low?'Release SW1':'Press SW1'}</button>
    <label><input type="checkbox" checked={open} onChange={e=>Open(e.target.checked)}/> Disconnect LED return</label>
    {error?<p className="fault">{error}</p>:pads&&<>
      <div className="kv">IO5 input · {pads.in?'1':'0'}<strong>{voltage(r.volts.IO5)}</strong></div>
      <div className="kv">IO4 output · {pads.out?'1':'0'}<strong>{voltage(r.volts.IO4)}</strong></div>
      <div className="kv">LED1 · {r.amps.LED1?'lit':'dark'}<strong>{current(r.amps.LED1)}</strong></div>
      <div className="data">Virtual ns · observed input → output{history.map((e,i)=><div key={i}>{e['input-ns']} · {e.in?1:0} → {e.out?1:0} · {e['output-ns']||'initial'}</div>)}</div>
    </>}
  </div>
}
