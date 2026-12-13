import type { ComponentType, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Form from '@rjsf/mui'
import validator from '@rjsf/validator-ajv8'
import type { Experimental_DefaultFormStateBehavior, FormContextType, RJSFSchema, UiSchema } from '@rjsf/utils'
import type { TFunction } from 'i18next'
import type { ApiClient } from '../../api/client'
import type { Rule, RuleType } from '../../api/types'
import { translateFormErrors, translateFormString } from '../../i18n/forms'
import { ruleListTemplates } from './CompactRuleList'
import { EnrichmentReference } from './EnrichmentReference'
import { enrichmentRowsUi } from './EnrichmentRows'
import { OccurrenceSelectorWidget } from './OccurrenceSelector'
import { XPathNamespaces } from './XPathNamespaces'

export type SuggestionProviderProps = {
  client: ApiClient
  rule: Rule
  uiSchema: UiSchema
  children: (uiSchema: UiSchema, formContext?: FormContextType) => ReactNode
}

function DefaultSuggestions({ children, uiSchema }: SuggestionProviderProps) {
  return children(uiSchema)
}

const suggestionProviders = new Map<string, ComponentType<SuggestionProviderProps>>([
  ['enrichment-sqlite', EnrichmentReference],
])
const templates = new Map<string, {
  ui: (base: UiSchema, t: TFunction, language: string) => UiSchema
  defaultFormState?: Experimental_DefaultFormStateBehavior
}>([
  ['enrichment-field-rows', {
    ui: enrichmentRowsUi,
    // Preserve absence of optional objects when RJSF resolves nested defaults.
    defaultFormState: { emptyObjectFields: 'skipDefaults' },
  }],
])

export function SchemaRuleForm({ client, rule, type, change }: {
  client: ApiClient; rule: Rule; type: RuleType; change: (configuration: Record<string, unknown>) => void
}) {
  const { t, i18n } = useTranslation()
  const template = templates.get(String(type.schema['x-editor-template'] ?? ''))
  const Suggestions = suggestionProviders.get(String(type.schema['x-editor-suggestions'] ?? '')) ?? DefaultSuggestions
  const { occurrenceSelector, elementSelector } = type.capabilities ?? {}
  const baseUi = {
    ...type.uiSchema,
    ...(occurrenceSelector && { expression: { 'ui:widget': OccurrenceSelectorWidget } }),
    ...((occurrenceSelector || elementSelector) && { namespaces: { 'ui:ObjectFieldTemplate': XPathNamespaces } }),
  }
  const uiSchema = template?.ui(baseUi, t, i18n.language) ?? baseUi
  return <Suggestions client={client} rule={rule} uiSchema={uiSchema}>
    {(resolvedUi, formContext) => <Form schema={type.schema as RJSFSchema} uiSchema={resolvedUi}
      formContext={formContext} templates={ruleListTemplates} validator={validator}
      experimental_defaultFormStateBehavior={template?.defaultFormState}
      translateString={translateFormString} transformErrors={translateFormErrors} formData={rule.configuration}
      liveValidate showErrorList={false} onChange={event => change(event.formData ?? {})}>
      <span />
    </Form>}
  </Suggestions>
}
