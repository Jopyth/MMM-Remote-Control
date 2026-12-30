const assert = require('node:assert/strict')
const { after, before, describe, test } = require('node:test')
const express = require('express')

const apiModule = require('../../API/api.js')
const { WebSessionStore } = require('../../lib/webSession.js')

describe('API web session authentication', () => {
  let baseUrl
  let server

  before(async () => {
    const app = express()
    const context = {
      ...apiModule,
      apiKey: undefined,
      remotePassword: '123456',
      secureEndpoints: true,
      configOnHd: {
        modules: [{ module: 'MMM-Remote-Control', config: {} }],
        useHttps: false,
      },
      expressApp: app,
      initialized: true,
      webSessions: new WebSessionStore(),
      loginAttempts: new Map(),
      getApiKey: apiModule.getApiKey,
      answerGet(query, response) {
        response.status(200).json({ success: true, query })
      },
      async formatConfigWithBackup() {
        return { changed: true }
      },
    }

    apiModule.createApiRoutes.call(context)
    server = app.listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    const address = server.address()
    baseUrl = `http://127.0.0.1:${address.port}/api`
  })

  after(async () => {
    await new Promise(resolve => server.close(resolve))
  })

  test('requires a session for protected API routes', async () => {
    const response = await fetch(`${baseUrl}/config`)
    assert.equal(response.status, 403)
    const format = await fetch(`${baseUrl}/config/format`, { method: 'POST' })
    assert.equal(format.status, 403)
  })

  test('password login unlocks protected routes with an HttpOnly cookie', async () => {
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: '123456' }),
    })
    assert.equal(login.status, 200)
    const cookie = login.headers.get('set-cookie')
    assert.match(cookie, /^mmrc_session=/u)
    assert.match(cookie, /HttpOnly/iu)

    const protectedResponse = await fetch(`${baseUrl}/config`, {
      headers: { cookie: cookie.split(';', 1)[0] },
    })
    assert.equal(protectedResponse.status, 200)
    const format = await fetch(`${baseUrl}/config/format`, {
      method: 'POST',
      headers: { cookie: cookie.split(';', 1)[0] },
    })
    assert.deepEqual(await format.json(), { success: true, changed: true })
  })

  test('invalid credentials return a stable translation code', async () => {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'wrong-password' }),
    })
    const result = await response.json()

    assert.equal(response.status, 401)
    assert.equal(result.code, 'invalid-credential')
  })

  test('logout invalidates the web session', async () => {
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: '123456' }),
    })
    const cookie = login.headers.get('set-cookie').split(';', 1)[0]

    const logout = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { cookie },
    })
    assert.equal(logout.status, 200)

    const protectedResponse = await fetch(`${baseUrl}/config`, { headers: { cookie } })
    assert.equal(protectedResponse.status, 403)
  })
})
