import { asApiError } from './problem-detail'
import type { IndexingProfileDraft, ApiToken, ApplicationAction, ApplicationActionRefresh, ApplicationActionUsage, AttributeProfile, BatchCommandReceipt, Capabilities, CommandReceipt, CommandRequest, CommandType, ConditionPreviewRequest, ConfigurationExport, CurrentUser, DiagnosticQuery, DiagnosticRecord, DiagnosticSummary, DarkAuthentication, DarkEvaluation, DarkEvaluationSource, DarkRecord, DarkSummary, DarkConfiguration, DarkManualCommand, DarkPreviewResponse, IssuedApiToken, ManagedUser, MetadataCleanupPreview, NamedConfiguration, Network, NetworkActionConfiguration, NetworkImportMode, NetworkImportResult, NetworkImportValidation, NetworkRequest, NetworkSummary, PageResponse, Rule, RulePreviewRequest, RulePreviewResult, SampleVersion, RuleOccurrences, RuleType, RuntimeSummary, TaskExecution, TaskManagerConfiguration, TaskManagerSettings, ServiceAccount, Snapshot, SnapshotLogEntry, TransformerConfiguration, Usage, ValidatorConfiguration, WorkerConfiguration } from './types'

export class SecureCookieHttpError extends Error {}

export class ApiClient {
  private csrfToken: string | null = null
  private bearerToken: string | null = null
  private unauthorizedHandler: (() => void) | null = null

  constructor(private readonly baseUrl: string) {}

  setBearerToken(token: string | null) { this.bearerToken = token }
  setUnauthorizedHandler(handler: (() => void) | null) { this.unauthorizedHandler = handler }

  private async apiError(response: Response) {
    if (response.status === 401) {
      this.csrfToken = null
      this.bearerToken = null
      this.unauthorizedHandler?.()
    }
    return asApiError(response)
  }

