import { createContext, isValidElement, useContext, useEffect, useRef, useState } from 'react'
import { Box, Button, Stack, TextField, Typography } from '@mui/material'
import { visuallyHidden } from '@mui/utils'
import ExpandMore from '@mui/icons-material/ExpandMore'
import { Templates } from '@rjsf/mui'
import { getTemplate, getUiOptions, toErrorList, type ArrayFieldTemplateProps, type ArrayFieldItemTemplateProps, type FieldProps } from '@rjsf/utils'
import { useTranslation } from 'react-i18next'

const pageSize = 10
const prefix = 'configurationEditor.list.'
const RowContext = createContext({ filtered: false, newRow: false })

function searchableValues(value: unknown): string {
  if (value == null) return ''
  return typeof value === 'object' ? Object.values(value).map(searchableValues).join(' ') : String(value)
}

function CompactList(props: ArrayFieldTemplateProps) {
  const { t } = useTranslation()
  const { items, fieldPathId, schema, formData, registry, uiSchema, title, required, optionalDataControl } = props
  const options = getUiOptions(uiSchema)
  const Title = getTemplate('ArrayFieldTitleTemplate', registry, options)
  const Description = getTemplate('ArrayFieldDescriptionTemplate', registry, options)
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const pendingIndex = useRef<number | null>(null)
  const [addedKey, setAddedKey] = useState<string | null>(null)
  const query = filter.trim().toLocaleLowerCase()
  const rows = items.map((item, index) => ({ item, index })).filter(({ item, index }) =>
    !query || item.key === focusedKey || searchableValues(formData?.[index]).toLocaleLowerCase().includes(query))
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1)
  const current = Math.min(page, last)
  useEffect(() => {
    const index = pendingIndex.current
    if (index != null && items[index]) {
      setAddedKey(String(items[index].key))
      pendingIndex.current = null
    }
  }, [items])

  function add() {
    pendingIndex.current = items.length
    setFilter('')
    setPage(Math.floor(items.length / pageSize))
    props.onAddClick()
  }

  return <Stack spacing={1} className={props.className}>
    <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
      <Title {...{ registry, schema, uiSchema, fieldPathId, required, optionalDataControl }} title={options.title ?? title} />
      <Typography variant="caption" color="text.secondary">{t(prefix + 'total', { count: items.length })}</Typography>
    </Stack>
    <Description {...{ registry, schema, uiSchema, fieldPathId }} description={options.description ?? schema.description} />
    {(items.length > pageSize || filter) && <TextField size="small" type="search" label={t(prefix + 'filter')} value={filter}
      onChange={event => { setFilter(event.target.value); setPage(0) }} />}
    {query && !rows.length && <Typography variant="body2">{t(prefix + 'empty')}</Typography>}
    <Box>
      {rows.slice(current * pageSize, (current + 1) * pageSize).map(({ item }) =>
        <Box key={item.key} onFocusCapture={() => { setFocusedKey(String(item.key)); setAddedKey(null) }}
          onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedKey(null) }}>
          <RowContext.Provider value={{ filtered: Boolean(query), newRow: item.key === addedKey }}>{item}</RowContext.Provider>
        </Box>)}
    </Box>
    <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
      {props.canAdd && <Button size="small" variant="outlined" disabled={props.readonly || props.disabled} onClick={add}>{options.addLabel ?? t(prefix + 'add')}</Button>}
      {last > 0 && <>
        <Button size="small" disabled={!current} onClick={() => setPage(current - 1)}>{t(prefix + 'previous')}</Button>
        <Typography variant="caption">{current + 1} / {last + 1}</Typography>
        <Button size="small" disabled={current === last} onClick={() => setPage(current + 1)}>{t(prefix + 'next')}</Button>
      </>}
    </Stack>
  </Stack>
}

function CompactRow({ children, buttonsProps, registry, schema, uiSchema, index, totalItems, hasToolbar }: ArrayFieldItemTemplateProps) {
  const { t } = useTranslation()
  const { filtered, newRow } = useContext(RowContext)
  const [open, setOpen] = useState(totalItems === 1)
  const container = useRef<HTMLDivElement>(null)
  const structured = schema.type === 'object' || Boolean(schema.properties)
  const plainText = schema.type === 'string' && !schema.format && !schema.enum && !getUiOptions(uiSchema).widget
  const field = isValidElement<FieldProps>(children) ? children.props : undefined
  const data = field?.formData
  const keys = Object.keys(schema.properties ?? {})
  const options = getUiOptions(uiSchema)
  const customSummary = typeof options.rowSummary === 'function'
  const summary = customSummary ? options.rowSummary(data)
    : keys.map(key => searchableValues(data?.[key])).filter(Boolean).join(keys.length === 2 ? ' → ' : ' · ')
  const invalid = field?.errorSchema && toErrorList(field.errorSchema).length > 0
  const Buttons = getTemplate('ArrayFieldItemButtonsTemplate', registry, options)
  useEffect(() => {
    if (newRow) {
      setOpen(true)
      const frame = requestAnimationFrame(() => container.current?.querySelector<HTMLElement>('input:not([type="hidden"]),textarea,select,[role="combobox"]')?.focus())
      return () => cancelAnimationFrame(frame)
    }
  }, [newRow])
  const label = summary || t(prefix + 'entry', { number: index + 1 })
  return <Box ref={container} sx={{ borderBottom: plainText ? 0 : 1, borderColor: 'divider', py: plainText ? 1 : 0.75 }}>
    <Stack direction="row" alignItems="center" gap={{ xs: 0.75, sm: 1.5 }}>
      {plainText && <Typography aria-hidden="true" variant="body2" color="text.secondary"
        sx={{ minWidth: '2ch', textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{index + 1}.</Typography>}
      {structured ? <Button aria-expanded={open} onClick={() => setOpen(!open)} title={label}
        startIcon={<ExpandMore sx={{ transform: open ? 'none' : 'rotate(-90deg)' }} />}
        sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', color: invalid ? 'error.main' : 'text.primary' }}>
        <Typography component="span" variant="body2" noWrap={!customSummary}
          sx={customSummary ? { textAlign: 'left', overflowWrap: 'anywhere' } : undefined}>{label}{invalid && ' · ' + t(prefix + 'error')}</Typography>
      </Button> : <Box sx={{ flex: 1, minWidth: 0, ...(plainText && {
        // Keep the generated label as the input's accessible name.
        '& .MuiInputLabel-root': visuallyHidden,
        '& .MuiOutlinedInput-notchedOutline legend': { maxWidth: 0 },
      }) }}>{children}</Box>}
      {hasToolbar && <Box sx={{ display: 'flex', flexShrink: 0, gap: { sm: 0.5 }, '& button': { minWidth: 0, p: 0.5 } }}>
        <Buttons {...buttonsProps} hasMoveUp={!filtered && buttonsProps.hasMoveUp} hasMoveDown={!filtered && buttonsProps.hasMoveDown} />
      </Box>}
    </Stack>
    {structured && open && <Box sx={{ px: 1, py: 1 }}>{children}</Box>}
  </Box>
}

export const ruleListTemplates = {
  ArrayFieldTemplate: (props: ArrayFieldTemplateProps) => {
    // Tuple schemas can mix unrelated field types at fixed positions.
    if (Array.isArray(props.schema.items)) {
      const Default = Templates.ArrayFieldTemplate!
      return <Default {...props} />
    }
    return <CompactList {...props} />
  },
  ArrayFieldItemTemplate: CompactRow,
}
