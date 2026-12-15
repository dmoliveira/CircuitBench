import { CanvasTexture, SRGBColorSpace } from 'three'
import { breadX, sockets, unoX, type Board } from '../topology'

function atlas(w: number, h: number, density = 22) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * density)
  canvas.height = Math.round(h * density)
  const ctx = canvas.getContext('2d')!
  ctx.scale(canvas.width / w, canvas.height / h)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  function text(s: string, x: number, y: number, size: number, fill: string, rotation = 0, bold = 600) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rotation)
    ctx.fillStyle = fill
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `${bold} ${size}px Arial,sans-serif`
    ctx.fillText(s, 0, 0)
    ctx.restore()
  }
  return { ctx, text, texture }
}

export function breadSkin() {
  const { ctx: g, text, texture } = atlas(83, 55, 24)
  g.translate(41.5, 27.5)
  const base = g.createLinearGradient(0, -27, 0, 27)
  base.addColorStop(0, '#fffcf2')
  base.addColorStop(1, '#ece7d8')
  g.fillStyle = base
  g.fillRect(-42, -28, 84, 56)
  for (const y of [-18.25, 18.25, 0]) {
    const h = y === 0 ? 3.1 : 0.44
    const grad = g.createLinearGradient(0, y - h / 2, 0, y + h / 2)
    grad.addColorStop(0, '#a8a695')
    grad.addColorStop(0.25, '#c2bfae')
    grad.addColorStop(0.79, '#e1dece')
    grad.addColorStop(1, '#ffffff')
    g.fillStyle = grad
    g.fillRect(-42, y - h / 2, 84, h)
  }
  for (const s of Object.values(sockets.uno)) {
    if (s.header) continue
    const x = s.x - breadX,
      y = s.y
    g.fillStyle = '#fffef6'
    g.fillRect(x - 0.87, y - 0.72, 1.74, 1.69)
    g.fillStyle = '#b0aba0'
    g.fillRect(x - 0.8, y - 0.83, 1.6, 1.57)
    g.fillStyle = '#777770'
    g.fillRect(x - 0.67, y - 0.7, 1.34, 1.26)
    g.fillStyle = '#222728'
    g.fillRect(x - 0.5, y - 0.55, 1, 1.02)
    g.fillStyle = '#504f4b'
    g.fillRect(x - 0.45, y + 0.24, 0.9, 0.23)
    if (s.id[0] === 'a' || s.id[0] === 'j') {
      const n = Number(s.id.slice(1))
      if (n % 5 === 0 || n === 1) text(String(n), x, Math.sign(y) * 17.77, 1.1, '#474844')
    }
  }
  for (const side of [-1, 1]) {
    for (const [y, col, mark] of [
      [-24.8, '#e34131', '+'],
      [-19, '#2783bd', '−'],
      [19, '#e34131', '+'],
      [24.8, '#2783bd', '−'],
    ] as const) {
      g.fillStyle = col
      g.fillRect(side < 0 ? -38 : 1, y - 0.16, 37, 0.32)
      text(mark, side * 39.5, y, 2.3, col)
    }
    for (const row of 'abcdefghij') text(row, side * 39.5, sockets.uno[row + '1'].y, 1.7, '#565950')
  }
  return texture
}

