import AddIcon from '@mui/icons-material/Add'
import ContentCopyIcon from '@mui/icons-material/ContentCopyOutlined'
import DeleteIcon from '@mui/icons-material/Delete'
import SaveIcon from '@mui/icons-material/Save'
import { Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import './configuration-editor-i18n'
import { RuleTypePicker } from './RuleTypePicker'
import { ConfigurationRulesTable, selectionKey } from './ConfigurationRulesTable'
import { DeleteRulesDialog } from './DeleteRulesDialog'
import { displayedQuantifier, hasRuleChanges, reconcileRules, xpathDraftIssue } from './editor-rules'
import { SchemaRuleForm } from './SchemaRuleForm'
import { XPathRuleFields } from './XPathRuleFields'
import { ruleConfigurationError } from './rule-panel-messages'
import { CopyRuleDialog } from './CopyRuleDialog'
import { RuleWorkspace } from './RuleWorkspace'
import { RuleSamplePanel } from './RuleSamplePanel'
import type { ApiClient } from '../../api/client'
import type { ApiError } from '../../api/problem-detail'
import type { Rule, RuleType, ValidatorConfiguration } from '../../api/types'
import { queryKeys } from '../../api/query-keys'

type Kind = 'validator' | 'transformer'
const orderedRules = (rules: Rule[], kind: Kind) => kind === 'transformer' ? [...rules].sort((a, b) => (a.runOrder ?? 0) - (b.runOrder ?? 0)) : rules
const blankRule = (typeId = ''): Rule => ({ typeId, name: '', description: '', mandatory: false, quantifier: 'ONE_OR_MORE', runOrder: 0, configuration: {} })

type EditorProps = { client: ApiClient; kind: Kind }

export function ConfigurationEditPage(props: EditorProps) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const template = props.kind === 'transformer' && id === 'new' ? params.get('template') : null
  const { t, i18n } = useTranslation()
  const locale = i18n.language.split('-')[0]
  const types = useQuery({ queryKey: queryKeys.ruleTypes(props.kind, locale), queryFn: () => props.client.ruleTypes(props.kind, locale) })
  const options = useQuery({
    queryKey: ['dark-metadata-options'],
    queryFn: () => props.client.darkMetadataOptions(),
    enabled: template !== null,
  })
  if (template !== null && (options.isLoading || types.isLoading)) return <CircularProgress />
  const source = template === null ? undefined : options.data?.templates[template]?.configuration
  if (template !== null && (!source || !types.data)) return <Alert severity="error">{t('configurationEditor.loadError')}</Alert>

  // Seed the draft only on mount. A catalog refresh must preserve unsaved edits.
  return <ProfileEditor key={JSON.stringify([props.kind, id, template])} {...props} rawId={id}
    template={source} types={types} />
}

type ProfileProps = EditorProps & {
  rawId?: string
  template?: Record<string, unknown>
  types: { data?: RuleType[]; isLoading: boolean; isError: boolean }
}

function templateRules(template: Record<string, unknown>, types: RuleType[]) {
  // Bundled exports identify rules by Java class. The editor uses catalog type IDs.
  const rules = (template.rules as Rule[]).map(rule => ({
    ...blankRule(),
    ...rule,
    id: undefined,
    typeId: rule.typeId || types.find(type => type.className === rule.className)?.typeId || '',
  }))
  return orderedRules(rules, 'transformer')
}

