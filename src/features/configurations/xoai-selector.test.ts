import { describe, expect, it } from 'vitest'
import { xoaiToXPath } from './xoai-selector'

describe('XOAI field paths', () => {
  const root = "/*[local-name()='metadata']"
  const title = root + "/*[local-name()='element' and @name='dc']/*[local-name()='element' and @name='title']"
  it('uses the same default value field, named fields, descendant wildcard and container marker as the core', () => {
    expect(xoaiToXPath('dc.title')).toBe(title + "//*[local-name()='field' and @name='value']")
    expect(xoaiToXPath('dc.title:value')).toBe(title + "/*[local-name()='field' and @name='value']")
    expect(xoaiToXPath('dc.title:language')).toBe(title + "/*[local-name()='field' and @name='language']")
    expect(xoaiToXPath('dc.title.*')).toBe(title + "//*[local-name()='element']/*[local-name()='field' and @name='value']")
    expect(xoaiToXPath('dc.title.*:lang')).toBe(title + "//*[local-name()='element']/*[local-name()='field' and @name='lang']")
    expect(xoaiToXPath('dc.title.$')).toBe(title)
  })
  it.each(['', 'dc..title', 'dc.title:', 'dc.$.title', "dc.title[1]"])('rejects invalid input %s', input => {
    expect(xoaiToXPath(input)).toBeUndefined()
  })
})
