// Generates the 9 original pixel-avatar sprites into public/avatars/.
// Re-run with `node scripts/gen-avatars.mjs` after editing a design below.
// Each creature is a 32x32 canvas, rendered as a 2-frame idle spritesheet
// (64x32 raw -> upscaled 4x to 256x128 for crisp nearest-neighbor pixels).
import sharp from 'sharp'
import { mkdirSync } from 'fs'
import { fileURLToPath } from 'url'

const SIZE = 32
const SCALE = 6
const OUT_DIR = fileURLToPath(new URL('../public/avatars/', import.meta.url))

// ---------- drawing primitives ----------

function newCanvas() {
  return Array.from({ length: SIZE }, () => new Array(SIZE).fill(null))
}

function clone(c) {
  return c.map((row) => row.slice())
}

function hrun(c, y, x1, x2, color) {
  if (y < 0 || y >= SIZE) return
  const lo = Math.max(0, Math.min(x1, x2))
  const hi = Math.min(SIZE - 1, Math.max(x1, x2))
  for (let x = lo; x <= hi; x++) c[y][x] = color
}

function px(c, x, y, color) {
  if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) c[y][x] = color
}

function rect(c, x, y, w, h, color) {
  for (let j = 0; j < h; j++) hrun(c, y + j, x, x + w - 1, color)
}

/** Draws a symmetric blob: profile[i] = half-width of row (top+i), centered on cx. */
function profileFill(c, cx, top, profile, color) {
  profile.forEach((halfw, i) => {
    if (halfw <= 0) return
    hrun(c, top + i, cx - halfw, cx + halfw - 1, color)
  })
}

function outlineFrom(c, bgColor, outlineColor) {
  // Any drawn (non-null) pixel adjacent to an empty pixel gets an outline
  // pixel drawn just outside it, giving the classic crisp pixel-art edge.
  const out = clone(c)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (c[y][x] == null) continue
      const neighbors = [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ]
      for (const [nx, ny] of neighbors) {
        if (nx < 0 || nx >= SIZE || ny < 0 || ny >= SIZE) continue
        if (c[ny][nx] == null) out[ny][nx] = out[ny][nx] ?? outlineColor
      }
    }
  }
  void bgColor
  return out
}

// ---------- palette ----------

const INK = '#160f22'
const WHITE = '#f5f0ff'
const CREAM = '#e8dfff'

// ---------- shared body templates ----------

const QUAD_HEAD = [2, 4, 6, 7, 8, 8, 8, 7, 6, 4] // 10 rows
const QUAD_BODY = [7, 8, 9, 9, 9, 8, 7] // 7 rows

function quadruped({ headColor, bodyColor, earShape, tailShape, markings, eyeY = 9 }) {
  const c = newCanvas()
  const headTop = 3
  const headCx = 16
  const bodyTop = headTop + QUAD_HEAD.length - 2
  // legs
  rect(c, 9, bodyTop + QUAD_BODY.length - 1, 3, 4, bodyColor)
  rect(c, 20, bodyTop + QUAD_BODY.length - 1, 3, 4, bodyColor)
  // body
  profileFill(c, headCx, bodyTop, QUAD_BODY, bodyColor)
  // ears (behind head, drawn first so head overlaps base)
  earShape(c, headCx, headTop)
  // head
  profileFill(c, headCx, headTop, QUAD_HEAD, headColor)
  // markings drawn on top of head+body
  if (markings) markings(c, headCx, headTop, bodyTop)
  // eyes
  px(c, headCx - 3, headTop + eyeY, INK)
  px(c, headCx + 2, headTop + eyeY, INK)
  // nose
  px(c, headCx - 1, headTop + QUAD_HEAD.length - 1, INK)
  px(c, headCx, headTop + QUAD_HEAD.length - 1, INK)
  if (tailShape) tailShape(c, headCx, bodyTop)
  return c
}

// ---------- the 9 creatures ----------

