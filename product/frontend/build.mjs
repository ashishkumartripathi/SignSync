/**
 * Production build: bundle, minify, content-hash, and rewrite index.html to
 * point at the emitted files.
 *
 * esbuild is the only build dependency. There is no framework and no runtime
 * package — the browser loads two hashed files.
 *
 *   node build.mjs          production
 *   node build.mjs --dev    unminified, stable names, rebuilds on change
 */

import { build, context } from 'esbuild'
import { readFile, writeFile, readdir, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const dev = process.argv.includes('--dev')
const dist = path.join(here, 'dist')

const options = {
  entryPoints: [path.join(here, 'src', 'main.js')],
  bundle: true,
  format: 'esm',
  target: ['es2022'],
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  outdir: path.join(dist, 'assets'),
  entryNames: dev ? '[name]' : '[name].[hash]',
  chunkNames: dev ? '[name]' : '[name].[hash]',
  assetNames: '[name].[hash]',
  // The 3D viewer is a dynamic import, so splitting keeps three.js out of the
  // first download and fetches it only when the Gestures page is opened.
  splitting: true,
  // .woff2 is emitted as a hashed asset and referenced from the bundled CSS, so
  // the fonts are cache-busted with the stylesheet that uses them.
  loader: { '.css': 'css', '.woff2': 'file' },
  legalComments: 'none',
  logLevel: 'info',
  metafile: true,
}

function stamp(html, cssFile, jsFile) {
  return html
    .replace('<!--LIKE-->', `<link rel="stylesheet" href="/assets/${cssFile}" />`)
    .replace('<!--SCRIPT-->', `<script type="module" src="/assets/${jsFile}"></script>`)
}

async function writeIndex(metafile) {
  const outputs = Object.keys(metafile.outputs)
  // With code splitting there are several JS outputs. The entry is the one that
  // has an entryPoint; the rest are chunks the browser fetches on demand.
  const scripts = outputs.filter((file) => file.endsWith('.js'))
  const entry = scripts.find((file) => metafile.outputs[file].entryPoint) || scripts[0]
  const cssFile = outputs.find((file) => file.endsWith('.css'))
  const template = await readFile(path.join(here, 'index.html'), 'utf8')
  const html = stamp(template, path.basename(cssFile), path.basename(entry))
  await writeFile(path.join(dist, 'index.html'), html)

  const bytes = await Promise.all(
    [...scripts, cssFile].map(async (file) => {
      const body = await readFile(path.join(dist, 'assets', path.basename(file)))
      return { file, bytes: body.length, sha256: createHash('sha256').update(body).digest('hex').slice(0, 12) }
    }),
  )
  let initial = 0
  let deferred = 0
  for (const item of bytes.sort((a, b) => b.bytes - a.bytes)) {
    const kind = item.file === entry ? 'entry' : item.file === cssFile ? 'css  ' : 'chunk'
    if (kind === 'entry') initial += item.bytes
    if (kind === 'chunk') deferred += item.bytes
    console.log(`  ${kind}  ${path.basename(item.file)}  ${(item.bytes / 1024).toFixed(1)} KiB  sha256:${item.sha256}`)
  }
  console.log(`  initial JS ${(initial / 1024).toFixed(1)} KiB · deferred JS ${(deferred / 1024).toFixed(1)} KiB`)
}

if (dev) {
  const ctx = await context({
    ...options,
    plugins: [
      {
        name: 'index',
        setup(builder) {
          builder.onEnd(async (result) => {
            if (result.metafile && !result.errors.length) await writeIndex(result.metafile)
          })
        },
      },
    ],
  })
  await ctx.watch()
  console.log('watching src/ … ctrl-c to stop')
} else {
  await rm(dist, { recursive: true, force: true })
  const result = await build(options)
  await writeIndex(result.metafile)
  const files = await readdir(dist, { recursive: true })
  console.log(`built ${files.length} files into dist/`)
}
