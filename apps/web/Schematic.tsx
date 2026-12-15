import {useState} from 'react'
import {catalogue,type Circuit,type Topology} from '../../packages/topology'
import {potential} from '../../packages/electrical'
import type {Frame} from '../../packages/runtime'
import {voltage} from './Guide'
import {branches as paths} from './branches'
import { setting } from './LiveControl'

// Each row terminates in net labels rather than ambiguous crossing lines.
export default function Schematic({c,t,f,pick}:{c:Circuit;t:Topology;f:Frame;pick:(id:string)=>void}){
  const [hover,H]=useState('')
  function label(k:string){
    const net=t.net(k)
    // Show the plugged terminal (e.g. 5V rather than the unwired IOREF
    // alias, or A4 rather than SDA). The label is shared by the whole net.
    return t.groups[net].find(s=>t.holes[s].header && t.used.has(s))??net
  }
  const branches=c.parts.flatMap(p=>paths(p,setting(p,f)).map((path,i)=>({...path,p,i})))
  return <div className="schematic">
    <h2>Electrical schematic</h2>
    <p>Matching labels share a conductor. Select a branch or terminal to inspect it.</p>
    <svg viewBox={`0 0 620 ${Math.max(1,branches.length)*88}`}>
      {branches.map(({p,from,to,i,id,label:channel,value},j)=>{
        const closed=setting(p,f)&(1<<i)
        const symbol=p.kind==='button'||p.kind==='toggle'||p.kind==='dip'?`M270 0h12m0 0 53 ${closed?0:-20}M335 0h15`:
          p.kind==='capacitor'?'M270 0h34m0-18v36m12-36v36m0-18h34':
          ['led','diode','rgb'].includes(p.kind)?'M270 0h26v-15l28 15-28 15V0m28-15v30m0-15h26':
          'M270 0h9l5-10 10 20 10-20 10 20 10-20 10 20 6-10h10'
        return <g key={j} transform={`translate(0 ${j*88+44})`}>
          {[from,to].map((pin,side)=>{
            const x=side?520:100
            const v=potential(f.reading,t,pin)
            return <g key={pin} className="node" onClick={()=>pick(pin)} onMouseEnter={()=>H(label(pin))} onMouseLeave={()=>H('')} style={{color:hover===label(pin)?'#ffbe55':'#82dcbc'}}>
              <path d={`M${x} 0H${side?350:270}`} stroke="currentColor" strokeWidth="2"/>
              <circle cx={x} r="4" fill="currentColor"/>
              <text x={side?565:55} y="5">{label(pin)}</text>
              <text x={side?432:186} y="-9" className="minor">{pin} · {!f.cycle?'Off':v==null?'Floating':voltage(v)}</text>
            </g>
          })}
          <g className="node" onClick={()=>pick(p.id)}>
            <path d={symbol} fill="none" stroke="#fff8de" strokeWidth="2.6"/>
            {['led','rgb'].includes(p.kind)&&<path d="M327-6l10-10m-6 0h6v6m-3 10 10-10m-6 0h6v6" fill="none" stroke="#ffc661" strokeWidth="1.7"/>}
            <text x="310" y="-24">{p.id}{channel && ` · ${channel}`} · {Number(value.toPrecision(6))} {catalogue[p.kind][3]}</text>
            <text x="310" y="30" className="minor">{f.cycle?((f.reading.amps[id]??0)*1000).toFixed(4)+' mA':catalogue[p.kind][0]}</text>
          </g>
        </g>
      })}
    </svg>
    {c.wires.map(w=><button className="action" key={w.id} onClick={()=>pick(w.id)}>{w.id} · {w.pins.join(' ↔ ')}</button>)}
  </div>
}