function dottapup(frame) {
  const earLift = frame === 1 ? 1 : 0
  return quadruped({
    headColor: WHITE,
    bodyColor: WHITE,
    eyeY: 8,
    earShape: (c, cx, top) => {
      // two floppy round ears either side of the head
      profileFill(c, cx - 9, top - 1 - earLift, [2, 3, 4, 4, 3], INK)
      profileFill(c, cx + 9, top - 1 - earLift, [2, 3, 4, 4, 3], INK)
      profileFill(c, cx - 9, top - earLift, [1, 2, 3, 3, 2], WHITE)
      profileFill(c, cx + 9, top - earLift, [1, 2, 3, 3, 2], WHITE)
    },
    markings: (c, cx, top, bodyTop) => {
      // irregular black spots, placed well inside the silhouette
      rect(c, cx - 6, top + 3, 3, 3, INK)
      rect(c, cx + 2, bodyTop + 1, 4, 3, INK)
      rect(c, cx - 1, bodyTop + 3, 3, 2, INK)
    },
    tailShape: (c, cx, bodyTop) => {
      // short stub tail, drawn touching the body's right edge
      rect(c, cx + 8, bodyTop + 2, 3, 3, WHITE)
    },
  })
}

function duskfang(frame) {
  const pulse = frame === 1
  const stripe = pulse ? '#7fdfff' : '#2f8fd9'
  return quadruped({
    headColor: '#0e0a17',
    bodyColor: '#0e0a17',
    eyeY: 8,
    earShape: (c, cx, top) => {
      // sharp upright ears
      profileFill(c, cx - 6, top - 4, [1, 2, 3], '#0e0a17')
      profileFill(c, cx + 6, top - 4, [1, 2, 3], '#0e0a17')
    },
    markings: (c, cx, top, bodyTop) => {
      // electric blue streak down the spine
      hrun(c, top + 1, cx - 1, cx, stripe)
      hrun(c, top + 4, cx - 1, cx, stripe)
      hrun(c, bodyTop, cx - 1, cx, stripe)
      hrun(c, bodyTop + 2, cx - 1, cx, stripe)
      hrun(c, bodyTop + 4, cx - 1, cx, stripe)
    },
    tailShape: (c, cx, bodyTop) => {
      rect(c, cx + 12, bodyTop, 2, 3, '#0e0a17')
      px(c, cx + 13, bodyTop - 1, stripe)
    },
  })
}

function emberfox(frame) {
  const sweep = frame === 1 ? 1 : -1
  return quadruped({
    headColor: '#e2472b',
    bodyColor: '#e2472b',
    eyeY: 8,
    earShape: (c, cx, top) => {
      profileFill(c, cx - 6, top - 3, [1, 2, 3], '#e2472b')
      profileFill(c, cx + 6, top - 3, [1, 2, 3], '#e2472b')
    },
    markings: (c, cx, top, bodyTop) => {
      // white chest + socked paws
      profileFill(c, cx, bodyTop + 3, [3, 3], WHITE)
      rect(c, 9, bodyTop + QUAD_BODY.length - 1, 3, 4, WHITE)
      rect(c, 20, bodyTop + QUAD_BODY.length - 1, 3, 4, WHITE)
    },
    tailShape: (c, cx, bodyTop) => {
      const ty = bodyTop + 2 + sweep
      rect(c, cx + 7, ty, 5, 3, '#e2472b')
      rect(c, cx + 10, ty, 2, 3, WHITE) // white tail tip
    },
  })
}

function snowl(frame) {
  const blink = frame === 1
  const c = newCanvas()
  const cx = 16
  const top = 4
  // wings (broad, behind body)
  profileFill(c, cx - 11, top + 6, [3, 4, 5, 4, 3], '#d8d8e6')
  profileFill(c, cx + 11, top + 6, [3, 4, 5, 4, 3], '#d8d8e6')
  // round head/body combined silhouette
  const body = [4, 7, 9, 10, 11, 11, 11, 11, 10, 9, 8, 7, 5]
  profileFill(c, cx, top, body, WHITE)
  // grey wing tips over body edges
  rect(c, cx - 13, top + 8, 3, 6, '#c9c9dd')
  rect(c, cx + 10, top + 8, 3, 6, '#c9c9dd')
  // big amber eyes
  if (blink) {
    hrun(c, top + 6, cx - 6, cx - 3, INK)
    hrun(c, top + 6, cx + 3, cx + 6, INK)
  } else {
    profileFill(c, cx - 4, top + 4, [2, 3, 3, 2], '#ffb347')
    profileFill(c, cx + 4, top + 4, [2, 3, 3, 2], '#ffb347')
    px(c, cx - 4, top + 6, INK)
    px(c, cx + 4, top + 6, INK)
  }
  // beak
  rect(c, cx - 1, top + 8, 2, 2, '#e8a23a')
  // feet
  rect(c, cx - 3, top + body.length, 2, 2, '#e8a23a')
  rect(c, cx + 2, top + body.length, 2, 2, '#e8a23a')
  return c
}

