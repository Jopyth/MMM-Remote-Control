const { test, describe, before } = require('node:test')
const assert = require('node:assert/strict')

const buildMenu = (id, text) => ({
  id,
  type: 'menu',
  text,
  icon: 'window-restore',
  items: [{ id: `${id}-item`, type: 'item', action: 'NOTIFICATION', content: { notification: 'TEST' } }],
})

const countButtons = id => [...document.querySelectorAll('[id]')].filter(element => element.id === `${id}-button`).length

describe('remote.js DOM smoke tests', () => {
  let Remote

  before(async () => {
    const { setupRemote } = await import('./setup.mjs')
    Remote = await setupRemote()
  })

  test('module hub requests a missing module-control menu', async () => {
    const { MENU_SIDE_EFFECTS } = await import('../../remote/remote-menu-routing.mjs')
    const originalMenus = Remote.dynamicMenus
    const originalSend = Remote.sendSocketNotification
    let notification
    Remote.dynamicMenus = {}
    Remote.sendSocketNotification = (value) => { notification = value }

    try {
      MENU_SIDE_EFFECTS['modules-menu'].call(Remote)
      assert.equal(notification, 'REMOTE_CLIENT_CONNECTED')

      notification = undefined
      Remote.dynamicMenus = { 'module-control': { id: 'module-control' } }
      MENU_SIDE_EFFECTS['modules-menu'].call(Remote)
      assert.equal(notification, undefined)
    }
    finally {
      Remote.dynamicMenus = originalMenus
      Remote.sendSocketNotification = originalSend
    }
  })

  test('Remote object is defined with expected structure', () => {
    assert.ok(Remote, 'Remote object should exist')
    assert.equal(Remote.name, 'MMM-Remote-Control')
    assert.ok(Array.isArray(Remote.types))
    assert.ok(Array.isArray(Remote.validPositions))
  })

  test('Remote has expected configuration properties', () => {
    assert.equal(typeof Remote.currentMenu, 'string')
    assert.equal(Remote.currentMenu, 'main-menu')
    assert.equal(Remote.autoHideDelay, 2000)
    assert.equal(Remote.autoHideDelayError, 30 * 1000)
    assert.equal(Remote.autoHideDelayInfo, 30 * 1000)
  })

  test('authentication renders password login before connecting', async () => {
    const originalFetch = fetch
    document.body.innerHTML = '<main class="main-content"></main><div id="load-error"></div>'
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      value: async () => Response.json({
        required: true,
        authenticated: false,
        acceptsRemotePassword: true,
        defaultRemotePassword: true,
        invalidRemotePassword: true,
        secureEndpointsEnabled: true,
      }),
    })

    try {
      assert.equal(await Remote.authenticate(), false)
      assert.equal(document.querySelector('.remote-login input').inputMode, 'text')
      assert.equal(document.querySelector('.remote-login label').textContent, 'Remote password (at least 6 characters)')
      const input = document.querySelector('.remote-login input')
      assert.equal(input.minLength, 6)
      input.value = '12345'
      input.dispatchEvent(new document.defaultView.Event('input'))
      assert.equal(input.validationMessage, 'Please use at least 6 characters.')
      assert.match(document.querySelector('.remote-login-warning').textContent, /too short/u)
      assert.match(document.querySelector('.remote-login-warning').textContent, /123456/u)
      assert.equal(document.querySelector('#load-error'), null)
    }
    finally {
      Object.defineProperty(globalThis, 'fetch', {
        configurable: true,
        value: originalFetch,
      })
    }
  })

  test('authenticated sessions retain the default password warning banner', async () => {
    const originalFetch = fetch
    document.body.innerHTML = '<div class="app"><header class="header"><div class="header-spacer"></div></header></div>'
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      value: async () => Response.json({
        required: true,
        authenticated: true,
        acceptsRemotePassword: true,
        defaultRemotePassword: true,
        secureEndpointsEnabled: true,
      }),
    })

    try {
      assert.equal(await Remote.authenticate(), true)
      const warning = document.querySelector('#remote-default-password-warning')
      assert.match(warning.textContent, /Default password active/u)
      assert.equal(warning.querySelector('.security-warning-details').classList.contains('hidden'), true)
      warning.querySelector('.security-warning-toggle').click()
      assert.equal(warning.querySelector('.security-warning-details').classList.contains('hidden'), false)
      assert.match(warning.querySelector('.security-warning-details').textContent, /123456/u)
      const settingsAction = warning.querySelector('.security-warning-action')
      assert.ok(settingsAction)
      Remote.openRemoteControlSettings = () => {}
      settingsAction.click()
      assert.equal(warning.querySelector('.security-warning-toggle').getAttribute('aria-expanded'), 'false')
      assert.equal(warning.querySelector('.security-warning-details').classList.contains('hidden'), true)
      assert.equal(document.querySelector('#remote-logout').getAttribute('aria-label'), 'Lock Remote Control')
    }
    finally {
      Object.defineProperty(globalThis, 'fetch', {
        configurable: true,
        value: originalFetch,
      })
    }
  })

  test('unauthenticated mode shows a persistent warning', async () => {
    const originalFetch = fetch
    document.body.innerHTML = '<div class="app"><header class="header"><div class="header-spacer"></div></header></div>'
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      value: async () => Response.json({
        required: false,
        authenticated: false,
        acceptsRemotePassword: false,
        defaultRemotePassword: false,
        secureEndpointsEnabled: false,
      }),
    })

    try {
      assert.equal(await Remote.authenticate(), true)
      assert.match(document.querySelector('#remote-unsecure-warning').textContent, /deprecated and insecure/u)
    }
    finally {
      Object.defineProperty(globalThis, 'fetch', {
        configurable: true,
        value: originalFetch,
      })
    }
  })

  test('custom menu has a title without a rendered source button', () => {
    document.body.innerHTML = '<header class="header"><span class="header-title"></span></header>'
    Remote.translations = { TITLE: 'MagicMirror²' }
    const previousMenus = Remote.dynamicMenus
    Remote.dynamicMenus = { custom: { id: 'custom', text: 'Custom tools', type: 'menu', icon: 'star' } }

    try {
      Remote.updateHeaderTitle('custom-menu')
      assert.equal(document.querySelector('.header-title').textContent, 'Custom tools')
      assert.equal(document.querySelector('.dynamic-header-icon').classList.contains('fa-star'), true)
    }
    finally {
      Remote.dynamicMenus = previousMenus
    }
  })

  test('notification menu has an explicit header title', () => {
    document.body.innerHTML = '<header class="header"><span class="header-title"></span></header>'
    Remote.translations = { NOTIFICATION_MENU_NAME: 'Notification', TITLE: 'MagicMirror²' }

    Remote.updateHeaderTitle('notification-menu')

    assert.equal(document.querySelector('.header-title').textContent, 'Notification')
    assert.equal(document.querySelector('.header-title').classList.contains('icon-notification'), true)
    Remote.updateHeaderTitle('main-menu')
    assert.equal(document.querySelector('.header-title').classList.contains('icon-notification'), false)
  })

  test('config help opens the module repository in the browser', async () => {
    const originalCurrentConfig = Remote.currentConfig,
      originalGetModuleUrl = Remote.getModuleUrl,
      originalOpen = window.open,
      wrapper = document.createElement('div')
    let openedUrl

    Remote.currentConfig = { module: 'MMM-Test' }
    Remote.getModuleUrl = async () => 'https://github.com/example/MMM-Test'
    window.open = (url) => { openedUrl = url }

    try {
      await Remote.appendConfigMenu(0, wrapper)
      wrapper.querySelector('.sub-menu').firstElementChild.click()
      assert.equal(openedUrl, 'https://github.com/example/MMM-Test')
    }
    finally {
      Remote.currentConfig = originalCurrentConfig
      Remote.getModuleUrl = originalGetModuleUrl
      window.open = originalOpen
    }
  })

  test('validPositions contains expected MagicMirror positions', () => {
    const expectedPositions = [
      'top_left',
      'top_center',
      'top_right',
      'middle_center',
      'bottom_left',
      'bottom_center',
      'bottom_right',
    ]

    for (const pos of expectedPositions) {
      assert.ok(
        Remote.validPositions.includes(pos),
        `validPositions should include ${pos}`,
      )
    }
  })

  test('types array contains JavaScript type names', () => {
    const expected = ['string', 'number', 'boolean', 'array', 'object', 'null', 'undefined']
    assert.deepStrictEqual([...Remote.types], expected)
  })

  test('values array matches types array structure', () => {
    assert.equal(Remote.values.length, Remote.types.length)
    assert.equal(typeof Remote.values[0], 'string') // string default
    assert.equal(typeof Remote.values[1], 'number') // number default
    assert.equal(typeof Remote.values[2], 'boolean') // boolean default
  })

  test('socket() creates and returns MMSocket instance', () => {
    const socket = Remote.socket()
    assert.ok(socket, 'socket() should return an instance')
    assert.equal(socket.name, 'MMM-Remote-Control')
    assert.equal(typeof socket.setNotificationCallback, 'function')
  })

  test('socket() returns same instance on subsequent calls (singleton)', () => {
    const socket1 = Remote.socket()
    const socket2 = Remote.socket()
    assert.strictEqual(socket1, socket2, 'Should return same socket instance')
  })

  test('sendSocketNotification calls socket.sendNotification', () => {
    let capturedNotification = null
    let capturedPayload = null

    Remote._socket = {
      sendNotification: (notification, payload) => {
        capturedNotification = notification
        capturedPayload = payload
      },
      setNotificationCallback: () => {},
    }

    Remote.sendSocketNotification('TEST_ACTION', { data: 'test' })

    assert.equal(capturedNotification, 'TEST_ACTION')
    assert.deepEqual(capturedPayload, { data: 'test' })
  })

  test('socketNotificationReceived handles REMOTE_ACTION_RESULT', () => {
    // Just verify it doesn't throw with valid payload structure
    assert.doesNotThrow(() => {
      Remote.socketNotificationReceived('REMOTE_ACTION_RESULT', {
        action: 'UNKNOWN',
        query: { data: 'test' },
        data: {},
      })
    })
  })

  test('socketNotificationReceived applies locale from translations response', () => {
    const originalOnTranslationsLoaded = Remote.onTranslationsLoaded,
      originalTranslations = Remote.translations

    Remote.onTranslationsLoaded = () => {}

    try {
      Remote.socketNotificationReceived('REMOTE_ACTION_RESULT', {
        query: { data: 'translations' },
        data: { BACK: 'Translated back' },
        language: 'ar',
      })

      assert.deepEqual(Remote.translations, { BACK: 'Translated back' })
      assert.equal(document.documentElement.lang, 'ar')
      assert.equal(document.documentElement.dir, 'rtl')

      Remote.setDocumentLocale('de')
      assert.equal(document.documentElement.dir, 'ltr')
    }
    finally {
      Remote.onTranslationsLoaded = originalOnTranslationsLoaded
      Remote.translations = originalTranslations
    }
  })

  test('createDynamicMenu replaces old nested menu entries', () => {
    document.body.innerHTML = `
      <div id="back-button"></div>
      <section class="menu-content"></section>
      <div id="alert-button"></div>
    `

    const guessedMenu = {
      id: 'module-control',
      type: 'menu',
      text: 'Module Controls',
      icon: 'window-restore',
      items: [
        {
          id: 'mc-pages',
          type: 'menu',
          text: 'MMM-pages',
          icon: 'bars',
          items: [{ id: 'mc-pages-pagechanged', type: 'item', action: 'NOTIFICATION', content: { notification: 'PAGE_CHANGED' } }],
        },
      ],
    }

    const explicitMenu = {
      id: 'module-control',
      type: 'menu',
      text: 'Module Controls',
      icon: 'window-restore',
      items: [
        {
          id: 'mc-pages',
          type: 'menu',
          text: 'MMM-pages',
          icon: 'bars',
          items: [{ id: 'mc-pages-next', type: 'item', action: 'NOTIFICATION', content: { notification: 'PAGE_INCREMENT' } }],
        },
      ],
    }

    Remote.createDynamicMenu(guessedMenu)
    Remote.createDynamicMenu(explicitMenu)

    // Module controls are owned by the dedicated module control page, not the main menu.
    assert.equal(document.querySelector('#module-control-button'), null)
    // Nested items are NOT pre-rendered (lazy rendering: loaded on navigation)
    assert.equal(document.querySelector('#mc-pages-button'), null)
    assert.equal(document.querySelector('#mc-pages-pagechanged-button'), null)
    assert.equal(document.querySelector('#mc-pages-next-button'), null)
    // Data structure holds the latest (explicit) menu content
    assert.equal(Remote.dynamicMenus['module-control'].items[0].items[0].id, 'mc-pages-next')
  })

  test('injectDynamicMenuButtons renders each queued menu only once', () => {
    document.body.innerHTML = `
      <nav class="menu-nav"><div id="alert-button"></div></nav>
    `

    const originalCurrentMenu = Remote.currentMenu,
      originalPendingMenus = Remote.pendingDynamicMenus,
      originalDynamicMenus = Remote.dynamicMenus

    Remote.currentMenu = 'classes-menu'
    Remote.pendingDynamicMenus = []
    Remote.dynamicMenus = {}

    try {
      // Menus arriving while the main menu is not rendered are queued
      Remote.createDynamicMenu(buildMenu('custom', 'My Custom Menu'))
      Remote.createDynamicMenu(buildMenu('module-control', 'Module Controls'))

      Remote.injectDynamicMenuButtons()

      assert.equal(countButtons('custom'), 1)
      assert.equal(countButtons('module-control'), 0)
      assert.equal(Remote.pendingDynamicMenus.length, 0)
      assert.equal(Remote.dynamicMenus['module-control'].id, 'module-control')

      // Rendering again must not duplicate main-menu buttons.
      Remote.injectDynamicMenuButtons()
      assert.equal(countButtons('custom'), 1)
      assert.equal(countButtons('module-control'), 0)
    }
    finally {
      Remote.currentMenu = originalCurrentMenu
      Remote.pendingDynamicMenus = originalPendingMenus
      Remote.dynamicMenus = originalDynamicMenus
    }
  })

  test('createDynamicMenu re-renders active dynamic submenu hash', () => {
    document.body.replaceChildren()

    const originalCurrentMenu = Remote.currentMenu,
      originalPendingMenus = Remote.pendingDynamicMenus,
      originalDynamicMenus = Remote.dynamicMenus,
      originalShowMenu = Remote.showMenu,
      originalHash = location.hash

    let renderedMenu
    Remote.currentMenu = 'mc-pages-menu'
    Remote.pendingDynamicMenus = []
    Remote.dynamicMenus = {}
    Remote.showMenu = (menuName) => {
      renderedMenu = menuName
    }
    location.hash = '#mc-pages-menu'

    const moduleControlMenu = {
      id: 'module-control',
      type: 'menu',
      text: 'Module Controls',
      icon: 'window-restore',
      items: [
        {
          id: 'mc-pages',
          type: 'menu',
          text: 'MMM-pages',
          icon: 'bars',
          items: [{ id: 'mc-pages-next', type: 'item', action: 'NOTIFICATION', content: { notification: 'PAGE_INCREMENT' } }],
        },
      ],
    }

    try {
      Remote.createDynamicMenu(moduleControlMenu)

      assert.equal(renderedMenu, 'mc-pages-menu')
      assert.equal(Remote.dynamicMenus['module-control'].id, 'module-control')
      assert.equal(Remote.pendingDynamicMenus.length, 1)
      assert.equal(location.hash, '#mc-pages-menu')
    }
    finally {
      Remote.currentMenu = originalCurrentMenu
      Remote.pendingDynamicMenus = originalPendingMenus
      Remote.dynamicMenus = originalDynamicMenus
      Remote.showMenu = originalShowMenu
      location.hash = originalHash
    }
  })

  test('showMenu renders loading state for unresolved dynamic route', async () => {
    document.body.innerHTML = `
      <header class="header"><span class="header-title"></span></header>
      <div id="back-button" class="hidden"></div>
      <main class="main-content"></main>
    `

    const originalDynamicMenus = Remote.dynamicMenus,
      originalPendingMenus = Remote.pendingDynamicMenus,
      originalTranslations = Remote.translations,
      originalCurrentMenu = Remote.currentMenu

    Remote.dynamicMenus = {}
    Remote.pendingDynamicMenus = []
    Remote.translations = { LOADING: 'Loading' }
    Remote.currentMenu = 'main-menu'

    try {
      await Remote.showMenu('mc-pages-menu')

      assert.equal(Remote.currentRoute.status, 'loading-dynamic')
      assert.equal(Remote.currentRoute.targetMenu, 'mc-pages-menu')
      assert.equal(Remote.currentMenu, 'mc-pages-menu')
      assert.ok(document.querySelector('.main-content .route-state'))
      assert.equal(document.querySelector('#back-button').classList.contains('hidden'), false)
    }
    finally {
      Remote.dynamicMenus = originalDynamicMenus
      Remote.pendingDynamicMenus = originalPendingMenus
      Remote.translations = originalTranslations
      Remote.currentMenu = originalCurrentMenu
    }
  })

  test('showMenu renders not-found state for invalid route', async () => {
    document.body.innerHTML = `
      <header class="header"><span class="header-title"></span></header>
      <div id="back-button" class="hidden"></div>
      <main class="main-content"></main>
    `

    const originalTranslations = Remote.translations
    Remote.translations = { LOAD_ERROR: 'Load error' }

    try {
      await Remote.showMenu('invalid-route')

      assert.equal(Remote.currentRoute.status, 'not-found')
      assert.ok(document.querySelector('.main-content .route-state'))
    }
    finally {
      Remote.translations = originalTranslations
    }
  })

  test('navigateToMenu renders immediately when target hash is already active', async () => {
    const originalShowMenu = Remote.showMenu,
      originalHash = location.hash

    let renderedMenu
    Remote.showMenu = async (menuName) => {
      renderedMenu = menuName
    }
    location.hash = '#main-menu'

    try {
      await Remote.navigateToMenu('main-menu')

      assert.equal(renderedMenu, 'main-menu')
      assert.equal(location.hash, '#main-menu')
    }
    finally {
      Remote.showMenu = originalShowMenu
      location.hash = originalHash
    }
  })

  test('navigateToMenu can suppress hashchange handling', () => {
    const originalSkipHashChange = Remote.skipHashChange,
      originalHash = location.hash

    Remote.skipHashChange = false

    try {
      Remote.navigateToMenu(
        'system-menu',
        { suppressHashChangeHandler: true },
      )

      assert.equal(Remote.skipHashChange, true)
      assert.equal(Remote.getCurrentHashMenu(), 'system-menu')
    }
    finally {
      Remote.skipHashChange = originalSkipHashChange
      location.hash = originalHash
    }
  })

  test('handleHashChange ignores one suppressed hashchange event', () => {
    const originalSkipHashChange = Remote.skipHashChange,
      originalShowMenu = Remote.showMenu

    let isShowMenuCalled = false
    Remote.skipHashChange = true
    Remote.showMenu = () => {
      isShowMenuCalled = true
    }

    try {
      Remote.handleHashChange()

      assert.equal(isShowMenuCalled, false)
      assert.equal(Remote.skipHashChange, false)
    }
    finally {
      Remote.skipHashChange = originalSkipHashChange
      Remote.showMenu = originalShowMenu
    }
  })

  test('handleHashChange routes to current hash menu', () => {
    const originalShowMenu = Remote.showMenu,
      originalHash = location.hash,
      originalSkipHashChange = Remote.skipHashChange

    let routedMenu
    Remote.skipHashChange = false
    Remote.showMenu = (menuName) => {
      routedMenu = menuName
    }
    location.hash = '#update-menu'

    try {
      Remote.handleHashChange()

      assert.equal(routedMenu, 'update-menu')
    }
    finally {
      Remote.showMenu = originalShowMenu
      location.hash = originalHash
      Remote.skipHashChange = originalSkipHashChange
    }
  })

  test('onTranslationsLoaded binds delegated navigation handlers only once', () => {
    document.body.innerHTML = `
      <div id="back-button"></div>
      <main class="main-content">
        <div id="dynamic-button" data-hash="system-menu"><span>Open</span></div>
      </main>
    `

    const originalNavigateToMenu = Remote.navigateToMenu,
      originalShowMenu = Remote.showMenu,
      originalBoundFlag = Remote.areNavigationEventHandlersBound,
      originalTranslations = Remote.translations

    let navigateCalls = 0
    Remote.translations = { BACK: 'Back' }
    Remote.areNavigationEventHandlersBound = false
    Remote.navigateToMenu = () => {
      navigateCalls += 1
    }
    Remote.showMenu = () => {}

    try {
      Remote.onTranslationsLoaded()
      Remote.onTranslationsLoaded()

      const clickEvent = document.createEvent('Event')
      clickEvent.initEvent(
        'click',
        true,
        true,
      )
      document.querySelector('#dynamic-button').dispatchEvent(clickEvent)

      assert.equal(navigateCalls, 1)
      assert.equal(Remote.areNavigationEventHandlersBound, true)
    }
    finally {
      Remote.navigateToMenu = originalNavigateToMenu
      Remote.showMenu = originalShowMenu
      Remote.areNavigationEventHandlersBound = originalBoundFlag
      Remote.translations = originalTranslations
    }
  })

  test('data structures are initialized correctly', () => {
    assert.ok(typeof Remote.savedData === 'object')
    assert.ok(typeof Remote.translations === 'object')
    assert.ok(typeof Remote.currentConfig === 'object')
    assert.ok(Array.isArray(Remote.changedModules))
    assert.ok(Array.isArray(Remote.deletedModules))
    assert.equal(Remote.addModule, '')
  })
})
