#!/usr/bin/env bun
import { loadConfig } from './config'
import { Watcher } from './watcher'
import { parseArgs } from 'util'
import { unlink } from 'fs/promises'

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    'verbose': { type: 'boolean', short: 'v', default: false },
    'dry-run': { type: 'boolean', short: 'n', default: false },
    'config': { type: 'string', short: 'c' },
    'install': { type: 'boolean', default: false },
    'uninstall': { type: 'boolean', default: false },
    'help': { type: 'boolean', short: 'h', default: false },
  },
})

if (values.help) {
  console.log(`
antidot - macOS file clutter cleaner

Usage: antidot [options]

Options:
  -v, --verbose    Show detailed logs
  -n, --dry-run    Show what would be deleted without deleting
  -c, --config     Path to config file
  --install        Install as launchd service (runs on login)
  --uninstall      Remove launchd service
  -h, --help       Show this help

Config file location: ~/.config/antidot/config.json
`)
  process.exit(0)
}

if (values.install) {
  await installService()
  process.exit(0)
}

if (values.uninstall) {
  await uninstallService()
  process.exit(0)
}

const config = loadConfig()
config.verbose = values.verbose || config.verbose
config.dryRun = values['dry-run'] || config.dryRun

const watcher = new Watcher(config)

process.on('SIGINT', () => {
  console.log('\nStopping antidot...')
  watcher.stop()
  process.exit(0)
})

process.on('SIGTERM', () => {
  watcher.stop()
  process.exit(0)
})

await watcher.start()

async function installService() {
  const plistPath = `${process.env.HOME}/Library/LaunchAgents/com.antidot.plist`
  const binPath = process.argv[1]
  const bunPath = Bun.which('bun') || '/opt/homebrew/bin/bun'

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.antidot</string>
    <key>ProgramArguments</key>
    <array>
        <string>${bunPath}</string>
        <string>${binPath}</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>${process.env.HOME}/Library/Logs/antidot.log</string>
    <key>StandardErrorPath</key>
    <string>${process.env.HOME}/Library/Logs/antidot.error.log</string>
</dict>
</plist>`

  await Bun.write(plistPath, plist)

  const proc = Bun.spawn(['launchctl', 'load', plistPath])
  await proc.exited

  console.log('Installed and started antidot service')
  console.log(`Logs: ~/Library/Logs/antidot.log`)
}

async function uninstallService() {
  const plistPath = `${process.env.HOME}/Library/LaunchAgents/com.antidot.plist`

  const unload = Bun.spawn(['launchctl', 'unload', plistPath])
  await unload.exited

  try {
    await unlink(plistPath)
  } catch {}

  console.log('Uninstalled antidot service')
}
