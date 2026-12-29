const assert = require('node:assert/strict')
const { describe, test } = require('node:test')

const apiModule = require('../../API/api.js')
const { WebSessionStore } = require('../../lib/webSession.js')

function makeContext(overrides = {}) {
  return {
    ...apiModule,
    remotePassword: '123456',
    apiKey: undefined,
    secureEndpoints: true,
    webSessions: new WebSessionStore(),
    loginAttempts: new Map(),
    configOnHd: { basePath: '/', useHttps: false },
    ...overrides,
  }
}

function makeResponse() {
  const response = {
    statusCode: 200,
    headers: {},
    cookies: [],
    body: undefined,
  }
  response.set = (name, value) => { response.headers[name] = value }
  response.status = (code) => {
    response.statusCode = code
    return response
  }
  response.json = (body) => {
    response.body = body
    return response
  }
  response.cookie = (name, value, options) => {
    response.cookies.push({ name, value, options })
    return response
  }
  response.clearCookie = (name, options) => {
    response.cookies.push({ name, options, cleared: true })
    return response
  }
  return response
}

describe('web authentication', () => {
  test('uses the migration password when credentials are missing', () => {
    const context = makeContext({
      remotePassword: undefined,
      apiKey: undefined,
      secureEndpoints: true,
      configOnHd: {
        modules: [{ module: 'MMM-Remote-Control', config: {} }],
      },
    })

    context.getApiKey()

    assert.equal(context.isDefaultRemotePassword, true)
    assert.equal(context.remotePassword, '123456')
  })

  test('passwords shorter than six characters use the migration password', () => {
    const context = makeContext({
      remotePassword: undefined,
      apiKey: undefined,
      secureEndpoints: true,
      configOnHd: {
        modules: [{ module: 'MMM-Remote-Control', config: { remotePassword: '1234' } }],
      },
    })

    context.getApiKey()

    assert.equal(context.isDefaultRemotePassword, true)
    assert.equal(context.isInvalidRemotePassword, true)
    assert.equal(context.remotePassword, '123456')
  })

  test('configured password disables the migration warning', () => {
    const context = makeContext({
      remotePassword: undefined,
      apiKey: undefined,
      secureEndpoints: true,
      configOnHd: {
        modules: [{ module: 'MMM-Remote-Control', config: { remotePassword: '654321' } }],
      },
    })

    context.getApiKey()

    assert.equal(context.isDefaultRemotePassword, false)
    assert.equal(context.isInvalidRemotePassword, false)
    assert.equal(context.remotePassword, '654321')
  })

  test('explicit 123456 remains marked as the default password', () => {
    const context = makeContext({
      remotePassword: undefined,
      apiKey: undefined,
      secureEndpoints: true,
      configOnHd: {
        modules: [{ module: 'MMM-Remote-Control', config: { remotePassword: '123456' } }],
      },
    })

    context.getApiKey()

    assert.equal(context.isDefaultRemotePassword, true)
    assert.equal(context.remotePassword, '123456')
  })

  test('API key does not activate the migration password', () => {
    const context = makeContext({
      remotePassword: undefined,
      apiKey: undefined,
      secureEndpoints: true,
      configOnHd: {
        modules: [{ module: 'MMM-Remote-Control', config: { apiKey: 'external-secret' } }],
      },
    })

    context.getApiKey()

    assert.equal(context.isDefaultRemotePassword, false)
    assert.equal(context.remotePassword, undefined)
  })

  test('auth status exposes security state and localized UI text', () => {
    const context = makeContext({
      translation: { AUTH_UNLOCK: 'Localized unlock', TITLE: 'MagicMirror²' },
      configOnHd: { language: 'de', useHttps: false },
    })
    const response = makeResponse()

    context.handleSessionStatus({ headers: {}, query: {} }, response)

    assert.equal(response.body.secureEndpointsEnabled, true)
    assert.equal('acceptsApiKey' in response.body, false)
    assert.equal(response.body.language, 'de')
    assert.deepEqual(response.body.translations, { AUTH_UNLOCK: 'Localized unlock' })
    assert.equal('remotePassword' in response.body, false)
  })

  test('password login creates an HttpOnly session cookie', () => {
    const context = makeContext()
    const response = makeResponse()

    context.handleSessionLogin({ ip: '192.0.2.1', body: { credential: '123456' } }, response)

    assert.equal(response.statusCode, 200)
    assert.equal(response.body.success, true)
    assert.equal(response.cookies[0].name, 'mmrc_session')
    assert.equal(response.cookies[0].options.httpOnly, true)
    assert.equal(response.cookies[0].options.sameSite, 'strict')
    assert.equal(context.webSessions.isValid(response.cookies[0].value), true)
  })

  test('invalid credentials are limited to five attempts', () => {
    const context = makeContext()
    for (let index = 0; index < 5; index++) {
      context.handleSessionLogin({ ip: '192.0.2.2', body: { credential: 'wrong' } }, makeResponse())
    }

    const response = makeResponse()
    context.handleSessionLogin({ ip: '192.0.2.2', body: { credential: '123456' } }, response)

    assert.equal(response.statusCode, 429)
    assert.ok(Number(response.headers['Retry-After']) > 0)
  })

  test('session authenticates API requests', () => {
    const context = makeContext()
    const token = context.webSessions.create()
    const request = { headers: { cookie: `mmrc_session=${token}` }, query: {} }

    assert.equal(context.isRequestAuthenticated(request), true)
  })

  test('API key still authenticates external API requests', () => {
    const context = makeContext({ apiKey: 'external-secret' })
    const request = {
      headers: { authorization: 'Bearer external-secret' },
      query: {},
    }

    assert.equal(context.isRequestAuthenticated(request), true)
  })

  test('protected socket actions require a session', () => {
    const context = makeContext()
    const socket = {
      handshake: {
        address: '192.0.2.3',
        headers: {},
      },
    }

    assert.equal(context.isProtectedSocketNotification('REMOTE_ACTION'), true)
    assert.equal(context.isProtectedSocketNotification('NEW_CONFIG'), true)
    assert.equal(context.isProtectedSocketNotification('UNDO_CONFIG'), true)
    assert.equal(context.isSocketAuthenticated(socket), false)
  })

  test('local MagicMirror display may send trusted socket actions', () => {
    const context = makeContext()
    const socket = {
      handshake: {
        address: '127.0.0.1',
        headers: { referer: 'http://localhost:8080/' },
      },
    }

    assert.equal(context.isSocketAuthenticated(socket), true)
  })

  test('local remote page still requires a web session', () => {
    const context = makeContext()
    const socket = {
      handshake: {
        address: '127.0.0.1',
        headers: { referer: 'http://localhost:8080/remote.html' },
      },
    }

    assert.equal(context.isSocketAuthenticated(socket), false)
  })
})