function ProfileEditor({ client, kind, rawId, template, types }: ProfileProps) {
  const { t } = useTranslation()
  const kindLabel = t(`configuration.${kind}`)
  const isNew = rawId === 'new'; const id = Number(rawId); const cache = useQueryClient(); const navigate = useNavigate()
  const detail = useQuery({ queryKey: kind === 'validator' ? queryKeys.validator(id) : queryKeys.transformer(id), queryFn: () => kind === 'validator' ? client.validator(id) : client.transformer(id), enabled: !isNew && Number.isSafeInteger(id) })
  const [addingRule, setAddingRule] = useState(false)
  const [copyDrafts, setCopyDrafts] = useState<Rule[] | null>(null)
  const [deleteSelection, setDeleteSelection] = useState<Rule[] | null>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const previousProfile = useRef<ValidatorConfiguration | undefined>(undefined)
  const [name, setName] = useState(String(template?.name ?? ''))
  const [description, setDescription] = useState(String(template?.description ?? ''))
  const [rules, setRules] = useState<Rule[]>(() => template ? templateRules(template, types.data!) : [])
  const [ruleErrors, setRuleErrors] = useState<Record<number, string>>({}); const [selectedRule, setSelectedRule] = useState<number | null>(null); const [ruleNotice, setRuleNotice] = useState<string | null>(null); const [configurationNotice, setConfigurationNotice] = useState<string | null>(null); const [pendingDeletion, setPendingDeletion] = useState<number | null>(null)
  useEffect(() => {
    const profile = detail.data
    const previous = previousProfile.current
    previousProfile.current = profile
    if (!profile) return
    setName(current => previous && current !== previous.name ? current : profile.name)
    setDescription(current => previous && current !== (previous.description || '') ? current : profile.description || '')
    const incoming = orderedRules(profile.rules, kind)
    setRules(current => previous ? reconcileRules(incoming, previous.rules, current) : incoming)
    setChecked(new Set())
  }, [detail.data, kind])
  const save = useMutation({ mutationFn: () => {
    // typeId is the public identity. Never round-trip a legacy Java class name.
    const payload = { name: name.trim(), description: description.trim() || null,
      rules: rules.map(({ className: _legacyClassName, ...rule }) => rule) }
    if (isNew) return kind === 'validator' ? client.createValidator(payload) : client.createTransformer(payload)
    const metadata = { name: payload.name, description: payload.description }
    return kind === 'validator' ? client.updateValidatorMetadata(id, metadata) : client.updateTransformerMetadata(id, metadata)
  }, onSuccess: saved => { cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validators : queryKeys.transformers }); cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validator(saved.id) : queryKeys.transformer(saved.id) }); if (isNew) navigate(`/${kind}s/${saved.id}`); else setConfigurationNotice(t('configurationEditor.savedConfiguration', { kind: kindLabel })) } })
  const updateRule = (index: number, patch: Partial<Rule>) => setRules(current => current.map((rule, position) => position === index ? { ...rule, ...patch } : rule))
  const saveRule = useMutation({ mutationFn: ({ index, rule }: { index: number; rule: Rule }) => client.saveConfigurationRule(kind, id, rule), onSuccess: (saved, variables) => { updateRule(variables.index, saved); setRuleNotice(t('configurationEditor.savedRule', { name: saved.name })); cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validator(id) : queryKeys.transformer(id) }) } })
  const deleteRule = useMutation({ mutationFn: (ruleId: number) => client.deleteConfigurationRule(kind, id, ruleId), onSuccess: () => { const index = pendingDeletion; if (index !== null) setRules(current => current.filter((_, position) => position !== index)); setSelectedRule(null); setPendingDeletion(null); setRuleNotice(t('configurationEditor.deletedRule')); cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validator(id) : queryKeys.transformer(id) }) } })
  const reorderRules = useMutation({ mutationFn: (ruleIds: number[]) => client.reorderConfigurationRules(kind, id, ruleIds), onSuccess: saved => { setRules(orderedRules(saved, kind)); setSelectedRule(null); setRuleNotice(t('configurationEditor.reorderedRules')); cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validator(id) : queryKeys.transformer(id) }) } })
  const busy = reorderRules.isPending || saveRule.isPending || deleteRule.isPending || save.isPending
  const selected = rules.filter((rule, index) => checked.has(selectionKey(rule, index)))
  const toggleRule = (key: string) => setChecked(current => {
    const next = new Set(current)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })
  const finishSelectionDeletion = () => {
    if (!deleteSelection) return
    const removedIds = new Set(deleteSelection.flatMap(rule => rule.id ? [rule.id] : []))
    setRules(current => current.filter(rule => !deleteSelection.includes(rule) && !(rule.id && removedIds.has(rule.id))))
    setDeleteSelection(null)
    setChecked(new Set())
    setRuleErrors({})
    setRuleNotice(t('configurationEditor.selection.deleted'))
    if (removedIds.size) {
      void cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validator(id) : queryKeys.transformer(id) })
      void cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validators : queryKeys.transformers })
    }
  }
  const hasDraftRules = !isNew && rules.some(rule => !rule.id)
  const duplicateOrder = kind === 'transformer' && new Set(rules.map(rule => rule.runOrder ?? 0)).size !== rules.length
  const persistOrder = (next: Rule[]) => {
    if (busy || hasDraftRules) return
    setChecked(new Set()); setRuleNotice(null); reorderRules.reset()
    if (isNew) setRules(next)
    else if (!hasDraftRules && !busy) reorderRules.mutate(next.map(rule => rule.id!))
  }
  const requestRemoveRule = (index: number) => {
    if (busy) return
    const rule = rules[index]
    if (isNew || !rule.id) { setChecked(new Set()); setRules(current => current.filter((_, position) => position !== index)); setSelectedRule(null); return }
    setPendingDeletion(index)
  }
  const moveRule = (index: number, direction: -1 | 1) => {
    if (busy || hasDraftRules) return
    const target = index + direction; if (target < 0 || target >= rules.length) return
    const swapped = [...rules]; [swapped[index], swapped[target]] = [swapped[target], swapped[index]]
    const next = kind === 'transformer' ? swapped.map((rule, position) => ({ ...rule, runOrder: position })) : swapped
    persistOrder(next)
  }
  const addRule = (type: RuleType) => {
    const draft = { ...blankRule(type.typeId), configuration: defaultConfiguration(type),
      runOrder: rules.reduce((max, rule) => Math.max(max, rule.runOrder ?? 0), -1) + 1 }
    if (type.capabilities?.fixedQuantifier) draft.quantifier = type.capabilities.fixedQuantifier
    setRules(current => [...current, draft])
    setAddingRule(false)
    setSelectedRule(rules.length)
  }
  const capabilitiesFor = (rule: Rule) => types.data?.find(type => type.typeId === rule.typeId)?.capabilities
  const submit = () => {
    const errors: Record<number, string> = {}
    if (isNew) rules.forEach((rule, index) => {
      const issue = xpathDraftIssue(rule, capabilitiesFor(rule))
      if (!rule.typeId || !rule.name.trim()) errors[index] = t('configurationEditor.incompleteRule')
      else if (issue) errors[index] = t(`configurationEditor.xpath.form.${issue}`)
    })
    setRuleErrors(errors); if (!name.trim() || Object.keys(errors).length) return; save.mutate()
  }
  const activeRule = selectedRule === null ? undefined : rules[selectedRule]
  if (!isNew && detail.isLoading || types.isLoading) return <CircularProgress />
  if ((!isNew && (detail.isError || !detail.data)) || types.isError) return <Alert severity="error">{t('configurationEditor.loadError')}</Alert>
  return <Stack spacing={3}><Box><Typography component={Link} to={`/${kind}s`} color="primary">← {kind === 'validator' ? t('configurationEditor.backValidators') : t('configurationEditor.backTransformers')}</Typography><Typography variant="h4">{isNew ? t("configurationEditor.create", { kind: kindLabel }) : t("configurationEditor.edit", { kind: kindLabel })}</Typography></Box>
    {save.isError && <Alert severity="error">{ruleConfigurationError(t, save.error) ?? save.error.message}</Alert>}
    {saveRule.isError && <Alert severity="error" onClose={() => saveRule.reset()}>{ruleConfigurationError(t, saveRule.error) ?? saveRule.error.message}</Alert>}
    {ruleNotice && <Alert severity="success" onClose={() => setRuleNotice(null)}>{ruleNotice}</Alert>}
    {configurationNotice && <Alert severity="success" onClose={() => setConfigurationNotice(null)}>{configurationNotice}</Alert>}
    {deleteRule.isError && <Alert severity="error" onClose={() => deleteRule.reset()}>{(deleteRule.error as ApiError).message}</Alert>}
    {reorderRules.isError && <Alert severity="error" onClose={() => reorderRules.reset()}>{(reorderRules.error as ApiError).message}</Alert>}
    <Paper variant="outlined" sx={{ p: 3 }}><Stack spacing={2}><Typography variant="h6">{t('configurationEditor.configurationData')}</Typography><Typography variant="body2" color="text.secondary">{t(template ? 'configurationEditor.templateDraft' : 'configurationEditor.metadataHint')}</Typography><TextField label={t("configurationEditor.name")} value={name} onChange={event => setName(event.target.value)} required /><TextField label={t("configurationEditor.description")} value={description} onChange={event => setDescription(event.target.value)} multiline minRows={2} /></Stack></Paper>
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}><Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ px: 2.5, py: 1.7, borderBottom: 1, borderColor: 'divider' }}><Box><Typography variant="h6">{t('configurationEditor.rules')}</Typography><Typography variant="body2" color="text.secondary">{t('configurationEditor.ruleCount', { count: rules.length })} · {t('configurationEditor.editOneRule')}</Typography></Box><Button startIcon={<AddIcon />} variant="outlined" disabled={busy} onClick={() => setAddingRule(true)}>{t('configurationEditor.addRule')}</Button></Stack>{kind === 'transformer' && <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 1.5 }}>{t(isNew ? 'configurationEditor.executionOrderDraftHelp' : 'configurationEditor.executionOrderHelp')}</Typography>}{duplicateOrder && <Alert severity="warning" sx={{ mx: 2.5, mb: 2 }} action={<Button disabled={busy || hasDraftRules} onClick={() => persistOrder(rules.map((rule, position) => ({ ...rule, runOrder: position })))}>{t('configurationEditor.confirmSequence')}</Button>}>{t('configurationEditor.duplicateOrder')}</Alert>}{hasDraftRules && <Alert severity="info" sx={{ mx: 2.5, mb: 2 }}>{t('configurationEditor.saveBeforeReorder')}</Alert>}
      {selected.length > 0 && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ px: 2, py: 1 }}>
        <Typography variant="body2">{t('configurationEditor.selection.count', { count: selected.length })}</Typography>
        {!template && <Button size="small" startIcon={<ContentCopyIcon />} disabled={busy} onClick={() => setCopyDrafts(selected)}>{t('configurationEditor.selection.copy')}</Button>}
        <Button size="small" color="error" startIcon={<DeleteIcon />} disabled={busy} onClick={() => setDeleteSelection(selected)}>{t('configurationEditor.selection.remove')}</Button>
      </Stack>}
      <ConfigurationRulesTable kind={kind} rules={rules} types={types.data ?? []} errors={ruleErrors}
        busy={busy} canReorder={!hasDraftRules} selectedRule={selectedRule} checked={checked}
        onToggle={toggleRule} onToggleAll={all => setChecked(new Set(all ? rules.map(selectionKey) : []))}
        onMove={moveRule} onEdit={setSelectedRule} onCopy={template ? undefined : rule => setCopyDrafts([rule])} onRemove={requestRemoveRule} />
    </Paper>
    <Stack direction="row" spacing={2}><Button component={Link} to={`/${kind}s`}>{t('configurationEditor.cancel')}</Button><Button variant="contained" startIcon={<SaveIcon />} disabled={busy || !name.trim()} onClick={submit}>{template ? t("common.save") : isNew ? t("configurationEditor.create", { kind: kindLabel }) : t("configurationEditor.saveConfiguration")}</Button></Stack>
    {selectedRule !== null && activeRule && <RuleWorkspace key={selectedRule}
      title={activeRule.name || t('configurationEditor.newRule')}
      dirty={hasRuleChanges(activeRule, detail.data?.rules.find(saved => saved.id === activeRule.id))}
      onClose={() => setSelectedRule(null)}
      onSave={isNew ? undefined : () => saveRule.mutate({ index: selectedRule, rule: activeRule })}
      saveDisabled={busy || !activeRule.typeId || !activeRule.name.trim() || Boolean(xpathDraftIssue(activeRule, capabilitiesFor(activeRule)))}
      sample={<RuleSamplePanel profileName={name} client={client} kind={kind} rule={activeRule} capabilities={capabilitiesFor(activeRule)} />}>
      <RuleEditor client={client} rule={activeRule} index={selectedRule} kind={kind} types={types.data!}
        error={saveRule.isError && saveRule.variables?.index === selectedRule ? ruleConfigurationError(t, saveRule.error) ?? saveRule.error.message : ruleErrors[selectedRule]}
        onChange={updateRule} onDelete={() => requestRemoveRule(selectedRule)} onCopy={template ? undefined : () => setCopyDrafts([activeRule])} saving={busy} />
      {isNew && <Alert severity="info" sx={{ mt: 2 }}>{t('configurationEditor.saveFirst', { kind: kindLabel })}</Alert>}
    </RuleWorkspace>}
    {addingRule && <RuleTypePicker kind={kind} types={types.data ?? []} onChoose={addRule} onClose={() => setAddingRule(false)} />}
    {copyDrafts && <CopyRuleDialog capabilitiesFor={capabilitiesFor} client={client} kind={kind} sourceId={isNew ? undefined : id}
      drafts={copyDrafts} savedRules={detail.data?.rules ?? []} onClose={() => setCopyDrafts(null)} />}
    {deleteSelection && <DeleteRulesDialog client={client} kind={kind} profileId={isNew ? undefined : id}
      rules={deleteSelection} onClose={() => setDeleteSelection(null)} onDeleted={finishSelectionDeletion} />}
    <Dialog open={pendingDeletion !== null} onClose={() => !deleteRule.isPending && setPendingDeletion(null)}><DialogTitle>{t('configurationEditor.deleteTitle')}</DialogTitle><DialogContent><DialogContentText>{t('configurationEditor.deleteWarning', { kind: kindLabel })}</DialogContentText></DialogContent><DialogActions><Button disabled={deleteRule.isPending} onClick={() => setPendingDeletion(null)}>{t('configurationEditor.cancel')}</Button><Button color="error" variant="contained" disabled={deleteRule.isPending || pendingDeletion === null} onClick={() => { const ruleId = pendingDeletion === null ? undefined : rules[pendingDeletion]?.id; if (ruleId) deleteRule.mutate(ruleId) }}>{t('common.delete')}</Button></DialogActions></Dialog>
  </Stack>
}

