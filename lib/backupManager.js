const fs = require('node:fs/promises')
const path = require('node:path')

const METADATA_PATH = path.resolve('config/backups.json')
const CONFIG_PATH = path.resolve('config/config.js')
const BACKUP_HISTORY_SIZE = 31

/**
 * Resolve a config backup path.
 * @param {number} slot Backup slot
 * @returns {string} Absolute backup path
 */
function getBackupPath(slot) {
  return path.resolve(`config/config.js.backup${slot}`)
}

/**
 * Load backup metadata.
 * @returns {Promise<Record<string, {name: string, pinned: boolean}>>} Metadata by backup slot
 */
async function loadBackupMetadata() {
  try {
    const parsed = JSON.parse(await fs.readFile(METADATA_PATH, 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  }
  catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}

/**
 * Save backup metadata atomically.
 * @param {Record<string, {name: string, pinned: boolean}>} metadata Metadata by slot
 * @returns {Promise<void>}
 */
async function saveBackupMetadata(metadata) {
  const temporaryPath = `${METADATA_PATH}.tmp`
  await fs.mkdir(path.dirname(METADATA_PATH), { recursive: true })
  await fs.writeFile(temporaryPath, `${JSON.stringify(metadata, null, 2)}\n`, { flag: 'w' })
  await fs.rename(temporaryPath, METADATA_PATH)
}

/**
 * Update one backup's metadata.
 * @param {number} slot Backup slot
 * @param {object} changes Metadata changes
 * @returns {Promise<object>} Updated metadata
 */
async function updateBackupMetadata(slot, changes) {
  await fs.stat(getBackupPath(slot))
  const metadata = await loadBackupMetadata()
  const current = metadata[slot] ?? { name: '', pinned: false }
  const next = {
    name: typeof changes.name === 'string' ? changes.name.trim().slice(0, 80) : current.name,
    pinned: typeof changes.pinned === 'boolean' ? changes.pinned : current.pinned,
  }
  metadata[slot] = next
  await saveBackupMetadata(metadata)
  return next
}

/**
 * List backups with metadata.
 * @returns {Promise<object[]>} Backup records
 */
async function listBackups() {
  const metadata = await loadBackupMetadata()
  const backups = []
  for (let slot = 1; slot < BACKUP_HISTORY_SIZE; slot++) {
    try {
      const stats = await fs.stat(getBackupPath(slot))
      backups.push({
        id: slot,
        createdAt: stats.mtime.toISOString(),
        size: stats.size,
        name: metadata[slot]?.name || '',
        pinned: Boolean(metadata[slot]?.pinned),
      })
    }
    catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  return backups.toSorted((left, right) => right.createdAt.localeCompare(left.createdAt))
}

/**
 * Align two files into rows suitable for a side-by-side diff.
 * @param {string[]} before Previous file lines
 * @param {string[]} after Current file lines
 * @returns {object[]} Aligned diff rows
 */
function alignDiffLines(before, after) {
  const width = after.length + 1
  const lengths = new Uint32Array((before.length + 1) * width)
  for (let beforeIndex = before.length - 1; beforeIndex >= 0; beforeIndex--) {
    for (let afterIndex = after.length - 1; afterIndex >= 0; afterIndex--) {
      const index = beforeIndex * width + afterIndex
      lengths[index] = before[beforeIndex] === after[afterIndex]
        ? lengths[(beforeIndex + 1) * width + afterIndex + 1] + 1
        : Math.max(lengths[(beforeIndex + 1) * width + afterIndex], lengths[beforeIndex * width + afterIndex + 1])
    }
  }

  const rawRows = []
  let beforeIndex = 0
  let afterIndex = 0
  while (beforeIndex < before.length || afterIndex < after.length) {
    if (beforeIndex < before.length && afterIndex < after.length && before[beforeIndex] === after[afterIndex]) {
      rawRows.push({ type: 'unchanged', before: before[beforeIndex++], after: after[afterIndex++] })
    }
    else if (afterIndex < after.length && (beforeIndex === before.length || lengths[beforeIndex * width + afterIndex + 1] > lengths[(beforeIndex + 1) * width + afterIndex])) {
      rawRows.push({ type: 'added', before: null, after: after[afterIndex++] })
    }
    else {
      rawRows.push({ type: 'removed', before: before[beforeIndex++], after: null })
    }
  }

  const rows = []
  for (let index = 0; index < rawRows.length; index++) {
    const row = rawRows[index]
    if (row.type === 'removed' && rawRows[index + 1]?.type === 'added') {
      rows.push({ type: 'changed', before: row.before, after: rawRows[++index].after })
    }
    else if (row.type === 'added' && rawRows[index + 1]?.type === 'removed') {
      rows.push({ type: 'changed', before: rawRows[++index].before, after: row.after })
    }
    else rows.push(row)
  }

  let beforeNumber = 0
  let afterNumber = 0
  return rows.map(row => ({
    ...row,
    beforeNumber: row.before === null ? null : ++beforeNumber,
    afterNumber: row.after === null ? null : ++afterNumber,
  }))
}

/**
 * Build text and aligned rows for a backup comparison.
 * @param {number} slot Backup slot
 * @returns {Promise<{text: string, rows: object[]}>} Diff representation
 */
async function getBackupDiff(slot) {
  const current = await fs.readFile(CONFIG_PATH, 'utf8')
  const backup = await fs.readFile(getBackupPath(slot), 'utf8')
  const currentLines = current.split('\n')
  const backupLines = backup.split('\n')
  const output = [`--- config.js.backup${slot}`, '+++ config.js']
  let start = 0
  while (start < currentLines.length && start < backupLines.length && currentLines[start] === backupLines[start]) start++
  let currentEnd = currentLines.length - 1
  let backupEnd = backupLines.length - 1
  while (currentEnd >= start && backupEnd >= start && currentLines[currentEnd] === backupLines[backupEnd]) {
    currentEnd--
    backupEnd--
  }
  if (start > Math.max(currentEnd, backupEnd)) return { text: output.join('\n'), rows: alignDiffLines(backupLines, currentLines) }
  const hunkStart = Math.max(0, start - 2)
  const hunkBackupEnd = Math.min(backupLines.length, backupEnd + 3)
  output.push(`@@ -${hunkStart + 1},${backupEnd - hunkStart + 1} +${hunkStart + 1},${currentEnd - hunkStart + 1} @@`)
  for (let index = hunkStart; index < start; index++) output.push(` ${backupLines[index] ?? ''}`)
  for (let index = start; index <= backupEnd; index++) output.push(`-${backupLines[index] ?? ''}`)
  for (let index = start; index <= currentEnd; index++) output.push(`+${currentLines[index] ?? ''}`)
  for (let index = backupEnd + 1; index < hunkBackupEnd; index++) output.push(` ${backupLines[index] ?? ''}`)
  return { text: output.join('\n'), rows: alignDiffLines(backupLines, currentLines) }
}

/**
 * Remove metadata for a replaced backup slot.
 * @param {number} slot Backup slot
 * @returns {Promise<void>}
 */
async function clearBackupMetadata(slot) {
  const metadata = await loadBackupMetadata()
  if (!Object.hasOwn(metadata, slot)) return
  delete metadata[slot]
  await saveBackupMetadata(metadata)
}

module.exports = {
  alignDiffLines,
  clearBackupMetadata,
  getBackupDiff,
  getBackupPath,
  listBackups,
  loadBackupMetadata,
  saveBackupMetadata,
  updateBackupMetadata,
}
