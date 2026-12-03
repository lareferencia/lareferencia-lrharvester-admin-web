import { Box, MenuItem, Stack, TextField, Typography } from '@mui/material'
import Form from '@rjsf/mui'
import type { RJSFSchema } from '@rjsf/utils'
import validator from '@rjsf/validator-ajv8'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Rule, RuleType } from '../../api/types'
import { translateFormErrors, translateFormString } from '../../i18n/forms'
import { xpathConditionDraft, xpathCriteria, xpathCriterion, xpathDraftIssue, type XPathCriterion } from './editor-rules'
import { XPathNamespaces } from './XPathNamespaces'

const key = 'configurationEditor.xpath.form.'
const titleNodes = "/xoai:metadata/xoai:element[@name='dc']/xoai:element[@name='title']//xoai:field[@name='value']"
const titlesWithText = titleNodes + "[normalize-space(.) != '']"
const examples: Record<XPathCriterion, string> = {
  ONE_OR_MORE: titlesWithText,
  ONE_ONLY: titlesWithText,
  ZERO_ONLY: titleNodes + '[not(normalize-space(.))]',
  BOOLEAN: `boolean(${titlesWithText})`,
}

type Props = { rule: Rule; ruleType: RuleType; onChange: (patch: Partial<Rule>) => void }

export function XPathRuleFields({ rule, ruleType, onChange }: Props) {
  const { t } = useTranslation()
  const { configuration } = rule
  const criterion = xpathCriterion(rule)
  const boolean = criterion === 'BOOLEAN'
  const issue = xpathDraftIssue(rule, ruleType.capabilities)
  const condition = xpathConditionDraft(rule)
  const conditional = condition !== undefined
  const previousCondition = useRef('')
  const namespacesSchema = (ruleType.schema as RJSFSchema).properties?.namespaces

  function changeCriterion(next: XPathCriterion) {
    const mode = next === 'BOOLEAN' ? 'BOOLEAN' : 'NODE_COUNT'
    // The core ignores the quantifier in boolean mode. Preserve its stored value.
    onChange({ configuration: { ...configuration, mode }, ...(mode === 'NODE_COUNT' && { quantifier: next }) })
  }

  function changeScope(next: string) {
    if (next === 'conditional') {
      onChange({ configuration: { ...configuration, applyWhen: previousCondition.current || undefined } })
    } else {
      previousCondition.current = condition ?? ''
      const { applyWhen, ...allRecords } = configuration
      onChange({ configuration: allRecords })
    }
  }

  return <Stack spacing={2}>
    <TextField select label={t(key + 'criterion')} value={criterion}
      onChange={event => changeCriterion(event.target.value as XPathCriterion)}>
      {xpathCriteria.map(value => <MenuItem key={value} value={value}>{t(key + 'criteria.' + value)}</MenuItem>)}
    </TextField>
    <TextField required multiline minRows={2} label={t(key + (boolean ? 'booleanExpression' : 'nodesExpression'))}
      helperText={t(key + (boolean ? 'booleanHint' : 'nodesHint'))}
      value={typeof configuration.expression === 'string' ? configuration.expression : ''}
      onChange={event => onChange({ configuration: { ...configuration, expression: event.target.value } })} />
    <Box>
      <Typography variant="body2">{t(key + 'examples.' + criterion)}</Typography>
      <Typography component="code" variant="body2" sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>
        {examples[criterion]}
      </Typography>
    </Box>
    <TextField select label={t(key + 'scope')} value={conditional ? 'conditional' : 'all'}
      onChange={event => changeScope(event.target.value)}>
      <MenuItem value="all">{t(key + 'allRecords')}</MenuItem>
      <MenuItem value="conditional">{t(key + 'conditionalRecords')}</MenuItem>
    </TextField>
    {conditional && <TextField required multiline minRows={2} label={t('configurationEditor.xpath.fields.applyWhen')}
      error={issue === 'conditionRequired'} helperText={t(key + (issue === 'conditionRequired' ? 'conditionRequired' : 'conditionHint'))}
      value={condition} onChange={event => onChange({ configuration: {
        ...configuration, applyWhen: event.target.value.trim() ? event.target.value : undefined,
      } })} />}
    {namespacesSchema && typeof namespacesSchema === 'object' && <Form schema={namespacesSchema}
      uiSchema={{ 'ui:ObjectFieldTemplate': XPathNamespaces }} idPrefix="xpath-namespaces"
      validator={validator} translateString={translateFormString} transformErrors={translateFormErrors}
      formData={configuration.namespaces ?? {}} liveValidate showErrorList={false}
      onChange={({ formData }) => onChange({ configuration: { ...configuration, namespaces: formData } })}>
      <span />
    </Form>}
  </Stack>
}
