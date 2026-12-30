/* global Module */

/*
 * MagicMirror²
 * Module Extension: Remote Control API
 *
 * By shbatm
 * MIT Licensed.
 */

const path = require('node:path')
const { randomUUID } = require('node:crypto')
const express = require('express')
const backupManager = require('../lib/backupManager.js')
const {
  DEFAULT_SESSION_COOKIE,
  DEFAULT_SESSION_LIFETIME,
  isSecureEqual,
} = require('../lib/webSession.js')

/**
 * Register backup management routes.
 * @param {object} api API context with an Express router
 * @returns {void}
 */
function registerBackupRoutes(api) {
  api.expressRouter.get('/backups', async (_request, response) => {
    try {
      response.json({ success: true, data: await backupManager.listBackups() })
    }
    catch (error) {
      response.status(500).json({ success: false, message: error.message })
    }
  })
  api.expressRouter.get('/backups/:id/diff', async (request, response) => {
    const id = Number(request.params.id)
    if (!Number.isSafeInteger(id) || id < 1 || id >= 31) {
      response.status(400).json({ success: false, message: 'Invalid backup id.' })
      return
    }
    try {
      response.json({ success: true, diff: await backupManager.getBackupDiff(id) })
    }
    catch (error) {
      response.status(error.code === 'ENOENT' ? 404 : 500).json({ success: false, message: error.message })
    }
  })
  api.expressRouter.patch('/backups/:id', async (request, response) => {
    const id = Number(request.params.id)
    if (!Number.isSafeInteger(id) || id < 1 || id >= 31) {
      response.status(400).json({ success: false, message: 'Invalid backup id.' })
      return
    }
    try {
      const metadata = await backupManager.updateBackupMetadata(id, request.body ?? {})
      response.json({ success: true, data: { id, ...metadata } })
    }
    catch (error) {
      response.status(error.code === 'ENOENT' ? 404 : 500).json({ success: false, message: error.message })
    }
  })
}

