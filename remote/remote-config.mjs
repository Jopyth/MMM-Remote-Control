import { Remote } from './remote.mjs'

/**
 * Config editor methods for MMM-Remote-Control.
 * Covers the module configuration popup, GUI builders, saving and restoring.
 */
Object.assign(
  Remote,
  {

    recreateConfigElement(key, previousType, newType) {
      const input = document.getElementById(key)
      const oldGUI = previousType === 'array' || previousType === 'object'
        ? input
        : input.parentNode
      const path = key.split('/'),
        name = path.at(-1)

      let current = this.currentConfig
      for (let index = 1; index < path.length - 1; index++) {
        current = current[path[index]]
      }
      const initialValue = this.values[this.types.indexOf(newType)],
        newGUI = this.createObjectGUI(
          key,
          name,
          initialValue,
        )
      oldGUI.replaceWith(newGUI)
    },

    createTypeEditSelection(key, parent, type, oldElement) {
      const previousType = type.toLowerCase(),
        select = document.createElement('select')
      for (const typeOption of this.types) {
        const option = document.createElement('option')
        option.textContent = typeOption
        option.value = typeOption
        if (typeOption === type) {
          option.selected = true
        }
        select.append(option)
      }
      select.addEventListener(
        'change',
        () => {
          const newType = select.options[select.selectedIndex].getHTML().toLowerCase()
          if (previousType === newType) {
            select.replaceWith(oldElement)
          }
          else {
            this.recreateConfigElement(
              key,
              previousType,
              newType,
            )
          }
        },
        { capture: false },
      )
      select.addEventListener(
        'blur',
        () => {
          select.replaceWith(oldElement)
        },
        { capture: false },
      )
      return select
    },

    createConfigLabel(key, name, type, forcedType, symbol = 'fa-tag', schema) {
      if (name.at(0) === '#') {
        symbol = 'fa-hashtag'
        name = name.slice(1)
      }
      const label = document.createElement('div')
      label.className = 'config-label'
      const info = document.createElement('div')
      info.className = 'config-label-info'
      const desc = document.createElement('label')
      desc.htmlFor = key
      desc.className = 'label-name'
      const icon = document.createElement('span')
      icon.className = `fa fa-fw ${symbol}`
      const labelText = document.createElement('span')
      labelText.className = 'symbol-text-padding'
      labelText.textContent = name
      desc.append(icon, labelText)
      info.append(desc)
      if (schema?.description) {
        const description = document.createElement('small')
        description.className = 'config-description'
        description.textContent = schema.description
        info.append(description)
      }
      label.append(info)

      if (!forcedType) {
        const actions = document.createElement('div')
        actions.className = 'config-label-actions'
        const typeLabel = Remote.createSymbolText(
          'fa fa-fw fa-pencil',
          type,
          (event) => {
            const thisElement = event.currentTarget
            thisElement.replaceWith(
              this.createTypeEditSelection(
                key,
                label,
                type,
                thisElement,
              ),
              thisElement,
            )
          },
          'span',
        )
        typeLabel.classList.add('module-remove')
        actions.append(typeLabel)

        const remove = Remote.createSymbolText(
          'fa fa-fw fa-times-circle',
          this.translate('REMOVE'),
          (event) => {
            const thisElement = event.currentTarget
            let elementToRemove = thisElement.parentNode
            if (type === 'array' || type === 'object') {
              elementToRemove = elementToRemove.parentNode
            }
            elementToRemove.remove()
          },
          'span',
        )
        remove.classList.add('module-remove')
        actions.append(remove)
        label.append(actions)
      }
      return label
    },

    appendConfigControl(label, control) {
      let container = label.querySelector(':scope > .config-label-control')
      if (!container) {
        container = document.createElement('div')
        container.className = 'config-label-control'
        label.append(container)
      }
      container.append(control)
      return container
    },

    createConfigInput(key, value, omitValue, element = 'input') {
      const input = document.createElement(element)
      input.className = 'config-input'
      if (!omitValue) {
        input.value = value
      }
      input.id = key
      return input
    },

    createSchemaEnumInput(key, value, schema) {
      const enumValues = schema?.enum
      if (!Array.isArray(enumValues) || enumValues.some(item => item !== null && !['string', 'number', 'boolean'].includes(typeof item))) {
        return null
      }

      const values = enumValues.some(item => Object.is(item, value))
        ? enumValues
        : [value, ...enumValues]
      const select = this.createConfigInput(key, '', false, 'select')
      select.dataset.schemaEnum = 'true'
      for (const [index, enumValue] of values.entries()) {
        const option = document.createElement('option')
        option.value = String(index)
        option.textContent = String(enumValue)
        option.dataset.configValue = JSON.stringify(enumValue)
        option.selected = Object.is(enumValue, value)
        select.append(option)
      }
      return select
    },

    createVisualCheckbox(key, wrapper, input, className) {
      const visualCheckbox = document.createElement('span')
      visualCheckbox.className = `visual-checkbox fa fa-fw ${className}`
      wrapper.append(visualCheckbox)
    },

    createConfigElement(type) {
      const makeDisabledInput = typeName => (key, name, value, type, forcedType, schema) => {
        const label = this.createConfigLabel(
            key,
            name,
            type,
            forcedType,
            'fa-tag',
            schema,
          ),
          input = this.createConfigInput(
            key,
            value,
          )
        input.type = 'text'
        input.disabled = 'disabled'
        input.classList.add(
          'disabled',
          typeName,
        )
        input.placeholder = typeName
        this.appendConfigControl(label, input)
        return label
      }
      return {
        string: (key, name, value, type, forcedType, schema) => {
          const label = this.createConfigLabel(
              key,
              name,
              type,
              forcedType,
              'fa-tag',
              schema,
            ),
            input = this.createSchemaEnumInput(key, value, schema) ?? this.createConfigInput(key, value)
          if (input.tagName.toLowerCase() === 'input') {
            input.type = 'text'
            if (Number.isSafeInteger(schema?.minLength)) {
              input.minLength = schema.minLength
              input.addEventListener('input', () => input.setCustomValidity(''))
            }
          }
          this.appendConfigControl(label, input)
          if (key === '<root>/header' && input.tagName.toLowerCase() === 'input') {
            input.placeholder = this.translate('NO_HEADER')
          }
          return label
        },
        number: (key, name, value, type, forcedType, schema) => {
          const label = this.createConfigLabel(
              key,
              name,
              type,
              forcedType,
              'fa-tag',
              schema,
            ),
            input = this.createSchemaEnumInput(key, value, schema) ?? this.createConfigInput(key, value)
          if (input.tagName.toLowerCase() === 'input') input.type = 'number'
          if (input.tagName.toLowerCase() === 'input' && value % 1 !== 0) {
            input.step = 0.01
          }
          this.appendConfigControl(label, input)
          return label
        },
        boolean: (key, name, value, type, forcedType, schema) => {
          const label = this.createConfigLabel(
              key,
              name,
              type,
              forcedType,
              'fa-tag',
              schema,
            ),
            input = this.createSchemaEnumInput(key, value, schema) ?? this.createConfigInput(key, value, true)
          if (input.tagName.toLowerCase() === 'input') input.type = 'checkbox'
          const control = this.appendConfigControl(label, input)
          if (input.type === 'checkbox') {
            if (value) {
              input.checked = true
            }

            this.createVisualCheckbox(
              key,
              control,
              input,
              'fa-check-square-o',
              false,
            )
            this.createVisualCheckbox(
              key,
              control,
              input,
              'fa-square-o',
              true,
            )
          }
          return label
        },
        undefined: makeDisabledInput('undefined'),
        null: makeDisabledInput('null'),
        position: (key, name, value, type, forcedType) => {
          const label = this.createConfigLabel(
              key,
              name,
              type,
              forcedType,
            ),
            select = this.createConfigInput(
              key,
              value,
              false,
              'select',
            )
          select.className = 'config-input'
          select.id = key
          for (const position of this.validPositions) {
            const option = document.createElement('option')
            option.value = position
            option.textContent = position
              ? this.formatPosition(position)
              : this.translate('NO_POSITION')
            if (position === value) {
              option.selected = true
            }
            select.append(option)
          }
          this.appendConfigControl(label, select)
          return label
        },
      }[type]
    },

    getTypeAsString(dataToEdit, path) {
      const schemaType = this.getConfigSchemaAtPath(path)?.type
      if (schemaType) {
        const types = Array.isArray(schemaType) ? schemaType : [schemaType]
        let dataType = typeof dataToEdit
        if (Array.isArray(dataToEdit)) dataType = 'array'
        else if (dataToEdit === null) dataType = 'null'
        const selectedType = types.includes(dataType)
          ? dataType
          : types.find(type => type !== 'null')
        const normalizedType = selectedType === 'integer' ? 'number' : selectedType
        if (this.createConfigElement(normalizedType)) return normalizedType
      }
      let type = typeof dataToEdit
      type = path === '<root>/position'
        ? 'position'
        : type
      if (this.createConfigElement(type)) {
        return type
      }
      if (Array.isArray(dataToEdit)) {
        return 'array'
      }
      if (dataToEdit === null) {
        return 'null'
      }
      return dataToEdit === undefined ? 'undefined' : 'object'
    },

    getConfigSchemaAtPath(path) {
      let schema = this.currentConfigSchema
      const segments = path.split('/'),
        configIndex = segments.indexOf('config')
      if (!schema || configIndex === -1) return

      const propertySegments = segments.slice(configIndex + 1)
      for (const segment of propertySegments) {
        schema = segment.startsWith('#')
          ? schema?.items
          : schema?.properties?.[segment]
      }
      return schema
    },

    getConfigDefaultsAtPath(path) {
      let defaults = this.currentConfigDefaults
      const segments = path.split('/'),
        configIndex = segments.indexOf('config')
      if (!defaults || configIndex === -1) return

      const propertySegments = segments.slice(configIndex + 1)
      for (const segment of propertySegments) {
        defaults = segment.startsWith('#')
          ? defaults?.[Number.parseInt(segment.slice(1))]
          : defaults?.[segment]
      }
      return defaults
    },

    getSuggestedConfigKeys(path, currentValue) {
      const defaults = this.getConfigDefaultsAtPath(path),
        properties = this.getConfigSchemaAtPath(path)?.properties ?? {}
      return [...new Set([
        ...Object.keys(defaults ?? {}),
        ...Object.keys(properties),
      ])].filter(key => !Object.hasOwn(currentValue, key))
    },

    getNewArrayItemValue(path, index, currentItems, fallbackType) {
      const defaults = this.getConfigDefaultsAtPath(path)
      if (Array.isArray(defaults) && defaults.length > 0) {
        return structuredClone(defaults[Math.min(index, defaults.length - 1)])
      }

      const schema = this.getConfigSchemaAtPath(`${path}/#${index}`)
      if (schema && Object.hasOwn(schema, 'default')) return structuredClone(schema.default)
      if (Array.isArray(schema?.enum) && schema.enum.length > 0) return structuredClone(schema.enum[0])

      let type = schema?.type
      if (Array.isArray(type)) type = type.find(candidate => candidate !== 'null')
      const schemaDefaults = {
        string: '',
        number: 0,
        integer: 0,
        boolean: false,
        array: [],
        object: {},
        null: null,
      }
      if (Object.hasOwn(schemaDefaults, type)) return structuredClone(schemaDefaults[type])
      if (currentItems.length > 0) return structuredClone(currentItems.at(-1))

      const typeIndex = this.types.indexOf(fallbackType)
      return typeIndex === -1 ? '' : structuredClone(this.values[typeIndex])
    },

    getNewConfigValue(path, key, fallbackType) {
      const defaults = this.getConfigDefaultsAtPath(path),
        schema = this.getConfigSchemaAtPath(`${path}/${key}`)
      if (defaults && Object.hasOwn(defaults, key)) return structuredClone(defaults[key])
      if (schema && Object.hasOwn(schema, 'default')) return structuredClone(schema.default)
      if (Array.isArray(schema?.enum) && schema.enum.length > 0) return structuredClone(schema.enum[0])

      let type = schema?.type
      if (Array.isArray(type)) type = type.find(candidate => candidate !== 'null')
      const schemaDefaults = {
        string: '',
        number: 0,
        integer: 0,
        boolean: false,
        array: [],
        object: {},
        null: null,
      }
      if (Object.hasOwn(schemaDefaults, type)) return structuredClone(schemaDefaults[type])

      const typeIndex = this.types.indexOf(fallbackType)
      return typeIndex === -1 ? '' : structuredClone(this.values[typeIndex])
    },

    createObjectAddElement(path, dataToEdit, type) {
      const addElement = this.createConfigLabel(
        `${path}/<add>`,
        this.translate('ADD_ENTRY'),
        type,
        true,
        'fa-plus',
      )
      addElement.classList.add('bottom-spacing')
      const inputWrapper = document.createElement('div')
      inputWrapper.className = 'add-input-wrapper'
      const select = document.createElement('select')
      select.id = `${path}/<add>`
      select.className = 'config-add-select'
      select.setAttribute('aria-label', this.translate('ADD_ENTRY'))
      const placeholder = document.createElement('option')
      placeholder.value = ''
      placeholder.textContent = this.translate('ADD_ENTRY')
      placeholder.disabled = true
      placeholder.selected = true
      select.append(placeholder)
      for (const [index, key] of this.getSuggestedConfigKeys(path, dataToEdit).entries()) {
        const option = document.createElement('option')
        option.value = `suggestion-${index}`
        option.dataset.key = key
        option.textContent = key
        select.append(option)
      }
      const customOption = document.createElement('option')
      customOption.value = 'custom-property'
      customOption.textContent = this.translate('NEW_ENTRY_NAME')
      select.append(customOption)
      const input = document.createElement('input')
      input.id = `${path}/<custom>`
      input.className = 'config-add-custom'
      input.type = 'text'
      input.placeholder = this.translate('NEW_ENTRY_NAME')
      input.hidden = true
      input.setAttribute('aria-label', this.translate('NEW_ENTRY_NAME'))
      select.addEventListener('change', () => {
        const isCustom = select.value === customOption.value
        input.hidden = !isCustom
        input.classList.remove('input-error')
        select.classList.remove('input-error')
        if (isCustom) input.focus()
      })
      addElement.append(inputWrapper)
      inputWrapper.append(select, input)
      const addFunction = () => {
          const existingKey = Object.keys(dataToEdit)[0],
            lastType = existingKey === undefined
              ? 'string'
              : this.getTypeAsString(dataToEdit[existingKey], `${path}/${existingKey}`),
            selectedOption = select.selectedOptions[0],
            isCustom = select.value === customOption.value,
            key = isCustom ? input.value.trim() : selectedOption?.dataset.key

          if (!key || document.getElementById(`${path}/${key}`)) {
            const invalidInput = isCustom ? input : select
            invalidInput.classList.add('input-error')
            return
          }

          input.classList.remove('input-error')
          select.classList.remove('input-error')
          dataToEdit[key] = this.getNewConfigValue(path, key, lastType)
          const newElement = this.createObjectGUI(
            `${path}/${key}`,
            key,
            dataToEdit[key],
          )
          addElement.after(newElement)
          input.value = ''
          input.hidden = true
          select.value = ''
          if (!isCustom) selectedOption.remove()
        },
        symbol = document.createElement('button'),
        icon = document.createElement('span'),
        text = document.createElement('span')
      symbol.className = 'config-add-button button'
      symbol.type = 'button'
      symbol.setAttribute('aria-label', this.translate('ADD_ENTRY'))
      symbol.title = this.translate('ADD_ENTRY')
      icon.className = 'fa fa-fw fa-plus'
      icon.setAttribute('aria-hidden', 'true')
      text.className = 'config-add-button-text'
      text.textContent = this.translate('ADD_ENTRY')
      symbol.append(icon, text)
      symbol.addEventListener(
        'click',
        addFunction,
        { capture: false },
      )
      inputWrapper.append(symbol)
      input.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          addFunction()
        },
      )
      select.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'Enter' || !select.value) return
          event.preventDefault()
          addFunction()
        },
      )
      return addElement
    },

    hasForcedType(path) {
      return (path.match(/\//g) || []).length === 1
    },

    createObjectGUI(path, name, dataToEdit) {
      const schema = this.getConfigSchemaAtPath(path)
      const type = this.getTypeAsString(
          dataToEdit,
          path,
        ),
        forcedType = this.hasForcedType(path),
        leafElement = this.createConfigElement(type)
      if (leafElement) {
        // Recursion stop
        return leafElement(
          path,
          name,
          dataToEdit,
          type,
          forcedType,
          schema,
        )
      }

      // Object and array
      const wrapper = document.createElement('div')
      wrapper.id = path
      wrapper.className = `indent config-input ${type}`
      if (type === 'array') {
        // Array
        const add = this.createSymbolText(
          'fa fa-fw fa-plus',
          this.translate('ADD_ENTRY'),
        )
        add.classList.add(
          'bottom-spacing',
          'button',
        )
        wrapper.append(this.createConfigLabel(
          path,
          name,
          type,
          forcedType,
          'fa-list-ol',
        ))
        wrapper.append(add)
        for (const [index, item] of dataToEdit.entries()) {
          const newName = `#${index}`
          wrapper.append(this.createObjectGUI(
            `${path}/${newName}`,
            newName,
            item,
          ))
        }
        add.addEventListener(
          'click',
          () => {
            const nextIndex = dataToEdit.length,
              lastIndex = nextIndex - 1,
              lastType = lastIndex >= 0
                ? this.getTypeAsString(dataToEdit[lastIndex], `${path}/#${lastIndex}`)
                : 'string',
              newValue = this.getNewArrayItemValue(path, nextIndex, dataToEdit, lastType)
            dataToEdit.push(newValue)
            const nextName = `#${nextIndex}`
            wrapper.append(this.createObjectGUI(
              `${path}/${nextName}`,
              nextName,
              newValue,
            ))
          },
          { capture: false },
        )
        return wrapper
      }

      // Object
      if (path !== '<root>') {
        wrapper.append(this.createConfigLabel(
          path,
          name,
          type,
          forcedType,
          'fa-list-ul',
          schema,
        ))
        wrapper.append(this.createObjectAddElement(path, dataToEdit, type))
      }
      let keys = Object.keys(dataToEdit)
      if (path === '<root>/config' && this.currentConfig?.module === 'MMM-Remote-Control') {
        const priorityKeys = ['secureEndpoints', 'remotePassword', 'apiKey']
        keys = [...priorityKeys.filter(key => Object.hasOwn(dataToEdit, key)), ...keys.filter(key => !priorityKeys.includes(key))]
      }
      if (path === '<root>') {
        keys = [
          'module',
          'disabled',
          'position',
          'header',
          'config',
        ]
      }
      for (const key of keys) {
        if (Object.hasOwn(
          dataToEdit,
          key,
        )) {
          wrapper.append(this.createObjectGUI(
            `${path}/${key}`,
            key,
            dataToEdit[key],
          ))
        }
      }
      if (path === '<root>') {
        // Additional css classes on root element
        wrapper.className = 'flex-fill small'
      }
      return wrapper
    },

    async appendConfigMenu(index, wrapper) {
      const menuDiv = document.createElement('div')
      menuDiv.className = 'fixed-size sub-menu module-config-toolbar'
      const moduleName = this.currentConfig.module
      const helpUrl = await this.getModuleUrl(moduleName)
        || `https://github.com/MagicMirrorOrg/MagicMirror/tree/master/defaultmodules/${encodeURIComponent(moduleName)}`

      const help = this.createSymbolText(
        'fa fa-fw fa-question-circle',
        this.translate('HELP'),
        () => {
          window.open(helpUrl, '_blank')
        },
      )
      help.setAttribute('aria-label', this.translate('HELP'))
      help.title = this.translate('HELP')
      menuDiv.append(help)
      const undo = this.createSymbolText(
        'fa fa-fw fa-undo',
        this.translate('RESET'),
        () => {
          this.renderModuleConfigEditor(index)
        },
      )
      undo.setAttribute('aria-label', this.translate('RESET'))
      undo.title = this.translate('RESET')
      menuDiv.append(undo)
      const save = this.createSymbolText(
        'fa fa-fw fa-save',
        this.translate('SAVE'),
        () => {
          const candidate = this.getModuleConfigFromUI()
          const passwordInput = document.getElementById('<root>/config/remotePassword')
          if (this.currentConfig.module === 'MMM-Remote-Control' && typeof candidate.config?.remotePassword === 'string' && candidate.config.remotePassword.length < 6) {
            passwordInput?.setCustomValidity(this.authText('AUTH_PASSWORD_TOO_SHORT'))
            passwordInput?.reportValidity()
            return
          }
          this.clearSaveButtonDirty('.config-editor-save-button')
          this.savedData.config.modules[index] = candidate
          this.changedModules.push(index)
          this.moduleEditorOriginal = structuredClone(candidate)
          this.saveConfig()
        },
      )
      save.classList.add('config-editor-save-button')
      save.setAttribute('aria-label', this.translate('SAVE'))
      save.title = this.translate('SAVE')
      menuDiv.append(save)
      const updatePopupSaveState = () => {
        const original = this.configModulesOriginal?.[index] ?? {}
        const isDirty = JSON.stringify(this.getModuleConfigFromUI()) !== JSON.stringify(original)
        const button = wrapper.querySelector('.config-editor-save-button')
        button?.classList.toggle('save-button-dirty', isDirty)
      }
      wrapper.addEventListener('input', updatePopupSaveState)
      wrapper.addEventListener('change', updatePopupSaveState)

      wrapper.append(menuDiv)
    },

    setValue(parent, name, value) {
      if (name.includes('#')) {
        parent.push(value)
      }
      else {
        parent[name] = value
      }
    },

    navigate(parent, name) {
      return name.includes('#') ? parent.at(-1) : parent[name]
    },

    getModuleConfigFromUI() {
      const rootElement = {},
        elements = [...document.querySelectorAll('.config-input')]
      for (const element of elements) {
        const path = element.id,
          splitPath = path.split('/')
        let parent = rootElement
        for (let k = 1; k < splitPath.length - 1; k++) {
          parent = this.navigate(
            parent,
            splitPath[k],
          )
        }
        const name = splitPath.at(-1)
        if (element.classList.contains('null')) {
          this.setValue(
            parent,
            name,
            null,
          )
          continue
        }
        if (element.classList.contains('undefined')) {
          this.setValue(
            parent,
            name,
            undefined,
          )
          continue
        }
        if (element.classList.contains('array')) {
          this.setValue(
            parent,
            name,
            [],
          )
          continue
        }
        if (element.classList.contains('object')) {
          this.setValue(
            parent,
            name,
            {},
          )
          continue
        }

        let { value } = element
        if (name === '<add>' || (path === '<root>/position' && value === '')) {
          continue
        }
        if (element.type === 'checkbox') {
          value = element.checked
        }
        else if (element.dataset.schemaEnum === 'true') {
          value = JSON.parse(element.selectedOptions[0].dataset.configValue)
        }
        else if (element.type === 'number') {
          value = Number(value)
        }
        this.setValue(
          parent,
          name,
          value,
        )
      }
      return rootElement
    },

    cacheModuleConfigMetadata(moduleName, payload) {
      if (!this.moduleConfigMetadata) this.moduleConfigMetadata = new Map()
      const schema = payload?.schema && typeof payload.schema === 'object' ? payload.schema : null
      const schemaDefaults = Object.fromEntries(Object.entries(schema?.properties ?? {})
        .filter(([, property]) => Object.hasOwn(property, 'default'))
        .map(([key, property]) => [key, structuredClone(property.default)]))
      const runtimeDefaults = payload?.data && typeof payload.data === 'object' ? payload.data : {}
      const metadata = {
        defaults: { ...schemaDefaults, ...structuredClone(runtimeDefaults) },
        schema,
        warnings: Array.isArray(payload?.warnings) ? payload.warnings : [],
      }
      this.moduleConfigMetadata.set(moduleName, metadata)
      return metadata
    },

    async getModuleConfigMetadata(moduleName) {
      if (!this.moduleConfigMetadata) this.moduleConfigMetadata = new Map()
      if (this.moduleConfigMetadata.has(moduleName)) return this.moduleConfigMetadata.get(moduleName)

      try {
        const response = await this.get(`api/module/${encodeURIComponent(moduleName)}/DEFAULTS`)
        return this.cacheModuleConfigMetadata(moduleName, JSON.parse(response))
      }
      catch {
        return this.cacheModuleConfigMetadata(moduleName, null)
      }
    },

    async openRemoteControlSettings() {
      const index = this.savedData?.config?.modules?.findIndex(module_ => module_.module === 'MMM-Remote-Control') ?? -1
      if (index >= 0) await this.createConfigPopup(index)
    },

    async createConfigPopup(index) {
      this.navigateToMenu(`module-config-${Number(index)}`)
    },

    async renderModuleConfigEditor(index) {
      if (typeof index === 'string') {
        index = Number.parseInt(index)
      }

      if (!this.savedData?.config?.modules) {
        const { data } = await this.loadList('module-config-editor', 'config')
        this.savedData.config = data
        this.configModulesOriginal = structuredClone(data.modules)
        this.deletedModules ??= []
      }
      const moduleData = this.savedData.config.modules,
        data = moduleData[index]
      if (!data) {
        this.navigateToMenu('installed-modules-menu')
        return
      }

      const metadata = await this.getModuleConfigMetadata(data.module)
      this.currentConfig = structuredClone(data)
      this.currentConfigDefaults = metadata.defaults
      this.currentConfigSchema = metadata.schema
      if (!('header' in this.currentConfig)) {
        this.currentConfig.header = ''
      }
      if (!('position' in this.currentConfig)) {
        this.currentConfig.position = ''
      }

      const wrapper = document.querySelector('.module-config-editor')
      if (!wrapper) return
      wrapper.replaceChildren()

      if (metadata.warnings.length > 0) {
        const warning = document.createElement('div')
        warning.className = 'module-config-metadata-warning'
        warning.setAttribute('role', 'status')
        warning.replaceChildren(...metadata.warnings.map((message) => {
          const line = document.createElement('p')
          line.textContent = message
          return line
        }))
        wrapper.append(warning)
      }

      await this.appendConfigMenu(
        index,
        wrapper,
      )

      wrapper.append(this.createObjectGUI(
        '<root>',
        '',
        this.currentConfig,
      ))

      // Disable input for module name
      const moduleInput = document.getElementById('<root>/module')
      moduleInput.disabled = true
      moduleInput.classList.add('disabled')

      this.moduleEditorOriginal = structuredClone(this.getModuleConfigFromUI())
      this.updateHeaderTitle(`module-config-${index}`)
    },

    createChangedWarning() {
      const changed = Remote.createSymbolText(
        'fa fa-fw fa-warning',
        this.translate('UNSAVED_CHANGES'),
        () => {
          const saveButton = document.querySelector('#save-config')
          if (!saveButton.classList.contains('highlight')) {
            saveButton.classList.add('highlight')
          }
        },
        'span',
      )
      changed.classList.add('module-remove')
      return changed
    },

    async appendModuleEditElements(wrapper, moduleData) {
      for (const [index, data] of moduleData.entries()) {
        const moduleLine = document.createElement('div'),
          moduleName = document.createElement('div'),
          moduleButtons = document.createElement('div')
        moduleLine.className = 'module-line'
        moduleLine.dataset.moduleIndex = index
        moduleName.className = 'module-name'
        moduleName.textContent = data.module ?? ''
        moduleButtons.className = 'module-buttons'
        moduleLine.append(
          moduleName,
          moduleButtons,
        )
        wrapper.append(moduleLine)

        const buttonsContainer = wrapper.lastElementChild.querySelector('.module-buttons')

        const url = await this.getModuleUrl(data.module)
        if (url) {
          const repositoryButton = this.createSymbolText(
            'fa fa-fw fa-github',
            this.translate('REPOSITORY'),
            () => {
              window.open(
                url,
                '_blank',
              )
            },
            'span',
          )
          repositoryButton.className = 'button'
          buttonsContainer.prepend(repositoryButton)
        }

        const editButton = this.createSymbolText(
          'fa fa-fw fa-pencil',
          this.translate('EDIT'),
          (event) => {
            const index_ = event.currentTarget.closest('.module-line').dataset.moduleIndex
            this.createConfigPopup(index_)
          },
          'span',
        )
        editButton.id = `edit-module-${index}`
        buttonsContainer.append(editButton)

        if (this.changedModules.includes(index)) {
          buttonsContainer.append(this.createChangedWarning())
        }

        const remove = Remote.createSymbolText(
          'fa fa-fw fa-times-circle',
          this.translate('REMOVE'),
          (event) => {
            const line = event.currentTarget.closest('.module-line')
            this.deletedModules.push(Number.parseInt(line.dataset.moduleIndex))
            line.remove()
            this.refreshConfigSaveState()
          },
          'span',
        )
        remove.classList.add('module-remove')
        buttonsContainer.append(remove)
      }
    },

    refreshConfigSaveState() {
      let isGeneralDirty = false
      for (const input of document.querySelectorAll('.global-config-input')) {
        const key = input.dataset.configKey
        try {
          const current = this.readGeneralConfigInput(input)
          const isChanged = JSON.stringify(current) !== JSON.stringify(this.generalConfigOriginal?.[key])
          if (isChanged) this.generalConfigChanged.add(key)
          else this.generalConfigChanged.delete(key)
          isGeneralDirty ||= isChanged
        }
        catch {
          this.generalConfigChanged.add(key)
          isGeneralDirty = true
        }
      }

      const currentModules = this.savedData?.config?.modules ?? []
      const activeModules = currentModules.filter((_, index) => !this.deletedModules?.includes(index))
      const isModulesDirty = JSON.stringify(activeModules) !== JSON.stringify(this.configModulesOriginal ?? [])
      const isDirty = isGeneralDirty || isModulesDirty
      const button = document.querySelector('#save-config')
      button?.classList.toggle('highlight', isDirty)
      button?.classList.toggle('save-button-dirty', isDirty)
      const warning = document.querySelector('.general-config-warning')
      if (warning) {
        warning.hidden = ['address', 'port', 'ipWhitelist'].every(key => !this.generalConfigChanged?.has(key))
      }
    },

    async loadConfigModules({ shouldRenderGeneral = true, shouldRenderModules = true } = {}) {
      this.changedModules = []
      this.generalConfigChanged = new Set()

      try {
        const { 'data': configData } = await this.loadList(
            'config-modules',
            'config',
          ),
          parent = document.querySelector('#config-modules-results'),
          moduleData = configData.modules
        this.configModulesOriginal = structuredClone(moduleData)
        this.generalConfigOriginal = Object.fromEntries(
          Object.entries(configData)
            .filter(([key]) => key !== 'modules')
            .map(([key, value]) => [key, structuredClone(value)]),
        )
        if (shouldRenderGeneral) this.renderGeneralConfigSettings(configData)
        if (this.pendingConfigSaveNotice) {
          this.pendingConfigSaveNotice = false
          this.renderConfigSaveNotice(this.translate('DONE'), { actions: true })
        }
        if (!shouldRenderModules) return
        if (this.addModule) {
          const name = this.addModule
          // We came here from adding a module
          try {
            const response = await this.get(`api/module/${encodeURIComponent(name)}/DEFAULTS`),
              newData = this.cacheModuleConfigMetadata(name, JSON.parse(response))
            moduleData.push({ module: name, config: newData.defaults })
            const index = moduleData.length - 1
            this.changedModules.push(index)
            this.appendModuleEditElements(
              parent,
              moduleData,
            )
            this.createConfigPopup(index)
          }
          catch (error) {
            console.error(
              'Error loading default config:',
              error,
            )
          }
          this.addModule = ''
        }
        else {
          this.appendModuleEditElements(
            parent,
            moduleData,
          )
        }
      }
      catch (error) {
        console.error(
          'Error loading config modules:',
          error,
        )
      }
    },

    renderGeneralConfigSettings(configData) {
      const container = document.querySelector('#general-config-settings')
      if (!container) return
      const heading = document.createElement('h2')
      heading.textContent = this.translate('GENERAL_LABEL')
      const warning = document.createElement('div')
      warning.className = 'settings-warning general-config-warning'
      warning.hidden = true
      warning.innerHTML = '<span class="fa fa-fw fa-exclamation-triangle" aria-hidden="true"></span><span>Changing address, port or IP whitelist can lock you out of Remote Control. Make sure you have another way to reach the mirror before saving.</span>'

      const fields = document.createElement('div')
      fields.className = 'general-config-fields'
      const addField = (key, value) => {
        const label = document.createElement('label')
        label.className = 'config-label general-config-field'
        const name = document.createElement('span')
        name.className = 'label-name'
        name.textContent = key
        const isStringList = Array.isArray(value) && value.every(item => typeof item === 'string')
        const isJsonValue = (Array.isArray(value) && !isStringList)
          || (!Array.isArray(value) && value !== null && typeof value === 'object')
        const input = document.createElement(isStringList || isJsonValue ? 'textarea' : 'input')
        input.className = 'global-config-input'
        input.dataset.configKey = key
        input.dataset.configType = isStringList ? 'string-list' : typeof value
        if (isJsonValue) input.dataset.configType = 'json'
        if (typeof value === 'boolean') {
          input.type = 'checkbox'
          input.checked = value
        }
        else if (typeof value === 'number') {
          input.type = 'number'
          input.value = String(value)
          input.step = 'any'
        }
        else if (isStringList) {
          input.rows = 4
          input.value = value.join('\n')
          input.placeholder = this.translate('ONE_VALUE_PER_LINE')
        }
        else if (isJsonValue || value === null) {
          input.dataset.configType = 'json'
          input.rows = 6
          input.value = JSON.stringify(value, null, 2)
          input.spellcheck = false
        }
        else {
          input.type = 'text'
          input.value = value ?? ''
        }
        if (key === 'port') {
          input.required = true
          input.min = '1'
          input.max = '65535'
          input.step = '1'
        }
        input.addEventListener('input', () => this.refreshConfigSaveState())
        label.append(name, input)
        fields.append(label)
      }

      for (const [key, value] of Object.entries(configData)) {
        if (key !== 'modules') addField(key, value)
      }
      container.replaceChildren(heading, warning, fields)
    },

    async formatConfig() {
      if (this.formattingConfig || this.saving) return
      const button = document.querySelector('#format-config')
      this.formattingConfig = true
      if (button) {
        button.disabled = true
        button.setAttribute('aria-busy', 'true')
        button.querySelector('.fa')?.classList.replace('fa-indent', 'fa-spinner')
        button.querySelector('.fa')?.classList.add('fa-pulse')
      }
      try {
        const response = await fetch('./api/config/format', { method: 'POST' })
        if (response.status === 401 || response.status === 403) {
          await this.authenticate()
          throw new Error(this.authText('AUTH_FAILED'))
        }
        const result = await response.json()
        if (!response.ok || !result.success) throw new Error(result.message || this.translate('ERROR'))
        this.setStatus('success', this.translate('DONE'))
      }
      catch (error) {
        console.error(error)
        this.setStatus('error', error.message || this.translate('ERROR'))
      }
      finally {
        this.formattingConfig = false
        if (button) {
          button.disabled = false
          button.removeAttribute('aria-busy')
          button.querySelector('.fa')?.classList.replace('fa-spinner', 'fa-indent')
          button.querySelector('.fa')?.classList.remove('fa-pulse')
        }
      }
    },

    restoreConfigMenu() {
      if (this.saving) return
      document.querySelector('#restore-config')?.classList.remove('highlight')
      this.navigateToMenu('backup-menu')
    },

    async loadBackupManager() {
      const target = document.querySelector('.backup-page-content')
      if (!target) return
      target.replaceChildren()
      target.setAttribute('aria-busy', 'true')
      try {
        const response = await fetch('./api/backups', {
          cache: 'no-store',
        })
        const result = await this.parseBackupResponse(response)
        this.renderBackupManager(result.data, target)
      }
      catch (error) {
        console.error(error)
        target.textContent = error.message
      }
      finally {
        target.removeAttribute('aria-busy')
      }
    },

    handleRestoreConfigMenu(result) {
      this.clearRestoreBusyState()
      if (result.success) {
        this.setStatus('success', this.translate('DONE'))
        this.restoreConfigMenu()
      }
      else {
        this.setStatus('error', result.info || this.translate('ERROR'))
      }
    },

    createBackupAction(label, symbol, handler) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'backup-action'
      button.title = label
      button.setAttribute('aria-label', label)
      const icon = document.createElement('span')
      icon.className = `fa fa-fw ${symbol}`
      button.append(icon)
      button.addEventListener('click', handler)
      return button
    },

    beginBackupRename(backup, nameCell) {
      const currentName = backup.name || `Backup ${backup.id}`
      const form = document.createElement('form')
      form.className = 'backup-rename-form'
      const input = document.createElement('input')
      input.className = 'backup-rename-input'
      input.type = 'text'
      input.value = currentName
      input.maxLength = 80
      input.required = true
      input.setAttribute('aria-label', 'Backup name')

      const save = this.createBackupAction(this.translate('SAVE'), 'fa-check', () => {})
      save.type = 'submit'
      const cancel = this.createBackupAction(this.translate('CANCEL'), 'fa-times', () => {
        nameCell.textContent = currentName
      })
      form.append(input, save, cancel)
      nameCell.replaceChildren(form)

      form.addEventListener('submit', async (event) => {
        event.preventDefault()
        if (form.getAttribute('aria-busy') === 'true') return
        const nextName = input.value.trim()
        if (!nextName || nextName === currentName) {
          nameCell.textContent = currentName
          return
        }
        form.setAttribute('aria-busy', 'true')
        for (const control of form.elements) control.disabled = true
        const success = await this.updateBackup(backup.id, { name: nextName }, form)
        if (success || !form.isConnected) return
        form.removeAttribute('aria-busy')
        for (const control of form.elements) control.disabled = false
        input.focus()
      })
      form.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || form.getAttribute('aria-busy') === 'true') return
        event.preventDefault()
        nameCell.textContent = currentName
      })
      input.focus()
      input.select()
    },

    renderBackupManager(backups, target = document.querySelector('.backup-page-content')) {
      if (!target) return
      const content = document.createElement('section')
      content.className = 'backup-manager'
      const table = document.createElement('table')
      table.className = 'backup-table'
      table.innerHTML = '<thead><tr><th>Created</th><th>Name</th><th>Size</th><th>Actions</th></tr></thead><tbody></tbody>'
      const body = table.querySelector('tbody')
      for (const backup of backups) {
        const row = document.createElement('tr')
        if (backup.pinned) row.classList.add('pinned')
        const created = document.createElement('td')
        created.textContent = new Date(backup.createdAt).toLocaleString()
        const name = document.createElement('td')
        name.textContent = backup.name || `Backup ${backup.id}`
        const size = document.createElement('td')
        size.textContent = `${Math.max(1, Math.round(backup.size / 1024))} KB`
        const actions = document.createElement('td')
        actions.className = 'backup-actions'
        actions.append(
          this.createBackupAction(backup.pinned ? 'Unpin' : 'Pin', backup.pinned ? 'fa-unlock-alt' : 'fa-thumb-tack', async () => {
            await this.updateBackup(backup.id, { pinned: !backup.pinned })
          }),
          this.createBackupAction('Rename', 'fa-pencil', () => this.beginBackupRename(backup, name)),
          this.createBackupAction('View diff', 'fa-code', () => this.showBackupDiff(backup.id, backup.name || `Backup ${backup.id}`)),
          this.createBackupAction(this.translate('RESTORE'), 'fa-history', (event) => {
            this.confirmBackupRestore(backup, event.currentTarget)
          }),
        )
        row.append(created, name, size, actions)
        body.append(row)
      }
      content.append(table)
      target.replaceChildren(content)
    },

    async parseBackupResponse(response) {
      const text = await response.text()
      let result
      try {
        result = text ? JSON.parse(text) : {}
      }
      catch {
        throw new Error(`Backup API returned invalid JSON (HTTP ${response.status}).`)
      }
      if (response.status === 401 || response.status === 403) {
        await this.authenticate()
        throw new Error(this.authText('AUTH_FAILED'))
      }
      if (!response.ok || !result.success) {
        throw new Error(result.message || `Backup request failed (HTTP ${response.status}).`)
      }
      return result
    },

    async updateBackup(id, changes, trigger) {
      const target = document.querySelector('.backup-page-content')
      const busyTarget = trigger?.closest('tr') || target
      busyTarget?.setAttribute('aria-busy', 'true')
      try {
        const response = await fetch(`./api/backups/${id}`, {
          method: ['PAT', 'CH'].join(''),
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(changes),
        })
        await this.parseBackupResponse(response)
        await this.loadBackupManager()
        return true
      }
      catch (error) {
        console.error(error)
        if (trigger) this.setStatus('error', error.message)
        else if (target) target.textContent = error.message
        return false
      }
      finally {
        busyTarget?.removeAttribute('aria-busy')
      }
    },

    createBackupDiffCell(lineNumber, text, side, type) {
      const cell = document.createElement('div')
      cell.className = `backup-diff-cell backup-diff-${side} backup-diff-${type}`
      const number = document.createElement('span')
      number.className = 'backup-diff-line-number'
      number.textContent = lineNumber ?? ''
      const code = document.createElement('code')
      code.textContent = text ?? ''
      cell.append(number, code)
      return cell
    },

    async showBackupDiff(id, name) {
      this.backupDiffName = name
      this.navigateToMenu(`backup-diff-${id}`)
    },

    async loadBackupDiff(id) {
      const target = document.querySelector('.backup-diff-page-content')
      if (!target) return
      target.replaceChildren()
      target.setAttribute('aria-busy', 'true')
      try {
        const response = await fetch(`./api/backups/${id}/diff`, {
          cache: 'no-store',
        })
        const result = await this.parseBackupResponse(response)
        const content = document.createElement('section')
        content.className = 'backup-diff-view'
        const comparison = document.createElement('div')
        comparison.className = 'backup-diff-comparison'
        const oldHeading = document.createElement('div')
        oldHeading.className = 'backup-diff-column-heading'
        oldHeading.textContent = 'Backup'
        const currentHeading = document.createElement('div')
        currentHeading.className = 'backup-diff-column-heading'
        currentHeading.textContent = 'Current'
        comparison.append(oldHeading, currentHeading)
        for (const row of result.diff.rows) {
          comparison.append(
            this.createBackupDiffCell(row.beforeNumber, row.before, 'before', row.type),
            this.createBackupDiffCell(row.afterNumber, row.after, 'after', row.type),
          )
        }
        content.append(comparison)
        target.replaceChildren(content)
      }
      catch (error) {
        console.error(error)
        target.textContent = error.message
      }
      finally {
        target.removeAttribute('aria-busy')
      }
    },

    confirmBackupRestore(backup, trigger) {
      const wrapper = document.createElement('div')
      wrapper.className = 'backup-restore-confirmation'
      wrapper.setAttribute('role', 'dialog')
      wrapper.setAttribute('aria-modal', 'true')
      wrapper.setAttribute('aria-label', this.translate('RESTORE'))

      const message = document.createElement('p')
      const backupName = backup.name || `Backup ${backup.id}`
      message.textContent = this.translate('CONFIRM_RESTORE_BACKUP').replace('{name}', () => backupName)

      const restore = this.createSymbolText('fa fa-history', this.translate('RESTORE'), () => {
        this.setStatus('none')
        this.restoreConfig(backup.createdAt, trigger)
      }, 'button')
      restore.type = 'button'
      const cancel = this.createSymbolText('fa fa-times', this.translate('CANCEL'), () => this.setStatus('none'), 'button')
      cancel.type = 'button'
      wrapper.append(message, restore, cancel)
      this.setStatus(false, false, wrapper)
      cancel.focus()
    },

    restoreConfig(date, trigger) {
      // Prevent saving before current saving is finished
      if (this.saving) return
      this.saving = true
      clearTimeout(this.restoreBusyTimeout)
      this.restoreButton = trigger
      const row = trigger?.closest('tr')
      row?.classList.add('restoring')
      row?.setAttribute('aria-busy', 'true')
      if (trigger) {
        trigger.disabled = true
        trigger.setAttribute('aria-busy', 'true')
        trigger.querySelector('.fa')?.classList.replace('fa-history', 'fa-spinner')
        trigger.querySelector('.fa')?.classList.add('fa-pulse')
      }

      this.restoreBusyTimeout = setTimeout(() => {
        this.saving = false
        this.clearRestoreBusyState()
        this.setStatus('error', this.translate('ERROR'))
      }, 30_000)

      this.sendSocketNotification(
        'UNDO_CONFIG',
        date,
      )
    },

    readGeneralConfigInput(input) {
      switch (input.dataset.configType) {
        case 'boolean': return input.checked
        case 'number': return input.valueAsNumber
        case 'string-list': return input.value.split(/\r?\n/u).map(value => value.trim()).filter(Boolean)
        case 'json': return JSON.parse(input.value)
        default: return input.value
      }
    },

    setConfigSaveBusy(isBusy) {
      for (const button of document.querySelectorAll('#save-config, .config-editor-save-button')) {
        button.classList.toggle('saving', isBusy)
        button.setAttribute('aria-busy', String(isBusy))
      }
    },

    clearRestoreBusyState() {
      clearTimeout(this.restoreBusyTimeout)
      const row = this.restoreButton?.closest('tr')
      this.restoreButton?.removeAttribute('aria-busy')
      if (this.restoreButton) this.restoreButton.disabled = false
      this.restoreButton?.querySelector('.fa')?.classList.replace('fa-spinner', 'fa-history')
      this.restoreButton?.querySelector('.fa')?.classList.remove('fa-pulse')
      row?.removeAttribute('aria-busy')
      row?.classList.remove('restoring')
      this.restoreButton = undefined
    },

    renderConfigSaveNotice(message, options = {}) {
      const target = document.querySelector('.settings-save-notice')
      if (!target) return
      target.replaceChildren()
      target.classList.remove('hidden', 'error')
      if (options.error) target.classList.add('error')
      const text = document.createElement('span')
      text.textContent = message
      target.append(text)
      if (options.passwordModule) this.renderPasswordCorrection(target, options.passwordModule)
      if (!options.actions) return
      const actions = document.createElement('div')
      actions.className = 'settings-save-notice-actions'
      actions.append(
        this.createSymbolText('fa fa-fw fa-recycle', this.translate('RESTARTMM'), this.buttons['restart-mm-button']),
        this.createSymbolText('fa fa-fw fa-globe', this.translate('REFRESHMM'), this.buttons['refresh-mm-button']),
      )
      target.append(actions)
    },

    renderPasswordCorrection(target, remoteModule) {
      const form = document.createElement('form')
      const label = document.createElement('label')
      const input = document.createElement('input')
      const save = document.createElement('button')
      form.className = 'settings-password-correction'
      label.textContent = this.authText('AUTH_REMOTE_PASSWORD_LABEL')
      input.type = 'password'
      input.autocomplete = 'new-password'
      input.minLength = 6
      input.required = true
      label.append(input)
      save.type = 'submit'
      save.className = 'button'
      save.textContent = this.translate('SAVE')
      form.append(label, save)
      form.addEventListener('submit', (event) => {
        event.preventDefault()
        if (this.saving || input.value.length < 6) {
          input.reportValidity()
          return
        }
        remoteModule.config.remotePassword = input.value
        this.saveConfig()
      })
      target.append(form)
    },

    handleConfigSaveTimeout() {
      if (!this.saving) return
      this.saving = false
      this.setConfigSaveBusy(false)
      this.renderConfigSaveNotice('No response from MagicMirror. Check the connection and try again.', { error: true })
    },

    startConfigSave() {
      this.saving = true
      this.setConfigSaveBusy(true)
      clearTimeout(this.configSaveTimeout)
      this.configSaveTimeout = setTimeout(() => this.handleConfigSaveTimeout(), 30_000)
    },

    async saveConfig() {
      // Prevent saving before current saving is finished
      if (this.saving || this.formattingConfig) {
        return
      }
      this.startConfigSave()
      if (!this.savedData?.config?.modules) {
        try {
          const { data } = await this.loadList('save-config-load', 'config')
          this.savedData.config = data
          this.configModulesOriginal = structuredClone(data.modules)
          this.generalConfigOriginal = Object.fromEntries(
            Object.entries(data)
              .filter(([key]) => key !== 'modules')
              .map(([key, value]) => [key, structuredClone(value)]),
          )
        }
        catch (error) {
          clearTimeout(this.configSaveTimeout)
          this.saving = false
          this.setConfigSaveBusy(false)
          this.renderConfigSaveNotice(error.message, { error: true })
          return
        }
      }
      const configData = this.savedData.config
      const remoteModule = configData.modules.find(module_ => module_.module === 'MMM-Remote-Control')
      const remotePassword = remoteModule?.config?.remotePassword
      if (Object.hasOwn(remoteModule?.config ?? {}, 'remotePassword')
        && (typeof remotePassword !== 'string' || remotePassword.length < 6)) {
        clearTimeout(this.configSaveTimeout)
        this.saving = false
        this.setConfigSaveBusy(false)
        this.renderConfigSaveNotice(`${this.authText('AUTH_CONFIGURE_CREDENTIAL')} ${this.authText('AUTH_PASSWORD_TOO_SHORT')}`, { error: true, passwordModule: remoteModule })
        return
      }
      const originalModules = this.configModulesOriginal || []
      const currentModules = configData.modules
      const deletedModules = new Set(this.deletedModules)
      const operations = []

      for (const [index, original] of originalModules.entries()) {
        if (deletedModules.has(index) || index >= currentModules.length) continue
        this.appendConfigDiff(['modules', index], original, currentModules[index], operations)
      }
      const deletedIndices = [...deletedModules].toSorted((left, right) => right - left)
      for (const index of deletedIndices) {
        operations.push({ op: 'remove', path: ['modules', index] })
      }
      const addedModules = currentModules.slice(originalModules.length)
      for (const [index, module] of addedModules.entries()) {
        const originalIndex = originalModules.length + index
        if (!deletedModules.has(originalIndex)) operations.push({ op: 'append', path: ['modules'], value: module })
      }

      const updatedGeneralConfig = structuredClone(this.generalConfigOriginal || {})
      const changedGeneralConfigKeys = this.generalConfigChanged || new Set()
      const globalInputs = [...document.querySelectorAll('.global-config-input')]
      for (const key of changedGeneralConfigKeys) {
        const input = globalInputs.find(element => element.dataset.configKey === key)
        if (!input || !input.reportValidity()) {
          this.saving = false
          this.setConfigSaveBusy(false)
          this.renderConfigSaveNotice(this.translate('ERROR'), { error: true })
          return
        }
        try {
          updatedGeneralConfig[key] = this.readGeneralConfigInput(input)
        }
        catch (error) {
          this.saving = false
          this.setConfigSaveBusy(false)
          this.renderConfigSaveNotice(`${key}: ${error.message}`, { error: true })
          return
        }
      }
      this.appendConfigDiff([], this.generalConfigOriginal || {}, updatedGeneralConfig, operations)
      Object.assign(configData, updatedGeneralConfig)

      configData.modules = currentModules.filter((_, index) => !deletedModules.has(index))
      this.deletedModules = []
      this.sendSocketNotification(
        'NEW_CONFIG',
        { config: configData, operations },
      )
    },

    appendConfigDiff(path, original, updated, operations) {
      if (JSON.stringify(original) === JSON.stringify(updated)) return
      if (original && updated && typeof original === 'object' && typeof updated === 'object' && !Array.isArray(original) && !Array.isArray(updated)) {
        for (const key of Object.keys(original)) {
          if (!Object.hasOwn(updated, key)) operations.push({ op: 'remove', path: [...path, key] })
        }
        for (const [key, value] of Object.entries(updated)) {
          if (Object.hasOwn(original, key)) this.appendConfigDiff([...path, key], original[key], value, operations)
          else operations.push({ op: 'add', path, key, value })
        }
        return
      }
      operations.push({ op: 'set', path, value: updated })
    },

    handleSaveConfig(result) {
      clearTimeout(this.configSaveTimeout)
      this.setConfigSaveBusy(false)
      const isRestore = Boolean(this.restoreButton)
      this.clearRestoreBusyState()
      this.saving = false
      if (!result.success) {
        if (isRestore) this.setStatus('error', result.info || this.translate('ERROR'))
        else this.renderConfigSaveNotice(this.translate('ERROR'), { error: true })
        return
      }
      if (isRestore) {
        this.setStatus('success', this.translate('DONE'))
        this.loadBackupManager()
        return
      }

      document.querySelector('#save-config')?.classList.remove('highlight')
      this.clearSaveButtonDirty('#save-config')
      this.clearSaveButtonDirty('.config-editor-save-button')
      if (/^module-config-\d+$/u.test(this.currentMenu)) {
        this.pendingConfigSaveNotice = true
        this.navigateToMenu('installed-modules-menu')
        return
      }

      this.renderConfigSaveNotice(this.translate('DONE'), { actions: true })
      if (this.currentMenu === 'settings-menu') {
        this.loadConfigModules({ shouldRenderModules: false })
      }
      else if (this.currentMenu === 'installed-modules-menu') {
        this.loadConfigModules({ shouldRenderGeneral: false })
      }
    },

  },
)
