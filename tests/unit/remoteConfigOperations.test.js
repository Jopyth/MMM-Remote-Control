const assert = require('node:assert/strict')
const { describe, test } = require('node:test')

function prepareGlobalConfigSave(Remote) {
  Remote.generalConfigChanged = new Set()
  Remote.generalConfigOriginal = {
    address: 'localhost',
    port: 8080,
    ipWhitelist: ['127.0.0.1'],
    language: 'en',
    logLevel: ['INFO'],
    timeFormat: 24,
    useHttps: false,
    electronOptions: { fullscreen: true },
  }
  Remote.savedData = { config: { ...Remote.generalConfigOriginal, modules: [] } }
  Remote.configModulesOriginal = []
  Remote.deletedModules = []
}

describe('remote config operation builder', () => {
  test('creates only changed module setting operations', async () => {
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-config.mjs')

    const operations = []
    Remote.appendConfigDiff(
      ['modules', 0],
      {
        module: 'clock',
        position: 'top_left',
        config: { showWeek: false, untouched: 5 },
      },
      {
        module: 'clock',
        position: 'top_right',
        config: { showWeek: true, added: 'value' },
      },
      operations,
    )

    assert.deepEqual(operations, [
      { op: 'set', path: ['modules', 0, 'position'], value: 'top_right' },
      { op: 'remove', path: ['modules', 0, 'config', 'untouched'] },
      { op: 'set', path: ['modules', 0, 'config', 'showWeek'], value: true },
      { op: 'add', path: ['modules', 0, 'config'], key: 'added', value: 'value' },
    ])
  })

  test('creates root operations for changed general settings', async () => {
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-config.mjs')

    const operations = []
    Remote.appendConfigDiff(
      [],
      { address: 'localhost', port: 8080, ipWhitelist: ['127.0.0.1'] },
      { address: '0.0.0.0', port: 8080, ipWhitelist: ['127.0.0.1'] },
      operations,
    )

    assert.deepEqual(operations, [
      { op: 'set', path: ['address'], value: '0.0.0.0' },
    ])
  })

  test('normalizes system menu route', async () => {
    const { Remote } = await import('../../remote/remote.mjs')
    const { registerRemoteMenuRouting } = await import('../../remote/remote-menu-routing.mjs')
    registerRemoteMenuRouting(Remote)

    assert.equal(Remote.normalizeMenuName('system-menu'), 'system-menu')
    assert.equal(Remote.normalizeMenuName('#system-menu'), 'system-menu')
  })

  test('resolves module config page routes', async () => {
    const { Remote } = await import('../../remote/remote.mjs')
    const { registerRemoteMenuRouting } = await import('../../remote/remote-menu-routing.mjs')
    await import('../../remote/remote-render.mjs')
    registerRemoteMenuRouting(Remote)

    assert.equal(Remote.resolveRoute('module-config-3').status, 'ready')
    assert.equal(Remote.renderMenu('module-config-3').includes('module-config-editor'), true)
    assert.equal(Remote.renderMenu('module-config-3').includes('popup'), false)
  })

  test('opens Remote Control module settings directly', async () => {
    const { Window } = await import('happy-dom')
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-config.mjs')
    const window = new Window()
    const previousDocument = Reflect.get(globalThis, 'document')
    const previousLocation = Reflect.get(globalThis, 'location')
    Reflect.set(globalThis, 'document', window.document)
    Reflect.set(globalThis, 'location', window.location)
    const originalNavigateToMenu = Remote.navigateToMenu
    const originalCreatePopup = Remote.createConfigPopup
    let popupIndex
    Remote.savedData = { config: { modules: [
      { module: 'clock', config: {} },
      { module: 'MMM-Remote-Control', config: {} },
    ] } }
    Remote.navigateToMenu = (menu) => { location.hash = menu }
    Remote.createConfigPopup = async (index) => {
      popupIndex = index
      Remote.navigateToMenu(`module-config-${index}`)
    }

    try {
      await Remote.openRemoteControlSettings()
      assert.equal(location.hash, '#module-config-1')
      assert.equal(popupIndex, 1)
    }
    finally {
      Remote.navigateToMenu = originalNavigateToMenu
      Remote.createConfigPopup = originalCreatePopup
      if (previousDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previousDocument)
      if (previousLocation === undefined) Reflect.deleteProperty(globalThis, 'location')
      else Reflect.set(globalThis, 'location', previousLocation)
      window.happyDOM.abort()
    }
  })

  test('clears save busy state when no acknowledgement arrives', async () => {
    const { Window } = await import('happy-dom')
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-config.mjs')
    const window = new Window()
    const previousDocument = Reflect.get(globalThis, 'document')
    Reflect.set(globalThis, 'document', window.document)
    document.body.innerHTML = '<button id="save-config"></button><div class="settings-save-notice hidden"></div>'
    Remote.savedData = { config: { modules: [] } }
    Remote.configModulesOriginal = []
    Remote.generalConfigOriginal = {}
    Remote.generalConfigChanged = new Set()
    Remote.deletedModules = []
    Remote.sendSocketNotification = () => {}
    Remote.saving = false

    try {
      await Remote.saveConfig()
      assert.equal(document.querySelector('#save-config').classList.contains('saving'), true)
      Remote.handleConfigSaveTimeout()
      assert.equal(Remote.saving, false)
      assert.equal(document.querySelector('#save-config').classList.contains('saving'), false)
      assert.equal(document.querySelector('.settings-save-notice').classList.contains('hidden'), false)
    }
    finally {
      clearTimeout(Remote.configSaveTimeout)
      Remote.saving = false
      if (previousDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previousDocument)
      window.happyDOM.abort()
    }
  })

  test('blocks a short remote password before sending config', async () => {
    const { Window } = await import('happy-dom')
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-utils.mjs')
    await import('../../remote/remote-config.mjs')
    const window = new Window()
    const previousDocument = Reflect.get(globalThis, 'document')
    Reflect.set(globalThis, 'document', window.document)
    document.body.innerHTML = '<button id="save-config"></button><div class="settings-save-notice hidden"></div><input class="global-config-input" data-config-key="language" data-config-type="string" value="de">'
    const originalSend = Remote.sendSocketNotification
    const originalAuthText = Remote.authText
    let notification
    Remote.sendSocketNotification = (name, payload) => { notification = { name, payload } }
    Remote.authText = key => ({
      AUTH_CONFIGURE_CREDENTIAL: 'Configure remotePassword for MMM-Remote-Control.',
      AUTH_PASSWORD_TOO_SHORT: 'Please use at least 6 characters.',
      AUTH_REMOTE_PASSWORD_LABEL: 'Remote password (at least 6 characters)',
    })[key]
    Remote.savedData = { config: { language: 'en', modules: [{ module: 'MMM-Remote-Control', config: { remotePassword: '123' } }] } }
    Remote.configModulesOriginal = structuredClone(Remote.savedData.config.modules)
    Remote.generalConfigOriginal = { language: 'en' }
    Remote.generalConfigChanged = new Set(['language'])
    Remote.deletedModules = []
    Remote.saving = false

    try {
      await Remote.saveConfig()
      assert.equal(notification, undefined)
      assert.equal(Remote.saving, false)
      assert.equal(document.querySelector('#save-config').classList.contains('saving'), false)
      assert.equal(document.querySelector('.settings-save-notice').classList.contains('hidden'), false)
      assert.equal(document.querySelector('.settings-save-notice > span').textContent, 'Configure remotePassword for MMM-Remote-Control. Please use at least 6 characters.')
      assert.equal(document.querySelector('.settings-password-correction input').type, 'password')
      const form = document.querySelector('.settings-password-correction')
      const input = form.querySelector('input')
      input.value = '12345'
      form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
      assert.equal(notification, undefined)
      input.value = 'new-password'
      form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
      assert.equal(notification.name, 'NEW_CONFIG')
      assert.deepEqual(notification.payload.operations, [
        { op: 'set', path: ['modules', 0, 'config', 'remotePassword'], value: 'new-password' },
        { op: 'set', path: ['language'], value: 'de' },
      ])
      input.value = 'another-password'
      form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
      assert.equal(notification.payload.config.modules[0].config.remotePassword, 'new-password')
    }
    finally {
      clearTimeout(Remote.configSaveTimeout)
      Remote.sendSocketNotification = originalSend
      Remote.authText = originalAuthText
      if (previousDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previousDocument)
      window.happyDOM.abort()
    }
  })

  test('does not reload module list after editor-page save', async () => {
    const { Window } = await import('happy-dom')
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-config.mjs')
    const window = new Window()
    const previousDocument = Reflect.get(globalThis, 'document')
    Reflect.set(globalThis, 'document', window.document)
    const originalNavigate = Remote.navigateToMenu
    const originalLoad = Remote.loadConfigModules
    let route
    let didReload = false
    Remote.currentMenu = 'module-config-8'
    Remote.navigateToMenu = (menu) => { route = menu }
    Remote.loadConfigModules = () => { didReload = true }
    Remote.setConfigSaveBusy = () => {}
    Remote.clearSaveButtonDirty = () => {}

    try {
      Remote.handleSaveConfig({ success: true })
      assert.equal(route, 'installed-modules-menu')
      assert.equal(didReload, false)
      assert.equal(Remote.pendingConfigSaveNotice, true)
    }
    finally {
      Remote.navigateToMenu = originalNavigate
      Remote.loadConfigModules = originalLoad
      Remote.currentMenu = ''
      Remote.pendingConfigSaveNotice = false
      if (previousDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previousDocument)
      window.happyDOM.abort()
    }
  })

  test('restore config uses local row busy state without global loading overlay', async () => {
    const { Window } = await import('happy-dom')
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-config.mjs')
    const window = new Window()
    const previousDocument = Reflect.get(globalThis, 'document')
    Reflect.set(globalThis, 'document', window.document)
    document.body.innerHTML = '<table><tr><td><button class="backup-action"><span class="fa fa-history"></span></button></td></tr></table>'
    const originalSend = Remote.sendSocketNotification
    const originalSetStatus = Remote.setStatus
    const originalLoad = Remote.loadBackupManager
    const button = document.querySelector('.backup-action')
    let didShowGlobalLoading = false
    let notification
    Remote.sendSocketNotification = (name, payload) => { notification = { name, payload } }
    Remote.setStatus = (status) => { didShowGlobalLoading ||= status === 'loading' }
    Remote.loadBackupManager = () => {}

    try {
      Remote.restoreConfig('2026-12-29T00:00:00Z', button)
      assert.equal(notification.name, 'UNDO_CONFIG')
      assert.equal(button.getAttribute('aria-busy'), 'true')
      assert.equal(button.closest('tr').classList.contains('restoring'), true)
      assert.equal(didShowGlobalLoading, false)

      Remote.handleSaveConfig({ success: true })
      assert.equal(button.closest('tr').classList.contains('restoring'), false)
      assert.equal(Remote.restoreButton, undefined)
    }
    finally {
      Remote.sendSocketNotification = originalSend
      Remote.setStatus = originalSetStatus
      Remote.loadBackupManager = originalLoad
      if (previousDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previousDocument)
      window.happyDOM.abort()
    }
  })

  test('requires explicit confirmation before restoring a backup', async () => {
    const { Window } = await import('happy-dom')
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-utils.mjs')
    await import('../../remote/remote-config.mjs')
    const window = new Window()
    const previousDocument = Reflect.get(globalThis, 'document')
    Reflect.set(globalThis, 'document', window.document)
    document.body.innerHTML = '<div id="result"><div id="result-contents"></div></div><div id="result-overlay"></div>'
    const originalRestore = Remote.restoreConfig
    const originalSetStatus = Remote.setStatus
    let restoredDate
    let dialog
    Remote.restoreConfig = (date) => { restoredDate = date }
    Remote.setStatus = (status, message, content) => { dialog = content }
    Remote.translations = {
      RESTORE: 'Wiederherstellen',
      CANCEL: 'Abbrechen',
      CONFIRM_RESTORE_BACKUP: '„{name}“ wiederherstellen? Die aktuelle Konfiguration wird ersetzt.',
    }
    const trigger = document.createElement('button')

    try {
      Remote.confirmBackupRestore({ id: 7, name: 'Before update', createdAt: '2026-12-29T00:00:00Z' }, trigger)
      assert.equal(restoredDate, undefined)
      assert.equal(dialog.getAttribute('role'), 'dialog')
      assert.equal(dialog.querySelector('p').textContent, '„Before update“ wiederherstellen? Die aktuelle Konfiguration wird ersetzt.')
      assert.equal(dialog.querySelectorAll('button').length, 2)
      dialog.querySelector('button').click()
      assert.equal(restoredDate, '2026-12-29T00:00:00Z')
    }
    finally {
      Remote.restoreConfig = originalRestore
      Remote.setStatus = originalSetStatus
      if (previousDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previousDocument)
      window.happyDOM.abort()
    }
  })

  test('waits for config data before saving', async () => {
    const { Window } = await import('happy-dom')
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-config.mjs')
    const window = new Window()
    const previousDocument = Reflect.get(globalThis, 'document')
    Reflect.set(globalThis, 'document', window.document)
    const originalLoadList = Remote.loadList
    const originalSend = Remote.sendSocketNotification
    let notification
    Remote.savedData = {}
    Remote.loadList = async () => ({ data: { modules: [] } })
    Remote.setConfigSaveBusy = () => {}
    Remote.sendSocketNotification = (name, payload) => { notification = { name, payload } }
    Remote.saving = false
    Remote.deletedModules = []
    Remote.generalConfigChanged = new Set()

    try {
      await Remote.saveConfig()
      assert.equal(notification.name, 'NEW_CONFIG')
      assert.equal(Array.isArray(Remote.savedData.config.modules), true)
    }
    finally {
      Remote.loadList = originalLoadList
      Remote.sendSocketNotification = originalSend
      Remote.saving = false
      if (previousDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previousDocument)
      window.happyDOM.abort()
    }
  })

  test('renders global settings and saves changed fields as root operations', async () => {
    const { Window } = await import('happy-dom')
    const { Remote } = await import('../../remote/remote.mjs')
    await import('../../remote/remote-utils.mjs')
    await import('../../remote/remote-config.mjs')
    Remote.buttons = { 'restart-mm-button': () => {}, 'refresh-mm-button': () => {} }
    const originalLoadConfigModules = Remote.loadConfigModules
    Remote.loadConfigModules = async () => {}
    const window = new Window()
    const previousDocument = Reflect.get(globalThis, 'document')
    Reflect.set(globalThis, 'document', window.document)
    const container = document.createElement('div')
    container.id = 'general-config-settings'
    const saveButton = document.createElement('button')
    saveButton.id = 'save-config'
    document.body.append(container, saveButton)
    let notification
    let didSetStatus = false
    prepareGlobalConfigSave(Remote)
    Remote.sendSocketNotification = (name, payload) => {
      notification = { name, payload }
    }
    Remote.setStatus = () => { didSetStatus = true }

    try {
      document.body.insertAdjacentHTML('afterbegin', '<div class="settings-save-notice hidden"></div>')
      Remote.renderGeneralConfigSettings(Remote.savedData.config)
      const address = document.querySelector('[data-config-key="address"]')
      const warning = document.querySelector('.general-config-warning')
      assert.equal(address.value, 'localhost')
      assert.equal(document.querySelector('[data-config-key="port"]').value, '8080')
      assert.equal(document.querySelector('[data-config-key="language"]').value, 'en')
      assert.equal(document.querySelector('[data-config-key="logLevel"]').value, 'INFO')
      assert.deepEqual(Remote.readGeneralConfigInput(document.querySelector('[data-config-key="ipWhitelist"]')), ['127.0.0.1'])
      assert.deepEqual(Remote.readGeneralConfigInput(document.querySelector('[data-config-key="logLevel"]')), ['INFO'])
      assert.equal(document.querySelector('[data-config-key="useHttps"]').type, 'checkbox')
      assert.equal(JSON.parse(document.querySelector('[data-config-key="electronOptions"]').value).fullscreen, true)
      assert.equal(warning.hidden, true)

      address.value = '0.0.0.0'
      address.dispatchEvent(new window.Event('input'))
      assert.equal(warning.hidden, false)
      assert.equal(saveButton.classList.contains('save-button-dirty'), true)
      address.value = 'localhost'
      address.dispatchEvent(new window.Event('input'))
      assert.deepEqual([...Remote.generalConfigChanged], [])
      assert.equal(saveButton.classList.contains('save-button-dirty'), false)
      assert.equal(warning.hidden, true)
      address.value = '0.0.0.0'
      address.dispatchEvent(new window.Event('input'))
      const language = document.querySelector('[data-config-key="language"]')
      language.value = 'de'
      language.dispatchEvent(new window.Event('input'))
      const useHttps = document.querySelector('[data-config-key="useHttps"]')
      useHttps.checked = true
      useHttps.dispatchEvent(new window.Event('input'))

      await Remote.saveConfig()
      assert.equal(notification.name, 'NEW_CONFIG')
      Remote.handleSaveConfig({ success: true })
      assert.equal(didSetStatus, false)
      assert.equal(document.querySelector('.settings-save-notice').classList.contains('hidden'), false)
      assert.deepEqual(notification.payload.operations, [
        { op: 'set', path: ['address'], value: '0.0.0.0' },
        { op: 'set', path: ['language'], value: 'de' },
        { op: 'set', path: ['useHttps'], value: true },
      ])
    }
    finally {
      Remote.loadConfigModules = originalLoadConfigModules
      if (previousDocument === undefined) Reflect.deleteProperty(globalThis, 'document')
      else Reflect.set(globalThis, 'document', previousDocument)
      window.happyDOM.abort()
    }
  })
})