const getActions = (handler) => {
  const content = typeof handler === 'function'
    ? Function.prototype.toString.call(handler)
    : (typeof handler === 'string'
        ? handler
        : '')
  const re = /notification ===? (?:"|')([A-Z_-]+?)(?:"|')|case (?:"|')([A-Z_-]+)(?:"|')/g
  const availableActions = new Set()
  for (const match of content.matchAll(re)) {
    const n = match[1] ?? match[2]
    if (n && ![
      'ALL_MODULES_STARTED',
      'DOM_OBJECTS_CREATED',
      'KEYPRESS',
      'MODULE_DOM_CREATED',
      'KEYPRESS_MODE_CHANGED',
      'USER_PRESENCE',
    ].includes(n)) {
      availableActions.add(n)
    }
  }
  return [...availableActions]
}

/**
 * Registers color-related API routes (zoom, background color, font color).
 * Extracted to keep createApiRoutes within line limits.
 * @param {object} router - Express router
 * @param {object} context - API context (for executeQuery)
 */
function registerColorRoutes(router, context) {
  router.route(['/zoom/:setting'])
    .get((request, response) => {
    // Only allow numeric settings, otherwise return 400
      if (!(/^\d+$/).test(request.params.setting)) {
        return response.status(400).json({ success: false, message: 'Invalid zoom setting, must be a number (30-200)' })
      }
      context.executeQuery({ action: 'ZOOM', value: request.params.setting }, response)
    })

  router.route(['/backgroundcolor/:color'])
    .get((request, response) => {
      const { color } = request.params
      if (color === 'reset') {
        return context.executeQuery({ action: 'BACKGROUND_COLOR', value: '' }, response)
      }
      if (!(/^[\da-f]{6}$/i).test(color)) {
        return response.status(400).json({ success: false, message: 'Invalid color, use rrggbb hex format or \'reset\'' })
      }
      context.executeQuery({ action: 'BACKGROUND_COLOR', value: `#${color}` }, response)
    })

  router.route(['/fontcolor/:color'])
    .get((request, response) => {
      const { color } = request.params
      if (color === 'reset') {
        return context.executeQuery({ action: 'FONT_COLOR', value: '' }, response)
      }
      if (!(/^[\da-f]{6}$/i).test(color)) {
        return response.status(400).json({ success: false, message: 'Invalid color, use rrggbb hex format or \'reset\'' })
      }
      context.executeQuery({ action: 'FONT_COLOR', value: `#${color}` }, response)
    })
}

module.exports = {

  /*
   * getApiKey
   * Middleware method for ExpressJS to check if an API key is provided.
   * Only checks for an API key if one is defined in the module's config section.
   */
  getApiKey() {
    const thisConfig = this.configOnHd?.modules?.find(x => x.module === 'MMM-Remote-Control')
    if (thisConfig === undefined || !('config' in thisConfig)) {
      return
    }

    this.apiKey = 'apiKey' in thisConfig.config && thisConfig.config.apiKey !== '' ? thisConfig.config.apiKey : undefined
    const rawPassword = 'remotePassword' in thisConfig.config && thisConfig.config.remotePassword !== ''
      ? String(thisConfig.config.remotePassword)
      : undefined
    this.isInvalidRemotePassword = Boolean(rawPassword && rawPassword.length < 6)
    const configuredPassword = this.isInvalidRemotePassword ? undefined : rawPassword
    this.secureEndpoints = 'secureEndpoints' in thisConfig.config && !thisConfig.config.secureEndpoints ? false : true
    const migrationPassword = !this.apiKey && this.secureEndpoints ? '123456' : undefined
    this.remotePassword = configuredPassword ?? migrationPassword
    this.isDefaultRemotePassword = this.remotePassword === '123456'
  },

  getSessionToken(request) {
    return this.webSessions?.tokenFromRequest(request)
  },

  isSessionAuthenticated(request) {
    return Boolean(this.webSessions?.isAuthenticated(request))
  },

  isApiKeyAuthenticated(request) {
    if (!this.apiKey) return false
    const authorization = request.headers?.authorization
    const headerMatch = /^(?:apiKey|Bearer)\s+(.+)$/iu.exec(authorization ?? '')
    return isSecureEqual(headerMatch?.[1], this.apiKey) || isSecureEqual(request.query?.apiKey, this.apiKey)
  },

  requiresAuthentication() {
    return this.secureEndpoints !== false || Boolean(this.apiKey) || Boolean(this.remotePassword)
  },

  isRequestAuthenticated(request) {
    return this.isSessionAuthenticated(request) || this.isApiKeyAuthenticated(request)
  },

  isLocalDisplaySocket(socket) {
    const address = socket.handshake?.address ?? ''
    const isLoopback = address === '127.0.0.1' || address === '::1' || address.endsWith('127.0.0.1')
    const referer = socket.handshake?.headers?.referer
    if (!isLoopback || typeof referer !== 'string') return false
    try {
      const pathname = new URL(referer).pathname.replace(/\/index\.html$/u, '/')
      const basePath = this.configOnHd?.basePath || '/'
      return pathname === basePath || pathname === `${basePath.replace(/\/$/u, '')}/`
    }
    catch {
      return false
    }
  },

  isSocketAuthenticated(socket) {
    return this.isLocalDisplaySocket(socket)
      || this.isSessionAuthenticated({ headers: socket.handshake?.headers })
  },

  isProtectedSocketNotification(notification) {
    return ['REMOTE_ACTION', 'NEW_CONFIG', 'UNDO_CONFIG'].includes(notification)
  },

  installSocketAuthorization() {
    if (!this.io) return
    this.io.of(this.name).on('connection', (socket) => {
      socket.use(([notification], next) => {
        const isAuthorized = !this.requiresAuthentication()
          || !this.isProtectedSocketNotification(notification)
          || this.isSocketAuthenticated(socket)
        next(isAuthorized ? undefined : new Error('Unauthorized: Remote Control session required.'))
      })
    })
  },

  getLoginAttempt(request) {
    const key = request.ip || request.socket?.remoteAddress || 'unknown'
    const now = Date.now()
    const previous = this.loginAttempts?.get(key)
    return !previous || previous.resetAt <= now
      ? { key, count: 0, resetAt: now + 15 * 60 * 1000 }
      : { key, ...previous }
  },

  recordLoginAttempt(attempt, isSuccess) {
    if (isSuccess) {
      this.loginAttempts.delete(attempt.key)
      return
    }
    this.loginAttempts.set(attempt.key, {
      count: attempt.count + 1,
      resetAt: attempt.resetAt,
    })
  },

  handleSessionStatus(request, response) {
    response.json({
      required: this.requiresAuthentication(),
      authenticated: this.isRequestAuthenticated(request),
      acceptsRemotePassword: Boolean(this.remotePassword),
      defaultRemotePassword: this.isDefaultRemotePassword,
      invalidRemotePassword: this.isInvalidRemotePassword,
      secureEndpointsEnabled: this.secureEndpoints !== false,
      language: this.configOnHd?.language || 'en',
      translations: Object.fromEntries(Object.entries(this.translation ?? {})
        .filter(([key]) => key.startsWith('AUTH_'))),
    })
  },

  handleSessionLogin(request, response) {
    const attempt = this.getLoginAttempt(request)
    if (attempt.count >= 5) {
      const retryAfter = Math.ceil((attempt.resetAt - Date.now()) / 1000)
      response.set('Retry-After', String(retryAfter))
      response.status(429).json({ success: false, message: 'Too many login attempts.' })
      return
    }

    const credential = String(request.body?.credential ?? '')
    const passwordMatches = Boolean(this.remotePassword) && isSecureEqual(credential, this.remotePassword)
    if (!passwordMatches) {
      this.recordLoginAttempt(attempt, false)
      response.status(401).json({ success: false, code: 'invalid-credential', message: 'Invalid credential.' })
      return
    }

    this.recordLoginAttempt(attempt, true)
    const token = this.webSessions.create()
    response.cookie(DEFAULT_SESSION_COOKIE, token, {
      httpOnly: true,
      maxAge: DEFAULT_SESSION_LIFETIME,
      sameSite: 'strict',
      secure: Boolean(this.configOnHd?.useHttps),
    })
    response.json({ success: true })
  },

  handleSessionLogout(request, response) {
    this.webSessions.destroy(this.getSessionToken(request))
    response.clearCookie(DEFAULT_SESSION_COOKIE, {
      httpOnly: true,
      sameSite: 'strict',
      secure: Boolean(this.configOnHd?.useHttps),
    })
    response.json({ success: true })
  },

  /*
   * getExternalApiByGuessing()
   * This method is called when an API call is made to /module or /modules
   * It checks if a string is a Module Name or an Instance Name and returns
   * the actual Module Name
   *
   * @updates this.externalApiRoutes
   */
  getExternalApiByGuessing() {
    if (!this.configOnHd) { return }

    const skippedModules = new Set(['clock', 'compliments', 'MMM-Remote-Control'])
    const activeModules = this.configOnHd.modules.filter(module__ => !skippedModules.has(module__.module))

    for (const module_ of activeModules) {
      if (Object.hasOwn(this.externalApiRoutes, module_.module)) { continue }

      try {
        const moduleActions = getActions(Module.notificationHandler?.[module_.module])

        if (moduleActions.length > 0) {
          const actionsGuess = {}

          for (const a of moduleActions) {
            const key = a.replaceAll(/[-_]/g, '').toLowerCase()
            if (key) {
              actionsGuess[key] = { notification: a, guessed: true }
            }
          }

          this.externalApiRoutes[module_.module] = {
            module: module_.module,
            path: module_.module.replaceAll('MMM-', '').replaceAll('-', '').toLowerCase(),
            actions: actionsGuess,
          }
        }
      }
      catch (error) {
        console.warn(`getExternalApiByGuessing failed for ${module_.module}: ${error.message}`)
      }
    }

    this.updateModuleApiMenu()
  },

  isPublicDefaultsRequest(request) {
    return request.method === 'GET' && /^\/module\/[^/]+\/defaults$/iu.test(request.path)
  },

  createApiRoutes() {
    this.getApiKey()

    this.expressApp.use(express.urlencoded({ extended: true }))
    this.expressApp.use(express.json())

    this.expressApp.use('/api/docs', express.static(path.join(__dirname, '../docs'))) // Docs without apikey

    this.expressRouter = express.Router()

    // Route for testing the api at http://mirror:8080/api/test
    this.expressRouter.route(['/test', '/']) // Test without apiKey
      .get((request, response) => {
        response.json({ success: true, initialized: Boolean(this.initialized) })
      })

    this.expressRouter.get('/auth/status', (request, response) => this.handleSessionStatus(request, response))
    this.expressRouter.post('/auth/login', (request, response) => this.handleSessionLogin(request, response))
    this.expressRouter.post('/auth/logout', (request, response) => this.handleSessionLogout(request, response))

    /*
     * Check for authorization if apiKey is defined in the config.
     * Can be passed as a header "Authorization: apiKey YOURAPIKEY" or "Authorization: Bearer YOURAPIKEY"
     * or can be passed in the url ?apiKey=YOURAPIKEY
     */
    this.expressRouter.use((request, response, next) => {
      const requiresAuthentication = this.requiresAuthentication?.()
        ?? (this.secureEndpoints !== false || Boolean(this.apiKey) || Boolean(this.remotePassword))
      const isAuthenticated = this.isRequestAuthenticated?.(request)
        ?? (Boolean(this.apiKey) && isSecureEqual(request.query?.apiKey, this.apiKey))
      const isPublicDefaultsRequest = this.isPublicDefaultsRequest?.(request) ?? false
      if (requiresAuthentication && !isPublicDefaultsRequest && !isAuthenticated) {
        const hasSuppliedKey = Boolean(request.headers?.authorization || request.query?.apiKey)
        return response.status(hasSuppliedKey ? 401 : 403).json({
          success: false,
          message: hasSuppliedKey ? 'Unauthorized: Invalid API key.' : 'Forbidden: Remote Control authentication required.',
        })
      }

      // Check for correct Content-Type header (skip check if no content-type is set):
      if (request.method === 'POST' && request.headers['content-type'] && !request.is('application/json')) {
        response.status(400).json({ success: false, message: 'Incorrect content-type, must be \'application/json\'' })
        return
      }

      next() // make sure we go to the next routes and don't stop here
    })

    registerBackupRoutes(this)

    this.expressRouter.route([
      '/saves',
      '/classes',
      '/module/installed',
      '/module/available',
      '/brightness',
      '/translations',
      '/mmUpdateAvailable',
      '/config',
    ]).get((request, response) => {
      let r = request.path.slice(1)
      r = r.replace(/\/([a-z])/i, v => v.slice(1).toUpperCase()).replace('/', '')
      this.answerGet({ data: r }, response)
    })

    let route = [
      '/refresh{/:delayed}',
      '/shutdown{/:delayed}',
      '/reboot{/:delayed}',
      '/restart{/:delayed}',
      '/save',
      '/minimize',
      '/togglefullscreen',
      '/devtools',
    ]

    this.expressRouter.route(route)
      .get((request, response) => {
        const r = request.path.split('/', 2)[1].toUpperCase()
        this.executeQuery(this.checkDelay({ action: r }, request), response)
      })

    this.expressRouter.route('/classes/:value')
      .get((request, response) => {
        const remoteControlConfig = this.configOnHd?.modules?.find(m => m.module === 'MMM-Remote-Control')?.config
        const configuredClasses = remoteControlConfig?.classes

        if (!configuredClasses || typeof configuredClasses !== 'object') {
          response.status(400).json({ success: false, message: 'No classes configured. Use /api/classes to inspect available values.' })
          return
        }

        const className = decodeURIComponent(request.params.value)

        if (!Object.hasOwn(configuredClasses, className)) {
          response.status(400).json({ success: false, message: `Invalid value ${className} provided in request. Use /api/classes to see actual values` })
          return
        }

        this.executeQuery({ action: 'MANAGE_CLASSES', payload: { classes: className } }, response)
      })

    this.expressRouter.route('/command/:value')
      .get((request, response) => {
        this.executeQuery({ action: 'COMMAND', command: request.params.value }, response)
      })

    route = '/userpresence{/:value}'
    this.expressRouter.route(route)
      .get((request, response) => {
        if (request.params.value) {
          if (request.params.value === 'true' || request.params.value === 'false') {
            this.executeQuery({ action: 'USER_PRESENCE', value: request.params.value === 'true' }, response)
          }
          else {
            response.status(400).json({ success: false, message: `Invalid value ${request.params.value} provided in request. Must be true or false.` })
          }
        }
        else {
          this.answerGet({ data: 'userPresence' }, response)
        }
      })

    route = '/update{/:moduleName}'
    this.expressRouter.route(route)
      .get((request, response) => {
        if (!request.params.moduleName) { return this.answerGet({ data: 'mmUpdateAvailable' }, response) }
        switch (request.params.moduleName) {
          case 'mm': case 'MM': this.answerGet({ data: 'mmUpdateAvailable' }, response); break

          case 'rc': case 'RC': this.updateModule('MMM-Remote-Control', response); break

          default: this.updateModule(request.params.moduleName, response); break
        }
      })

    this.expressRouter.route('/install')
      .get((request, response) => {
        response.status(400).json({ success: false, message: 'Invalid method, use POST' })
      })
      .post((request, response) => {
        if (request.body !== undefined && 'url' in request.body) {
          this.installModule(request.body.url, response)
        }
        else {
          response.status(400).json({ success: false, message: 'Invalid URL provided in request body' })
        }
      })

    this.expressRouter.post('/config/format', async (_request, response) => {
      try {
        response.json({ success: true, ...(await this.formatConfigWithBackup()) })
      }
      catch (error) {
        response.status(500).json({ success: false, message: error.message })
      }
    })

    // edit config, payload is completely new config object with your changes(edits).
    this.expressRouter.route('/config/edit')
      .get((request, response) => {
        response.status(400).json({ success: false, message: 'Invalid method, use POST' })
      })
      .post((request, response) => {
        if (request.body !== undefined && 'payload' in request.body) {
          this.answerPost({ data: 'config' }, { body: request.body.payload }, response)
        }
        else {
          response.status(400).json({ success: false, message: 'Invalid URL provided in request body' })
        }
      })
    // edit config

    route = '/notification/:notification{/:p}{/:delayed}'
    this.expressRouter.route(route)
      .get((request, response) => {
        this.answerNotifyApi(request, response)
      })
      .post((request, response) => {
        request.params = {
          ...request.params,
          ...request.body,
        }
        this.answerNotifyApi(request, response)
      })

    route = '/module{/:moduleName}{/:action}{/:delayed}'
    this.expressRouter.route(route)
      .get((request, response) => {
        this.answerModuleApi(request, response)
      })
      .post((request, response) => {
        request.params = {
          ...request.params,
          ...request.body,
        }
        this.answerModuleApi(request, response)
      })

    route = '/monitor{/:action}{/:delayed}'
    this.expressRouter.route(route)
      .get((request, response) => {
        if (!request.params.action) { request.params.action = 'STATUS' }
        const actionName = request.params.action.toUpperCase()
        this.executeQuery(this.checkDelay({ action: `MONITOR${actionName}` }, request), response)
      })
      .post((request, response) => {
        let actionName = 'STATUS'
        if (request.body !== undefined && 'monitor' in request.body) {
          if (['OFF', 'ON', 'TOGGLE'].includes(request.body.monitor.toUpperCase())) {
            actionName = request.body.monitor.toUpperCase()
          }
        }
        else {
          actionName = request.params.action ? request.params.action.toUpperCase() : 'STATUS'
        }
        this.executeQuery(this.checkDelay({ action: `MONITOR${actionName}` }, request), response)
      })

    this.expressRouter.route(['/brightness/:setting'])
      .get((request, response) => {
      // Only allow numeric settings, otherwise return 400
        if (!(/^\d+$/).test(request.params.setting)) {
          return response.status(400).json({ success: false, message: 'Invalid brightness setting' })
        }
        this.executeQuery({ action: 'BRIGHTNESS', value: request.params.setting }, response)
      })

    registerColorRoutes(this.expressRouter, this)

    this.expressRouter.route('/timers').get((request, response) => { this.sendResponse(response, undefined, this.delayedQueryTimers) })

    this.expressApp.use('/api', this.expressRouter)
  },

  checkDelay: (query, request) => {
    /*
     * expects .../delay?did=SOME_UNIQUE_ID&timeout=10&abort=false
     * accepts .../delay
     * defaults to a 10s delay with a random UUID as ID.
     */
    if (request.params && request.params.delayed && request.params.delayed === 'delay') {
      const dQuery = {
        action: 'DELAYED',
        did: request.query.did || request.body.did || randomUUID().replaceAll('-', ''),
        timeout: request.query.timeout || request.body.timeout || 10,
        abort: Boolean(request.query.abort && request.query.abort === 'true') || Boolean(request.query.abort && request.query.abort === 'true'),
        query,
      }
      return dQuery
    }
    return query
  },

  mergeData() {
    const extensionApiRoutes = this.externalApiRoutes
    const modules = this.configData.moduleData
    const query = { success: true, data: [] }

    for (const module_ of modules) {
      query.data.push(extensionApiRoutes[module_.name] === undefined
        ? module_
        : { ...module_, actions: extensionApiRoutes[module_.name].actions, urlPath: extensionApiRoutes[module_.name].path })
    }

    return query
  },

  answerModuleApi(request, response) {
    this.requireLiveState(response, () => this.resolveModuleApi(request, response))
  },

  resolveModuleApi(request, response) {
    let action = request.params.action?.toUpperCase()

    if (action === 'DEFAULTS') {
      this.answerGet({ data: 'defaultConfig', module: request.params.moduleName }, response)
      return
    }

    const dataMerged = this.mergeData().data

    if (!request.params.moduleName) {
      response.json({ success: true, data: dataMerged })
      return
    }

    let moduleData
    if (request.params.moduleName === 'all') {
      moduleData = dataMerged
    }
    else {
      const name = request.params.moduleName
      // First, try exact match on identifier (for specific instances like "module_0_MMM-MotionEye")
      moduleData = dataMerged.filter(m => m.identifier === name)

      // If no exact match, try exact match on module name
      if (moduleData.length === 0) {
        moduleData = dataMerged.filter(m => m.name === name)
      }

      // If still no match, try partial match on identifier (for urlPath or custom identifiers)
      if (moduleData.length === 0) {
        moduleData = dataMerged.filter(m => m.identifier.includes(name) || (m.urlPath && m.urlPath.includes(name)))
      }

      // Finally, try partial match on module name (for backwards compatibility)
      if (moduleData.length === 0) {
        moduleData = dataMerged.filter(m => m.name.includes(name) || name.includes(m.name))
      }
    }

    if (moduleData.length === 0) {
      response.status(400).json({ success: false, message: 'Module Name or Identifier Not Found!' })
      return
    }

    if (!action) {
      response.json({ success: true, data: moduleData })
      return
    }

    if (['SHOW', 'HIDE', 'FORCE', 'TOGGLE'].includes(action)) { // /api/modules part of the code
      if (request.params.moduleName === 'all') {
        const query = { module: 'all' }
        if (action === 'FORCE') {
          query.action = 'SHOW'
          query.force = true
        }
        else {
          query.action = action
        }
        this.executeQuery(this.checkDelay(query, request), response)
        return
      }

      for (let index = 0; index < moduleData.length; index++) {
        const module_ = moduleData[index]
        const query = { module: module_.identifier }
        if (action === 'FORCE') {
          query.action = 'SHOW'
          query.force = true
        }
        else {
          query.action = action
        }
        // Skip response for all but the last module to avoid "headers already sent" error
        const isSkipResponse = index < moduleData.length - 1
        this.executeQuery(this.checkDelay(query, request), response, isSkipResponse)
      }
      this.sendSocketNotification('UPDATE')
      return
    }

    // Check if the module has actions defined
    if (!moduleData[0].actions) {
      // Special case: alert/showalert maps to SHOW_ALERT (MM default module without REGISTER_API)
      if (request.params.moduleName === 'alert' && request.params.action === 'showalert') {
        this.answerNotifyApi(request, response, { notification: 'SHOW_ALERT', prettyName: 'Show Alert' })
        return
      }
      response.status(400).json({ success: false, message: `Module ${request.params.moduleName} does not have any actions defined.` })
      return
    }

    action = moduleData[0].actions[request.params.action]

    if (action) {
      if ('method' in action && action.method !== request.method) {
        response.status(400).json({ success: false, message: `Method ${request.method} is not allowed for ${request.params.moduleName}/${request.params.action}.` })
        return
      }
      this.answerNotifyApi(request, response, action)
    }
    else {
      response.status(400).json({ success: false, message: `Action ${request.params.action} not found for module ${request.params.moduleName}.` })
    }
  },

  answerNotifyApi(request, response, action) {
    // Build the payload to send with our notification.
    let n = ''
    if (action) { n = action.notification }
    else if ('notification' in request.params) {
      n = decodeURI(request.params.notification)
    }

    /*
     * If only a URL Parameter is passed, it will be sent as a string
     * If we have either a query string or a payload already provided w the action,
     *  then the parameter will be inside the payload.param property.
     */
    delete request.query.apiKey
    let query = { notification: n }
    if (request.params.p && request.params.p === 'delay') {
      request.params.delayed = request.params.p
      delete request.params.p
    }
    if (request.params.delayed && request.params.delayed === 'delay') {
      query = this.checkDelay(query, request)
      if (request.query) {
        delete request.query.did
        delete request.query.abort
        delete request.query.timeout
      }
    }

    let payload
    if (Object.keys(request.query).length === 0 && request.params.p !== undefined) {
      payload = request.params.p
    }
    else if (Object.keys(request.query).length > 0 && request.params.p !== undefined) {
      payload = { param: request.params.p, ...request.query }
    }
    else {
      payload = request.query
    }
    if (request.method === 'POST' && request.body !== undefined) {
      payload = typeof payload === 'object' ? { ...payload, ...request.body } : { param: payload, ...request.body }
    }
    if (action && 'payload' in action) {
      payload = typeof payload === 'object' && typeof action.payload === 'object'
        ? { ...payload, ...action.payload }
        : action.payload
    }

    /*
     * Convert numeric strings to numbers for cleaner module APIs
     * e.g., /api/notification/PAGE_SELECT/1 should send payload: 1 (not "1")
     * Also supports negative numbers: /api/notification/PAGE_SELECT/-1
     */
    if (typeof payload === 'string' && (/^-?\d+$/).test(payload)) {
      payload = Number(payload)
    }

    if ('action' in query && query.action == 'DELAYED') {
      query.query.payload = payload
      query.query.action = 'NOTIFICATION'
      this.delayedQuery(query, response)
    }
    else {
      query.payload = payload
      this.sendSocketNotification('NOTIFICATION', query)
      response.json({ success: true, ...query })
    }
  },

  updateModuleApiMenu() {
    if (!this.thisConfig.showModuleApiMenu) { return }

    this.moduleApiMenu = {
      id: 'module-control',
      type: 'menu',
      text: this.translate('%%TRANSLATE:MODULE_CONTROLS%%'),
      icon: 'window-restore',
      items: [],
    }
    for (const r of Object.values(this.externalApiRoutes)) {
      const sub = {
        id: `mc-${r.path}`,
        type: 'menu',
        icon: 'bars',
        text: r.module,
        items: [],
      }
      for (const [a, action] of Object.entries(r.actions)) {
        const text = 'prettyName' in action
          ? this.translate(action.prettyName)
          : this.translate(action.notification)
              .toLowerCase()
              .replaceAll(/(^|_)(\w)/g, ($0, $1, $2) => ($1 && ' ') + $2.toUpperCase())
        const item = {
          id: `mc-${r.path}-${a}`,
          menu: 'item',
          icon: 'dot-circle-o',
          action: 'NOTIFICATION',
          content: action,
          text,
        }
        sub.items.push(item)
      }
      this.moduleApiMenu.items.push(sub)
    }

    // console.log(JSON.stringify(this.moduleApiMenu, undefined, 3));
    this.sendSocketNotification('REMOTE_CLIENT_MODULEAPI_MENU', this.moduleApiMenu)
  },
}
