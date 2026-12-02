import { useState } from 'react'
import ExpandMore from '@mui/icons-material/ExpandMore'
import { Accordion, AccordionDetails, AccordionSummary } from '@mui/material'
import type { ObjectFieldTemplateProps } from '@rjsf/utils'
import { useTranslation } from 'react-i18next'

export function XPathNamespaces(props: ObjectFieldTemplateProps) {
  const { t } = useTranslation()
  const { ObjectFieldTemplate } = props.registry.templates
  const [expanded, setExpanded] = useState(() => Object.keys(props.formData ?? {}).length > 0)
  return <Accordion disableGutters expanded={expanded} onChange={(_, open) => setExpanded(open)}>
    <AccordionSummary expandIcon={<ExpandMore />}>{t('configurationEditor.xpath.fields.namespaces')}</AccordionSummary>
    <AccordionDetails><ObjectFieldTemplate {...props} title="" /></AccordionDetails>
  </Accordion>
}
