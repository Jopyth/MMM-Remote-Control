import { Remote } from './remote.mjs'

export const STATIC_MENU_NAMES = new Set([
  'main-menu',
  'system-menu',
  'edit-menu',
  'settings-menu',
  'modules-menu',
  'installed-modules-menu',
  'module-visibility-menu',
  'backup-menu',
  'classes-menu',
  'update-menu',
  'alert-menu',
  'notification-menu',
  'links-menu',
  'add-module-menu',
])

const BACK_TARGETS = {
  'backup-menu': 'settings-menu',
  'module-control-menu': 'modules-menu',
  'installed-modules-menu': 'modules-menu',
  'module-visibility-menu': 'modules-menu',
  'add-module-menu': 'modules-menu',
  'update-menu': 'modules-menu',
}

export const MENU_SIDE_EFFECTS = {
  async 'main-menu'() {
    this.injectDynamicMenuButtons('main-menu')
    await this.applyMainMenuVisibilityRules()
  },
  'modules-menu'() {
    this.injectDynamicMenuButtons('modules-menu')
    if (!this.dynamicMenus?.['module-control']) {
      this.sendSocketNotification('REMOTE_CLIENT_CONNECTED')
    }
  },
  'edit-menu'() {
    this.attachEditMenuListeners()
    this.loadSettings()
  },
  'settings-menu'() {
    this.loadConfigModules({ shouldRenderModules: false })
  },
  'installed-modules-menu'() {
    this.loadConfigModules({ shouldRenderGeneral: false })
  },
  'module-visibility-menu'() {
    this.loadVisibleModules()
  },
  'backup-menu'() {
    this.loadBackupManager()
  },
  'classes-menu'() {
    this.loadClasses()
  },
  'update-menu'() {
    this.loadModulesToUpdate()
  },
  'links-menu'() {
    this.loadLinks()
  },
  'add-module-menu'() {
    this.attachSearchListeners()
    this.loadModulesToAdd()
  },
  'notification-menu'() {
    this.setupNotificationForm()
    this.restoreFormState('notification-menu')
  },
  'alert-menu'() {
    this.restoreFormState('alert-menu')
  },
}

/**
 * Registers routing helpers and menu side effects on the Remote object.
 * @param {object} remote - Remote object to extend
 */
export function registerRemoteMenuRouting(remote = Remote) {
  Object.assign(remote, {
    normalizeMenuName(menuName = 'main-menu') {
      return menuName.startsWith('#') ? menuName.slice(1) : menuName
    },

    buildCurrentRoute(menuName) {
      return {
        targetMenu: menuName,
        resolvedMenu: menuName,
        status: 'ready',
      }
    },

    getCurrentHashMenu() {
      return this.normalizeMenuName(location.hash || 'main-menu')
    },

    getBackMenu(menuName) {
      if (/^module-config-\d+$/u.test(menuName)) return 'installed-modules-menu'
      if (/^module-details-\d+$/u.test(menuName)) return 'add-module-menu'
      if (/^changelog-.+$/u.test(menuName)) return 'update-menu'
      if (/^backup-diff-\d+$/u.test(menuName)) return 'backup-menu'
      return BACK_TARGETS[menuName] ?? 'main-menu'
    },

    navigateToMenu(menuName, options = {}) {
      const normalizedMenu = this.normalizeMenuName(menuName),
        currentHashMenu = this.getCurrentHashMenu(),
        shouldUpdateHash = options.updateHash !== false
      if (!shouldUpdateHash || currentHashMenu === normalizedMenu) {
        return this.showMenu(normalizedMenu)
      }

      if (options.suppressHashChangeHandler === true) {
        this.skipHashChange = true
      }
      location.hash = normalizedMenu
    },

    handleHashChange() {
      if (this.skipHashChange) {
        this.skipHashChange = false
        return
      }
      this.showMenu(this.getCurrentHashMenu())
    },

    resolveRoute(menuName = 'main-menu') {
      const targetMenu = menuName,
        isModuleConfigMenu = /^module-config-\d+$/u.test(targetMenu),
        isModuleDetailsMenu = /^module-details-\d+$/u.test(targetMenu),
        isChangelogMenu = /^changelog-.+$/u.test(targetMenu),
        isBackupDiffMenu = /^backup-diff-\d+$/u.test(targetMenu),
        isKnownMenu = isModuleConfigMenu || isModuleDetailsMenu || isChangelogMenu || isBackupDiffMenu || STATIC_MENU_NAMES.has(targetMenu) || Boolean(this.findDynamicMenuData(targetMenu))
      if (isKnownMenu) {
        return {
          targetMenu: targetMenu,
          resolvedMenu: targetMenu,
          status: 'ready',
        }
      }
      if (targetMenu.endsWith('-menu')) {
        return {
          targetMenu: targetMenu,
          resolvedMenu: 'main-menu',
          status: 'loading-dynamic',
        }
      }

      return {
        targetMenu: targetMenu,
        resolvedMenu: 'main-menu',
        status: 'not-found',
      }
    },
  })
}
