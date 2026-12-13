import { Box, Button, Stack } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { ObjectFieldTemplateProps, OptionalDataControlsTemplateProps, UiSchema } from '@rjsf/utils'
import type { TFunction } from 'i18next'

export type EnrichmentField = {
  producer?: string
  source?: string
  property?: string
  destination?: string
  condition?: { property?: string; operator?: string; threshold?: number }
}
const prefix = 'configurationEditor.rows.'

function FieldLayout({ properties }: ObjectFieldTemplateProps) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 2fr' }, gap: 1.5 }}>
    {properties.map(({ name, content, hidden }) =>
      <Box key={name} hidden={hidden} sx={name === 'condition' ? { gridColumn: '1 / -1' } : undefined}>{content}</Box>)}
  </Box>
}

function ConditionLayout({ properties, optionalDataControl }: ObjectFieldTemplateProps) {
  return <Stack spacing={1} alignItems="flex-start">
    {optionalDataControl}
    {properties.length > 0 && <Box sx={{ width: '100%', display: 'grid', gap: 1,
      gridTemplateColumns: { xs: '1fr', sm: '2fr 2fr 1fr' } }}>
      {properties.map(({ name, content, hidden }) => <Box key={name} hidden={hidden}>{content}</Box>)}
    </Box>}
  </Stack>
}

function ConditionControl({ id, onAddClick, onRemoveClick }: OptionalDataControlsTemplateProps) {
  const { t } = useTranslation()
  if (!onAddClick && !onRemoveClick) return null
  return <Button id={id} type="button" size="small" onClick={onAddClick ?? onRemoveClick}>
    {t(prefix + (onAddClick ? 'addCondition' : 'removeCondition'))}
  </Button>
}

export function enrichmentRowsUi(schemaUi: UiSchema, t: TFunction, language: string): UiSchema {
  const number = new Intl.NumberFormat(language, { minimumFractionDigits: 2, maximumFractionDigits: 20 })
  function rowSummary(field?: EnrichmentField) {
    const { producer, source, property, destination, condition } = field ?? {}
    const origin = [producer, source, property && property !== 'value' ? property : undefined].filter(Boolean).join(' · ')
    const fieldLabel = destination && destination !== source ? [origin, destination].filter(Boolean).join(' → ') : origin
    const conditionLabel = !condition ? t(prefix + 'always')
      : typeof condition.threshold !== 'number' || !condition.property || !condition.operator ? t(prefix + 'whenCondition')
      : [condition.property === 'probability' ? 'P' : condition.property,
        condition.operator === 'eq' ? '=' : '≥', number.format(condition.threshold)].join(' ')
    return [fieldLabel || t(prefix + 'newField'), conditionLabel].join(' · ')
  }

  return {
    ...schemaUi,
    fields: {
      ...schemaUi.fields,
      'ui:title': t(prefix + 'fields'),
      'ui:options': { ...schemaUi.fields?.['ui:options'], orderable: false, addLabel: t(prefix + 'add') },
      items: (field?: EnrichmentField) => ({
        'ui:ObjectFieldTemplate': FieldLayout,
        'ui:options': { rowSummary },
        destination: { 'ui:placeholder': field?.source },
        condition: {
          'ui:ObjectFieldTemplate': ConditionLayout,
          'ui:OptionalDataControlsTemplate': ConditionControl,
          'ui:options': { enableOptionalDataFieldForType: ['object'], label: false },
          threshold: { 'ui:widget': 'updown', 'ui:options': { step: 'any' } },
        },
      }),
    },
  }
}
