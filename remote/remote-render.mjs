import { Remote } from './remote.mjs'

/**
 * Renders a simple navigation button.
 * @param {string} id - Element ID
 * @param {string} icon - Font Awesome icon class (e.g. "fa-power-off")
 * @param {string} text - Visible button text
 * @param {boolean} [hasArrow] - Whether to append a right-arrow chevron
 * @param {string} [hash] - Optional URL hash to set on click via data-hash attribute
 * @returns {string} HTML string for the button
 */
function navButton(id, icon, text, hasArrow = false, hash = '') {
  const arrow = hasArrow ? '<span class="fa fa-fw fa-angle-right" aria-hidden="true"></span>' : ''
  const hashAttribute = hash ? ` data-hash="${hash}"` : ''
  return `<div id="${id}" class="button"${hashAttribute} role="button" tabindex="0">
      <span class="fa fa-fw ${icon}" aria-hidden="true"></span>
      <span class="text">${text}</span>
      ${arrow}
    </div>`
}

/**
 * Renders a stacked-icon navigation button (two overlapping Font Awesome icons).
 * @param {string} id - Element ID
 * @param {string} innerIcon - Font Awesome class for the inner/foreground icon
 * @param {string} text - Visible button text
 * @param {boolean} [hasArrow] - Whether to append a right-arrow chevron
 * @param {string} [hash] - Optional URL hash to set on click via data-hash attribute
 * @returns {string} HTML string for the stacked button
 */
function stackButton(id, innerIcon, text, hasArrow = false, hash = '') {
  const arrow = hasArrow ? '<span class="fa fa-fw fa-angle-right" aria-hidden="true"></span>' : ''
  const hashAttribute = hash ? ` data-hash="${hash}"` : ''
  return `<div id="${id}" class="button"${hashAttribute} role="button" tabindex="0">
      <span class="stack fa-fw">
        <span class="fa fa-fw fa-television outer-label fa-stack-1x" aria-hidden="true"></span>
        <span class="fa fa-fw ${innerIcon} inner-monitor-label fa-stack-1x" aria-hidden="true"></span>
      </span>
      <span class="text">${text}</span>
      ${arrow}
    </div>`
}

/**
 * Renders a "result list" container used by edit/classes/settings/update/add menus.
 * Each container has a loading, empty, and results div.
 * @param {string} id - ID prefix (e.g. "visible-modules" → "#visible-modules-container")
 * @param {string} loadingText - Translated "loading" label
 * @param {string} emptyText - Translated "no modules" label
 * @param {string} [dataParent] - Optional data-parent attribute value
 * @returns {string} HTML string for the result list container
 */
function resultList(id, loadingText, emptyText, dataParent = '') {
  const dataAttribute = dataParent ? ` data-parent="${dataParent}"` : ''
  return `<div id="${id}-container" class="result-list"${dataAttribute}>
        <div id="${id}-loading">
          <span class="fa fa-fw fa-spinner fa-pulse"></span>
          <span class="text">${loadingText}</span>
        </div>
        <div id="${id}-empty" class="hidden">
          <span class="fa fa-fw fa-exclamation-circle"></span>
          <span class="text">${emptyText}</span>
        </div>
        <div id="${id}-results" class="results small">
          <!-- elements are inserted here -->
        </div>
      </div>`
}

/**
 * Renders an inline reset button for a slider or color picker.
 * @param {string} id - ID prefix (e.g. "brightness" → id="brightness-reset")
 * @param {string} label - aria-label for accessibility
 * @returns {string} HTML string for the reset button
 */
function resetButton(id, label) {
  return `<button id="${id}-reset" class="inline-menu-element hidden button" type="button" aria-label="${label}" title="${label}"><span class="fa fa-fw fa-undo" aria-hidden="true"></span></button>`
}

