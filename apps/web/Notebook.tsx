import {useState} from 'react'
import {ArrowRight,Check,Printer} from 'lucide-react'
import {lessons} from '../../packages/lessons'
export default function Notebook({num,start}:{num:number;start:(i:number)=>void}){
  const [page,P]=useState(num)
  const lesson=lessons[page]
  const key=`cb-note-1-${page}`
  const [marks,M]=useState(()=>lessons.map((_,i)=>localStorage.getItem(`cb-done-1-${i}`)==='1'))
  return <div className="notebook">
    <nav><div className="eyebrow">Experiments · {marks.filter(Boolean).length}/{lessons.length}</div>
      {lessons.map((l,i)=><button key={i} className={page===i?'active':''} onClick={()=>P(i)}><small>{String(i+1).padStart(2,'0')}</small>{l.name}{marks[i]&&<Check/>}</button>)}
      <a href="./CircuitBench.ipynb" download>Jupyter notebook ↓</a>
    </nav>
    <article key={page}>
      <div className="eyebrow">Lab {String(page+1).padStart(2,'0')} · {lesson.level} · Uno R3</div>
      <h2>{lesson.question}</h2>
      <h3>Predict</h3><p>Sketch the current path and write down the reading you expect before turning on the supply.</p>
      <h3>Build & measure</h3><p>{lesson.test}</p>
      <details><summary>Explain the result</summary><p>{lesson.why}</p></details>
      <h3>Modify</h3><p>{lesson.change}</p>
      <textarea aria-label="Lab notes" placeholder="My prediction, measurements and conclusions…" defaultValue={localStorage.getItem(key)??''} onChange={e=>localStorage.setItem(key,e.target.value)}/>
      <div className="noteFooter">
        <label><input type="checkbox" checked={marks[page]} onChange={e=>{localStorage.setItem(`cb-done-1-${page}`,e.target.checked?'1':'0');M(marks.map((n,i)=>i===page?!n:n))}}/> Reviewed</label>
        <button title="Print worksheet" onClick={()=>window.print()}><Printer/></button>
        <button className="run" onClick={()=>start(page)}>Open lab<ArrowRight/></button>
      </div>
    </article>
  </div>
}
