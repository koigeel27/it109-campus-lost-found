// Installs a local pre-push hook that refuses any push to `main` (instructor rule).
// Usage: npm run hooks:install   (run once in every teammate's clone)
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

let gitDir
try {
  gitDir = execFileSync('git', ['rev-parse', '--git-dir'], { encoding: 'utf8' }).trim()
} catch {
  console.error('Not a Git repository. Run this inside your clone.')
  process.exit(2)
}
const hooks = join(gitDir, 'hooks')
if (!existsSync(hooks)) mkdirSync(hooks, { recursive: true })

const script = `#!/bin/sh
# Installed by npm run hooks:install. Instructor rule: never push to main.
while read local_ref local_sha remote_ref remote_sha; do
  if [ "$remote_ref" = "refs/heads/main" ]; then
    echo "BLOCKED: pushing to main is not allowed. Push a feature branch and open a PR into emfv1-pmssystems." >&2
    exit 1
  fi
done
exit 0
`
const file = join(hooks, 'pre-push')
writeFileSync(file, script, { mode: 0o755 })
try { chmodSync(file, 0o755) } catch { /* Windows */ }
console.log(`Installed ${file}. Pushes to main are now blocked on this machine.`)
console.log('Also ask the repo owner to enable GitHub branch protection for main.')
