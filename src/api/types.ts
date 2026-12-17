export type PageResponse<T> = { items: T[]; page: number; size: number; totalElements: number; totalPages: number }

export type IndexingResult = { status: 'INDEXED' | 'FAILED'; actionName: string | null; finishedAt: string; error: string | null }

export type Snapshot = {
  id: number; networkId: number; status: string; indexStatus: string
  startTime: string | null; endTime: string | null; size: number | null
  validSize: number | null; transformedSize: number | null; deleted: boolean
  indexingResults?: Record<string, IndexingResult>
}
export type MetadataCleanupPreview = { networkId: number; protectedSnapshotIds: number[]; oaiReferences: number; validationReferences: number; metadataEntriesScanned: number; orphanCandidates: number; falsePositiveProbability: number }

export type DiagnosticFilterField = 'IDENTIFIER' | 'VALID' | 'TRANSFORMED' | 'RULE_VALID' | 'RULE_INVALID'
export type DiagnosticFilter = { field: DiagnosticFilterField; operator?: 'EQ' | 'CONTAINS'; value: string | boolean | number }
export type DiagnosticQuery = { filters: DiagnosticFilter[]; page?: number; size?: number }
export type DiagnosticFacet = { field: string; value: string; count: number }
export type DiagnosticRule = { ruleId: number; name: string; description: string | null; quantifier: string | null; mandatory: boolean | null; validCount: number | null; invalidCount: number | null; occurrenceCaptureEnabled?: boolean | null }
export type DiagnosticSummary = { size: number; validSize: number; transformedSize: number; rules: DiagnosticRule[]; facets: DiagnosticFacet[] }
export type DiagnosticRecord = {
  id: string; identifier: string; snapshotId: number; origin: string | null; setSpec: string | null; metadataPrefix: string | null
  networkAcronym: string | null; repositoryName: string | null; institutionName: string | null; valid: boolean | null; transformed: boolean | null
  validRuleIds: string[]; invalidRuleIds: string[]; notApplicableRuleIds?: string[]; validOccurrencesByRuleId: Record<string, string[]>; invalidOccurrencesByRuleId: Record<string, string[]>
}
export type RuleOccurrence = { value: string; count: number }
export type RuleOccurrences = { ruleId: number; valid: RuleOccurrence[]; invalid: RuleOccurrence[] }
export type SnapshotLogEntry = { timestamp: string; message: string }

export type RuntimeState = { runningCount: number; queuedCount: number; scheduledCount: number; running: string[]; queued: string[]; scheduled: string[] }

export type NetworkSummary = {
  id: number; published: boolean; acronym: string; name: string; institutionName: string
  institutionAcronym: string | null; latestSnapshot: Snapshot | null; lastValidSnapshotId: number | null
  lastValidSnapshotAt: string | null; runtime: RuntimeState; tags?: string[]
}

export type Network = {
  id: number; published: boolean; acronym: string; name: string; institutionName: string
  institutionAcronym: string | null; originUrl: string; metadataPrefix: string | null
  tags?: string[]; resourceLinkXpaths?: Record<string, string>; metadataStoreSchema: string | null; sets: string[]; attributes: Record<string, unknown>
  properties: Record<string, boolean>; scheduleCronExpression: string | null
  prevalidatorId: number | null; validatorId: number | null; transformerId: number | null; secondaryTransformerId: number | null
}

export type NetworkRequest = Omit<Network, 'id'>
export type NetworkImportMode = 'CREATE_ONLY' | 'UPDATE_ONLY' | 'UPSERT'
export type NetworkImportRow = { row: number; acronym: string; operation: 'CREATE' | 'UPDATE'; errors: string[]; warnings: string[]; valid: boolean }
export type NetworkImportValidation = { format: string; version: number; mode: NetworkImportMode; totalRows: number; validRows: number; invalidRows: number; rows: NetworkImportRow[] }
export type NetworkImportResult = { validation: NetworkImportValidation; created: number; updated: number }

export type NamedConfiguration = { id: number; name: string; description: string | null }
export type ConfigurationExport = { format: string; version: number; kind: 'validator' | 'transformer'; exportedAt: string; configuration: Record<string, unknown> }
export type SampleVersion = 'ORIGINAL' | 'PUBLISHED'
export type RulePreviewRequest = Pick<Rule, 'typeId' | 'configuration' | 'mandatory' | 'quantifier'> & {
  identifier: string; version: SampleVersion; hash: string; profileName?: string; ruleName?: string
}
export type ConditionPreviewRequest = Pick<RulePreviewRequest, 'identifier' | 'version' | 'hash'> & {
  applyWhen: string
  namespaces?: Record<string, string>
}
export type RulePreviewOccurrence = { valid: boolean; receivedValue: string | null; diagnostic?: string }
export type EvaluationStep = {
  label: string
  valid: boolean
  children: EvaluationStep[]
  values?: { offset: number; total: number; matched: number; quantifier: string }
}
export type XPathEvaluation = {
  condition: boolean | null
  booleanValue: boolean | null
  nodeCount: number | null
  sample: string[]
}
export type EnrichmentDecision = {
  anchor: string; value?: string | null; destinations: string[]; outcome: 'added' | 'present' | 'filtered' | 'missing'
  checks: { property: string; operator: string; expected: unknown; observed: unknown; passed: boolean }[]
}
export type RulePreviewResult =
  | { valid: boolean; applicable?: boolean; xpath?: XPathEvaluation; explanation?: EvaluationStep; occurrences: RulePreviewOccurrence[] }
  | { xml: string; xmlChanged: boolean; identifier: string; enrichmentDecisions?: EnrichmentDecision[] }
