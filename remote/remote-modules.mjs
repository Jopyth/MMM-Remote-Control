import { Remote } from './remote.mjs'
import { marked } from 'marked'
import { createSanitizedMarkdownBlock } from './remote-sanitize.mjs'

/**
 * Module management methods for MMM-Remote-Control.
 * Covers module visibility toggling, installing, updating, and class management.
 */
Object.assign(
  Remote,
  {

    showModule(id, force) {
      this.action('SHOW', force ? { force: true, module: id } : { module: id })
    },

    hideModule(id) {
      this.action('HIDE', { module: id })
    },

    install(url, index) {
      const downloadButton = document.querySelector('#download-button'),
        icon = downloadButton.querySelector('span:first-child'),
        text = downloadButton.querySelector('span:last-child')

      if (icon) {
        icon.classList.remove('fa-download')
        icon.classList.add(
          'fa-spinner',
          'fa-pulse',
        )
      }

      if (text) {
        text.textContent = ` ${this.translate('DOWNLOADING')}`
      }

      this.action('INSTALL', { url, index })
    },

    handleInstall(result) {
      if (!result.success) {
        return
      }

      this.savedData.moduleAvailable[result.index].installed = true
      const activeMenu = this.getCurrentHashMenu()
      if (/^module-details-\d+$/u.test(activeMenu)) {
        this.renderModuleDetails(result.index)
        return
      }

      const bgElement = document.getElementById(`install-module-${result.index}`)
      if (bgElement?.firstChild) {
        bgElement.firstChild.className = 'fa fa-fw fa-check-circle'
      }
    },

    getVisibilityStatus(data) {
      let status = 'toggled-on'
      const modules = []
      if (data.hidden) {
        status = 'toggled-off'
        for (const lockString of data.lockStrings) {
          if (lockString.includes('MMM-Remote-Control')) {
            continue
          }
          modules.push(lockString)
          if (modules.length === 1) {
            status += ' external-locked'
          }
        }
      }
      return { status, modules: modules.join(', ') }
    },

    /**
     * Determines the status of a class based on visible/hidden modules
     * @param {object} classData - Class data with show/hide/toggle arrays
     * @returns {object} Status object with status and details
     */
    getClassStatus(classData) {
      if (!classData || !this.savedData.modules) {
        return { status: 'unknown', details: '' }
      }

      // Create map for fast module access
      const moduleMap = {}
      for (const module of this.savedData.modules) {
        moduleMap[module.name] = module
        moduleMap[module.identifier] = module
      }

      let hiddenCount = 0,
        totalCount = 0,
        visibleCount = 0

      for (const key of ['show', 'hide', 'toggle']) {
        const classEntry = classData[key]

        if (!classEntry) {
          continue
        }
        const modules = Array.isArray(classEntry) ? classEntry : [classEntry]
        for (const moduleName of modules) {
          const module = moduleMap[moduleName]
          if (!module) {
            continue
          }

          totalCount++
          if (module.hidden) {
            hiddenCount++
          }
          else {
            visibleCount++
          }
        }
      }

      // Determine status
      let status = 'class-mixed'
      if (totalCount === 0) {
        status = 'class-empty'
      }
      else if (hiddenCount === 0 && visibleCount > 0) {
        status = 'class-active'
      }
      else if (visibleCount === 0 && hiddenCount > 0) {
        status = 'class-inactive'
      }

      return {
        status,
        details: `${visibleCount}/${totalCount}`,
        visibleCount,
        hiddenCount,
        totalCount,
      }
    },

    async loadVisibleModules() {
      try {
        const { 'data': moduleData } = await this.loadList(
            'visible-modules',
            'modules',
          ),
          parent = document.querySelector('#visible-modules-results')
        for (const module of moduleData) {
          if (!module.position) {
            // Skip invisible modules
            continue
          }
          const visibilityStatus = this.getVisibilityStatus(module),
            moduleLine = document.createElement('div'),
            stack = document.createElement('span'),
            toggleOn = document.createElement('span'),
            toggleOff = document.createElement('span'),
            lock = document.createElement('span'),
            text = document.createElement('span')
          moduleLine.className = `button module-line ${visibilityStatus.status}`
          moduleLine.id = module.identifier
          stack.className = 'stack fa-fw'
          toggleOn.className = 'fa fa-fw fa-toggle-on outer-label fa-stack-1x'
          toggleOff.className = 'fa fa-fw fa-toggle-off outer-label fa-stack-1x'
          lock.className = 'fa fa-fw fa-lock inner-small-label fa-stack-1x'
          text.className = 'text'
          text.textContent = module.header
            ? ` ${module.name ?? ''} (${module.header})`
            : ` ${module.name ?? ''}`
          stack.append(
            toggleOn,
            toggleOff,
            lock,
          )
          moduleLine.append(
            stack,
            text,
          )
          parent.append(moduleLine)
          this.makeToggleButton(
            parent.lastElementChild,
            visibilityStatus,
          )
        }
      }
      catch (error) {
        console.error(
          'Error loading visible modules:',
          error,
        )
      }
    },

    loadSettings() {
      for (const name of ['brightness', 'temp', 'zoom', 'backgroundColor', 'fontColor']) {
        this.getData(name)
      }
    },

    makeToggleButton(moduleBox, visibilityStatus) {
      moduleBox.dataset.initialSaveState = moduleBox.classList.contains('toggled-off') ? 'off' : 'on'
      moduleBox.addEventListener(
        'click',
        (event) => {
          const currentTarget = event.currentTarget

          if (currentTarget.classList.contains('toggled-off')) {
            if (currentTarget.classList.contains('external-locked')) {
              const wrapper = document.createElement('div')
              const lockWarningText = this.translate('LOCKSTRING_WARNING')
              const warningModules = lockWarningText.split('LIST_OF_MODULES')
              const text = document.createElement('span')
              text.textContent = warningModules.join(visibilityStatus.modules)
              wrapper.append(text)

              const ok = this.createSymbolText(
                'fa fa-check-circle',
                this.translate('OK'),
                () => {
                  this.setStatus('none')
                },
              )
              wrapper.append(ok)

              const force = this.createSymbolText(
                'fa fa-warning',
                this.translate('FORCE_SHOW'),
                () => {
                  currentTarget.classList.remove(
                    'external-locked',
                    'toggled-off',
                  )
                  currentTarget.classList.add('toggled-on')
                  this.showModule(
                    currentTarget.id,
                    true,
                  )
                  this.refreshEditSaveButtonDirty()
                  this.setStatus('none')
                },
              )
              wrapper.append(force)

              this.setStatus(
                'error',
                false,
                wrapper,
              )
            }
            else {
              currentTarget.classList.remove('toggled-off')
              currentTarget.classList.add('toggled-on')
              this.showModule(currentTarget.id)
              this.refreshEditSaveButtonDirty()
            }
          }
          else {
            currentTarget.classList.remove('toggled-on')
            currentTarget.classList.add('toggled-off')
            this.hideModule(currentTarget.id)
            this.refreshEditSaveButtonDirty()
          }
        },
      )
    },

    loadInstalledModulesCache() {
      if (this.installedModulesCachePromise) {
        return this.installedModulesCachePromise
      }

      this.installedModulesCachePromise = new Promise((resolve) => {
        const handleResponse = (result) => {
          this.installedModulesCache = result.success && result.data
            ? result.data
            : []
          resolve()
        }

        // Temporarily store the resolver
        this.installedModulesCacheResolver = handleResponse
        this.getData('moduleInstalled')
      })

      return this.installedModulesCachePromise
    },

    async getModuleUrl(moduleName) {
      try {
        if (!this.installedModulesCache) {
          await this.loadInstalledModulesCache()
        }
        const module = this.installedModulesCache.find(m => m.name === moduleName)
        return module?.url || ''
      }
      catch (error) {
        console.error(
          'Error loading module URL:',
          error,
        )
        return ''
      }
    },

    async loadClasses() {
      try {
        // Always reload module data to get fresh status
        const { 'data': moduleData } = await this.loadList(
          'visible-modules',
          'modules',
        )
        this.savedData.modules = moduleData
        const { 'data': classes } = await this.loadList(
          'classes',
          'classes',
        )

        for (const [index, classData] of Object.entries(classes)) {
          const node = document.createElement('div')
          node.id = 'classes-before-result'
          node.hidden = true
          document.querySelector('#classes-results').append(node)

          const content = {
              id: index,
              text: index,
              icon: 'dot-circle-o',
              type: 'item',
              action: 'MANAGE_CLASSES',
              content: {
                payload: {
                  classes: index,
                },
              },
              classData: classData, // Store class data for status checking
            },

            existingButton = document.getElementById(`${content.id}-button`)
          if (existingButton) {
            existingButton.remove()
          }

          this.createMenuElement(
            content,
            'classes',
            node,
          )
        }
      }
      catch (error) {
        console.error(
          'Error loading classes:',
          error,
        )
      }
    },

    addClassStatusBadge(item, classData) {
      const classStatus = this.getClassStatus(classData),
        statusBadge = document.createElement('span')
      statusBadge.className = `class-status-badge ${classStatus.status}`
      statusBadge.textContent = classStatus.details
      statusBadge.title = `${classStatus.visibleCount} visible, ${classStatus.hiddenCount} hidden`
      item.append(statusBadge)
      item.classList.add(classStatus.status)
    },

    navigateToModuleDetails(index) {
      this.navigateToMenu(`module-details-${Number.parseInt(index)}`)
    },

    async renderModuleDetails(index) {
      let data = this.savedData.moduleAvailable?.[index]
      if (!data) {
        const { data: modules } = await this.loadList('module-details', 'moduleAvailable')
        data = modules[index]
      }

      const loading = document.querySelector('.module-details-loading')
      const content = document.querySelector('.module-details-content')
      if (!content) return
      if (!data) {
        loading?.replaceChildren(document.createTextNode(this.translate('NO_MODULES_LOADED')))
        return
      }

      content.replaceChildren()
      const heading = document.createElement('div')
      heading.className = 'module-details-heading'
      const title = document.createElement('h2')
      title.textContent = data.name ?? ''
      const maintainer = document.createElement('p')
      maintainer.className = 'module-details-maintainer'
      maintainer.textContent = `${this.translate('BY')} ${data.maintainer ?? ''}`
      const status = document.createElement('span')
      status.className = 'module-details-status'
      status.classList.add(data.installed ? 'installed' : 'available')
      status.textContent = this.translate(data.installed ? 'INSTALLED' : 'AVAILABLE')
      heading.append(title, maintainer, status)

      const description = document.createElement('p')
      description.className = 'module-details-description'
      description.textContent = data.description ?? ''
      description.hidden = !data.description

      const actions = document.createElement('div')
      actions.className = 'module-details-actions'
      if (data.installed) {
        actions.append(this.createSymbolText(
          'fa fa-fw fa-plus',
          this.translate('ADD_THIS'),
          () => {
            this.addModule = data.name
            this.navigateToMenu('installed-modules-menu')
          },
        ))
      }
      else {
        const download = this.createSymbolText(
          'fa fa-fw fa-download',
          this.translate('DOWNLOAD'),
          () => this.install(data.url, index),
        )
        download.id = 'download-button'
        actions.append(download)
      }
      if (data.url) {
        actions.append(this.createSymbolText(
          'fa fa-fw fa-github',
          this.translate('CODE_LINK'),
          () => window.open(data.url, '_blank'),
        ))
      }

      content.append(heading, description, actions)
      loading?.classList.add('hidden')
      content.classList.remove('hidden')
      this.updateHeaderTitle(`module-details-${index}`)
    },

    async loadModulesToAdd() {
      try {
        const { 'data': modules } = await this.loadList(
            'add-module',
            'moduleAvailable',
          ),
          parent = document.querySelector('#add-module-results')
        const sortedModules = modules.toSorted((left, right) => Number(right.installed) - Number(left.installed) || left.name.localeCompare(right.name))
        for (const module of sortedModules) {
          const index = modules.indexOf(module)
          const moduleLine = document.createElement('div'),
            moduleInfo = document.createElement('div'),
            moduleName = document.createElement('div'),
            moduleButtons = document.createElement('div')
          moduleLine.className = 'module-line'
          moduleInfo.className = 'module-info'
          moduleName.className = 'module-name'
          moduleName.textContent = module.name ?? ''
          moduleButtons.className = 'module-buttons'
          moduleInfo.append(moduleName)
          if (module.description) {
            const moduleDescription = document.createElement('div')
            moduleDescription.className = 'module-description'
            moduleDescription.textContent = module.description ?? ''
            moduleInfo.append(moduleDescription)
          }
          moduleLine.append(
            moduleInfo,
            moduleButtons,
          )
          parent.append(moduleLine)

          const buttonsContainer = parent.lastElementChild.querySelector('.module-buttons')

          if (module.url) {
            const repositoryButton = this.createSymbolText(
              'fa fa-fw fa-github',
              'Repository',
              () => {
                window.open(
                  module.url,
                  '_blank',
                )
              },
              'span',
            )
            repositoryButton.className = 'button'
            buttonsContainer.append(repositoryButton)
          }

          const addToConfigText = this.translate('ADD_TO_CONFIG'),
            installText = this.translate('INSTALL'),
            symbol = module.installed
              ? 'fa fa-fw fa-plus-circle'
              : 'fa fa-fw fa-cloud-download',
            buttonText = module.installed ? addToConfigText : installText,
            installButton = this.createSymbolText(
              symbol,
              buttonText,
              (event) => {
                const installPrefix = 'install-module-'
                const index_ = event.currentTarget.id.startsWith(installPrefix)
                  ? event.currentTarget.id.slice(installPrefix.length)
                  : ''
                this.navigateToModuleDetails(index_)
              },
              'span',
            )
          installButton.className = 'button'
          installButton.id = `install-module-${index}`
          buttonsContainer.append(installButton)
        }
        this.applyModuleFilters()
      }
      catch (error) {
        console.error(
          'Error loading modules to add:',
          error,
        )
      }
    },

    offerRestart(message) {
      this.offerReload(
        message,
        false,
      )
    },

    offerReload(message, shouldIncludeReload = true) {
      const wrapper = document.createElement('div')
      wrapper.className = 'action-banner-content'
      const messageElement = document.createElement('div')
      messageElement.className = 'action-banner-message'
      if (message instanceof Node) {
        messageElement.append(message)
      }
      else {
        messageElement.textContent = message
      }
      const actions = document.createElement('div')
      actions.className = 'action-banner-actions'
      wrapper.append(messageElement, actions)
      const restart = this.createSymbolText(
        'fa fa-fw fa-recycle',
        this.translate('RESTARTMM'),
        () => {
          this.hideActionBanner()
          this.buttons['restart-mm-button']()
        },
      )
      restart.querySelector('.text')?.classList.add('text')
      actions.append(restart)
      if (shouldIncludeReload) {
        const reload = this.createSymbolText(
          'fa fa-fw fa-globe',
          this.translate('REFRESHMM'),
          () => {
            this.hideActionBanner()
            this.buttons['refresh-mm-button']()
          },
        )
        reload.querySelector('.text')?.classList.add('text')
        actions.append(reload)
      }
      this.showActionBanner(wrapper)
    },

    offerOptions(message, data) {
      const wrapper = document.createElement('div')
      wrapper.className = 'action-banner-content'
      const messageElement = document.createElement('div')
      messageElement.className = 'action-banner-message'
      if (message instanceof Node) {
        messageElement.append(message)
      }
      else {
        messageElement.textContent = message
      }
      const actions = document.createElement('div')
      actions.className = 'action-banner-actions'
      wrapper.append(messageElement, actions)
      for (const b in data) {
        const button = this.createSymbolText(
          'fa fa-fw fa-recycle',
          b,
          data[b],
        )
        button.querySelector('.text')?.classList.add('text')
        actions.append(button)
      }
      this.showActionBanner(wrapper)
    },

    updateModule(module) {
      this.action('UPDATE', { module })
    },

    handleMmUpdate(result) {
      const activeMenu = this.getCurrentHashMenu()
      if (activeMenu !== 'update-menu') {
        return
      }

      const updateButton = document.querySelector('#update-mm-button')
      if (result) {
        updateButton?.classList.remove('hidden')
        updateButton?.classList.add('bright')
      }
      else {
        updateButton?.classList.add('hidden')
        updateButton?.classList.remove('bright')
      }

      document.querySelector('#mm-update-container')?.classList.toggle('module-updatable', Boolean(result))
      this.applyUpdateFilter()
    },

    applyUpdateFilter() {
      const parent = document.querySelector('#update-module-results')
      if (!parent) {
        return
      }
      for (const line of parent.children) {
        const isUpdatable = line.classList.contains('module-updatable')
        const isSystemEntry = line.id === 'mm-update-container'
        line.classList.toggle(
          'hidden',
          !isUpdatable && !isSystemEntry,
        )
      }
    },

    async loadModulesToUpdate() {
      this.getData('mmUpdateAvailable')

      try {
        const { 'data': modules } = await this.loadList(
            'update-module',
            'moduleInstalled',
          ),
          parent = document.querySelector('#update-module-results')

        // MagicMirror² row
        parent.insertAdjacentHTML(
          'beforeend',
          `
        <div class="module-line mm-update-line" id="mm-update-container">
          <div class="module-info">
            <div class="module-name">MagicMirror²</div>
            <div class="module-kind">${this.translate('SYSTEM_CONTROL_GROUP')}</div>
          </div>
          <div class="module-buttons"></div>
        </div>
      `,
        )
        const mmButtons = parent.lastElementChild.querySelector('.module-buttons'),

          mmUpdateButton = this.createSymbolText(
            'fa fa-fw fa-toggle-up',
            'Update',
            () => {
              this.updateModule()
            },
          )
        mmUpdateButton.id = 'update-mm-button'
        mmUpdateButton.className = 'button hidden'
        mmButtons.append(mmUpdateButton)

        const mmChangelogButton = this.createSymbolText(
          'fa fa-fw fa-file-text-o',
          'Changelog',
          () => {
            window.open(
              'https://github.com/MagicMirrorOrg/MagicMirror/releases',
              '_blank',
            )
          },
        )
        mmChangelogButton.className = 'button'
        mmButtons.append(mmChangelogButton)

        // Module rows
        for (const module of modules) {
          const moduleLine = document.createElement('div'),
            moduleName = document.createElement('div'),
            moduleButtons = document.createElement('div')
          moduleLine.className = 'module-line'
          moduleLine.classList.toggle('module-updatable', Boolean(module.updateAvailable))
          moduleName.className = 'module-name'
          moduleName.textContent = module.name ?? ''
          moduleButtons.className = 'module-buttons'
          moduleLine.append(
            moduleName,
            moduleButtons,
          )
          parent.append(moduleLine)

          const buttonsContainer = parent.lastElementChild.querySelector('.module-buttons')

          if (module.updateAvailable) {
            const updateButton = this.createSymbolText(
              'fa fa-fw fa-toggle-up',
              'Update',
              (event) => {
                const updatePrefix = 'update-module-'
                const moduleName = event.currentTarget.id.startsWith(updatePrefix)
                  ? event.currentTarget.id.slice(updatePrefix.length)
                  : ''
                this.updateModule(moduleName)
              },
            )
            updateButton.className = 'button bright'
            updateButton.id = `update-module-${module.name}`
            buttonsContainer.append(updateButton)
          }

          if (!module.hasChangelog) continue

          const changelogButton = this.createSymbolText(
            'fa fa-fw fa-file-text-o',
            'Changelog',
            (event) => {
              event.stopPropagation()
              this.showChangelog(module.name)
            },
          )
          changelogButton.className = 'button'
          buttonsContainer.append(changelogButton)
        }

        this.applyUpdateFilter()
      }
      catch (error) {
        console.error(
          'Error loading modules to update:',
          error,
        )
      }
    },

    showChangelog(moduleName) {
      this.navigateToMenu(`changelog-${encodeURIComponent(moduleName)}`)
    },

    loadChangelogPage(moduleName) {
      this.changelogModule = moduleName
      const updateButton = document.querySelector('#changelog-update')
      updateButton?.addEventListener('click', () => this.updateModule(moduleName), { once: true })
      this.action('GET_CHANGELOG', { module: moduleName })
    },

    handleShowChangelog(result) {
      const loading = document.querySelector('.changelog-loading')
      const content = document.querySelector('.changelog-content')
      if (!loading || !content) return

      content.replaceChildren()
      if (result.success && result.changelog) {
        content.append(createSanitizedMarkdownBlock(
          result.module || this.changelogModule || 'Changelog',
          marked.parse(result.changelog),
        ))
      }
      else {
        content.textContent = this.translate('ERROR')
      }
      content.classList.remove('hidden')
      loading.classList.add('hidden')
    },

  },
)
