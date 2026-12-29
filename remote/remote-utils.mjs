import { Remote } from './remote.mjs'

/**
 * UI utility methods for MMM-Remote-Control.
 * Covers translation, DOM helpers, status display, and link management.
 */
Object.assign(
  Remote,
  {

    translate(pattern) {
      return this.translations[pattern]
    },

    markSaveButtonDirty(selector) {
      document.querySelector(selector)?.classList.add('save-button-dirty')
    },

    clearSaveButtonDirty(selector) {
      document.querySelector(selector)?.classList.remove('save-button-dirty')
    },

    refreshEditSaveButtonDirty() {
      const inputs = [...document.querySelectorAll('[data-initial-save-value]')]
      const states = [...document.querySelectorAll('[data-initial-save-state]')]
      const isInputDirty = inputs.some((input) => {
        const currentValue = input.type === 'checkbox' ? String(input.checked) : input.value
        return currentValue !== input.dataset.initialSaveValue
      })
      const isStateDirty = states.some(element => (
        element.classList.contains('toggled-off') ? 'off' : 'on'
      ) !== element.dataset.initialSaveState)
      if (isInputDirty || isStateDirty) this.markSaveButtonDirty('#save-button')
      else this.clearSaveButtonDirty('#save-button')
    },

    filterModules(pattern, availability = 'all') {
      let isFilterInstalled = false
      if (pattern.includes('installed')) {
        isFilterInstalled = true
        pattern = pattern.replace('installed', '')
      }
      pattern = pattern.trim()

      const data = this.savedData.moduleAvailable
      if (!Array.isArray(data)) {
        return
      }
      const regex = new RegExp(
          pattern,
          'i',
        ),
        searchIn = ['maintainer', 'description', 'name']
      for (const [index, currentData] of data.entries()) {
        const id = `install-module-${index}`,
          element = document.getElementById(id)?.closest('.module-line')
        if (!element) {
          continue
        }
        const matchesAvailability = availability === 'all'
          || (availability === 'installed' && currentData.installed)
          || (availability === 'available' && !currentData.installed)
        let isSearchMatch = !pattern || searchIn.some(key => currentData[key]?.match(regex))
        if (isFilterInstalled) isSearchMatch &&= currentData.installed
        element.classList.toggle(
          'hidden',
          !(matchesAvailability && isSearchMatch),
        )
      }
    },

    updateSliderThumbColor(slider, type) {
      const value = Number(slider.value),
        min = Number(slider.min),
        max = Number(slider.max),
        percent = (value - min) / (max - min)

      let thumbColor, trackGradient
      switch (type) {
        case 'brightness': {
          // Brightness: dark gray to bright white (neutral, no color)
          const brightness = Math.round(50 + percent * 205)
          thumbColor = `rgb(${brightness}, ${brightness}, ${brightness})`
          // Track gradient: dark gray (left) to bright white (right)
          trackGradient = 'linear-gradient(to right, rgb(50, 50, 50), rgb(255, 255, 255))'
          break
        }
        case 'temp': {
          /*
           * Color temperature: warm (orange) to cool (blue)
           * Low values (140) = warm, High values (500) = cool
           * Invert: start with cool (low slider %), end with warm (high slider %)
           */
          const warmB = 41,
            warmG = 147,
            warmR = 255, // Warm orange
            coolB = 246,
            coolG = 181,
            coolR = 100, // Cool blue
            r = Math.round(coolR + (warmR - coolR) * percent),
            g = Math.round(coolG + (warmG - coolG) * percent),
            b = Math.round(coolB + (warmB - coolB) * percent)
          thumbColor = `rgb(${r}, ${g}, ${b})`
          // Track gradient: cool blue (left) to warm orange (right)
          trackGradient = `linear-gradient(to right, rgb(${coolR}, ${coolG}, ${coolB}), rgb(${warmR}, ${warmG}, ${warmB}))`
          break
        }
        case 'zoom': {
          // Zoom: small (dim blue) to large (bright blue)
          const smallB = 180,
            smallG = 120,
            smallR = 100,
            largeB = 255,
            largeG = 220,
            largeR = 180,
            r = Math.round(smallR + (largeR - smallR) * percent),
            g = Math.round(smallG + (largeG - smallG) * percent),
            b = Math.round(smallB + (largeB - smallB) * percent)
          thumbColor = `rgb(${r}, ${g}, ${b})`
          trackGradient = `linear-gradient(to right, rgb(${smallR}, ${smallG}, ${smallB}), rgb(${largeR}, ${largeG}, ${largeB}))`
          break
        }
      }

      if (thumbColor) {
        slider.style.setProperty(
          '--thumb-color',
          thumbColor,
        )
      }
      if (trackGradient) {
        slider.style.setProperty(
          '--track-gradient',
          trackGradient,
        )
      }
    },

    closePopup() {
      const popupContainer = document.querySelector('#popup-container'),
        popupContents = document.querySelector('#popup-contents')
      popupContainer?.classList.add('hidden')
      if (popupContents) {
        popupContents.replaceChildren()
      }
    },

    showPopup() {
      const popupContainer = document.querySelector('#popup-container')
      popupContainer?.classList.remove('hidden')
    },

    getPopupContent(shouldClear = true) {
      if (shouldClear) {
        this.closePopup()
      }
      return document.querySelector('#popup-contents')
    },

    hideActionBanner() {
      document.querySelector('#action-banner')?.classList.add('hidden')
    },

    showActionBanner(content) {
      let banner = document.querySelector('#action-banner')
      if (!banner) {
        banner = document.createElement('div')
        banner.id = 'action-banner'
        banner.className = 'action-banner hidden'
        banner.setAttribute('role', 'status')
        banner.setAttribute('aria-live', 'polite')
        document.querySelector('.main-content')?.before(banner)
      }

      const close = document.createElement('button')
      close.className = 'action-banner-close'
      close.type = 'button'
      close.setAttribute('aria-label', this.translate('CLOSE'))
      close.innerHTML = '<span class="fa fa-fw fa-times" aria-hidden="true"></span>'
      close.addEventListener('click', () => banner.classList.add('hidden'))
      banner.replaceChildren(content, close)
      banner.classList.remove('hidden')
    },

    setStatus(status, message, customContent) {
      if (this.autoHideTimer !== undefined) {
        clearTimeout(this.autoHideTimer)
      }

      const toast = document.querySelector('#success-popup')
      if (status === 'none') {
        toast?.classList.add('hidden')
        document.querySelector('#result-overlay')?.classList.add('hidden')
        document.querySelector('#result')?.classList.add('hidden')
        return
      }

      if (!customContent && ['success', 'error', 'info'].includes(status)) {
        const statusText = {
          success: this.translate('DONE'),
          error: this.translate('ERROR'),
          info: this.translate('INFO'),
        }
        const statusIcon = {
          success: 'fa-check-circle',
          error: 'fa-exclamation-circle',
          info: 'fa-info-circle',
        }
        const delays = {
          error: this.autoHideDelayError,
          info: this.autoHideDelayInfo,
          success: this.autoHideDelay,
        }
        const delay = delays[status]
        const icon = toast?.querySelector('.fa')
        const text = toast?.querySelector('.text')
        if (!toast || !icon || !text) return
        toast.className = `success-popup status-toast ${status}-toast`
        icon.className = `fa fa-fw ${statusIcon[status]}`
        text.textContent = typeof message === 'object' && message !== null
          ? JSON.stringify(message, undefined, 3)
          : message || statusText[status]
        if (delay > 0) {
          this.autoHideTimer = setTimeout(() => toast.classList.add('hidden'), delay)
        }
        return
      }

      const parent = document.querySelector('#result-contents')
      parent.replaceChildren()

      if (customContent) {
        toast?.classList.add('hidden')
        parent.append(customContent)
        document.querySelector('#result-overlay')?.classList.remove('hidden')
        document.querySelector('#result')?.classList.remove('hidden')
        return
      }

      let onClick,
        symbol,
        text
      switch (status) {
        case 'loading':

          symbol = 'fa-spinner fa-pulse'
          text = this.translate('LOADING')
          onClick = false

          break
        case 'error':

          symbol = 'fa-exclamation-circle'
          text = this.translate('ERROR')
          onClick = () => {
            this.setStatus('none')
          }
          // Only auto-hide errors if autoHideDelayError > 0, otherwise user must click to dismiss
          if (this.autoHideDelayError > 0) {
            this.autoHideTimer = setTimeout(
              () => {
                this.setStatus('none')
              },
              this.autoHideDelayError,
            )
          }

          break
        case 'info':

          symbol = 'fa-info-circle'
          text = this.translate('INFO')
          onClick = () => {
            this.setStatus('none')
          }
          // Info messages (like restart/stop) should be displayed longer
          if (this.autoHideDelayInfo > 0) {
            this.autoHideTimer = setTimeout(
              () => {
                this.setStatus('none')
              },
              this.autoHideDelayInfo,
            )
          }

          break
        case 'success':

          symbol = 'fa-check-circle'
          text = this.translate('DONE')
          onClick = () => {
            this.setStatus('none')
          }
          this.autoHideTimer = setTimeout(
            () => {
              this.setStatus('none')
            },
            this.autoHideDelay,
          )

          break
      // No default
      }
      if (message) {
        text = typeof message === 'object'
          ? JSON.stringify(
              message,
              undefined,
              3,
            )
          : message
      }
      parent.append(this.createSymbolText(
        `fa fa-fw ${symbol}`,
        text,
        onClick,
      ))

      document.querySelector('#result-overlay')?.classList.remove('hidden')
      document.querySelector('#result')?.classList.remove('hidden')
    },

    formatPosition(string) {
      return string.replaceAll(
        '_',
        ' ',
      ).replaceAll(
        /\w\S*/g,
        txt => txt.at(0).toUpperCase() + txt.slice(1).toLowerCase(),
      )
    },

    openLink(url) {
      return () => window.open(
        url,
        '_blank',
      )
    },

    loadLinks() {
      const parent = document.querySelector('#links-container-nav')
      if (!parent) {
        return
      }
      parent.replaceChildren()

      const items = [
        { icon: 'fa-book', text: this.translate('API_DOCS'), url: `${location.origin}/api/docs/` },
        { icon: 'fa-globe', text: this.translate('WEBSITE'), url: 'https://magicmirror.builders/' },
        { icon: 'fa-comments', text: this.translate('FORUM'), url: 'https://forum.magicmirror.builders/' },
        { icon: 'fa-github', text: this.translate('REPOSITORY'), url: 'https://github.com/Jopyth/MMM-Remote-Control' },
      ]

      for (const { icon, text, url } of items) {
        parent.append(this.createSymbolText(
          `fa fa-fw ${icon}`,
          text,
          this.openLink(url),
        ))
      }
    },

    createSymbolText(symbol, text, eventListener, element = 'div') {
      const wrapper = document.createElement(element)
      if (eventListener) {
        wrapper.className = 'button'
        wrapper.addEventListener(
          'click',
          eventListener,
          { capture: false },
        )
      }
      const icon = document.createElement('span'),
        label = document.createElement('span')
      icon.className = symbol
      label.className = 'symbol-text-padding'
      label.textContent = text ?? ''
      wrapper.append(
        icon,
        label,
      )
      return wrapper
    },

  },
)
