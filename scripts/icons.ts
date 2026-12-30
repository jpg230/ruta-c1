// Genera los iconos PNG a partir de public/icons/icon.svg:  node scripts/icons.ts
import sharp from 'sharp'
import { readFileSync } from 'node:fs'
const svg = readFileSync('public/icons/icon.svg', 'utf8')
const square = svg.replace(' rx="112"', '')
const maskable = square.replace('rotate(-6 256 256)', 'translate(38.4 38.4) scale(.85) rotate(-6 256 256)')
const png = (s: string, size: number, name: string) => sharp(Buffer.from(s), { density: 300 }).resize(size).png({ compressionLevel: 9 }).toFile(`public/icons/${name}.png`)
await Promise.all([png(svg, 192, 'icon-192'), png(svg, 512, 'icon-512'), png(maskable, 512, 'maskable-512'), png(square, 180, 'apple-touch-icon')])
