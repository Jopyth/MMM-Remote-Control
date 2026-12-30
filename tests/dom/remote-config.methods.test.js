const { test, describe, before } = require('node:test')
const assert = require('node:assert/strict')

let Remote

before(async () => {
  const { setupRemote } = await import('./setup.mjs')
  Remote = await setupRemote()
})

function makeSlider(value) {
  const properties = {}

  return {
    value: String(value),
    min: String(0),
    max: String(100),
    style: { setProperty: (k, v) => { properties[k] = v } },
    _props: properties,
  }
}

test('format button preserves drafts and shows local loading state', async () => {
  const previousFetch = fetch
  const previousStatus = Remote.setStatus
  const previousTranslate = Remote.translate
  const previousSaving = Remote.saving
  const { promise, resolve: resolveRequest } = Promise.withResolvers()
  let request
  let status
  document.body.innerHTML = `${Remote.renderSettingsMenuContent()}<input class="global-config-input" value="unsaved">`
  Remote.loadButtons(Remote.buttons)
  Remote.saving = false
  Remote.translate = key => key
  Remote.setStatus = (...args) => { status = args }
  globalThis.fetch = (url, options) => {
    request = { url, options }
    return promise
  }
  try {
    const button = document.querySelector('#format-config')
    button.click()
    assert.equal(button.disabled, true)
    assert.equal(button.getAttribute('aria-busy'), 'true')
    assert.equal(request.url, './api/config/format')
    assert.equal(request.options.method, 'POST')
    assert.equal(request.options.body, undefined)
    await Remote.saveConfig()
    assert.equal(Remote.saving, false)
    resolveRequest({ ok: true, status: 200, json: async () => ({ success: true }) })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(document.querySelector('.global-config-input').value, 'unsaved')
    assert.equal(button.disabled, false)
    assert.deepEqual(status, ['success', 'DONE'])
  }
  finally {
    globalThis.fetch = previousFetch
    Remote.setStatus = previousStatus
    Remote.translate = previousTranslate
    Remote.saving = previousSaving
  }
})

test('formatting shows syntax errors and preserves drafts', async () => {
  const previousFetch = fetch
  const previousStatus = Remote.setStatus
  const previousError = console.error
  const previousSaving = Remote.saving
  let status
  document.body.innerHTML = `${Remote.renderSettingsMenuContent()}<input class="global-config-input" value="unsaved">`
  Remote.saving = false
  Remote.setStatus = (...args) => { status = args }
  console.error = () => {}
  globalThis.fetch = async () => ({
    ok: false,
    status: 500,
    json: async () => ({ success: false, message: 'Unexpected token (3:1)' }),
  })
  try {
    await Remote.formatConfig()
    assert.deepEqual(status, ['error', 'Unexpected token (3:1)'])
    assert.equal(document.querySelector('.global-config-input').value, 'unsaved')
    assert.equal(document.querySelector('#format-config').disabled, false)
  }
  finally {
    globalThis.fetch = previousFetch
    Remote.setStatus = previousStatus
    console.error = previousError
    Remote.saving = previousSaving
  }
})

describe('hasForcedType', () => {
  test('root-level path (1 slash) -> forcedType true', () => {
    assert.equal(Remote.hasForcedType('<root>/position'), true)
    assert.equal(Remote.hasForcedType('<root>/port'), true)
  })

  test('nested path (2 slashes) -> forcedType false', () => {
    assert.equal(Remote.hasForcedType('<root>/config/key'), false)
  })

  test('deeply nested path -> forcedType false', () => {
    assert.equal(Remote.hasForcedType('<root>/a/b/c'), false)
  })

  test('no slash -> forcedType false', () => {
    assert.equal(Remote.hasForcedType('noslash'), false)
  })
})

