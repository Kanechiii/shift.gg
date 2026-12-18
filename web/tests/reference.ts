import { isAbsolute } from 'node:path'

// The verifier opts in only for the two private checks after local preflight.
export function referenceEnabled(env: NodeJS.ProcessEnv) {
  return (
    env.ROUNDNOTE_REFERENCE === '1' &&
    env.CI === undefined &&
    env.GITHUB_ACTIONS === undefined &&
    isAbsolute(env.STL_DATA_DIR ?? '') &&
    isAbsolute(env.SCOUT_PYTHON ?? '')
  )
}
