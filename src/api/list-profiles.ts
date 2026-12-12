import type { ApiClient } from './client'
import type { NamedConfiguration } from './types'

/** Fetch all profile options while retaining only the fields displayed by selectors. */
export async function listProfiles(client: ApiClient, kind: 'validator' | 'transformer') {
  const profiles: NamedConfiguration[] = []
  let page = 0
  let totalPages: number
  do {
    const result = kind === 'validator' ? await client.validators(page) : await client.transformers(page)
    profiles.push(...result.items.map(({ id, name, description }) => ({ id, name, description })))
    totalPages = result.totalPages
    page++
  } while (page < totalPages)
  return profiles
}