describe('getTypeAsString', () => {
  test('null -> \'null\'', () => {
    assert.equal(Remote.getTypeAsString(null, '<root>/key'), 'null')
  })

  test('undefined -> \'undefined\'', () => {
    assert.equal(Remote.getTypeAsString(undefined, '<root>/key'), 'undefined')
  })

  test('array -> \'array\'', () => {
    assert.equal(Remote.getTypeAsString([1, 2, 3], '<root>/key'), 'array')
  })

  test('path \'<root>/position\' -> \'position\' regardless of value', () => {
    assert.equal(Remote.getTypeAsString('top_left', '<root>/position'), 'position')
    assert.equal(Remote.getTypeAsString(42, '<root>/position'), 'position')
  })

  test('string value -> \'string\'', () => {
    assert.equal(Remote.getTypeAsString('hello', '<root>/key'), 'string')
  })

  test('number value -> \'number\'', () => {
    assert.equal(Remote.getTypeAsString(42, '<root>/key'), 'number')
  })

  test('boolean value -> \'boolean\'', () => {
    assert.equal(Remote.getTypeAsString(true, '<root>/key'), 'boolean')
  })

  test('plain object -> \'object\'', () => {
    assert.equal(Remote.getTypeAsString({ a: 1 }, '<root>/key'), 'object')
  })
})

