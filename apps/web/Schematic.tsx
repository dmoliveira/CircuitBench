import {useState} from 'react'
import {catalogue,type Circuit,type Topology} from '../../packages/topology'
import {potential} from '../../packages/electrical'
import type {Frame} from '../../packages/runtime'
import {voltage} from './Guide'
import {branches as paths} from './branches'
import { setting } from './LiveControl'
import { leadNames } from '../../packages/topology/placement'
import { isDigit } from '../../packages/topology/digit'
import { contacts } from '../../packages/topology/encoder'

// Each row terminates in net labels rather than ambiguous crossing lines.
export default function Schematic({c,t,f,pick}:{c:Circuit;t:Topology;f:Frame;pick:(id:string)=>void}){
  const [hover,H]=useState('')
  function label(k:string){
    const net=t.net(k)
    // Show the plugged terminal (e.g. 5V rather than the unwired IOREF
    // alias, or A4 rather than SDA). The label is shared by the whole net.
    return t.groups[net].find(s=>t.holes[s].header && t.used.has(s))??net
  }
  const chips=c.parts.filter(p=>p.pins.length===8)
  const branches=c.parts.filter(p=>p.pins.length!==8).flatMap(p=>paths(p,setting(p,f)).map((path,i)=>({...path,p,i})))
  return <div className="schematic">
    <h2>Electrical schematic</h2>
    <p>Matching labels share a conductor. Select a branch or terminal to inspect it.</p>
    <svg viewBox={`0 0 620 ${Math.max(88,branches.length*88+chips.length*202)}`}>
      {chips.map((p,j)=><g key={p.id} transform={`translate(0 ${j*202})`}>
        <g className="node" onClick={()=>pick(p.id)}>
          <rect x="216" y="5" width="188" height="193" rx="7" fill="#272f32" stroke="#a6bdba" strokeWidth="2"/>
          <text x="310" y="27">{p.id} · {p.kind==='cbt'?'CB-T':'CB8'}</text>
          <text className="minor" x="310" y="184">{p.kind==='cbt'?`SDA driver · ${f.thermometers?.[p.id]?.output ?? 'Off'}`:`MISO driver · ${f.registers?.[p.id]?.output ?? 'Off'}`}</text>
        </g>
        {p.pins.map((pin,i)=>{
          const left=i<4, x=left?100:520, v=potential(f.reading,t,pin)
          return <g key={pin} transform={`translate(0 ${53+(left?i:7-i)*34})`} className="node" onClick={()=>pick(pin)} onMouseEnter={()=>H(label(pin))} onMouseLeave={()=>H('')} style={{color:hover===label(pin)?'#ffbe55':'#82dcbc'}}>
            <path d={`M${x} 0H${left?216:404}`} stroke="currentColor" strokeWidth="2"/>
            <circle cx={x} r="4" fill="currentColor"/>
            <text x={left?55:565} y="5">{label(pin)}</text>
            <text x={left?158:462} y="-8" className="minor">{pin} · {!f.cycle?'Off':v==null?'Floating':voltage(v)}</text>
            <text x={left?261:359} y="4">{leadNames(p.kind)[i]}</text>
          </g>
        })}
      </g>)}
      {branches.map(({p,from,to,i,id,label:channel,value},j)=>{
        const valueNow=setting(p,f)
        const closed=(p.kind==='encoder'?contacts(valueNow):valueNow)&(1<<i)
        const symbol=['button','toggle','dip','encoder'].includes(p.kind)?`M270 0h12m0 0 53 ${closed?0:-20}M335 0h15`:
          p.kind==='capacitor'?'M270 0h34m0-18v36m12-36v36m0-18h34':
          (isDigit(p.kind)||['led','diode','rgb'].includes(p.kind))?'M270 0h26v-15l28 15-28 15V0m28-15v30m0-15h26':
          'M270 0h9l5-10 10 20 10-20 10 20 10-20 10 20 6-10h10'
        return <g key={j} transform={`translate(0 ${chips.length*202+j*88+44})`}>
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
            {(isDigit(p.kind)||['led','rgb'].includes(p.kind))&&<path d="M327-6l10-10m-6 0h6v6m-3 10 10-10m-6 0h6v6" fill="none" stroke="#ffc661" strokeWidth="1.7"/>}
            <text x="310" y="-24">{p.id}{channel && ` · ${channel}`} · {Number(value.toPrecision(6))} {catalogue[p.kind][3]}</text>
            <text x="310" y="30" className="minor">{f.cycle?((f.reading.amps[id]??0)*1000).toFixed(4)+' mA':catalogue[p.kind][0]}</text>
          </g>
        </g>
      })}
    </svg>
    {c.wires.map(w=><button className="action" key={w.id} onClick={()=>pick(w.id)}>{w.id} · {w.pins.join(' ↔ ')}</button>)}
  </div>
}
