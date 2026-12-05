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
  assetNames: '[name].[hash]',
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
  const jsFile = path.basename(outputs.find((file) => file.endsWith('.js')))
  const cssFile = path.basename(outputs.find((file) => file.endsWith('.css')))
  const template = await readFile(path.join(here, 'index.html'), 'utf8')
  const html = stamp(template, cssFile, jsFile)
  await writeFile(path.join(dist, 'index.html'), html)

  const bytes = await Promise.all(
    [jsFile, cssFile].map(async (file) => {
      const body = await readFile(path.join(dist, 'assets', file))
      return { file, bytes: body.length, sha256: createHash('sha256').update(body).digest('hex').slice(0, 12) }
    }),
  )
  for (const item of bytes) {
    console.log(`  ${item.file}  ${(item.bytes / 1024).toFixed(1)} KiB  sha256:${item.sha256}`)
  }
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