describe('config schema helpers', () => {
  test('puts remote security settings first in the editor', () => {
    const previousConfig = Remote.currentConfig
    const previousTranslate = Remote.translate
    Remote.currentConfig = { module: 'MMM-Remote-Control' }
    Remote.translate = key => key

    try {
      const editor = Remote.createObjectGUI('<root>/config', 'config', {
        customMenu: 'menu.json',
        apiKey: 'key',
        remotePassword: '123456',
        secureEndpoints: true,
        classes: {},
      })
      const labels = [...editor.querySelectorAll('.label-name')]
      const propertyKeys = new Set(['secureEndpoints', 'remotePassword', 'apiKey', 'customMenu', 'classes'])
      const visibleKeys = labels.map(label => label.textContent.trim()).filter(key => propertyKeys.has(key))

      assert.deepEqual(visibleKeys.slice(0, 3), ['secureEndpoints', 'remotePassword', 'apiKey'])
      assert.equal(visibleKeys.indexOf('customMenu') > visibleKeys.indexOf('apiKey'), true)
    }
    finally {
      Remote.currentConfig = previousConfig
      Remote.translate = previousTranslate
    }
  })

  test('applies schema minimum length to string inputs', () => {
    const label = Remote.createConfigElement('string')(
      '<root>/config/remotePassword',
      'remotePassword',
      '123456',
      'string',
      false,
      { type: 'string', minLength: 6 },
    )
    const input = label.querySelector('input')

    assert.equal(input.minLength, 6)
  })

  test('module catalog uses action labels instead of status labels', async () => {
    const originalLoadList = Remote.loadList,
      originalNavigateToModuleDetails = Remote.navigateToModuleDetails
    document.body.innerHTML = '<div id="add-module-results"></div>'
    Remote.loadList = async () => ({ data: [
      { name: 'MMM-Installed', installed: true },
      { name: 'MMM-Available', installed: false },
    ] })
    Remote.navigateToModuleDetails = () => {}
    Remote.translations = { ADD_TO_CONFIG: 'Add to config', INSTALL: 'Install' }

    try {
      await Remote.loadModulesToAdd()
      const buttons = [...document.querySelectorAll('.module-buttons .button')]
      assert.equal(buttons.some(button => button.textContent.includes('Add to config')), true)
      assert.equal(buttons.some(button => button.textContent.includes('Install')), true)
      assert.equal(buttons.some(button => button.textContent.trim() === 'Installed'), false)
    }
    finally {
      Remote.loadList = originalLoadList
      Remote.navigateToModuleDetails = originalNavigateToModuleDetails
      document.body.replaceChildren()
    }
  })

  test('module catalog filter combines installed state and search text', () => {
    Remote.savedData.moduleAvailable = [
      { name: 'MMM-Alpha', maintainer: 'One', description: 'Installed weather', installed: true },
      { name: 'MMM-Beta', maintainer: 'Two', description: 'Available weather', installed: false },
      { name: 'MMM-Gamma', maintainer: 'Three', description: 'Available transport', installed: false },
    ]
    document.body.innerHTML = Remote.savedData.moduleAvailable.map((module, index) => `
      <div class="module-line" id="module-${index}">
        <span id="install-module-${index}"></span>
      </div>`).join('')

    Remote.filterModules('weather', 'installed')
    assert.deepEqual([...document.querySelectorAll('.module-line')].map(element => element.classList.contains('hidden')), [false, true, true])

    Remote.filterModules('weather', 'available')
    assert.deepEqual([...document.querySelectorAll('.module-line')].map(element => element.classList.contains('hidden')), [true, false, true])

    document.body.insertAdjacentHTML('afterbegin', '<input id="add-module-search" value="">')
    Remote.applyModuleFilters()
    assert.deepEqual([...document.querySelectorAll('.module-line')].map(element => element.classList.contains('hidden')), [false, false, false])
  })

  test('loads module defaults through the module API', async () => {
    const previousGet = Remote.get,
      previousMetadata = Remote.moduleConfigMetadata
    let requestedRoute

    Remote.moduleConfigMetadata = new Map()
    Remote.get = async (route) => {
      requestedRoute = route
      return JSON.stringify({ data: { enabled: true }, schema: { type: 'object' } })
    }

    try {
      const metadata = await Remote.getModuleConfigMetadata('MMM Example')

      assert.equal(requestedRoute, 'api/module/MMM%20Example/DEFAULTS')
      assert.deepEqual(metadata.defaults, { enabled: true })
      assert.deepEqual(metadata.schema, { type: 'object' })
    }
    finally {
      Remote.get = previousGet
      Remote.moduleConfigMetadata = previousMetadata
    }
  })

  test('uses schema defaults when runtime defaults are unavailable', () => {
    const metadata = Remote.cacheModuleConfigMetadata('MMM-Schema-Only', {
      data: {},
      schema: {
        properties: {
          enabled: { type: 'boolean', default: true },
          timeout: { type: 'number', default: 500 },
          optional: { type: 'string' },
        },
      },
    })

    assert.deepEqual(metadata.defaults, { enabled: true, timeout: 500 })
  })

  test('runtime defaults override schema defaults', () => {
    const metadata = Remote.cacheModuleConfigMetadata('MMM-Overrides', {
      data: { timeout: 1000 },
      schema: {
        properties: {
          enabled: { type: 'boolean', default: true },
          timeout: { type: 'number', default: 500 },
        },
      },
    })

    assert.deepEqual(metadata.defaults, { enabled: true, timeout: 1000 })
  })

  test('suggests missing default and schema properties with their values', () => {
    const previousSchema = Remote.currentConfigSchema,
      previousDefaults = Remote.currentConfigDefaults
    Remote.currentConfigSchema = {
      type: 'object',
      properties: {
        fromSchema: { type: 'boolean', default: true },
        existing: { type: 'number' },
      },
    }
    Remote.currentConfigDefaults = {
      fromDefaults: { enabled: true },
      existing: 1,
    }

    try {
      const path = '<root>/config'
      assert.deepEqual(Remote.getSuggestedConfigKeys(path, { existing: 2 }), ['fromDefaults', 'fromSchema'])
      assert.deepEqual(Remote.getNewConfigValue(path, 'fromDefaults', 'string'), { enabled: true })
      assert.equal(Remote.getNewConfigValue(path, 'fromSchema', 'string'), true)
      assert.equal(Remote.getTypeAsString(undefined, `${path}/fromSchema`), 'boolean')
    }
    finally {
      Remote.currentConfigSchema = previousSchema
      Remote.currentConfigDefaults = previousDefaults
    }
  })

  test('enum controls preserve boolean values when reading the editor', () => {
    const previousSchema = Remote.currentConfigSchema,
      previousDefaults = Remote.currentConfigDefaults,
      previousTranslate = Remote.translate
    Remote.currentConfigSchema = {
      type: 'object',
      properties: { enabled: { type: 'boolean', enum: [false, true] } },
    }
    Remote.currentConfigDefaults = {}
    Remote.translate = key => key
    const editor = Remote.createObjectGUI('<root>', '', {
      module: 'example',
      config: { enabled: true },
    })
    document.body.append(editor)

    try {
      const select = document.getElementById('<root>/config/enabled')
      select.value = '0'
      const result = Remote.getModuleConfigFromUI()
      assert.equal(result.config.enabled, false)
      assert.equal(typeof result.config.enabled, 'boolean')
    }
    finally {
      editor.remove()
      Remote.currentConfigSchema = previousSchema
      Remote.currentConfigDefaults = previousDefaults
      Remote.translate = previousTranslate
    }
  })

  test('adds array items using the schema item enum', () => {
    const previousSchema = Remote.currentConfigSchema,
      previousDefaults = Remote.currentConfigDefaults,
      previousTranslate = Remote.translate,
      items = [true]
    Remote.currentConfigSchema = {
      type: 'object',
      properties: {
        items: { type: 'array', items: { type: 'boolean', enum: [false, true] } },
      },
    }
    Remote.currentConfigDefaults = { items: [] }
    Remote.translate = key => key
    const editor = Remote.createObjectGUI('<root>', '', {
      module: 'example',
      config: { items },
    })
    document.body.append(editor)

    try {
      document.getElementById('<root>/config/items').querySelector(':scope > .button').click()
      assert.deepEqual(items, [true, false])
      assert.equal(document.getElementById('<root>/config/items/#1').tagName.toLowerCase(), 'select')
    }
    finally {
      editor.remove()
      Remote.currentConfigSchema = previousSchema
      Remote.currentConfigDefaults = previousDefaults
      Remote.translate = previousTranslate
    }
  })

  test('clones object templates from module default arrays', () => {
    const previousSchema = Remote.currentConfigSchema,
      previousDefaults = Remote.currentConfigDefaults,
      previousTranslate = Remote.translate,
      template = { enabled: true },
      items = []
    Remote.currentConfigSchema = {
      type: 'object',
      properties: { items: { type: 'array', items: { type: 'object', properties: { enabled: { type: 'boolean' } } } } },
    }
    Remote.currentConfigDefaults = { items: [template] }
    Remote.translate = key => key
    const editor = Remote.createObjectGUI('<root>', '', {
      module: 'example',
      config: { items },
    })
    document.body.append(editor)

    try {
      document.getElementById('<root>/config/items').querySelector(':scope > .button').click()
      assert.deepEqual(items[0], template)
      assert.notEqual(items[0], template)
    }
    finally {
      editor.remove()
      Remote.currentConfigSchema = previousSchema
      Remote.currentConfigDefaults = previousDefaults
      Remote.translate = previousTranslate
    }
  })

  test('adds a suggested property selected from the native dropdown', () => {
    const previousSchema = Remote.currentConfigSchema,
      previousDefaults = Remote.currentConfigDefaults,
      previousTranslate = Remote.translate,
      config = {}
    Remote.currentConfigSchema = {
      type: 'object',
      properties: { suggested: { type: 'boolean' } },
    }
    Remote.currentConfigDefaults = { suggested: true }
    Remote.translate = key => key
    const editor = Remote.createObjectGUI('<root>', '', {
      module: 'example',
      config,
    })
    document.body.append(editor)

    try {
      const select = editor.querySelector(':scope .config-add-select')
      assert.equal(select.options[1].dataset.key, 'suggested')
      select.value = 'suggestion-0'
      select.dispatchEvent(new document.defaultView.Event('change'))
      const addButton = editor.querySelector(':scope .config-add-button')
      assert.equal(addButton.textContent.includes('ADD_ENTRY'), true)
      addButton.click()
      assert.deepEqual(config, { suggested: true })
      assert.deepEqual(Remote.getModuleConfigFromUI().config, { suggested: true })
    }
    finally {
      editor.remove()
      Remote.currentConfigSchema = previousSchema
      Remote.currentConfigDefaults = previousDefaults
      Remote.translate = previousTranslate
    }
  })

  test('adds a manually entered property without serializing the key input', () => {
    const previousSchema = Remote.currentConfigSchema,
      previousDefaults = Remote.currentConfigDefaults,
      previousTranslate = Remote.translate,
      config = {}
    Remote.currentConfigSchema = { type: 'object', properties: {} }
    Remote.currentConfigDefaults = {}
    Remote.translate = key => key
    const editor = Remote.createObjectGUI('<root>', '', {
      module: 'example',
      config,
    })
    document.body.append(editor)

    try {
      const select = editor.querySelector(':scope .config-add-select'),
        input = editor.querySelector(':scope .config-add-custom')
      select.value = 'custom-property'
      select.dispatchEvent(new document.defaultView.Event('change'))
      input.value = 'manualKey'
      editor.querySelector(':scope .config-add-button').click()
      assert.deepEqual(config, { manualKey: '' })
      assert.deepEqual(Remote.getModuleConfigFromUI().config, { manualKey: '' })
    }
    finally {
      editor.remove()
      Remote.currentConfigSchema = previousSchema
      Remote.currentConfigDefaults = previousDefaults
      Remote.translate = previousTranslate
    }
  })
})