Object.assign(Remote, {

  /**
   * Returns HTML for only the requested menu.
   * Used by showMenu() to lazy-render the active menu into <main>.
   * @param {string} menuName - The menu identifier (e.g. "main-menu")
   * @returns {string} HTML string for the menu
   */
  renderMenu(menuName) {
    if (/^module-config-\d+$/u.test(menuName)) return this.renderModuleConfigMenu()
    if (/^module-details-\d+$/u.test(menuName)) return this.renderModuleDetailsMenu()
    if (/^changelog-.+$/u.test(menuName)) return this.renderChangelogMenu()
    if (/^backup-diff-\d+$/u.test(menuName)) return this.renderBackupDiffMenu()
    const renderers = {
      'main-menu': () => this.renderMainMenu(),
      'system-menu': () => this.renderPowerMenu(),
      'edit-menu': () => this.renderEditMenu(),
      'settings-menu': () => this.renderSettingsMenu(),
      'modules-menu': () => this.renderModulesMenu(),
      'installed-modules-menu': () => this.renderInstalledModulesMenu(),
      'module-visibility-menu': () => this.renderModuleVisibilityMenu(),
      'backup-menu': () => this.renderBackupMenu(),
      'classes-menu': () => this.renderClassesMenu(),
      'update-menu': () => this.renderUpdateMenu(),
      'alert-menu': () => this.renderAlertMenu(),
      'notification-menu': () => this.renderNotificationMenu(),
      'links-menu': () => this.renderLinksMenu(),
      'add-module-menu': () => this.renderAddModuleMenu(),
    }
    const renderer = renderers[menuName]
    return renderer ? renderer() : ''
  },

  /**
   * Returns HTML for the main menu (navigation buttons only).
   * @returns {string} HTML string for the main menu nav
   */
  renderMainMenu() {
    const t = key => this.translate(key)
    return `<nav class="menu-nav responsive-menu-grid main-menu-grid">
        ${navButton('system-button', 'fa-power-off', t('SHUTDOWN_MENU_NAME'), true, 'system-menu')}
        ${stackButton('edit-button', 'fa-pencil', t('EDIT_MENU_NAME'), true, 'edit-menu')}
        ${navButton('modules-button', 'fa-cubes', t('MODULES_LABEL'), true, 'modules-menu')}
        ${navButton('settings-button', 'fa-wrench', t('CONFIGURE_MENU_NAME'), true, 'settings-menu')}
        ${navButton('classes-button', 'fa-object-group', t('CLASSES_MENU_NAME'), true, 'classes-menu')}
        ${navButton('alert-button', 'fa-envelope-o', t('ALERT_MENU_NAME'), true, 'alert-menu')}
        ${navButton('notification-button', 'fa-bell-o', t('NOTIFICATION_MENU_NAME'), true, 'notification-menu')}
        ${navButton('links-button', 'fa-link', t('LINKS'), true, 'links-menu')}
        ${navButton('mirror-link-button', 'fa-external-link', t('VIEW_MIRROR'))}
      </nav>`
  },

  /**
   * Returns HTML for the power menu (navigation buttons only).
   * @returns {string} HTML string for the power menu nav
   */
  renderPowerMenu() {
    const t = key => this.translate(key)
    return `<section class="system-menu-groups">
        <section class="system-menu-group">
          <h2>${t('SYSTEM_CONTROL_GROUP')}</h2>
          <nav class="menu-nav responsive-menu-grid menu-tile-grid">
            ${navButton('shut-down-button', 'fa-power-off', t('SHUTDOWN'))}
            ${navButton('restart-button', 'fa-refresh', t('REBOOT'))}
            ${navButton('restart-mm-button', 'fa-recycle', t('RESTARTMM'))}
            ${navButton('refresh-mm-button', 'fa-globe', t('REFRESHMM'))}
            ${navButton('system-update-button', 'fa-download', t('UPDATE_MENU_NAME'), true, 'update-menu')}
          </nav>
        </section>
        <section class="system-menu-group">
          <h2>${t('DISPLAY_CONTROL_GROUP')}</h2>
          <nav class="menu-nav responsive-menu-grid menu-tile-grid">
            ${stackButton('monitor-on-button', 'fa-check', t('MONITORON'))}
            ${stackButton('monitor-off-button', 'fa-close', t('MONITOROFF'))}
            ${navButton('fullscreen-button', 'fa-arrows-alt', t('FULLSCREEN'))}
            ${navButton('minimize-button', 'fa-window-minimize', t('MINIMIZE'))}
          </nav>
        </section>
        <section class="system-menu-group">
          <h2>${t('TOOLS_CONTROL_GROUP')}</h2>
          <nav class="menu-nav responsive-menu-grid menu-tile-grid">
            ${navButton('devtools-button', 'fa-terminal', t('DEVTOOLS'))}
          </nav>
        </section>
      </section>`
  },

  /**
   * Returns HTML for the edit menu (sliders, color pickers, action buttons, module list).
   * @returns {string} HTML string for the edit menu section
   */
  renderEditMenu() {
    return `<section class="menu-content edit-menu">
        ${this.renderEditMenuContent()}
      </section>`
  },

  renderModulesMenu() {
    const t = key => this.translate(key)
    return `<nav class="menu-nav responsive-menu-grid modules-hub-grid">
      ${navButton('module-manage-button', 'fa-cubes', t('MANAGE_MODULES'), true, 'installed-modules-menu')}
      ${navButton('module-visibility-button', 'fa-eye', t('MODULE_VISIBILITY'), true, 'module-visibility-menu')}
      <div class="modules-dynamic-menu-slot dynamic-menu-slot"></div>
    </nav>`
  },

  renderModuleManagerFilters(active) {
    const t = key => this.translate(key)
    const filter = (route, label) => `<button class="module-manager-filter-button${active === route ? ' active' : ''}" type="button" data-hash="${route}">${label}</button>`
    return `<div class="module-manager-filters" role="group" aria-label="${t('MODULE_FILTER')}">
      ${filter('installed-modules-menu', t('INSTALLED'))}
      ${filter('add-module-menu', t('AVAILABLE'))}
      ${filter('update-menu', t('UPDATE_MENU_NAME'))}
    </div>`
  },

  renderInstalledModulesMenu() {
    const t = key => this.translate(key)
    return `<section class="menu-content installed-modules-page module-manager-page">
      ${this.renderModuleManagerFilters('installed-modules-menu')}
      <div class="settings-save-notice hidden" role="status" aria-live="polite"></div>
      <div class="action-buttons-row settings-toolbar module-list-toolbar">
        <div id="save-config" class="button" role="button" tabindex="0" aria-label="${t('SAVE')}" title="${t('SAVE')}">
          <span class="fa fa-fw fa-save" aria-hidden="true"></span>
          <span class="text">${t('SAVE')}</span>
        </div>
      </div>
      ${resultList('config-modules', t('LOADING'), t('NO_MODULES_LOADED'))}
    </section>`
  },

  renderModuleVisibilityMenu() {
    const t = key => this.translate(key)
    return `<section class="menu-content module-visibility-page">
      ${this.renderEditMenuContent(true)}
      ${resultList('visible-modules', t('LOADING'), t('NO_MODULES_LOADED'))}
    </section>`
  },

  renderChangelogMenu() {
    const t = key => this.translate(key)
    return `<section class="menu-content changelog-page">
      <div class="changelog-toolbar">
        <div id="changelog-update" class="button" role="button" tabindex="0">
          <span class="fa fa-fw fa-toggle-up" aria-hidden="true"></span>
          <span class="text">${t('UPDATE') || 'Update'}</span>
        </div>
      </div>
      <div class="changelog-loading route-state">
        <span class="fa fa-fw fa-spinner fa-pulse" aria-hidden="true"></span>
        <span class="text">${t('LOADING')}</span>
      </div>
      <div class="changelog-content hidden"></div>
    </section>`
  },

  renderModuleDetailsMenu() {
    return `<section class="menu-content module-details-page">
      <div class="module-details-loading route-state">
        <span class="fa fa-fw fa-spinner fa-pulse" aria-hidden="true"></span>
        <span class="text">${this.translate('LOADING')}</span>
      </div>
      <div class="module-details-content hidden"></div>
    </section>`
  },

  renderModuleConfigMenu() {
    return `<section class="menu-content module-config-page">
      <div class="settings-save-notice hidden" role="status" aria-live="polite"></div>
      <div class="module-config-editor"></div>
    </section>`
  },

  renderBackupMenu() {
    return `<section class="menu-content backup-page">
      <div class="backup-page-content"></div>
    </section>`
  },

  renderBackupDiffMenu() {
    return `<section class="menu-content backup-diff-page">
      <div class="backup-diff-page-content"></div>
    </section>`
  },

  /**
   * Returns HTML for the settings menu (warning, buttons, config module list).
   * @returns {string} HTML string for the settings menu section
   */
  renderSettingsMenu() {
    return `<section class="menu-content">
        <div class="settings-save-notice hidden" role="status" aria-live="polite"></div>
        <div class="settings-sticky-controls">
          ${this.renderSettingsMenuContent()}
        </div>
        <div class="settings-content">
          <div id="general-config-settings"></div>
        </div>
      </section>`
  },

  /**
   * Returns HTML for the classes menu (classes result list only).
   * @returns {string} HTML string for the classes menu section
   */
  renderClassesMenu() {
    const t = key => this.translate(key)
    return `<section class="menu-content">
        ${resultList('classes', t('LOADING'), t('NO_MODULES_LOADED'))}
      </section>`
  },

  /**
   * Returns HTML for the update menu (filter toggle + update-module result list).
   * @returns {string} HTML string for the update menu section
   */
  renderUpdateMenu() {
    const t = key => this.translate(key)
    return `<section class="menu-content module-manager-page update-modules-page">
      ${this.renderModuleManagerFilters('update-menu')}
      ${resultList('update-module', t('LOADING'), t('NO_MODULES_LOADED'))}
    </section>`
  },

  /**
   * Returns HTML for the alert menu (nav buttons + alert form).
   * @returns {string} HTML string for the alert menu
   */
  renderAlertMenu() {
    const t = key => this.translate(key)
    return `<nav class="menu-nav form-action-toolbar">
        ${navButton('send-alert-button', 'fa-send-o', t('SENDALERT'))}
        ${navButton('hide-alert-button', 'fa-eye-slash', t('HIDEALERT'))}
      </nav>
      <section class="menu-content">
        ${this.renderAlertForm()}
      </section>`
  },

  /**
   * Returns HTML for the notification menu (nav buttons + notification form).
   * @returns {string} HTML string for the notification menu
   */
  renderNotificationMenu() {
    const t = key => this.translate(key)
    return `<nav class="menu-nav form-action-toolbar">
        ${navButton('send-notification-button', 'fa-send-o', t('SEND_NOTIFICATION'))}
        ${navButton('restore-notification-button', 'fa-history', t('RESTORE'))}
      </nav>
      <section class="menu-content">
        ${this.renderNotificationForm()}
      </section>`
  },

  /**
   * Returns HTML for the links menu (nav with links container only).
   * @returns {string} HTML string for the links menu nav
   */
  renderLinksMenu() {
    return `<nav id="links-container-nav" class="menu-nav responsive-menu-grid links-tile-grid">
        <!-- Links will be dynamically inserted here -->
      </nav>`
  },

  /**
   * Returns HTML for the add-module menu (search nav + result list).
   * @returns {string} HTML string for the add-module menu
   */
  renderAddModuleMenu() {
    const t = key => this.translate(key)
    return `<section class="menu-content module-manager-page available-modules-page">
      ${this.renderModuleManagerFilters('add-module-menu')}
      <nav class="menu-nav module-manager-tools">
        <div id="search-container" class="search-container">
          <span class="fa fa-fw fa-search" aria-hidden="true"></span>
          <input
            class="input-with-symbol search-input"
            id="add-module-search"
            type="text"
            placeholder="${t('SEARCH')}"
            aria-label="${t('SEARCH')}"
          />
          <span id="delete-search-input" class="fa fa-times-circle delete-button hidden"></span>
        </div>
      </nav>
      ${resultList('add-module', t('LOADING'), t('NO_MODULES_LOADED'), 'modules')}
    </section>`
  },

  /**
   * Returns HTML for the notification form (notification-menu content area).
   * @returns {string} HTML string for the notification form
   */
  renderNotificationForm() {
    const t = key => this.translate(key)
    return `<form id="notification-form" class="remote-form" action="" method="GET">
        <div class="xsmall">${t('FORM_NOTIFICATION_NAME')}</div>
        <input
          id="notification-name"
          type="text"
          class="medium"
          placeholder="${t('FORM_NOTIFICATION_NAME_PLACEHOLDER')}"
          autocomplete="off"
          autocapitalize="characters"
        />
        <div class="xsmall">${t('FORM_NOTIFICATION_PAYLOAD')}</div>
        <div>
          <textarea id="notification-payload" class="medium" placeholder="${t('FORM_NOTIFICATION_PAYLOAD_PLACEHOLDER')}">{



}</textarea>
        </div>
        <div class="xsmall">${t('FORM_NOTIFICATION_URL')}</div>
        <div class="notification-url-row">
          <span id="notification-url-method" class="notification-url-method"></span>
          <div id="notification-url" class="medium notification-url-display"></div>
          <div id="notification-url-copy" class="button" role="button" tabindex="0">
            <span class="fa fa-fw fa-copy" aria-hidden="true"></span>
          </div>
        </div>
      </form>`
  },

  /**
   * Returns HTML for the alert form (alert-menu content area).
   * @returns {string} HTML string for the alert form
   */
  renderAlertForm() {
    const t = key => this.translate(key)
    return `<form id="alert" class="remote-form" action="" method="GET">
        <input type="hidden" name="action" value="SHOW_ALERT" />
        <div class="xsmall">${t('FORM_TYPE')}</div>
        <select name="type">
          <option value="alert">${t('FORM_ALERT')}</option>
          <option value="notification">${t('FORM_NOTIFICATION')}</option>
        </select>
        <div class="xsmall">${t('FORM_TITLE')}</div>
        <input type="text" class="medium" placeholder="${t('FORM_TITLE_PLACEHOLDER')}" name="title" />
        <div class="xsmall">${t('FORM_MESSAGE')}</div>
        <div>
          <textarea class="medium" placeholder="${t('FORM_MESSAGE_PLACEHOLDER')}" name="message"></textarea>
        </div>
        <div class="xsmall">${t('FORM_SECONDS')}</div>
        <input type="number" name="timer" value="4" />
      </form>`
  },

  /**
   * Returns HTML for the edit menu content area (sliders, color pickers, action buttons).
   * @param {boolean} isModulesOnly Whether to render only the module action controls.
   * @returns {string} HTML string for edit menu controls
   */
  renderEditMenuContent(isModulesOnly = false) {
    const t = key => this.translate(key)

    if (isModulesOnly) {
      return `<div class="action-buttons-row">
          <div id="save-button" class="button" role="button" aria-label="${t('SAVE')}" tabindex="0">
            <span class="fa fa-fw fa-save" aria-hidden="true"></span>
            <span class="text">${t('SAVE')}</span>
          </div>
          <div id="show-all-button" class="button" role="button" aria-label="${t('SHOWALL')}" tabindex="0">
            <span class="fa fa-fw fa-toggle-on" aria-hidden="true"></span>
            <span class="text">${t('SHOWALL')}</span>
          </div>
          <div id="hide-all-button" class="button" role="button" aria-label="${t('HIDEALL')}" tabindex="0">
            <span class="fa fa-fw fa-toggle-off" aria-hidden="true"></span>
            <span class="text">${t('HIDEALL')}</span>
          </div>
        </div>`
    }

    return `<div class="menu-element-container">
        <div class="one-line">
          <span class="fa fa-fw fa-sun-o" aria-hidden="true"></span>
          <div id="brightness-container" class="slider-container" data-label="${t('BRIGHTNESS')}">
            <input id="brightness-slider" type="range" min="0" max="100" step="5" value="100" class="slider" aria-label="${t('BRIGHTNESS')}" />
          </div>
          ${resetButton('brightness', t('RESET_BRIGHTNESS'))}
        </div>
        <div class="one-line">
          <span class="fa fa-fw fa-thermometer-three-quarters" aria-hidden="true"></span>
          <div id="temp-container" class="slider-container" data-label="${t('COLOR_TEMPERATURE')}">
            <input id="temp-slider" type="range" min="140" max="500" step="20" value="325" class="slider" aria-label="${t('COLOR_TEMPERATURE')}" />
          </div>
          ${resetButton('temp', t('RESET_COLOR_TEMPERATURE'))}
        </div>
        <div class="one-line">
          <span class="fa fa-fw fa-search-plus" aria-hidden="true"></span>
          <div id="zoom-container" class="slider-container" data-label="${t('ZOOM')}">
            <input id="zoom-slider" type="range" min="0" max="200" step="5" value="100" class="slider" aria-label="${t('ZOOM')}" />
          </div>
          ${resetButton('zoom', t('RESET_ZOOM'))}
        </div>
        <div class="edit-color-controls">
        <div class="one-line">
          <span class="fa fa-fw fa-adjust" aria-hidden="true"></span>
          <label for="background-color-picker" class="color-label">${t('BACKGROUND_COLOR')}</label>
          <input id="background-color-picker" type="color" value="#000000" class="color-picker" aria-label="${t('BACKGROUND_COLOR')}" />
          ${resetButton('background-color', t('RESET_BACKGROUND_COLOR'))}
        </div>
        <div class="one-line">
          <span class="fa fa-fw fa-font" aria-hidden="true"></span>
          <label for="font-color-picker" class="color-label">${t('FONT_COLOR')}</label>
          <input id="font-color-picker" type="color" value="#ffffff" class="color-picker" aria-label="${t('FONT_COLOR')}" />
          ${resetButton('font-color', t('RESET_FONT_COLOR'))}
        </div>
        </div>
      </div>`
  },

  /**
   * Returns HTML for the settings menu content area (warning, action buttons).
   * @returns {string} HTML string for settings menu header controls
   */
  renderSettingsMenuContent() {
    const t = key => this.translate(key)
    return `<div class="action-buttons-row settings-toolbar">
        <div id="save-config" class="button" role="button" tabindex="0" aria-label="${t('SAVE')}" title="${t('SAVE')}">
          <span class="fa fa-fw fa-save" aria-hidden="true"></span>
          <span class="text">${t('SAVE')}</span>
        </div>
        <button id="format-config" type="button" class="button" title="${t('FORMAT_CONFIG')}">
          <span class="fa fa-fw fa-indent" aria-hidden="true"></span>
          <span class="text">${t('FORMAT_CONFIG')}</span>
        </button>
        <div id="restore-config" class="button" role="button" tabindex="0" aria-label="${t('BACKUPS')}" title="${t('BACKUPS')}">
          <span class="fa fa-fw fa-archive" aria-hidden="true"></span>
          <span class="text">${t('BACKUPS')}</span>
        </div>
      </div>`
  },

})
