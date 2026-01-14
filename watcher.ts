import { watch, type WatchEventType } from 'fs'
import { stat, unlink } from 'fs/promises'
import { join, basename, dirname } from 'path'
import type { Config } from './config'

const RESOURCE_FORK_PATTERN = /^\._/
const gitignoreCache = new Map<string, boolean>()
const gitRootCache = new Map<string, string | null>()

export class Watcher {
  private watchers: ReturnType<typeof watch>[] = []
  private config: Config

  constructor(config: Config) {
    this.config = config
  }

  async start() {
    if (this.config.resourceForks.enabled) {
      for (const path of this.config.resourceForks.paths) {
        await this.watchPath(path, this.handleResourceFork.bind(this))
      }
    }

    if (this.config.clutter.enabled) {
      for (const path of this.config.clutter.paths) {
        await this.watchPath(path, this.handleClutter.bind(this))
      }
    }

    this.log('Antidot watching...')
  }

  stop() {
    for (const w of this.watchers) {
      w.close()
    }
    this.watchers = []
  }

  private log(msg: string) {
    if (this.config.verbose) {
      console.log(`[${new Date().toISOString()}] ${msg}`)
    }
  }

  private isExcluded(path: string, excludeList: string[]): boolean {
    return excludeList.some((ex) => path.includes(`/${ex}/`) || path.endsWith(`/${ex}`))
  }

  private async watchPath(
    path: string,
    handler: (event: WatchEventType, filename: string | null, dir: string) => void
  ) {
    try {
      const stats = await stat(path)
      if (!stats.isDirectory()) return

      const watcher = watch(path, { recursive: true }, (event, filename) => {
        handler(event, filename, path)
      })

      this.watchers.push(watcher)
      this.log(`Watching: ${path}`)
    } catch (err) {
      console.error(`Cannot watch ${path}:`, err)
    }
  }

  private async handleResourceFork(
    _event: WatchEventType,
    filename: string | null,
    dir: string
  ) {
    if (!filename) return
    if (this.isExcluded(filename, this.config.resourceForks.exclude)) return

    const base = basename(filename)
    if (!RESOURCE_FORK_PATTERN.test(base)) return

    const fullPath = join(dir, filename)
    await this.deleteFile(fullPath, 'resource fork')
  }

  private async handleClutter(
    _event: WatchEventType,
    filename: string | null,
    dir: string
  ) {
    if (!filename) return
    if (this.isExcluded(filename, this.config.clutter.exclude)) return

    const base = basename(filename)
    const matchesPattern = this.config.clutter.patterns.some((p) => {
      if (p.endsWith('*')) {
        return base.startsWith(p.slice(0, -1))
      }
      return base === p
    })

    if (!matchesPattern) return

    const fullPath = join(dir, filename)

    if (this.config.clutter.respectGitignore) {
      const isIgnored = await this.isGitignored(fullPath)
      if (isIgnored) {
        this.log(`Skipping gitignored: ${fullPath}`)
        return
      }
    }

    await this.deleteFile(fullPath, 'clutter')
  }

  private async findGitRoot(filePath: string): Promise<string | null> {
    let dir = dirname(filePath)
    
    while (dir !== '/') {
      const cached = gitRootCache.get(dir)
      if (cached !== undefined) {
        return cached
      }

      try {
        const gitDir = join(dir, '.git')
        const stats = await stat(gitDir)
        if (stats.isDirectory()) {
          gitRootCache.set(dir, dir)
          return dir
        }
      } catch {}

      dir = dirname(dir)
    }

    gitRootCache.set(dirname(filePath), null)
    return null
  }

  private async isGitignored(fullPath: string): Promise<boolean> {
    const cached = gitignoreCache.get(fullPath)
    if (cached !== undefined) {
      return cached
    }

    const gitRoot = await this.findGitRoot(fullPath)
    if (!gitRoot) {
      gitignoreCache.set(fullPath, false)
      return false
    }

    try {
      const relativePath = fullPath.slice(gitRoot.length + 1)
      const proc = Bun.spawn(['git', 'check-ignore', '-q', relativePath], {
        cwd: gitRoot,
        stdout: 'ignore',
        stderr: 'ignore',
      })
      const code = await proc.exited
      const isIgnored = code === 0
      gitignoreCache.set(fullPath, isIgnored)
      return isIgnored
    } catch {
      gitignoreCache.set(fullPath, false)
      return false
    }
  }

  private async deleteFile(path: string, type: string) {
    try {
      await stat(path)

      if (this.config.dryRun) {
        console.log(`[DRY RUN] Would delete ${type}: ${path}`)
        return
      }

      await unlink(path)
      console.log(`Deleted ${type}: ${path}`)
    } catch {
      // File already gone or inaccessible
    }
  }
}
