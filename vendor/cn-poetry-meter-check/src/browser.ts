/**
 * Zhuoju browser entry: expose only deterministic base meter checks and rhyme tables.
 * This avoids pulling the optional AI, filesystem, and jieba modules into the PWA.
 */
import { analyze } from './modules/base/analyze'
import type { CheckOptions, CheckResult } from './core/types'

export function checkMeter(text: string, options?: CheckOptions): CheckResult {
  return analyze(text, options)
}

export { getRhymeTable, registerRhymeTable } from './rhyme/registry'
export { createTongyunRhymeTable } from './rhyme/tongyun'
export type * from './core/types'
