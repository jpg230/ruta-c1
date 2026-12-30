import sharp from 'sharp'
const [out,w,h,...f]=process.argv.slice(2); const W=+w,H=+h,n=Math.min(f.length,W>600?2:5)
const c=await Promise.all(f.map(async(x,i)=>({input:await sharp(x).resize(W,H,{fit:'contain',position:'top',background:'#c33'}).png().toBuffer(),left:(i%n)*(W+8),top:Math.floor(i/n)*(H+8)})))
await sharp({create:{width:n*(W+8),height:Math.ceil(f.length/n)*(H+8),channels:3,background:'#c33'}}).composite(c).jpeg({quality:85}).toFile(out)
