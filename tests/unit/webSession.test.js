const assert = require('node:assert/strict')
const { describe, test } = require('node:test')

const {
  DEFAULT_SESSION_COOKIE,
  WebSessionStore,
  parseCookies,
  isSecureEqual,
} = require('../../lib/webSession.js')

describe('webSession', () => {
  test('compares credentials without accepting mismatches', () => {
    assert.equal(isSecureEqual('123456', '123456'), true)
    assert.equal(isSecureEqual('123456', '123457'), false)
    assert.equal(isSecureEqual('123', '1234'), false)
  })

  test('parses cookie values', () => {
    assert.deepEqual(parseCookies('first=one; mmrc_session=secret%20value'), {
      first: 'one',
      mmrc_session: 'secret value',
    })
  })

  test('creates and expires authenticated sessions', () => {
    let now = 1000
    const store = new WebSessionStore({ lifetime: 100, now: () => now })
    const token = store.create()

    assert.equal(store.isAuthenticated({
      headers: { cookie: `${DEFAULT_SESSION_COOKIE}=${token}` },
    }), true)

    now += 100
    assert.equal(store.isAuthenticated({
      headers: { cookie: `${DEFAULT_SESSION_COOKIE}=${token}` },
    }), false)
  })

  test('destroys a session token', () => {
    const store = new WebSessionStore()
    const token = store.create()

    store.destroy(token)

    assert.equal(store.isValid(token), false)
  })
})