export type Rule = {
  id?: number; typeId: string; className?: string; name: string; description: string | null
  mandatory?: boolean | null; quantifier?: string | null; runOrder?: number | null
  configuration: Record<string, unknown>
}
export type ValidatorConfiguration = NamedConfiguration & { rules: Rule[] }
export type TransformerConfiguration = NamedConfiguration & { rules: Rule[] }
export type RuleCapabilities = {
  occurrenceSelector?: boolean
  elementSelector?: boolean
  xpathAssertion?: boolean
  individualValues?: boolean
  fixedQuantifier?: string | null
}

export type RuleType = {
  capabilities?: RuleCapabilities
  guide?: { task: string; usage?: string; example?: string; xoaiField?: string }
  typeId: string; kind: 'validator' | 'transformer'; className: string; name: string
  help: string | null; schema: Record<string, unknown>; uiSchema: Record<string, unknown>
}
export type Usage = { used: boolean; darkL1: boolean; networks: Array<{ id: number; acronym: string; name: string; relations: string[] }> }
export type AttributeProfile = {
  typeId: string; name: string; className: string; version: string
  schema: Record<string, unknown>; uiSchema: Record<string, unknown>
}

export type ProfileAction = { operation: 'INDEX' | 'UNINDEX'; name: string }
export type CapabilityAction = { profileAction?: ProfileAction; name: string; description: string; incremental: boolean; runOnSchedule: boolean | null; alwaysRunOnSchedule: boolean | null; order: number | null; workers: string[]; properties: string[] }
export type Capabilities = {
  engineType: string; actions: CapabilityAction[]; properties: Array<{ name: string; description: string }>
  metadataFormats: string[]; metadataStoreSchemas: string[]; commands: string[]
}

export type RuntimeProcess = {
  processId: string; networkAcronym: string; actionType: string; status: string; startTime: string | null
  incremental: boolean | null; engineType: string; cancellationScope: 'NETWORK' | 'PROCESS'; variables: Record<string, unknown>
}

export type TaskExecutionState = 'QUEUED' | 'DISPATCHED' | 'RUNNING' | 'CANCEL_REQUESTED' | 'COMPLETED' | 'FAILED' | 'CANCELLED'
export type TaskExecution = {
  executionId: string; groupId: string; contextId: string; serialLaneId: number | null
  workerName: string; networkId: number | null; networkAcronym: string | null; state: TaskExecutionState
  waitingReason: string | null; admittedAt: string; startedAt: string | null; finishedAt: string | null; failure: string | null
}

export type TaskManagerSettings = {
  concurrentTasks: number; maxQueuedTasks: number; resultRetentionSeconds: number
  maxRetainedResults: number; shutdownTimeoutSeconds: number
}
export type TaskManagerConfiguration = {
  configuration: TaskManagerSettings; persisted: boolean; updatedAt: string | null; updatedBy: string | null
}

export type RuntimeSummary = { engineType: string; runningCount: number; queuedCount: number; processes: RuntimeProcess[] }
export type CurrentUser = { username: string; displayName: string; roles: Array<'ADMIN' | 'READER' | 'DASHBOARD' | 'SERVICE_ACCOUNT'>; readableNetworkIds: number[]; serviceAccount: boolean }
export type NetworkGrant = { id: number; acronym: string; name: string }
export type ManagedUser = { id: number; username: string; role: 'ADMIN' | 'READER' | 'DASHBOARD'; enabled: boolean; networks: NetworkGrant[] }
export type ServiceAccount = { id: number; name: string; enabled: boolean; networks: NetworkGrant[] }
export type ApiToken = { id: number; prefix: string; createdAt: string; expiresAt: string; lastUsedAt: string | null; revokedAt: string | null }
export type IssuedApiToken = { token: ApiToken; value: string }
export type CommandType = 'RUN_ACTION' | 'RUN_ENABLED_ACTIONS' | 'CANCEL_ALL' | 'RESCHEDULE'
export type CommandRequest = { type: CommandType; actionName?: string; incremental?: boolean }
export type CommandReceipt = { requestId: string; networkId: number; command: CommandType; result: 'ACCEPTED' | 'REJECTED'; acceptedAt: string; runtimeUrl: string; message: string | null }
export type BatchCommandReceipt = { requestId: string; acceptedAt: string; children: CommandReceipt[] }
export type ApiProblem = { status?: number; title?: string; detail?: string; code?: string; field?: string; parameters?: Record<string, string | number>; traceId?: string; violations?: Array<{ field: string; message: string }> }