describe('createConfigInput', () => {
  test('creates input element with correct id and class', () => {
    const input = Remote.createConfigInput('my-key', 'my-value', false)
    assert.equal(input.tagName.toLowerCase(), 'input')
    assert.equal(input.id, 'my-key')
    assert.ok(input.classList.contains('config-input'))
  })

  test('sets value when omitValue is false', () => {
    const input = Remote.createConfigInput('k', 'hello', false)
    assert.equal(input.value, 'hello')
  })

  test('does not set value when omitValue is true', () => {
    const input = Remote.createConfigInput('k', 'hello', true)
    assert.equal(input.value, '')
  })

  test('creates select element when element param is \'select\'', () => {
    const select = Remote.createConfigInput('s', '', false, 'select')
    assert.equal(select.tagName.toLowerCase(), 'select')
    assert.equal(select.id, 's')
  })
})

describe('schema descriptions', () => {
  test('renders descriptions as visible helper text', () => {
    const label = Remote.createConfigLabel(
      '<root>/config/enabled',
      'enabled',
      'boolean',
      false,
      'fa-tag',
      { description: 'Enable the module feature' },
    )
    const description = label.querySelector('.config-description')
    const input = Remote.createConfigInput('<root>/config/enabled', true)
    Remote.appendConfigControl(label, input)

    assert.equal(label.tagName.toLowerCase(), 'div')
    assert.ok(label.querySelector('.config-label-info').contains(description))
    assert.ok(label.querySelector('.config-label-control').contains(input))
    assert.ok(label.querySelector('.config-label-actions'))
    assert.equal(description.textContent, 'Enable the module feature')
    assert.equal(description.title, '')
  })
})

