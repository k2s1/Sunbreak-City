import * as esbuild from 'esbuild'
import { cp, readFile, rm, writeFile } from 'node:fs/promises'

const [bundle, template, css, ...licenses] = await Promise.all([
  esbuild.build({
    entryPoints: ['src/main.js'],
    write: false, bundle: true, format: 'iife', minify: true, target: 'es2022',
    loader: { '.woff2': 'dataurl', '.bin': 'binary' }
  }),
  readFile('src/index.html', 'utf8'),
  readFile('src/ui.css', 'utf8'),
  ...['three', '@fontsource/barlow', '@fontsource/barlow-condensed'].map(pkg =>
    readFile(`node_modules/${pkg}/LICENSE`, 'utf8'))
])
const page = template.replace('/* STYLE */', () => css)
  .replace('/* GAME */', () => bundle.outputFiles[0].text.replaceAll('</script', '<\\/script'))
await writeFile('Sunbreak City.html', `${page}\n<!--\n${licenses.join('\n')}\n-->\n`)
await rm('dist', { recursive: true, force: true })
await cp('public', 'dist', { recursive: true })
await cp('Sunbreak City.html', 'dist/index.html')
console.log(`Sunbreak City.html (${(Buffer.byteLength(page) / 1048576).toFixed(2)} MiB, standalone), website in dist/`)
