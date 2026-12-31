import sharp from 'sharp'
const [out, h, ...f] = process.argv.slice(2); let x = 0; const t = []
for (const p of f) { const b = await sharp(p).resize({ height: +h }).toBuffer({ resolveWithObject: true }); t.push({ input: b.data, left: x, top: 0 }); x += b.info.width + 8 }
await sharp({ create: { width: x, height: +h, channels: 3, background: '#888' } }).composite(t).png().toFile(out)