  private async csrf(): Promise<string> {
    if (this.csrfToken) return this.csrfToken
    const response = await fetch(`${this.baseUrl}/auth/csrf`, { credentials: 'include', cache: 'no-store' })
    if (!response.ok) throw await this.apiError(response)
    const result = await response.json() as { token: string }
    this.csrfToken = result.token
    return this.csrfToken
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers)
    headers.set('Accept', 'application/json')
    const bearer = this.bearerToken
    if (bearer) headers.set('Authorization', `Bearer ${bearer}`)
    const method = (init.method || 'GET').toUpperCase()
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const token = await this.csrf()
      if (!headers.has('X-XSRF-TOKEN')) headers.set('X-XSRF-TOKEN', token)
    }
    const response = await fetch(`${this.baseUrl}${path}`, { ...init, headers, credentials: 'include' })
    if (!response.ok) throw await this.apiError(response)
    return response.status === 204 ? undefined as T : response.json() as Promise<T>
  }

  private async requestText(path: string): Promise<string> {
    const headers = new Headers({ Accept: 'application/xml' })
    if (this.bearerToken) headers.set('Authorization', `Bearer ${this.bearerToken}`)
    else headers.set('X-XSRF-TOKEN', await this.csrf())
    const response = await fetch(`${this.baseUrl}${path}`, { headers, credentials: 'include' })
    if (!response.ok) throw await this.apiError(response)
    return response.text()
  }

  private async requestBlob(path: string): Promise<Blob> {
    const headers = new Headers()
    if (this.bearerToken) headers.set('Authorization', `Bearer ${this.bearerToken}`)
    else headers.set('X-XSRF-TOKEN', await this.csrf())
    const response = await fetch(`${this.baseUrl}${path}`, { headers, credentials: 'include' })
    if (!response.ok) throw await this.apiError(response)
    return response.blob()
  }

  me() { return this.request<CurrentUser>('/me') }
  async login(username: string, password: string) {
    this.bearerToken = null
    this.csrfToken = null
    const csrf = await this.csrf()
    if (this.isSameOriginHttp() && !this.hasCsrfCookie(csrf)) throw new SecureCookieHttpError()
    return this.request<CurrentUser>('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf }, body: JSON.stringify({ username, password }) })
  }
  private isSameOriginHttp() {
    return typeof window !== 'undefined' && window.location.protocol === 'http:'
      && new URL(this.baseUrl, window.location.href).origin === window.location.origin
  }
  private hasCsrfCookie(token: string) {
    return document.cookie.split(';').some(value => {
      const separator = value.indexOf('=')
      return separator >= 0 && value.slice(0, separator).trim() === 'XSRF-TOKEN'
        && decodeURIComponent(value.slice(separator + 1)) === token
    })
  }
  async logout() {
    try { await this.request<void>('/auth/logout', { method: 'POST' }) }
    finally { this.csrfToken = null }
  }
  users() { return this.request<ManagedUser[]>('/users') }
  createUser(request: { username: string; password: string; role: 'ADMIN' | 'READER' | 'DASHBOARD'; networkIds: number[] }) { return this.request<ManagedUser>('/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  updateUser(username: string, request: { role?: 'ADMIN' | 'READER' | 'DASHBOARD'; enabled?: boolean; password?: string; networkIds?: number[] }) { return this.request<ManagedUser>(`/users/${encodeURIComponent(username)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  deleteUser(username: string) { return this.request<void>(`/users/${encodeURIComponent(username)}`, { method: 'DELETE' }) }
  serviceAccounts() { return this.request<ServiceAccount[]>('/service-accounts') }
  createServiceAccount(name: string, networkIds: number[]) { return this.request<ServiceAccount>('/service-accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, networkIds }) }) }
  updateServiceAccount(id: number, request: { enabled?: boolean; networkIds?: number[] }) { return this.request<ServiceAccount>(`/service-accounts/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  deleteServiceAccount(id: number) { return this.request<void>(`/service-accounts/${id}`, { method: 'DELETE' }) }
  tokens(id: number) { return this.request<ApiToken[]>(`/service-accounts/${id}/tokens`) }
  issueToken(id: number, expiresAt: string) { return this.request<IssuedApiToken>(`/service-accounts/${id}/tokens`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresAt }) }) }
  revokeToken(id: number, tokenId: number) { return this.request<void>(`/service-accounts/${id}/tokens/${tokenId}`, { method: 'DELETE' }) }
  networkIndexers() { return this.request<string[]>(`/network-indexers`) }
  networkSummaries(params: URLSearchParams) { return this.request<PageResponse<NetworkSummary>>(`/network-summaries?${params}`) }
  networkTags() { return this.request<string[]>('/network-tags') }
  network(id: number) { return this.request<Network>(`/networks/${id}`) }
  createNetwork(request: NetworkRequest) { return this.request<Network>('/networks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  exportNetworksXlsx() { return this.requestBlob('/network-transfers/export.xlsx') }
  validateNetworkImport(file: File, mode: NetworkImportMode) {
    const body = new FormData(); body.append('file', file)
    return this.request<NetworkImportValidation>(`/network-transfers/import/validate?mode=${mode}`, { method: 'POST', body })
  }
  importNetworksXlsx(file: File, mode: NetworkImportMode) {
    const body = new FormData(); body.append('file', file)
    return this.request<NetworkImportResult>(`/network-transfers/import?mode=${mode}`, { method: 'POST', body })
  }
  networkSnapshots(id: number, page = 0) { return this.request<PageResponse<Snapshot>>(`/networks/${id}/snapshots?page=${page}&size=100`) }
  latestValidSnapshot(networkId: number) { return this.request<Snapshot>(`/networks/${networkId}/snapshots/latest?status=valid`) }
  snapshot(id: number) { return this.request<Snapshot>(`/snapshots/${id}`) }
  updateNetwork(id: number, request: NetworkRequest) {
    return this.request<Network>(`/networks/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) })
  }
  validators(page = 0) { return this.request<PageResponse<NamedConfiguration>>(`/validators?page=${page}&size=200`) }
  transformers(page = 0) { return this.request<PageResponse<NamedConfiguration>>(`/transformers?page=${page}&size=200`) }
  validator(id: number) { return this.request<ValidatorConfiguration>(`/validators/${id}`) }
  transformer(id: number) { return this.request<TransformerConfiguration>(`/transformers/${id}`) }
  exportValidator(id: number) { return this.request<ConfigurationExport>(`/validators/${id}/export`) }
  exportTransformer(id: number) { return this.request<ConfigurationExport>(`/transformers/${id}/export`) }
  importValidator(value: ConfigurationExport) { return this.request<ValidatorConfiguration>('/validators/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }) }
  importTransformer(value: ConfigurationExport) { return this.request<TransformerConfiguration>('/transformers/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }) }
  enrichmentReferences() {
    return this.request<{ id: number; acronym: string; files: string[] }[]>('/enrichment-references')
  }
  enrichmentProperties(network: number, filename: string) {
    return this.request<{ producer: string; target: string; property: string; example: string }[]>(
      `/enrichment-references/${network}/properties?${new URLSearchParams({ filename })}`)
  }
  resourceLinkDefaults() {
    return this.request<{ format: string; xpath: string; origin: 'installation' | 'platform' }[]>('/resource-link-settings')
  }
  previewResourceLinks(draft: { networkId: number; snapshotId: number; identifier: string; format: string; xpath: string }) {
    return this.request<string[]>('/resource-link-settings/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
    })
  }
  sampleNetworks() { return this.request<Pick<NetworkSummary, 'id' | 'name' | 'acronym'>[]>('/rule-samples/networks') }
  sampleHarvests(networkId: number) { return this.request<{ id: number; date: string | null }[]>(`/rule-samples/networks/${networkId}/snapshots`) }
  sampleRecord(snapshotId: number, identifier: string, version?: SampleVersion) {
    const params = new URLSearchParams()
    if (identifier) params.set('identifier', identifier)
    if (version) params.set('version', version)
    return this.request<{ identifier: string; publishedAvailable: boolean; identical: boolean; hash: string | null; xml?: string | null }>(
      `/rule-samples/snapshots/${snapshotId}/record?${params}`)
  }
  previewRule(snapshotId: number, draft: RulePreviewRequest) {
    return this.request<RulePreviewResult>(`/rule-samples/snapshots/${snapshotId}/preview`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
    })
  }
  previewSelection(snapshotId: number, draft: Pick<RulePreviewRequest, 'identifier' | 'version' | 'hash'> & { expression: string; namespaces?: unknown; elementSelector?: boolean }) {
    return this.request<{ count: number; sample: string[] }>(`/rule-samples/snapshots/${snapshotId}/preview-selection`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
    })
  }
  previewCondition(snapshotId: number, draft: ConditionPreviewRequest) {
    return this.request<{ applies: boolean }>(`/rule-samples/snapshots/${snapshotId}/preview-condition`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
    })
  }
  ruleTypes(kind: 'validator' | 'transformer', locale = 'es') { return this.request<RuleType[]>(`/rule-types?kind=${kind}&locale=${encodeURIComponent(locale)}`) }
  validatorUsage(id: number) { return this.request<Usage>(`/validators/${id}/usage`) }
  transformerUsage(id: number) { return this.request<Usage>(`/transformers/${id}/usage`) }
  createValidator(request: Omit<ValidatorConfiguration, 'id'>) { return this.request<ValidatorConfiguration>('/validators', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  updateValidator(id: number, request: Omit<ValidatorConfiguration, 'id'>) { return this.request<ValidatorConfiguration>(`/validators/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  updateValidatorMetadata(id: number, request: Pick<ValidatorConfiguration, 'name' | 'description'>) { return this.request<ValidatorConfiguration>(`/validators/${id}/metadata`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  createTransformer(request: Omit<TransformerConfiguration, 'id'>) { return this.request<TransformerConfiguration>('/transformers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  updateTransformer(id: number, request: Omit<TransformerConfiguration, 'id'>) { return this.request<TransformerConfiguration>(`/transformers/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  updateTransformerMetadata(id: number, request: Pick<TransformerConfiguration, 'name' | 'description'>) { return this.request<TransformerConfiguration>(`/transformers/${id}/metadata`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) }) }
  saveConfigurationRule(kind: 'validator' | 'transformer', configurationId: number, rule: Rule) {
    const payload = { ...rule, className: undefined }
    const base = `/${kind}s/${configurationId}/rules`
    return rule.id
      ? this.request<Rule>(`${base}/${rule.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      : this.request<Rule>(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  }
  copyConfigurationRules(kind: 'validator' | 'transformer', destinationId: number, drafts: Rule[]) {
    // Whitelist editable fields. Identity and execution order belong to the destination.
    const rules = drafts.map(({ typeId, name, description, configuration, mandatory, quantifier }) => ({
      typeId, name, description, configuration, ...(kind === 'validator' && { mandatory, quantifier }),
    }))
    return this.request<Rule[]>(`/${kind}s/${destinationId}/rules/copies`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rules }),
    })
  }
  deleteConfigurationRules(kind: 'validator' | 'transformer', profileId: number, ruleIds: number[]) {
    return this.request<void>(`/${kind}s/${profileId}/rules/delete`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ruleIds }),
    })
  }
  deleteConfigurationRule(kind: 'validator' | 'transformer', configurationId: number, ruleId: number) { return this.request<void>(`/${kind}s/${configurationId}/rules/${ruleId}`, { method: 'DELETE' }) }
  reorderConfigurationRules(kind: 'validator' | 'transformer', configurationId: number, ruleIds: number[]) { return this.request<Rule[]>(`/${kind}s/${configurationId}/rules/order`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ruleIds }) }) }
  cloneValidator(id: number) { return this.request<ValidatorConfiguration>(`/validators/${id}/clone`, { method: 'POST' }) }
  cloneTransformer(id: number) { return this.request<TransformerConfiguration>(`/transformers/${id}/clone`, { method: 'POST' }) }
  deleteValidator(id: number) { return this.request<void>(`/validators/${id}`, { method: 'DELETE' }) }
  deleteTransformer(id: number) { return this.request<void>(`/transformers/${id}`, { method: 'DELETE' }) }
  attributeProfiles() { return this.request<AttributeProfile[]>('/attribute-profiles') }
  capabilities() { return this.request<Capabilities>('/capabilities') }
  applicationActions() { return this.request<ApplicationAction[]>('/application-actions') }
  applicationActionUsage(actionKey: string) { return this.request<ApplicationActionUsage>(`/application-actions/${encodeURIComponent(actionKey)}/usage`) }
  updateApplicationAction(actionKey: string, enabled: boolean, configuration: Record<string, unknown>) {
    return this.request<ApplicationAction>(`/application-actions/${encodeURIComponent(actionKey)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, configuration }) })
  }
  moveApplicationAction(actionKey: string, direction: 'UP' | 'DOWN') {
    return this.request<ApplicationAction>(`/application-actions/${encodeURIComponent(actionKey)}/move`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ direction }) })
  }
  refreshApplicationActions() { return this.request<ApplicationActionRefresh>('/application-actions/refresh', { method: 'POST' }) }
  saveIndexingProfile(draft: IndexingProfileDraft, key?: string) {
    const path = key ? '/indexing-profiles/' + encodeURIComponent(key) : '/indexing-profiles'
    return this.request<WorkerConfiguration>(path, {
      method: key ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
    })
  }
  workerConfigurations() { return this.request<WorkerConfiguration[]>('/worker-configurations') }
  deleteWorkerConfiguration(workerKey: string) {
    return this.request<void>(`/worker-configurations/${encodeURIComponent(workerKey)}`, { method: 'DELETE' })
  }
  updateWorkerConfiguration(workerKey: string, configuration: Record<string, unknown>) { return this.request<WorkerConfiguration>(`/worker-configurations/${encodeURIComponent(workerKey)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ configuration }) }) }
  networkActions(id: number) { return this.request<NetworkActionConfiguration[]>(`/networks/${id}/actions`) }
  updateNetworkAction(id: number, actionKey: string, request: Pick<NetworkActionConfiguration, 'enabled' | 'scheduleEnabled' | 'configuration'>) {
    return this.request<NetworkActionConfiguration>(`/networks/${id}/actions/${encodeURIComponent(actionKey)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) })
  }
  networkRuntime(id: number) { return this.request<RuntimeSummary['processes']>(`/networks/${id}/runtime`) }
  previewMetadataCleanup(id: number) { return this.request<MetadataCleanupPreview>(`/networks/${id}/metadata-cleanup/preview`, { method: 'POST' }) }
  diagnosticSummary(snapshotId: number, filters: DiagnosticQuery['filters']) { return this.request<DiagnosticSummary>(`/snapshots/${snapshotId}/diagnostics/summary/query`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filters }) }) }
  diagnosticRecords(snapshotId: number, query: DiagnosticQuery) { return this.request<PageResponse<DiagnosticRecord>>(`/snapshots/${snapshotId}/diagnostics/records/query`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query) }) }
  diagnosticOccurrences(snapshotId: number, ruleId: number, filters: DiagnosticQuery['filters']) { return this.request<RuleOccurrences>(`/snapshots/${snapshotId}/diagnostics/rules/${ruleId}/occurrences/query`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filters }) }) }
  async diagnosticResourceLinks(acronym: string, snapshotId: number, identifier: string, signal: AbortSignal) {
    const query = new URLSearchParams({ identifier })
    const links = await this.request<unknown>(
      `/dashboard/validation/source/${encodeURIComponent(acronym)}/${snapshotId}/resource-links?${query}`, { signal },
    )
    if (!Array.isArray(links) || !links.every((url): url is string =>
      typeof url === 'string' && /^https?:\/\//i.test(url) && URL.canParse(url))) {
      throw new Error('Invalid resource links')
    }
    return links
  }
  diagnosticMetadata(snapshotId: number, identifier: string) { return this.requestText(`/snapshots/${snapshotId}/diagnostics/records/metadata?identifier=${encodeURIComponent(identifier)}`) }
  snapshotLogs(snapshotId: number) { return this.request<PageResponse<SnapshotLogEntry>>(`/snapshots/${snapshotId}/logs?page=0&size=100`) }
  runtimeExecutions() { return this.request<TaskExecution[]>('/runtime/executions') }
  runtimeConfiguration() { return this.request<TaskManagerConfiguration>('/runtime/configuration') }
  updateRuntimeConfiguration(configuration: TaskManagerSettings) {
    return this.request<TaskManagerConfiguration>('/runtime/configuration', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(configuration) })
  }
  runtime() { return this.request<RuntimeSummary>('/runtime/summary') }
  darkSummary(arkNaan?: string) { return this.request<DarkSummary>(`/dark/summary${arkNaan ? `?arkNaan=${encodeURIComponent(arkNaan)}` : ''}`) }
  darkRecords(params: URLSearchParams) { return this.request<PageResponse<DarkRecord>>(`/dark/records?${params}`) }
  darkNetworkSummary(id: number) { return this.request<DarkSummary>(`/dark/networks/${id}/summary`) }
  darkEvaluationSource(networkId: number) {
    return this.request<DarkEvaluationSource>(`/dark/networks/${networkId}/evaluation-source`)
  }
  startDarkEvaluation(networkId: number, snapshotId: number, transformerId: number | null) {
    return this.request<DarkEvaluation>(`/dark/networks/${networkId}/evaluations`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId, transformerId }),
    })
  }
  darkEvaluation(id: string) { return this.request<DarkEvaluation>(`/dark/evaluations/${encodeURIComponent(id)}`) }
  darkPreview(arkNaan: string, oaiIds: string[]) { return this.request<DarkPreviewResponse>(`/dark/naans/${encodeURIComponent(arkNaan)}/preview`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oaiIds }) }) }
  darkStage(arkNaan: string, oaiIds: string[]) { return this.request<DarkManualCommand>(`/dark/naans/${encodeURIComponent(arkNaan)}/stage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oaiIds }) }) }
  darkReconcile(arkNaan: string, oaiIds: string[]) { return this.request<DarkManualCommand>(`/dark/naans/${encodeURIComponent(arkNaan)}/reconcile`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oaiIds }) }) }
  darkCommand(commandId: string) { return this.request<DarkManualCommand>(`/dark/commands/${encodeURIComponent(commandId)}`) }
  darkAuthentication() { return this.request<DarkAuthentication>('/dark/authentication') }
  generateDarkCredentials(expectedCredentialId: string | null) { return this.request<DarkAuthentication>('/dark/authentication/credentials', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: true, expectedCredentialId }) }) }
  resumeDarkAuthentication(value: DarkAuthentication) { return this.request<DarkAuthentication>(`/dark/authentication/credentials/${encodeURIComponent(value.credentialId!)}/resume`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: true, keyId: value.keyId, authorityId: value.authorityId, baseUrl: value.baseUrl }) }) }
  darkMetadataOptions() { return this.request<import('./types').DarkMetadataOptions>('/dark/metadata-options') }
  darkConfiguration() { return this.request<DarkConfiguration>('/dark/configuration') }
  updateDarkConfiguration(configuration: Record<string, unknown>) { return this.request<DarkConfiguration>('/dark/configuration', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ configuration }) }) }
  command(id: number, command: CommandType | CommandRequest): Promise<CommandReceipt> {
    const request = typeof command === 'string' ? { type: command } : command
    return this.request(`/networks/${id}/commands`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) })
  }
  batchCommand(networkIds: number[], command: CommandRequest): Promise<BatchCommandReceipt> {
    return this.request('/network-command-batches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ networkIds, command }) })
  }
}