describe('backup manager requests', () => {
  test('renaming sends an uppercase PATCH request', async () => {
    const originalFetch = fetch
    const originalRefresh = Remote.loadBackupManager
    let request
    let didSetStatus = false
    const originalSetStatus = Remote.setStatus
    document.body.innerHTML = '<div class="backup-page-content"></div>'
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      value: async (url, options) => {
        request = { url, options }
        return Response.json({ success: true }, { status: 200 })
      },
    })
    Remote.loadBackupManager = async () => {}
    Remote.setStatus = () => { didSetStatus = true }

    try {
      await Remote.updateBackup(7, { name: 'Before update' })
      assert.equal(didSetStatus, false)
      assert.equal(request.options.method, 'PATCH')
      assert.equal(request.url, './api/backups/7')
      assert.deepEqual(JSON.parse(request.options.body), { name: 'Before update' })
    }
    finally {
      Object.defineProperty(globalThis, 'fetch', {
        configurable: true,
        value: originalFetch,
      })
      Remote.loadBackupManager = originalRefresh
      Remote.setStatus = originalSetStatus
      document.body.replaceChildren()
    }
  })

  test('renames a backup inline and cancels without a request', async () => {
    const originalUpdateBackup = Remote.updateBackup
    const originalTranslations = Remote.translations
    Remote.translations = { SAVE: 'Save', CANCEL: 'Cancel', RESTORE: 'Restore' }
    document.body.innerHTML = '<div class="backup-page-content"></div>'
    let update
    Remote.updateBackup = async (id, changes, trigger) => { update = { id, changes, trigger } }
    Remote.renderBackupManager([{
      id: 7,
      name: 'Before update',
      size: 2048,
      createdAt: '2026-12-29T00:00:00Z',
      pinned: false,
    }])

    try {
      document.querySelector('[aria-label="Rename"]').click()
      let form = document.querySelector('.backup-rename-form')
      assert.ok(form)
      form.querySelector('[aria-label="Cancel"]').click()
      assert.equal(document.querySelector('.backup-page-content').textContent.includes('Before update'), true)
      assert.equal(update, undefined)

      document.querySelector('[aria-label="Rename"]').click()
      document.querySelector('.backup-rename-input').dispatchEvent(new document.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      assert.equal(document.querySelector('.backup-rename-form'), null)
      assert.equal(update, undefined)

      document.querySelector('[aria-label="Rename"]').click()
      form = document.querySelector('.backup-rename-form')
      const input = form.querySelector('input')
      input.value = 'After update'
      form.dispatchEvent(new document.defaultView.Event('submit', { bubbles: true, cancelable: true }))
      assert.equal(update.id, 7)
      assert.deepEqual(update.changes, { name: 'After update' })
      assert.equal(form.getAttribute('aria-busy'), 'true')
    }
    finally {
      Remote.updateBackup = originalUpdateBackup
      Remote.translations = originalTranslations
      document.body.replaceChildren()
    }
  })

  test('reports an HTTP error for an empty API response', async () => {
    await assert.rejects(
      Remote.parseBackupResponse(new Response('', { status: 405 })),
      /Backup request failed \(HTTP 405\)/u,
    )
  })

  test('keeps the rename form editable after a failed request', async () => {
    const originalFetch = fetch
    const originalSetStatus = Remote.setStatus
    const originalTranslations = Remote.translations
    const originalConsoleError = console.error
    document.body.innerHTML = '<div class="backup-page-content"></div>'
    Remote.translations = { SAVE: 'Save', CANCEL: 'Cancel', RESTORE: 'Restore' }
    globalThis.fetch = async () => Response.json({ success: false, message: 'Save failed' }, { status: 500 })
    console.error = () => {}
    let status
    Remote.setStatus = (type, message) => { status = { type, message } }

    try {
      Remote.renderBackupManager([{ id: 7, name: 'Before', size: 1, createdAt: '2026-12-29T00:00:00Z' }])
      document.querySelector('[aria-label="Rename"]').click()
      const form = document.querySelector('.backup-rename-form')
      const input = form.querySelector('input')
      input.value = 'After'
      form.dispatchEvent(new document.defaultView.Event('submit', { bubbles: true, cancelable: true }))
      await new Promise(resolve => setImmediate(resolve))

      assert.equal(form.isConnected, true)
      assert.equal(input.value, 'After')
      assert.equal(input.disabled, false)
      assert.equal(form.hasAttribute('aria-busy'), false)
      assert.deepEqual(status, { type: 'error', message: 'Save failed' })
    }
    finally {
      globalThis.fetch = originalFetch
      Remote.setStatus = originalSetStatus
      Remote.translations = originalTranslations
      console.error = originalConsoleError
      document.body.replaceChildren()
    }
  })

  test('rechecks authentication after a forbidden backup request', async () => {
    const originalAuthenticate = Remote.authenticate
    let authenticationChecks = 0
    Remote.authenticate = async () => {
      authenticationChecks += 1
      return false
    }

    try {
      await assert.rejects(
        Remote.parseBackupResponse(Response.json({ success: false, message: 'Forbidden' }, { status: 403 })),
        /Authentication failed/u,
      )
      assert.equal(authenticationChecks, 1)
    }
    finally {
      Remote.authenticate = originalAuthenticate
    }
  })

  test('renders aligned backup and current lines side by side', async () => {
    const originalFetch = fetch
    const originalNavigateToMenu = Remote.navigateToMenu
    document.body.innerHTML = '<div class="backup-diff-page-content"></div>'
    let route
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      value: async () => Response.json({
        success: true,
        diff: {
          text: 'unused',
          rows: [{
            type: 'changed',
            before: 'old value',
            after: 'new value',
            beforeNumber: 4,
            afterNumber: 4,
          }],
        },
      }),
    })
    Remote.navigateToMenu = (menu) => { route = menu }

    try {
      await Remote.showBackupDiff(2, 'Before update')
      assert.equal(route, 'backup-diff-2')
      await Remote.loadBackupDiff(2)
      const rendered = document.querySelector('.backup-diff-page-content')
      const cells = rendered.querySelectorAll('.backup-diff-cell')
      assert.equal(cells.length, 2)
      assert.match(cells[0].textContent, /4old value/u)
      assert.match(cells[1].textContent, /4new value/u)
      assert.equal(cells[0].classList.contains('backup-diff-changed'), true)
      assert.equal(rendered.querySelectorAll('.backup-diff-column-heading').length, 2)
    }
    finally {
      Object.defineProperty(globalThis, 'fetch', {
        configurable: true,
        value: originalFetch,
      })
      Remote.navigateToMenu = originalNavigateToMenu
      document.body.replaceChildren()
    }
  })
})