function RuleEditor({ client, rule, index, kind, types, error, onChange, onDelete, onCopy, saving }: { client: ApiClient; rule: Rule; index: number; kind: Kind; types: RuleType[]; error?: string; onChange: (index: number, patch: Partial<Rule>) => void; onDelete: () => void; onCopy?: () => void; saving: boolean }) {
  const { t } = useTranslation()
  const ruleType = types.find(type => type.typeId === rule.typeId)
  const [choosingType, setChoosingType] = useState(false)
  const selectType = (nextType: RuleType) => {
    setChoosingType(false)
    const typeId = nextType.typeId
    if (typeId === rule.typeId) return
    const patch: Partial<Rule> = { typeId, className: undefined, configuration: defaultConfiguration(nextType) }
    if (nextType.capabilities?.xpathAssertion) patch.quantifier = 'ONE_OR_MORE'
    if (nextType.capabilities?.fixedQuantifier) patch.quantifier = nextType.capabilities.fixedQuantifier
    onChange(index, patch)
  }
  const capabilities = ruleType?.capabilities
  const isXPath = capabilities?.xpathAssertion
  const quantifierField = <TextField select fullWidth disabled={Boolean(capabilities?.fixedQuantifier)}
    label={t('configurationEditor.quantifier')} value={displayedQuantifier(rule, capabilities) || 'ONE_OR_MORE'}
    onChange={event => onChange(index, { quantifier: event.target.value })}>
    {['ZERO_ONLY', 'ONE_ONLY', 'ZERO_OR_MORE', 'ONE_OR_MORE', 'ALL'].map(value =>
      <MenuItem key={value} value={value}>{t(`configurationEditor.quantifiers.${value}`)}</MenuItem>)}
  </TextField>
  return <Paper variant="outlined" sx={{
    p: 2, bgcolor: 'grey.50',
    '& form .MuiTypography-h5': { typography: 'subtitle2', fontWeight: 600, letterSpacing: 'normal' },
  }}><Stack spacing={2}>
    <Stack direction="row" alignItems="center" useFlexGap flexWrap="wrap" spacing={1}>
      <Box sx={{ flex: '1 1 16rem' }}><Typography variant="caption" color="text.secondary">{t('configurationEditor.type')}</Typography>
        <Typography>{ruleType?.name ?? (rule.typeId || t('configurationEditor.unavailableType'))}</Typography></Box>
      <Button variant="outlined" disabled={saving} onClick={() => setChoosingType(true)}>{t('configurationEditor.catalog.change')}</Button>
      {onCopy && <Button size="small" startIcon={<ContentCopyIcon />} disabled={saving} onClick={onCopy}>{t('configurationEditor.copy.title')}</Button>}
      <Button color="error" size="small" startIcon={<DeleteIcon />} onClick={onDelete}>{t('configurationEditor.remove')}</Button>
    </Stack>
    {choosingType && <RuleTypePicker kind={kind} types={types} currentType={rule.typeId} onChoose={selectType} onClose={() => setChoosingType(false)} />}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))', gap: 2 }}>
      <TextField label={t('configurationEditor.name')} value={rule.name} onChange={event => onChange(index, { name: event.target.value })} required />
      <TextField label={t('configurationEditor.description')} value={rule.description || ''} onChange={event => onChange(index, { description: event.target.value })} multiline maxRows={4} />
    </Box>
    {kind === 'validator' && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}><FormControlLabel control={<Checkbox checked={Boolean(rule.mandatory)} onChange={event => onChange(index, { mandatory: event.target.checked })} />} label={t("configurationEditor.mandatory")} />{!isXPath && quantifierField}</Stack>}
    {error && <Alert severity="error">{error}</Alert>}
    {ruleType ? <><Typography variant="subtitle2">{t("configurationEditor.specificConfiguration", { name: ruleType.name })}</Typography>{ruleType.help && <Alert severity="info">{ruleType.help}</Alert>}{isXPath
      ? <XPathRuleFields key={index} rule={rule} ruleType={ruleType} onChange={patch => onChange(index, patch)} />
      : <SchemaRuleForm key={rule.typeId} client={client} rule={rule} type={ruleType}
        change={configuration => onChange(index, { configuration })} />}</> : <Alert severity="warning">{t("configurationEditor.typeUnavailable")}</Alert>}
  </Stack></Paper>
}

function defaultConfiguration(type: RuleType | undefined): Record<string, unknown> {
  const properties = type?.schema.properties
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return {}
  return Object.fromEntries(Object.entries(properties as Record<string, unknown>).flatMap(([key, value]) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return []
    const field = value as Record<string, unknown>
    const defaultValue = field['x-initial-value'] ?? field.default
    return defaultValue === undefined ? [] : [[key, defaultValue]]
  }))
}
