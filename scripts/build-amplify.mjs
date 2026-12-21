import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'

const outputs = JSON.parse(await readFile(new URL('../amplify_outputs.json', import.meta.url), 'utf8'))
const endpoint = outputs.custom?.API?.endpoint?.replace(/\/$/, '')

if (!endpoint) throw new Error('Amplify API endpoint was not found in amplify_outputs.json')

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const result = spawnSync(npm, ['run', 'build'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_NOTIFY_ENDPOINT: `${endpoint}/api/telegram/notify`,
  },
})

if (result.error) throw result.error
process.exitCode = result.status ?? 1
