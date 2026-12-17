#!/usr/bin/env node

/**
 * Cross-platform postinstall script
 * Copies modules.json.template to modules.json if it doesn't exist yet
 */

const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { styleText } = require('node:util')

const moduleDirectory = path.resolve(__dirname, '..')
const modulesSourceFile = path.join(moduleDirectory, 'modules.json.template')
const modulesTargetFile = path.join(moduleDirectory, 'modules.json')

try {
  // Check if modules.json already exists
  if (fs.existsSync(modulesTargetFile)) {
    console.log('modules.json already exists, skipping copy.')
  }
  else {
    // Copy template to target
    fs.copyFileSync(modulesSourceFile, modulesTargetFile)
    console.log('Successfully created modules.json from template.')
  }

  // Always generate and display a fresh API key
  const apiKey = randomUUID()
  console.log(`\n${styleText('bold', '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')}`)
  console.log(styleText('bold', ' Sample API key for your config.js:'))
  console.log(styleText('yellow', `  apiKey: "${apiKey}"`))
  console.log(styleText('dim', ' (Optional - or use \'node --run generate-apikey\' anytime)'))
  console.log(`${styleText('bold', '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')}\n`)

  process.exit(0)
}
catch (error) {
  console.error('Error during postinstall:', error.message)
  process.exit(1)
}
