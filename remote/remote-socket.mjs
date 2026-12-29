import { Remote } from './remote.mjs'
import { marked } from 'marked'
import { createSanitizedMarkdownBlock } from './remote-sanitize.mjs'

const SECURITY_WARNING_KEYS = {
  defaultPasswordDetail: 'AUTH_DEFAULT_PASSWORD_BANNER',
  defaultPasswordShort: 'AUTH_DEFAULT_PASSWORD_SHORT',
  unsecureDetail: 'AUTH_UNSECURE_BANNER',
  unsecureShort: 'AUTH_UNSECURE_SHORT',
}

/**
 * Socket communication methods for MMM-Remote-Control.
 * Covers server communication, action handling, and list loading.
 */
Object.assign(
  Remote,
  {

    async authenticate() {
      let status
      try {
        const response = await fetch('./api/auth/status', {
          cache: 'no-store',
        })
        if (!response.ok) throw new Error(`Authentication status failed: ${response.status}`)
        status = await response.json()
        Object.assign(this.translations, status.translations ?? {})
        this.setDocumentLocale(status.language || 'en')
      }
      catch (error) {
        console.error(error)
        this.renderLoginError(this.authText('AUTH_UNAVAILABLE'))
        return false
      }

      if (!status.required || status.authenticated) {
        if (status.required) this.addLogoutButton()
        if (status.defaultRemotePassword) this.addDefaultPasswordWarning()
        if (!status.secureEndpointsEnabled) this.addUnsecureWarning()
        return true
      }

      this.renderLogin(status)
      return false
    },

    authText(key) {
      const fallback = {
        AUTH_UNAVAILABLE: 'Remote Control authentication is unavailable.',
        AUTH_CONFIGURE_CREDENTIAL: 'Configure remotePassword for MMM-Remote-Control.',
        AUTH_REMOTE_PASSWORD_LABEL: 'Remote password (at least 6 characters)',
        AUTH_UNLOCK: 'Unlock',
        AUTH_FAILED: 'Authentication failed.',
        AUTH_INVALID_CREDENTIAL: 'Invalid credential.',
        AUTH_PASSWORD_TOO_SHORT: 'Please use at least 6 characters.',
        AUTH_DEFAULT_PASSWORD_INVALID: 'Configured remote password is too short. Use at least 6 characters. Default password 123456 is active until then.',
        AUTH_DEFAULT_PASSWORD_LOGIN: 'Default password 123456 is active. Configure your own remotePassword after signing in.',
        AUTH_DEFAULT_PASSWORD_BANNER: 'Security warning: default password 123456 is active. Configure your own remotePassword.',
        AUTH_DEFAULT_PASSWORD_SHORT: 'Default password active',
        AUTH_SECURITY_DETAILS: 'Security details',
        AUTH_SECURITY_OPEN_SETTINGS: 'Open settings',
        AUTH_UNSECURE_BANNER: 'Security warning: secureEndpoints is disabled. This mode is deprecated and insecure; remote access is unauthenticated.',
        AUTH_UNSECURE_SHORT: 'Unauthenticated remote access',
        AUTH_LOCK: 'Lock',
        AUTH_LOCK_ARIA: 'Lock Remote Control',
      }
      return this.translations?.[key] || fallback[key] || key
    },

    renderLogin(status) {
      document.body.classList.add('remote-auth-screen')
      if (!status.acceptsRemotePassword) {
        this.renderLoginError(this.authText('AUTH_CONFIGURE_CREDENTIAL'))
        return
      }

      const main = document.querySelector('.main-content')
      const form = document.createElement('form')
      const title = document.createElement('h1')
      const label = document.createElement('label')
      const input = document.createElement('input')
      const button = document.createElement('button')
      const error = document.createElement('div')

      form.className = 'remote-login'
      const titleIcon = document.createElement('span')
      titleIcon.className = 'fa fa-fw fa-lock'
      titleIcon.setAttribute('aria-hidden', 'true')
      const titleText = document.createElement('span')
      titleText.textContent = 'Remote Control'
      title.append(titleIcon, titleText)
      if (status.defaultRemotePassword) {
        const warning = document.createElement('div')
        warning.className = 'remote-login-warning'
        if (status.invalidRemotePassword) {
          warning.textContent = this.authText('AUTH_DEFAULT_PASSWORD_INVALID')
        }
        else {
          warning.textContent = this.authText('AUTH_DEFAULT_PASSWORD_LOGIN')
        }
        form.append(warning)
      }
      label.textContent = this.authText('AUTH_REMOTE_PASSWORD_LABEL')
      label.htmlFor = 'remote-credential'
      input.id = 'remote-credential'
      input.type = 'password'
      input.autocomplete = 'current-password'
      input.inputMode = 'text'
      input.minLength = 6
      input.required = true
      input.autofocus = true
      input.addEventListener('input', () => {
        input.setCustomValidity(input.value.length > 0 && input.value.length < 6
          ? this.authText('AUTH_PASSWORD_TOO_SHORT')
          : '')
      })
      input.addEventListener('invalid', () => {
        if (input.value.length > 0 && input.value.length < 6) {
          input.setCustomValidity(this.authText('AUTH_PASSWORD_TOO_SHORT'))
        }
      })
      button.type = 'submit'
      button.textContent = this.authText('AUTH_UNLOCK')
      error.className = 'remote-login-error'
      error.setAttribute('role', 'alert')

      form.append(label, input, button, error)
      form.prepend(title)
      form.addEventListener('submit', async (event) => {
        event.preventDefault()
        button.disabled = true
        error.textContent = ''
        try {
          const response = await fetch('./api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ credential: input.value }),
          })
          const result = await response.json()
          if (!response.ok) {
            const message = result.code === 'invalid-credential'
              ? this.authText('AUTH_INVALID_CREDENTIAL')
              : result.message || this.authText('AUTH_FAILED')
            throw new Error(message)
          }
          location.reload()
        }
        catch (loginError) {
          error.textContent = loginError.message
          input.select()
          button.disabled = false
        }
      })
      main?.replaceChildren(form)
      document.querySelector('#load-error')?.remove()
    },

    renderLoginError(message) {
      document.body.classList.add('remote-auth-screen')
      const main = document.querySelector('.main-content')
      const error = document.createElement('div')
      error.className = 'remote-login-error'
      error.setAttribute('role', 'alert')
      error.textContent = message
      main?.replaceChildren(error)
      document.querySelector('#load-error')?.remove()
    },

    createSecurityWarning(id, shortKey, detailKey, canOpenSettings = false) {
      const app = document.querySelector('.app')
      if (!app || document.querySelector(`#${id}`)) return
      const warning = document.createElement('div')
      warning.id = id
      warning.className = 'security-warning-bar'
      warning.setAttribute('role', 'alert')
      const icon = document.createElement('span')
      icon.className = 'fa fa-fw fa-exclamation-triangle'
      icon.setAttribute('aria-hidden', 'true')
      const summary = document.createElement('span')
      summary.className = 'security-warning-summary'
      summary.textContent = this.authText(shortKey)
      const detailsButton = document.createElement('button')
      detailsButton.className = 'security-warning-toggle'
      detailsButton.type = 'button'
      detailsButton.textContent = this.authText('AUTH_SECURITY_DETAILS')
      detailsButton.setAttribute('aria-expanded', 'false')
      const details = document.createElement('div')
      details.className = 'security-warning-details hidden'
      details.textContent = this.authText(detailKey)
      if (canOpenSettings) {
        const settingsButton = document.createElement('button')
        settingsButton.className = 'security-warning-action'
        settingsButton.type = 'button'
        settingsButton.textContent = this.authText('AUTH_SECURITY_OPEN_SETTINGS')
        settingsButton.addEventListener('click', () => {
          detailsButton.setAttribute('aria-expanded', 'false')
          details.classList.add('hidden')
          warning.classList.remove('expanded')
          this.openRemoteControlSettings()
        })
        details.append(settingsButton)
      }
      detailsButton.addEventListener('click', () => {
        const isExpanded = detailsButton.getAttribute('aria-expanded') === 'true'
        detailsButton.setAttribute('aria-expanded', String(!isExpanded))
        details.classList.toggle('hidden', isExpanded)
        warning.classList.toggle('expanded', !isExpanded)
      })
      warning.append(icon, summary, detailsButton, details)
      app.prepend(warning)
    },

    addDefaultPasswordWarning() {
      this.createSecurityWarning(
        'remote-default-password-warning',
        SECURITY_WARNING_KEYS.defaultPasswordShort,
        SECURITY_WARNING_KEYS.defaultPasswordDetail,
        true,
      )
    },

    addUnsecureWarning() {
      this.createSecurityWarning(
        'remote-unsecure-warning',
        SECURITY_WARNING_KEYS.unsecureShort,
        SECURITY_WARNING_KEYS.unsecureDetail,
      )
    },

    addLogoutButton() {
      if (document.querySelector('#remote-logout')) return
      const header = document.querySelector('.header')
      const button = document.createElement('button')
      const icon = document.createElement('span')
      button.id = 'remote-logout'
      button.className = 'remote-logout'
      button.type = 'button'
      button.title = this.authText('AUTH_LOCK')
      button.setAttribute('aria-label', this.authText('AUTH_LOCK_ARIA'))
      icon.className = 'fa fa-fw fa-lock'
      button.append(icon)
      button.addEventListener('click', async () => {
        await fetch('./api/auth/logout', { method: 'POST' })
        location.reload()
      })
      header?.append(button)
    },

    /*
     * Socket()
     * Returns a socket object. If it doesn't exist, it's created.
     * It also registers the notification handler.
     */
    socket() {
      if (this._socket === undefined) {
        const SocketConstructor = globalThis.MMSocket
        if (!SocketConstructor) {
          throw new Error('MMSocket is not available. socketclient.js failed to load.')
        }

        this._socket = new SocketConstructor(this.name)
      }

      this._socket.setNotificationCallback((notification, payload) => {
        this.socketNotificationReceived(
          notification,
          payload,
        )
      })

      return this._socket
    },

    /*
     * SendSocketNotification(notification, payload)
     * Send a socket notification to the node helper.
     *
     * argument notification string - The identifier of the notification.
     * argument payload mixed - The payload of the notification.
     */
    sendSocketNotification(notification, payload) {
      this.socket().sendNotification(
        notification,
        payload,
      )
    },

    action(name, extra = {}) {
      this.sendSocketNotification('REMOTE_ACTION', { action: name, ...extra })
    },

    getData(name, extra = {}) {
      this.sendSocketNotification('REMOTE_ACTION', { data: name, ...extra })
    },

    /*
     * SocketNotificationReceived(notification, payload)
     * This method is called when a socket notification arrives.
     *
     * argument notification string - The identifier of the notification.
     * argument payload mixed - The payload of the notification.
     */
    socketNotificationReceived(notification, payload) {
      if (notification === 'REMOTE_ACTION_RESULT') {
        // Console.log("Result received:", JSON.stringify(payload, undefined, 4));
        if ('action' in payload && payload.action === 'INSTALL') {
          this.handleInstall(payload)
          return
        }
        if ('action' in payload && payload.action === 'GET_CHANGELOG') {
          this.handleShowChangelog(payload)
          return
        }
        if ('query' in payload && 'data' in payload.query) {
          switch (payload.query.data) {
            case 'config_update':

              this.handleSaveConfig(payload)
              break

            case 'saves':

              this.handleRestoreConfigMenu(payload)
              break

            case 'mmUpdateAvailable':

              this.handleMmUpdate(payload.result)
              break

            case 'translations':

              this.translations = payload.data
              this.setDocumentLocale(payload.language)
              this.onTranslationsLoaded()
              break

            default: {
              const sliderMap = {
                brightness: { selector: '#brightness-slider', type: 'brightness' },
                temp: { selector: '#temp-slider', type: 'temp' },
                zoom: { selector: '#zoom-slider', type: 'zoom' },
              }
              const pickerMap = {
                backgroundColor: '#background-color-picker',
                fontColor: '#font-color-picker',
              }
              const dataKey = payload.query.data
              const sliderConfig = sliderMap[dataKey]
              if (sliderConfig) {
                const { selector, type } = sliderConfig,
                  slider = document.querySelector(selector)
                slider.value = payload.result
                this.updateSliderThumbColor(
                  slider,
                  type,
                )
              }
              else {
                const pickerSelector = pickerMap[dataKey]
                if (pickerSelector) {
                  const picker = document.querySelector(pickerSelector)
                  if (payload.result) {
                    picker.value = payload.result
                  }
                }
                else {
                  this.handleLoadList(payload)
                }
              }
            }
          }
          return
        }
        if ('code' in payload && payload.code === 'restart') {
          const wrapper = document.createElement('div'),
            info = document.createElement('span')
          info.textContent = payload.info ?? ''
          wrapper.append(info)
          if (payload.chlog) {
            wrapper.append(
              document.createElement('br'),
              createSanitizedMarkdownBlock(
                'Changelog',
                marked.parse(payload.chlog),
              ),
            )
          }
          this.offerRestart(wrapper)
          return
        }
        if ('success' in payload) {
          if (!('status' in payload)) {
            payload.status = payload.success
              ? 'success'
              : 'error'
          }
          const message = payload.status === 'error'
            ? `${this.translate('RESPONSE_ERROR')
            }: <br><pre><code>${JSON.stringify(
              payload,
              undefined,
              3,
            )}</code></pre>`
            : payload.info
          this.setStatus(
            payload.status,
            message,
          )
          return
        }
      }
      switch (notification) {
        case 'REFRESH':
        case 'RESTART': {
          const delay = notification === 'RESTART' ? 62_000 : 2000
          setTimeout(
            () => { document.location.reload() },
            delay,
          )
          return
        }

        case 'REMOTE_CLIENT_CUSTOM_MENU':
        case 'REMOTE_CLIENT_MODULEAPI_MENU': {
          const menuKey = notification === 'REMOTE_CLIENT_CUSTOM_MENU' ? 'customMenu' : 'moduleApiMenu'
          this[menuKey] = payload
          this.createDynamicMenu(payload)
          return
        }
      }
    },

    async get(route, parameters = '', timeout) {
      const url = parameters ? `${route}?${parameters}` : route,
        controller = new AbortController(),
        { signal } = controller

      if (timeout) {
        setTimeout(
          () => controller.abort(),
          timeout,
        )
      }

      try {
        const response = await fetch(
          url,
          {
            method: 'GET',
            signal,
          },
        )

        if (!response.ok) {
          throw new Error(`HTTP error! Status: ${response.status} - ${response.statusText}`)
        }

        return await response.text()
      }
      catch (error) {
        if (error.name === 'AbortError') {
          console.error('Request was aborted.')
          const errorMessage = document.createElement('div')
          errorMessage.className = 'error-message'
          errorMessage.textContent = 'The request was aborted. Please try again.'
          document.body.append(errorMessage)
        }
        else {
          console.error(
            'Fetch error:',
            error,
          )
        }
        throw error
      }
    },

    loadList(listname, dataId, timeoutMs = 30_000) {
      const loadingIndicator = document.getElementById(`${listname}-loading`),
        parent = document.getElementById(`${listname}-results`)

      parent?.replaceChildren()
      loadingIndicator?.classList.remove('hidden')

      this._listResolvers ??= new Map()

      // Supersede any previous pending request for the same list
      const existing = this._listResolvers.get(listname)
      if (existing) {
        clearTimeout(existing.timeoutId)
        existing.abort.abort('superseded')
      }

      const { promise, resolve, reject } = Promise.withResolvers(),
        abort = new AbortController()

      const timeoutId = setTimeout(() => {
        this._listResolvers.delete(listname)
        loadingIndicator?.classList.add('hidden')
        document.getElementById(`${listname}-empty`)?.classList.remove('hidden')
        reject(new Error(`loadList: timeout after ${timeoutMs}ms for "${listname}"`))
      }, timeoutMs)

      this._listResolvers.set(listname, { resolve, reject, abort, timeoutId })
      this.getData(dataId, { listname })

      return promise
    },

    handleLoadList(result) {
      const listname = result.query.listname,
        loadingIndicator = document.getElementById(`${listname}-loading`),
        emptyIndicator = document.getElementById(`${listname}-empty`),
        parent = document.getElementById(`${listname}-results`)

      loadingIndicator?.classList.add('hidden')
      this.savedData[result.query.data] = false

      const resolver = this._listResolvers?.get(listname)

      if (resolver) {
        clearTimeout(resolver.timeoutId)
        resolver.abort.abort('resolved')
        this._listResolvers.delete(listname)
      }

      try {
        const dataItems = Array.isArray(result.data)
          ? result.data
          : Object.keys(result.data ?? {})
        const dataSize = dataItems.length
        emptyIndicator?.classList.toggle('hidden', dataSize > 0)
        this.savedData[result.query.data] = result.data

        // Cache moduleInstalled data for repository buttons
        if (result.query.data === 'moduleInstalled' && this.installedModulesCacheResolver) {
          this.installedModulesCacheResolver(result)
          delete this.installedModulesCacheResolver
        }

        if (resolver) {
          resolver.resolve({ parent, data: result.data })
        }
      }
      catch (error) {
        console.debug(
          'Error loading list:',
          error,
        )
        emptyIndicator?.classList.remove('hidden')
        if (resolver) {
          resolver.reject(error)
        }
      }
    },

  },
)