export function pcbSkin(board: Board) {
  const uno = board === 'uno',
    w = uno ? 68.58 : 28,
    h = uno ? 53.34 : 51
  const { ctx: g, text, texture } = atlas(w, h, 26)
  const silk = '#f2fbf3'
  g.fillStyle = uno ? '#086d80' : '#1d363e'
  g.fillRect(0, 0, w, h)
  let seed = 101
  function rnd() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 130; i++) {
    const x = rnd() * w,
      y = rnd() * h
    g.strokeStyle = i % 3 ? '#002a393d' : '#71d9d02e'
    g.lineWidth = i % 7 === 0 ? 0.36 : 0.14
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + 2, y - 2)
    g.lineTo(x + 2 + rnd() * 8, y - 2)
    g.stroke()
    if (i % 2 === 0) {
      g.fillStyle = '#92c8b0'
      g.beginPath()
      g.arc(x, y, 0.24, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#0b4248'
      g.fillRect(x - 0.13, y - 0.13, 0.26, 0.26)
    }
  }
  for (const pin of Object.values(sockets[board])) {
    if (!pin.header) continue
    const id = pin.id
      .replace(/^GND\d/, 'GND')
      .replace(/^D/, '')
      .replace(/^IO(?=\d)/, '')
      .replace('3V32', '3V3')
      .replace('5V2', '5V')
    if (uno) {
      const x = pin.x - unoX,
        top = pin.y < 0
      text(
        (/^D(3|5|6|9|10|11)$/.test(pin.id) ? '~' : '') + id,
        x,
        top ? 6.4 : 46.8,
        1.48,
        silk,
        -Math.PI / 2,
      )
      g.strokeStyle = '#d5f1e392'
      g.lineWidth = 0.11
      g.strokeRect(x - 1.27, top ? 1 : 49.3, 2.54, 3)
    } else {
      text(id, pin.x < -44 ? 6 : 22, pin.y + 25.5, 1.1, silk)
    }
  }
  if (uno) {
    text('DIGITAL  (PWM ~)', 47, 10.1, 1.65, silk)
    text('POWER', 36.6, 43.5, 1.45, silk)
    text('ANALOG IN', 57, 43.5, 1.45, silk)
    text('TX', 59.9, 9, 1.25, silk)
    text('RX', 63.5, 9, 1.25, silk)
    text('ON', 60, 22, 1.32, silk)
    text('RESET', 10.3, 3.5, 1.3, silk)
    text('L', 28.1, 10, 1.4, silk)
    text('TX', 30, 21, 1.3, silk)
    text('RX', 30, 24, 1.3, silk)
    text('ICSP', 62, 25.4, 1.3, silk, -Math.PI / 2)
    g.strokeStyle = silk
    g.lineWidth = 0.2
    for (const [x, y, a, b] of [
      [9.8, 12, 4, 6],
      [15.2, 14.1, 9.2, 9.2],
      [25.6, 30.2, 36.7, 10.3],
      [11.7, 41, 4, 7],
      [63, 22, 4.5, 7],
      [16, 40, 12, 8],
    ]) {
      g.strokeRect(x, y, a, b)
    }
    // A custom silkscreen, intentionally distinct from the manufacturer's logo.
    g.fillStyle = silk
    g.beginPath()
    g.roundRect(43.2, 15.1, 13.6, 7.8, 1.4)
    g.fill()
    text('UNO', 50, 19.25, 5.4, '#09667a', 0, 800)
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.lineWidth = 0.94
    g.beginPath()
    g.moveTo(32, 19)
    g.lineTo(34.3, 19)
    g.lineTo(36, 15.8)
    g.lineTo(38.2, 22.2)
    g.lineTo(40, 19)
    g.lineTo(41.3, 19)
    g.stroke()
    for (const x of [32, 41.3]) {
      g.beginPath()
      g.arc(x, 19, 0.84, 0, Math.PI * 2)
      g.fill()
    }
    text('C I R C U I T B E N C H', 44.4, 26, 1.68, silk)
    text('R3', 58.8, 26, 1.7, silk)
  } else {
    text('ESP32-C3', 14, 31, 1.9, silk)
    text('BOOT', 7, 48, 1.2, silk)
    text('RST', 21, 48, 1.2, silk)
  }
  return texture
}

export function label(s: string, w: number, h: number, colour = '#bdbdb9') {
  const { text, texture } = atlas(w, h, 35)
  text(s, w / 2, h / 2, Math.min(h * 0.77, w / (s.length * 0.64)), colour)
  return texture
}
export function glowTexture() {
  const { ctx: g, texture } = atlas(1, 1, 128)
  const glow = g.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, 0.5)
  glow.addColorStop(0, '#ffffffff')
  glow.addColorStop(0.25, '#ffffff90')
  glow.addColorStop(0.6, '#ffffff22')
  glow.addColorStop(1, '#ffffff00')
  g.fillStyle = glow
  g.fillRect(0, 0, 1, 1)
  return texture
}
