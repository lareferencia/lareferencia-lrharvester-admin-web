import type { ApiClient } from '../../api/client'
import type { NetworkSummary } from '../../api/types'

export async function networksForEvaluation(client: ApiClient) {
  const result: Pick<NetworkSummary, 'id' | 'acronym' | 'name'>[] = []
  let page = 0
  let pages: number
  do {
    const response = await client.networkSummaries(new URLSearchParams({ page: String(page), size: '100' }))
    for (const { id, acronym, name } of response.items) result.push({ id, acronym, name })
    pages = response.totalPages
  } while (++page < pages)
  return result
}
