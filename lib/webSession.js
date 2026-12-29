const { createHash, randomBytes, timingSafeEqual } = require('node:crypto')

const DEFAULT_SESSION_LIFETIME = 12 * 60 * 60 * 1000
const DEFAULT_SESSION_COOKIE = 'mmrc_session'

/**
 * Compare credentials without early length-matching content leakage.
 * @param {unknown} left Left credential
 * @param {unknown} right Right credential
 * @returns {boolean} Whether both credentials match
 */
function isSecureEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false
  const leftDigest = createHash('sha256').update(left).digest()
  const rightDigest = createHash('sha256').update(right).digest()
  return timingSafeEqual(leftDigest, rightDigest)
}

/**
 * Parse a Cookie request header.
 * @param {unknown} header Raw Cookie header
 * @returns {Record<string, string>} Parsed cookies
 */
function parseCookies(header) {
  const cookies = {}
  if (typeof header !== 'string') return cookies
  for (const entry of header.split(';')) {
    const separator = entry.indexOf('=')
    if (separator === -1) continue
    const name = entry.slice(0, separator).trim()
    const value = entry.slice(separator + 1).trim()
    if (name) cookies[name] = decodeURIComponent(value)
  }
  return cookies
}

/**
 * In-memory store for short-lived Remote Control web sessions.
 */
class WebSessionStore {
  /**
   * @param {object} options Store options
   * @param {number} options.lifetime Session lifetime in milliseconds
   * @param {() => number} options.now Clock provider
   */
  constructor({ lifetime = DEFAULT_SESSION_LIFETIME, now = Date.now } = {}) {
    this.lifetime = lifetime
    this.now = now
    this.sessions = new Map()
  }

  /**
   * Create a session.
   * @returns {string} Opaque session token
   */
  create() {
    this.prune()
    const token = randomBytes(32).toString('base64url')
    this.sessions.set(token, this.now() + this.lifetime)
    return token
  }

  /**
   * Check an unexpired session.
   * @param {unknown} token Session token
   * @returns {boolean} Whether the session is valid
   */
  isValid(token) {
    if (typeof token !== 'string') return false
    const expiresAt = this.sessions.get(token)
    if (!expiresAt) return false
    if (expiresAt <= this.now()) {
      this.sessions.delete(token)
      return false
    }
    return true
  }

  /**
   * Remove a session.
   * @param {unknown} token Session token
   * @returns {void}
   */
  destroy(token) {
    this.sessions.delete(token)
  }

  /**
   * Remove all sessions.
   */
  clear() {
    this.sessions.clear()
  }

  /**
   * Remove expired sessions.
   */
  prune() {
    const now = this.now()
    for (const [token, expiresAt] of this.sessions) {
      if (expiresAt <= now) this.sessions.delete(token)
    }
  }

  /**
   * Extract a session token from a request-like object.
   * @param {object} request Request or handshake object
   * @returns {string | undefined} Session token
   */
  tokenFromRequest(request) {
    return parseCookies(request?.headers?.cookie)[DEFAULT_SESSION_COOKIE]
  }

  /**
   * Authenticate a request-like object.
   * @param {object} request Request or handshake object
   * @returns {boolean} Whether it has a valid session
   */
  isAuthenticated(request) {
    return this.isValid(this.tokenFromRequest(request))
  }
}

module.exports = {
  DEFAULT_SESSION_COOKIE,
  DEFAULT_SESSION_LIFETIME,
  WebSessionStore,
  parseCookies,
  isSecureEqual,
}