describe('updateSliderThumbColor', () => {
  test('brightness at 0% -> dark thumb color', () => {
    const slider = makeSlider(0)
    Remote.updateSliderThumbColor(slider, 'brightness')
    assert.equal(slider._props['--thumb-color'], 'rgb(50, 50, 50)')
  })

  test('brightness at 100% -> bright white thumb', () => {
    const slider = makeSlider(100)
    Remote.updateSliderThumbColor(slider, 'brightness')
    assert.equal(slider._props['--thumb-color'], 'rgb(255, 255, 255)')
  })

  test('brightness also sets --track-gradient', () => {
    const slider = makeSlider(50)
    Remote.updateSliderThumbColor(slider, 'brightness')
    assert.ok(
      slider._props['--track-gradient'].startsWith('linear-gradient'),
      'track gradient should be set',
    )
  })

  test('temp at 0% -> cool blue thumb', () => {
    const slider = makeSlider(0)
    Remote.updateSliderThumbColor(slider, 'temp')
    assert.equal(slider._props['--thumb-color'], 'rgb(100, 181, 246)')
  })

  test('temp at 100% -> warm orange thumb', () => {
    const slider = makeSlider(100)
    Remote.updateSliderThumbColor(slider, 'temp')
    assert.equal(slider._props['--thumb-color'], 'rgb(255, 147, 41)')
  })

  test('unknown type -> no CSS properties set', () => {
    const slider = makeSlider(50)
    Remote.updateSliderThumbColor(slider, 'unknown-type')
    assert.equal(Object.keys(slider._props).length, 0)
  })
})
