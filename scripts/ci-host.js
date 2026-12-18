// Run from a clean checkout. npm install replaces node_modules, never the manifests.
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const { devDependencies } = read('package.json')
const { dsh, cordis, cordis_plugin_loader: loader, schemastery } = read(process.argv[2])
const expected = {
  '@deepseek-ai/cordis': cordis,
  '@deepseek-ai/cordis-plugin-loader': loader,
  '@deepseek-ai/schemastery': schemastery
}
for (const name of Object.keys(devDependencies)) {
  if (name.startsWith('@deepseek-ai/dsh-')) expected[name] = dsh
}
const specs = Object.entries(expected).map(([name, version]) => {
  if (!version) throw Error('Missing version for ' + name)
  return name + '@' + version
})
const locked = dsh === devDependencies['@deepseek-ai/dsh-skill']
const args = locked ? ['ci'] : ['install', '--no-save', '--package-lock=false', ...specs]
execFileSync('npm', [...args, '--prefer-offline', '--no-audit', '--no-fund'], { stdio: 'inherit' })

for (const [name, version] of Object.entries(expected)) {
  const installed = read('node_modules/' + name + '/package.json').version
  if (installed !== version) throw Error(name + ': expected ' + version + ', got ' + installed)
}
console.log('Verified DSH ' + dsh + (locked ? ' (lockfile)' : ' (compatibility)'))

// Static checks need only the locked toolchain. Compile and test every host.
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `check=${locked ? 'check' : 'check:compat'}\n`)
}
