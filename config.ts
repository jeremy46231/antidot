export interface Config {
  resourceForks: {
    enabled: boolean
    paths: string[]
    exclude: string[]
  }
  clutter: {
    enabled: boolean
    patterns: string[]
    paths: string[]
    exclude: string[]
    respectGitignore: boolean
  }
  dryRun: boolean
  verbose: boolean
}

export const defaultConfig: Config = {
  resourceForks: {
    enabled: true,
    paths: ['/Volumes'],
    exclude: [],
  },
  clutter: {
    enabled: true,
    patterns: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*'],
    paths: [`${process.env.HOME}/Code`],
    exclude: ['node_modules', '.git'],
    respectGitignore: true,
  },
  dryRun: false,
  verbose: false,
}

export function loadConfig(): Config {
  const configPath = `${process.env.HOME}/.config/antidot/config.json`
  try {
    const file = Bun.file(configPath)
    if (file.size > 0) {
      const userConfig = JSON.parse(require('fs').readFileSync(configPath, 'utf-8'))
      return { ...defaultConfig, ...userConfig }
    }
  } catch {
    // Use defaults
  }
  return defaultConfig
}