function drowsigo(frame) {
  const nod = frame === 1 ? 1 : 0
  const c = newCanvas()
  const cx = 16
  const shellTop = 8
  const shell = [6, 9, 11, 12, 12, 11, 9, 6]
  // legs
  rect(c, cx - 11, shellTop + 5, 3, 3, '#bfe6b0')
  rect(c, cx + 8, shellTop + 5, 3, 3, '#bfe6b0')
  rect(c, cx - 11, shellTop + 8, 3, 3, '#bfe6b0')
  rect(c, cx + 8, shellTop + 8, 3, 3, '#bfe6b0')
  // head, low and half-tucked, nodding
  const headTop = shellTop + 2 + nod
  profileFill(c, cx - 12, headTop, [3, 4, 4, 3], '#bfe6b0')
  // eyes always half-closed
  hrun(c, headTop + 1, cx - 14, cx - 12, INK)
  // shell
  profileFill(c, cx, shellTop, shell, '#5fae5a')
  // shell pattern lines
  hrun(c, shellTop + 3, cx - 8, cx + 7, '#4c9247')
  hrun(c, shellTop + 6, cx - 8, cx + 7, '#4c9247')
  px(c, cx, shellTop + 3, '#4c9247')
  return c
}

function shadowkick(frame) {
  const shift = frame === 1 ? 1 : -1
  const c = newCanvas()
  const cx = 16
  const headTop = 4
  const head = [3, 5, 6, 6, 5]
  profileFill(c, cx, headTop, head, '#20182b')
  // cloth band across the eyes
  hrun(c, headTop + 2, cx - 6, cx + 5, INK)
  // torso, coiled/athletic stance
  const torsoTop = headTop + head.length
  profileFill(c, cx + shift, torsoTop, [5, 6, 6, 5], '#20182b')
  // arms
  rect(c, cx - 9 + shift, torsoTop + 1, 2, 5, '#20182b')
  rect(c, cx + 7 + shift, torsoTop + 1, 2, 5, '#20182b')
  // legs, coiled stance (offset)
  rect(c, cx - 6, torsoTop + 8, 3, 6, '#20182b')
  rect(c, cx + 3, torsoTop + 8 - shift, 3, 6, '#20182b')
  return c
}

function puffmew(frame) {
  const bob = frame === 1 ? -1 : 1
  const c = newCanvas()
  const cx = 16
  const top = 6 + bob
  const body = [4, 7, 9, 10, 10, 10, 9, 7, 4]
  profileFill(c, cx, top, body, '#ff9fc4')
  // big round cheeks
  px(c, cx - 8, top + 5, '#ffc4dc')
  px(c, cx + 7, top + 5, '#ffc4dc')
  // tiny closed-eye smile
  hrun(c, top + 3, cx - 5, cx - 3, INK)
  hrun(c, top + 3, cx + 2, cx + 4, INK)
  profileFill(c, cx, top + 5, [2], INK)
  // stubby limbs
  rect(c, cx - 9, top + body.length - 2, 2, 2, '#ff9fc4')
  rect(c, cx + 7, top + body.length - 2, 2, 2, '#ff9fc4')
  return c
}

