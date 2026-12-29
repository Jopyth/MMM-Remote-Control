const assert = require('node:assert/strict')
const { describe, test } = require('node:test')

const { alignDiffLines } = require('../../lib/backupManager.js')

describe('backupManager.alignDiffLines', () => {
  test('aligns unchanged lines around changed and inserted content', () => {
    const rows = alignDiffLines(
      ['alpha', 'old value', 'omega'],
      ['alpha', 'inserted', 'new value', 'omega'],
    )

    assert.deepEqual(rows, [
      { type: 'unchanged', before: 'alpha', after: 'alpha', beforeNumber: 1, afterNumber: 1 },
      { type: 'changed', before: 'old value', after: 'inserted', beforeNumber: 2, afterNumber: 2 },
      { type: 'added', before: null, after: 'new value', beforeNumber: null, afterNumber: 3 },
      { type: 'unchanged', before: 'omega', after: 'omega', beforeNumber: 3, afterNumber: 4 },
    ])
  })

  test('preserves removals with an empty right side', () => {
    assert.deepEqual(alignDiffLines(['alpha', 'remove', 'omega'], ['alpha', 'omega']), [
      { type: 'unchanged', before: 'alpha', after: 'alpha', beforeNumber: 1, afterNumber: 1 },
      { type: 'removed', before: 'remove', after: null, beforeNumber: 2, afterNumber: null },
      { type: 'unchanged', before: 'omega', after: 'omega', beforeNumber: 3, afterNumber: 2 },
    ])
  })
})
