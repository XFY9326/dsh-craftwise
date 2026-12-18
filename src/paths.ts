/**
 * Pure local-directory checks shared with the browser settings page.
 * The Host remains authoritative: its schema resolves and validates the
 * stored key with the platform path implementation.
 */

const windowsDrive = /^[A-Za-z]:[\\/]/
const windowsUnc = /^\\\\/

export function isAbsoluteDirectory(path: string): boolean {
  return path.startsWith('/') || windowsDrive.test(path) || windowsUnc.test(path)
}

// Whitespace can be part of the final component of a local directory.
export function parseProjectDirectory(input: string): string | undefined {
  return isAbsoluteDirectory(input) ? normalizeDirectory(input) : undefined
}

/** Lexically normalize an absolute path so obvious duplicates compare equal. */
export function normalizeDirectory(path: string): string {
  if (windowsDrive.test(path)) return normalizeDrive(path)
  if (windowsUnc.test(path)) return normalizeUnc(path)
  if (path.startsWith('/')) return normalizePosix(path)
  return path
}

function segments(parts: string[], floor = 0): string[] {
  const result: string[] = []
  for (const part of parts) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (result.length > floor) result.pop()
      continue
    }
    result.push(part)
  }
  return result
}

function normalizePosix(path: string): string {
  return `/${segments(path.split('/')).join('/')}`
}

function normalizeDrive(path: string): string {
  const rest = segments(path.slice(2).split(/[\\/]+/))
  return `${path[0]}:\\${rest.join('\\')}`
}

function normalizeUnc(path: string): string {
  const rest = path.slice(2).split(/[\\/]+/)
  const root = rest.slice(0, 2)
  const tail = segments(rest.slice(2), 0)
  return `\\\\${[...root, ...tail].join('\\')}`
}
