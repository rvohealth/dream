import closestName from '../../../../../src/decorators/helpers/closestName.js'

describe('closestName', () => {
  const candidates = ['boolean', 'date', 'integer', 'null', 'number', 'string', 'time', 'timetz']

  it('returns the candidate a few edits away, allowing a third of the name’s length', () => {
    expect(closestName('interger', candidates)).toEqual('integer')
    expect(closestName('intergrrr', candidates)).toEqual('integer')
    expect(closestName('strng', candidates)).toEqual('string')
  })

  it('ignores case', () => {
    expect(closestName('String', candidates)).toEqual('string')
    expect(closestName('BOOLEAN', candidates)).toEqual('boolean')
  })

  it('allows one edit for a name shorter than six characters', () => {
    expect(closestName('dat', candidates)).toEqual('date')
    expect(closestName('num', candidates)).toBeNull()
  })

  it('returns the earlier candidate on a tie', () => {
    expect(closestName('timez', candidates)).toEqual('time')
  })

  it('returns null when no candidate is near', () => {
    expect(closestName('xyzzy', candidates)).toBeNull()
    expect(closestName('object', candidates)).toBeNull()
  })
})
