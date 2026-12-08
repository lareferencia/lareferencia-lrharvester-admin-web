import { useState } from 'react'
import { Autocomplete, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'

type Condition = { property: string; operator: string; threshold?: number }
type Field = { producer?: string; source?: string; property?: string; destination?: string; condition?: Condition }
type Props = {
  configuration: Record<string, unknown>; properties: Awaited<ReturnType<ApiClient['enrichmentProperties']>>
  change: (configuration: Record<string, unknown>) => void
}
const prefix = 'configurationEditor.rows.'
const unique = (values: string[]) => [...new Set(values)]
function Choice({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <Autocomplete freeSolo size="small" options={unique(options)} value={value}
    onInputChange={(_, text, reason) => { if (reason === 'input' || reason === 'clear') onChange(text) }}
    onChange={(_, text) => onChange(text ?? '')} renderInput={params => <TextField {...params} label={label} />} />
}

export function EnrichmentRows({ configuration, properties, change }: Props) {
  const { t, i18n } = useTranslation()
  const label = (name: string) => t(prefix + name)
  const fields = (configuration.fields ?? []) as Field[]
  const [open, setOpen] = useState<number>()
  const format = new Intl.NumberFormat(i18n.language, {minimumFractionDigits:2, maximumFractionDigits:20})
  return <Stack spacing={1}>
    <Typography variant="h6">{label('fields')}</Typography>
    {fields.map((field, index) => {
      const condition = field.condition
      const name = field.source ?? ''
      const prop = field.property || 'value'
      const dest = field.destination || name
      const options = properties.filter(p => p.producer === field.producer)
      const props = options.filter(p => p.target === name).map(p => p.property)
      const observed = condition?.property
      const literal = condition?.threshold
      const op = condition?.operator === 'eq' ? '=' : '≥'
      const conditionText = !condition ? label('always') : literal === undefined ? label('threshold') :
        (observed === 'probability' ? 'P' : observed) + ' ' + op + ' ' + format.format(literal)
      function update(next: Field) {
        change({...configuration, fields: fields.map((item, i) => i === index ? next : item)})
      }
      return <Box key={index} sx={{border:1,borderColor:'divider',borderRadius:1,p:1.5}}>
        <Stack direction={{xs:'column', sm:'row'}} gap={1} alignItems={{sm:'center'}}>
          <Box sx={{flex:1,minWidth:0,overflowWrap:'anywhere'}}>
            <Typography variant="subtitle2">{dest || label('newField')}</Typography>
            <Typography variant="caption" color="text.secondary">{[field.producer, name, prop].filter(Boolean).join(' · ')}</Typography>
          </Box>
          <Typography variant="body2">{conditionText}</Typography>
          <Button size="small" aria-expanded={open===index} onClick={()=>setOpen(open===index ? undefined : index)}>
            {label(open===index ? 'done' : 'edit')}
          </Button>
        </Stack>
        {open===index && <Stack spacing={1.5} mt={2}>
          <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'1fr 2fr'},gap:1.5}}>
            <Choice label={label('producer')} value={field.producer ?? ''} options={properties.map(p=>p.producer)} onChange={producer=>update({...field,producer})}/>
            <Choice label={label('source')} value={name} options={options.map(p=>p.target)} onChange={source=>update({...field,source,destination:dest===name ? source : dest})}/>
            <Choice label={label('property')} value={field.property ?? 'value'} options={['value',...props]} onChange={property=>update({...field,property})}/>
            <TextField size="small" label={label('destination')} value={field.destination ?? ''} placeholder={name} onChange={e=>update({...field,destination:e.target.value})}/>
          </Box>
          <Stack direction={{xs:'column',sm:'row'}} spacing={1}>
            <TextField select size="small" label={label('when')} value={condition?'if':'always'} onChange={e=>update({...field, condition:e.target.value==='if' ? {property:'probability', operator:'gte', threshold:0.7} : undefined})}>
              <MenuItem value="always">{label('always')}</MenuItem><MenuItem value="if">{label('whenCondition')}</MenuItem>
            </TextField>
            {condition && <>
              <Box sx={{minWidth:140}}><Choice label={label('measure')} value={condition.property} options={['probability','advantage',...props]} onChange={property=>update({...field, condition:{...condition,property}})}/></Box>
              <TextField select size="small" label={label('operator')} value={condition?.operator} onChange={e=>update({...field,condition:{...condition,operator:e.target.value}})}>
                <MenuItem value="gte">≥</MenuItem><MenuItem value="eq">=</MenuItem>
              </TextField>
              <TextField size="small" type="number" label={label('threshold')} value={literal ?? ''} slotProps={{htmlInput:{step:'any'}}}
                onChange={e=>update({...field,condition:{...condition,threshold:e.target.value === '' ? undefined : Number(e.target.value)}})}/>
            </>}
          </Stack>
          <Button size="small" color="error" sx={{alignSelf:'start'}} onClick={()=>{
            change({...configuration,fields:fields.filter((_,i)=>i!==index)})
            setOpen(undefined)
          }}>{label('remove')}</Button>
        </Stack>}
      </Box>
    })}
    <Button sx={{alignSelf:'start'}} onClick={()=>{
      change({...configuration,fields:[...fields,{producer:'',source:'',property:'value'}]})
      setOpen(fields.length)
    }}>{label('add')}</Button>
  </Stack>
}
