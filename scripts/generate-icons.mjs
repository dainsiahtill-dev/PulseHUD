import fs from 'node:fs/promises'
import path from 'node:path'

const ROOT = process.cwd()
const BUILD_DIR = path.join(ROOT, 'build')

const SVG_PATH = path.join(BUILD_DIR, 'icon.svg')
const OUT_PNG_512 = path.join(BUILD_DIR, 'icon.png')
const OUT_ICO = path.join(BUILD_DIR, 'icon.ico')

const PNG_SIZES = [16, 24, 32, 48, 64, 128, 256, 512]
const ICO_SIZES = [16, 32, 48, 64, 128, 256]

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true })
}

async function main() {
  await ensureDir(BUILD_DIR)

  const svg = await fs.readFile(SVG_PATH, 'utf8')

  const { Resvg } = await import('@resvg/resvg-js')
  const pngToIcoModule = await import('png-to-ico')
  const pngToIco = pngToIcoModule.default ?? pngToIcoModule

  const pngBuffers = new Map()

  for (const size of PNG_SIZES) {
    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: size },
    })
    const pngData = resvg.render().asPng()
    const filePath = path.join(BUILD_DIR, `icon-${size}.png`)
    await fs.writeFile(filePath, pngData)
    pngBuffers.set(size, Buffer.from(pngData))
  }

  const png512 = pngBuffers.get(512)
  if (!png512) throw new Error('Missing 512px PNG output')
  await fs.writeFile(OUT_PNG_512, png512)

  const icoInputs = ICO_SIZES.map((s) => {
    const buf = pngBuffers.get(s)
    if (!buf) throw new Error(`Missing ${s}px PNG output for ICO`)
    return buf
  })
  const ico = await pngToIco(icoInputs)
  await fs.writeFile(OUT_ICO, ico)

  console.log(`Generated: ${path.relative(ROOT, OUT_ICO)}`)
  console.log(`Generated: ${path.relative(ROOT, OUT_PNG_512)}`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
