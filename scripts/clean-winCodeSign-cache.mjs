import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

async function pathExists(filePath) {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

async function main() {
  const cacheRoot =
    process.env.ELECTRON_BUILDER_CACHE && process.env.ELECTRON_BUILDER_CACHE.trim()
      ? path.resolve(process.env.ELECTRON_BUILDER_CACHE.trim())
      : process.env.LOCALAPPDATA && process.env.LOCALAPPDATA.trim()
        ? path.join(process.env.LOCALAPPDATA.trim(), 'electron-builder', 'Cache')
        : path.join(os.homedir(), 'AppData', 'Local', 'electron-builder', 'Cache')

  const winCodeSignDir = path.join(cacheRoot, 'winCodeSign')
  if (!(await pathExists(winCodeSignDir))) {
    console.log(`No winCodeSign cache found at: ${winCodeSignDir}`)
    return
  }

  await fs.rm(winCodeSignDir, { recursive: true, force: true })
  console.log(`Removed: ${winCodeSignDir}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
