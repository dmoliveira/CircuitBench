import {useEffect,useRef} from 'react'
import {EditorView,basicSetup} from 'codemirror'
import {cpp} from '@codemirror/lang-cpp'
import {oneDark} from '@codemirror/theme-one-dark'
import {Download,Upload} from 'lucide-react'
import {type Program,download} from './firmware'

export default function Code({program,draft,write,load,reset,apply,c3}:{program:Program;draft:string;write:(s:string)=>void;load:()=>void;reset:()=>void;apply:()=>void;c3:boolean}){
  const ref=useRef<HTMLDivElement>(null)
  const change=useRef(write);change.current=write
  useEffect(()=>{
    const view=new EditorView({doc:draft,parent:ref.current!,extensions:[basicSetup,cpp(),oneDark,EditorView.updateListener.of(u=>{if(u.docChanged)change.current(u.state.doc.toString())})]})
    return ()=>view.destroy()
  },[program])
  return <div className="codePane">
    <div className="codeActions">
      <b>{program.name}{program.hash==='interpreted'?'':'.ino'}</b>
      <button className="action" onClick={()=>download('Sketch.ino',draft)}><Download/>Source</button>
      {c3?<button className="action" onClick={apply}>Apply teaching sketch</button>:<button className="action" onClick={load}><Upload/>Import HEX</button>}
      <button onClick={reset}>Restore example</button>
    </div>
    <div ref={ref} className="editor"></div>
    <div className="buildInfo">
      {draft!==program.source&&<b>Edited source · Run disabled until {c3?'applied':'rebuilt or restored'}.</b>}
      <p>{c3?'Teaching model · pinMode, digitalRead, digitalWrite, millis, delay and Serial.println only.':`Examples and imported firmware available · HEX ${program.hash.slice(0,12)}`}</p>
      {!c3&&<details><summary>Compile locally</summary>Save as Sketch/Sketch.ino. Run <code>arduino-cli compile --fqbn arduino:avr:uno --output-dir build Sketch</code> and import build/Sketch.ino.hex. Use the application image without a bootloader.</details>}
    </div>
  </div>
}
