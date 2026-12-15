import {expect,test} from 'vitest'
import {readFileSync} from 'node:fs'
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate'
import {example} from '../packages/topology/examples'
import {Lab} from '../packages/runtime'
import {capture,vcd} from '../packages/instruments'
import {pack,unpack,sha} from '../packages/schema/project'

test('R01: saved noisy events replay through the CPU with identical digital, electrical and UART histories',async()=>{
  const circuit=example('bounce')
  const image=readFileSync('fixtures/firmware/ButtonLamp.hex','utf8')
  const lab=new Lab(circuit,image)
  lab.advance(400000);lab.set('SW1',1,true);lab.advance(1700000);lab.set('SW1',0,true);lab.advance(3200000)
  const archive=await pack({schema:1,lesson:7,key:'bounce',circuit,image,source:'',events:lab.log,end:lab.cpu.cycles})
  const restored=await unpack(archive)
  const second=new Lab(restored.circuit,restored.image)
  second.events=restored.events.slice()
  second.advance(restored.end)
  const signature=async (l:Lab)=>sha(capture(l.frame(),'uno',await sha(image)))
  expect(second.log).toHaveLength(14)
  expect(await signature(second)).toBe(await signature(lab))
  expect(vcd(second.trace,['D2','D8'])).toContain('$timescale 1 ps')
  const corrupt=unzipSync(archive)
  corrupt['project.json']=strToU8(strFromU8(corrupt['project.json']).replace('a14','a15'))
  await expect(unpack(zipSync(corrupt))).rejects.toThrow('lock mismatch')
})
