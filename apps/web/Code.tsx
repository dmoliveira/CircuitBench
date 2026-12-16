import {useEffect,useRef,useState} from 'react'
import {EditorView,basicSetup} from 'codemirror'
import {cpp} from '@codemirror/lang-cpp'
import {oneDark} from '@codemirror/theme-one-dark'
import {Download,Upload} from 'lucide-react'
import {type Program,download} from './firmware'
import {request} from './companionApi'
import {parseHex} from '../../packages/board-uno/hex'
import {sha} from '../../packages/schema/project'

export default function Code({program,draft,write,load,reset,apply,c3,compiler,compiled}:{program:Program;draft:string;write:(s:string)=>void;load:()=>void;reset:()=>void;apply:()=>void;c3:boolean;compiler:boolean;compiled:(p:Program)=>void}){
  const [busy,Busy]=useState(false),[log,Log]=useState('')
  const revision=useRef(0)
  async function build(){
    Busy(true);Log('Building Arduino Uno application…')
    const version=revision.current
    try{
      const {image,hash,diagnostics}=await request<{image:string;hash:string;diagnostics:string}>('compile',{source:draft})
      parseHex(image)
      if(await sha(image)!==hash)throw Error('Inconsistent build hash')
      if(version!==revision.current)throw Error('Source changed; rebuild the new revision.')
      compiled({image,source:draft,name:'Sketch',hash});Log(diagnostics)
    }catch(e){Log(String(e))}finally{Busy(false)}
  }
  const ref=useRef<HTMLDivElement>(null)
  const change=useRef(write);change.current=write
  useEffect(()=>{
    const view=new EditorView({doc:draft,parent:ref.current!,extensions:[basicSetup,cpp(),oneDark,EditorView.updateListener.of(u=>{if(u.docChanged)change.current(u.state.doc.toString())})]})
    return ()=>{revision.current++;view.destroy()}
  },[program])
  return <div className="codePane">
    <div className="codeActions" onInput={()=>revision.current++}>
      <b>{program.name}{program.hash==='interpreted'?'':'.ino'}</b>
      <button className="action" onClick={()=>download('Sketch.ino',draft)}><Download/>Source</button>
      {compiler&&!c3&&<button className="action" disabled={busy} onClick={build}>{busy?'Building…':'Compile Uno'}</button>}
      {c3?<button className="action" onClick={apply}>Apply teaching sketch</button>:<button className="action" onClick={load}><Upload/>Import HEX</button>}
      <button onClick={reset}>Restore example</button>
    </div>
    <div ref={ref} className="editor" onInput={()=>revision.current++}></div>
    <div className="buildInfo">
      {draft!==program.source&&<b>Edited source · Run disabled until {c3?'applied':'rebuilt or restored'}.</b>}
      <p>{c3?'Teaching model · pinMode, digitalRead, digitalWrite, millis, delay and Serial.println only.':`${compiler?'Arduino CLI 1.6.0 · AVR 1.8.7':'Examples and imported firmware available'} · HEX ${program.hash.slice(0,12)}`}</p>
      {log&&<pre>{log}</pre>}
      {!c3&&<details><summary>Compile locally</summary>Save as Sketch/Sketch.ino. Run <code>arduino-cli compile --fqbn arduino:avr:uno --output-dir build Sketch</code> and import build/Sketch.ino.hex. Use the application image without a bootloader.</details>}
    </div>
  </div>
}
