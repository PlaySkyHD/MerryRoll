import { describe, expect, it, vi } from 'vitest'
import { fasterAddress } from './secureAddress'

const URL = 'https://board.test:8443'
const deps = (over: Partial<Parameters<typeof fasterAddress>[0]> = {}) => ({
  protocol: 'http:',
  canContinue: false,
  lookup: async () => URL as string | null,
  reachable: async () => true,
  ...over,
})

describe('fasterAddress (TU-31)', () => {
  it('offers the https address on a plain http page', async () => {
    expect(await fasterAddress(deps())).toBe(URL)
  })
  it('stays silent on https and never asks the server', async () => {
    const lookup = vi.fn(async () => URL)
    expect(await fasterAddress(deps({ protocol: 'https:', lookup }))).toBeNull()
    expect(lookup).not.toHaveBeenCalled()
  })
  it('stays silent while a game can be continued here', async () => {
    expect(await fasterAddress(deps({ canContinue: true }))).toBeNull()
  })
  it('stays silent without a configured or reachable address', async () => {
    expect(await fasterAddress(deps({ lookup: async () => null }))).toBeNull()
    expect(await fasterAddress(deps({ reachable: async () => false }))).toBeNull()
  })
  it('stays silent when the lookup fails', async () => {
    expect(await fasterAddress(deps({ lookup: () => Promise.reject(new Error('offline')) }))).toBeNull()
  })
})