export type ApplicationActionState = 'ENABLED' | 'DISABLED' | 'UNAVAILABLE' | 'INVALID_CONFIGURATION'
export type ApplicationAction = {
  id: number; engineType: 'legacy' | 'flowable'; actionKey: string; state: ApplicationActionState
  order?: number | null; enabled: boolean; available: boolean; definition: { name?: string; description?: string; incremental?: boolean; schedulable?: boolean; manualOnly?: boolean; profileAction?: ProfileAction; workers?: string[]; workerKeys?: string[] }
  configuration: Record<string, unknown>; schema: Record<string, unknown>; uiSchema: Record<string, unknown>
  problems: string[]; lastSeenAt: string | null; updatedAt: string; updatedBy: string | null
}
export type ApplicationActionUsage = { used: boolean; networkCount: number; scheduleCount: number; networks: Usage['networks'] }
export type ApplicationActionRefresh = { engineType: string; bootstrap: boolean; created: number; updated: number; unavailable: number; conflicts: string[] }
export type IndexingProfileDraft = { identifier: string; name: string; configuration: Record<string, unknown> }
export type IndexingProfile = { type: 'SOLR_INDEX'; origin: 'SYSTEM' | 'ADMIN'; identifier?: string; name?: string }
export type WorkerConfiguration = { id: number; engineType: 'legacy' | 'flowable'; workerKey: string; available: boolean; definition: { key?: string; beanName?: string; profile?: IndexingProfile; copyProperties?: Record<string, { title?: string; default?: unknown }> }; configuration: Record<string, unknown>; schema: Record<string, unknown>; lastSeenAt: string | null; updatedAt: string; updatedBy: string | null }
export type DarkSummary = { total: number; states: Array<{ state: string; count: number }>; naans: Array<{ arkNaan: string; total: number }>; naanStates?: Array<{ arkNaan: string; state: string; count: number }> }
export type DarkMetadataOptions = {
  templates: Record<string, ConfigurationExport>
  crosswalks: Record<string, string[]>
}
export type DarkConfiguration = { configuration: Record<string, unknown> & { stage?: { l1TransformerId?: number | null; l1TransformersBySchema?: Record<string, number>; l1TransformersByNetwork?: Record<string, number>; l2FormatsBySchema?: Record<string, string> } } }
export type DarkError = { version: number; category: string; code: string; phase?: string | null; httpStatus?: number | null; retryable: boolean; message: string; details?: Record<string, unknown> }
export type DarkRecord = { arkNaan: string; oaiId: string; ark: string | null; targetUrl: string | null; state: string; sourceMetadataHash: string | null; sourceNetworkId: number | null; sourceNetworkAcronym: string | null; sourceSnapshotId: number | null; stagePayloadHash: string | null; lastError: string | null; createdAt: string; updatedAt: string; lastStagedAt: string | null; lastReconciledAt: string | null; publishedAt: string | null }
export type DarkPreviewItem = { oaiId: string; ark: string | null; localState: string | null; eligible: boolean; error: string | null; targetUrl: string | null; l1Bytes: number | null; l2Bytes: number | null; payloadBytes: number | null; warnings: string[]; minimalMetadata: unknown; originalMetadata: string | null; sourceSchema?: string; metadataSchema?: string; sourceXml?: string | null }
export type DarkPreviewResponse = { items: DarkPreviewItem[] }
export type DarkManualCommand = { commandId: string; status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'PARTIAL' | 'FAILED'; action: 'STAGE' | 'RECONCILE'; total: number; phase: string; processed: number; succeeded: number; skipped: number; failed: number; statusUrl: string; acceptedAt: string }
export type NetworkActionConfiguration = { actionKey: string; order?: number | null; globalState: ApplicationActionState; enabled: boolean; scheduleEnabled: boolean; configuration: Record<string, unknown>; effectiveConfiguration: Record<string, unknown>; schema: Record<string, unknown>; uiSchema: Record<string, unknown>; problems: string[]; updatedAt: string; updatedBy: string | null }

export interface DarkAuthentication {
  mode: 'legacy' | 'dark2'
  registrationStatus: 'not_configured' | 'pending_registration' | 'enabled' | 'unavailable'
  credentialId: string | null
  keyId: string | null
  publicKey: string | null
  publicKeyBase64: string | null
  authorityId: string | null
  baseUrl: string | null
  storageRoot: string
  generatedAt: string | null
  generatedBy: string | null
  confirmedAt: string | null
  confirmedBy: string | null
  error: string | null
}

export type DarkEvaluationSource = { sourceSchema?: string; networkId: number; network: string; snapshotId: number; total: number }
export type CoverageField = 'title' | 'authors' | 'year' | 'resource_type' | 'language' | 'publisher' | 'rights' | 'alternate_identifiers'
export type DarkEvaluation = {
  id: string
  source: DarkEvaluationSource
  transformerId: number | null
  state: 'RUNNING' | 'COMPLETED' | 'FAILED'
  error: string | null
  report: {
    processed: number
    ready: number
    coverage: Partial<Record<CoverageField, number>>
    targetSources?: Record<string, number>
    failures: Array<{ reason: string; count: number; examples: Array<{ oaiId: string; detail: string }> }>
  }
}