function belletia(frame) {
  const sway = frame === 1 ? 1 : 0
  const c = newCanvas()
  const cx = 16 + sway
  const headTop = 3
  profileFill(c, cx, headTop, [3, 4, 5, 5, 4], WHITE)
  // bow atop head
  rect(c, cx - 4, headTop - 2, 3, 2, '#ffb6d9')
  rect(c, cx + 1, headTop - 2, 3, 2, '#ffb6d9')
  px(c, cx - 1, headTop - 2, '#ff8ec7')
  // eyes
  px(c, cx - 2, headTop + 2, INK)
  px(c, cx + 1, headTop + 2, INK)
  // slim neck + torso
  const torsoTop = headTop + 5
  profileFill(c, cx, torsoTop, [2, 3, 4, 4, 3], WHITE)
  hrun(c, torsoTop + 1, cx - 2, cx + 1, '#ffd6ec') // pastel-pink accent sash
  // arms
  rect(c, cx - 6, torsoTop + 1, 2, 5, WHITE)
  rect(c, cx + 5, torsoTop + 1, 2, 5, WHITE)
  // legs
  rect(c, cx - 3, torsoTop + 9, 2, 6, CREAM)
  rect(c, cx + 2, torsoTop + 9, 2, 6, CREAM)
  return c
}

function ironhorn(frame) {
  const breathe = frame === 1 ? 1 : 0
  const c = newCanvas()
  const cx = 16
  const headTop = 4
  profileFill(c, cx, headTop, [4, 5, 5, 4], '#5a5f66')
  // single horn
  rect(c, cx - 1, headTop - 3, 2, 3, '#c8ccd2')
  // angular skull face plate
  hrun(c, headTop + 2, cx - 4, cx + 3, '#3c4046')
  px(c, cx - 2, headTop + 2, '#ff5555')
  px(c, cx + 1, headTop + 2, '#ff5555')
  // bulky torso, chest plates
  const torsoTop = headTop + 4
  const torso = [7, 9, 10 + breathe, 10 + breathe, 9, 8]
  profileFill(c, cx, torsoTop, torso, '#5a5f66')
  hrun(c, torsoTop + 1, cx - 6, cx + 5, '#3c4046')
  hrun(c, torsoTop + 3, cx - 6, cx + 5, '#3c4046')
  // small tail
  rect(c, cx + 9, torsoTop + torso.length - 2, 2, 2, '#5a5f66')
  // heavy legs
  rect(c, cx - 6, torsoTop + torso.length, 4, 5, '#3c4046')
  rect(c, cx + 2, torsoTop + torso.length, 4, 5, '#3c4046')
  return c
}

// ---------- render pipeline ----------

const CREATURES = {
  dottapup,
  snowl,
  duskfang,
  drowsigo,
  emberfox,
  shadowkick,
  puffmew,
  belletia,
  ironhorn,
}

function toRawBuffer(canvas) {
  const buf = Buffer.alloc(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4
      const color = canvas[y][x]
      if (color == null) {
        buf[i + 3] = 0
        continue
      }
      const hex = color.replace('#', '')
      buf[i] = parseInt(hex.slice(0, 2), 16)
      buf[i + 1] = parseInt(hex.slice(2, 4), 16)
      buf[i + 2] = parseInt(hex.slice(4, 6), 16)
      buf[i + 3] = 255
    }
  }
  return buf
}

async function renderSheet(name, drawFn) {
  const frame0 = outlineFrom(drawFn(0), null, INK)
  const frame1 = outlineFrom(drawFn(1), null, INK)

  const img0 = sharp(toRawBuffer(frame0), { raw: { width: SIZE, height: SIZE, channels: 4 } })
    .resize(SIZE * SCALE, SIZE * SCALE, { kernel: 'nearest' })
    .png()
  const img1 = sharp(toRawBuffer(frame1), { raw: { width: SIZE, height: SIZE, channels: 4 } })
    .resize(SIZE * SCALE, SIZE * SCALE, { kernel: 'nearest' })
    .png()

  const [buf0, buf1] = await Promise.all([img0.toBuffer(), img1.toBuffer()])

  await sharp({
    create: {
      width: SIZE * SCALE * 2,
      height: SIZE * SCALE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: buf0, left: 0, top: 0 },
      { input: buf1, left: SIZE * SCALE, top: 0 },
    ])
    .png()
    .toFile(`${OUT_DIR}${name}.png`)

  console.log('wrote', `${name}.png`)
}

mkdirSync(OUT_DIR, { recursive: true })
for (const [name, drawFn] of Object.entries(CREATURES)) {
  await renderSheet(name, drawFn)
}
