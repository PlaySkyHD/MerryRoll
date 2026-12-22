import { api } from './api'

interface Deps {
  protocol: string
  /** Host rights are stored per address, so a running game must stay where it was started. */
  canContinue: boolean
  lookup: () => Promise<string | null>
  reachable: (url: string) => Promise<boolean>
}

/** The https address worth switching to, or null. Safari runs plain http pages much slower. */
export async function fasterAddress(d: Deps): Promise<string | null> {
  if (d.protocol !== 'http:' || d.canContinue) return null
  try {
    const url = await d.lookup()
    return url && (await d.reachable(url)) ? url : null
  } catch {
    return null
  }
}

/** The name may not resolve (router, no internet); only offer what this device really reaches. */
async function reachable(url: string): Promise<boolean> {
  try {
    await fetch(`${url}/health`, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(5000) })
    return true
  } catch {
    return false
  }
}

export const findFasterAddress = (canContinue: boolean) =>
  fasterAddress({ protocol: location.protocol, canContinue, lookup: async () => (await api.secureAddress()).url, reachable })
