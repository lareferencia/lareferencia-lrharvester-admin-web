import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ContentCopyIcon from '@mui/icons-material/ContentCopyOutlined'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/EditOutlined'
import { Box, Checkbox, IconButton, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material'
import type { IconButtonProps } from '@mui/material'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { displayedQuantifier } from './editor-rules'
import type { Rule, RuleType } from '../../api/types'

export const selectionKey = (rule: Rule, index: number) => rule.id ? `saved-${rule.id}` : `draft-${index}`

type Props = {
  kind: 'validator' | 'transformer'
  rules: Rule[]
  types: RuleType[]
  errors: Record<number, string>
  busy: boolean
  canReorder: boolean
  selectedRule: number | null
  checked: Set<string>
  onToggle: (key: string) => void
  onToggleAll: (all: boolean) => void
  onMove: (index: number, direction: -1 | 1) => void
  onEdit: (index: number) => void
  onCopy?: (rule: Rule) => void
  onRemove: (index: number) => void
}

function RuleAction({ label, children, ...props }: IconButtonProps & { label: string; children: ReactNode }) {
  return <Tooltip title={label}><span>
    <IconButton size="small" aria-label={label} {...props}>{children}</IconButton>
  </span></Tooltip>
}

export function ConfigurationRulesTable({ kind, rules, types, errors, busy, canReorder, selectedRule, checked,
  onToggle, onToggleAll, onMove, onEdit, onCopy, onRemove }: Props) {
  const { t } = useTranslation()
  const label = (key: string) => t(`configurationEditor.${key}`)
  const validating = kind === 'validator'
  const selectedCount = rules.filter((rule, index) => checked.has(selectionKey(rule, index))).length

  return <Box sx={{ overflowX: 'auto' }}><Table size="small">
    <TableHead><TableRow>
      <TableCell padding="checkbox">
        <Checkbox size="small" disabled={busy || !rules.length} checked={rules.length > 0 && selectedCount === rules.length}
          indeterminate={selectedCount > 0 && selectedCount < rules.length} inputProps={{ 'aria-label': label('selection.all') }}
          onChange={(_, all) => onToggleAll(all)} />
      </TableCell>
      <TableCell>{validating ? '#' : label('executionOrder')}</TableCell>
      <TableCell>{label('name')}</TableCell>
      <TableCell>{label('type')}</TableCell>
      {validating && <><TableCell>{label('mandatory')}</TableCell><TableCell>{label('quantifier')}</TableCell></>}
      <TableCell align="right">{label('actions')}</TableCell>
    </TableRow></TableHead>
    <TableBody>{rules.map((rule, index) => {
      const key = selectionKey(rule, index)
      const name = rule.name || label('unnamed')
      const type = types.find(item => item.typeId === rule.typeId)
      const quantifier = displayedQuantifier(rule, type?.capabilities)
      return <TableRow key={key} hover selected={selectedRule === index || checked.has(key)}>
        <TableCell padding="checkbox">
          <Checkbox size="small" checked={checked.has(key)} disabled={busy} onChange={() => onToggle(key)}
            inputProps={{ 'aria-label': t('configurationEditor.selection.row', { name }) }} />
        </TableCell>
        <TableCell>{index + 1}</TableCell>
        <TableCell><Typography fontWeight={700}>{name}</Typography>
          {errors[index] && <Typography variant="caption" color="error">{label('incomplete')}</Typography>}
        </TableCell>
        <TableCell>{type?.name || label('unavailableType')}</TableCell>
        {validating && <><TableCell>{label(rule.mandatory ? 'yes' : 'no')}</TableCell>
          <TableCell>{quantifier ? t(`configurationEditor.quantifiers.${quantifier}`, { defaultValue: '—' }) : '—'}</TableCell></>}
        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
          <RuleAction label={label('moveUp')} disabled={busy || !canReorder || index === 0} onClick={() => onMove(index, -1)}><ArrowUpwardIcon fontSize="small" /></RuleAction>
          <RuleAction label={label('moveDown')} disabled={busy || !canReorder || index === rules.length - 1} onClick={() => onMove(index, 1)}><ArrowDownwardIcon fontSize="small" /></RuleAction>
          <RuleAction label={label('editRule')} disabled={busy} color="primary" onClick={() => onEdit(index)}><EditIcon fontSize="small" /></RuleAction>
          {onCopy && <RuleAction label={label('copy.title')} disabled={busy} onClick={() => onCopy(rule)}><ContentCopyIcon fontSize="small" /></RuleAction>}
          <RuleAction label={label('deleteRule')} disabled={busy} color="error" onClick={() => onRemove(index)}><DeleteIcon fontSize="small" /></RuleAction>
        </TableCell>
      </TableRow>
    })}
    {!rules.length && <TableRow><TableCell colSpan={validating ? 7 : 5} align="center">{label('noRules')}</TableCell></TableRow>}
    </TableBody>
  </Table></Box>
}
