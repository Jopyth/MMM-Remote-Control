import { defineConfig, globalIgnores } from 'eslint/config'
import pluginJsdoc, { configs as jsdocConfigs } from 'eslint-plugin-jsdoc'
import css from '@eslint/css'
import globals from 'globals'
import { flatConfigs as importX } from 'eslint-plugin-import-x'
import js from '@eslint/js'
import json from '@eslint/json'
import markdown from '@eslint/markdown'
import stylistic from '@stylistic/eslint-plugin'
import unicorn from 'eslint-plugin-unicorn'

const config = defineConfig([
  globalIgnores([
    '**/*.min.js',
    'coverage/**',
  ]),
  { files: ['**/*.css'], plugins: { css }, language: 'css/css', extends: ['css/recommended'], rules: { 'css/use-baseline': 'off' } },
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        $item: 'writable',
        $node: 'writable',
        MMSocket: 'readonly',
      },
    },
    plugins: { js },
    extends: [
      importX.recommended,
      'js/recommended',
      stylistic.configs.recommended,
      unicorn.configs.recommended,
    ],
    rules: {
      'unicorn/filename-case': 'off',
      'unicorn/name-replacements': ['error', { checkFilenames: false }],
    },
  },
  {
    files: ['**/*.js', 'remote/remote.mjs', 'remote/remote-*.mjs'],
    plugins: { jsdoc: pluginJsdoc },
    extends: [jsdocConfigs['flat/recommended']],
    rules: {
      '@stylistic/max-statements-per-line': ['error', { max: 2 }],
      'jsdoc/require-jsdoc': ['error', {
        require: {
          ArrowFunctionExpression: false,
          ClassDeclaration: true,
          FunctionDeclaration: true,
          FunctionExpression: false,
          MethodDefinition: true,
        },
      }],
      'jsdoc/require-param': 'error',
      'jsdoc/require-param-type': 'error',
      'jsdoc/require-returns': 'error',
      'jsdoc/require-returns-type': 'error',
      'max-lines-per-function': ['warn', 250],
      'max-statements': ['warn', 60],
      'no-var': 'error',
      'unicorn/no-asterisk-prefix-in-documentation-comments': 'off',
      'unicorn/no-null': 'off',
      'unicorn/prefer-query-selector': 'off',
      'unicorn/switch-case-braces': ['error', 'avoid'],
    },
  },
  {
    files: ['**/*.js'],
    rules: { 'unicorn/prefer-module': 'off' },
  },
  {
    files: ['tests/**/*.{js,mjs}'],
    rules: {
      'unicorn/no-asterisk-prefix-in-documentation-comments': 'off',
      'jsdoc/require-jsdoc': 'off',
      'max-lines-per-function': 'off',
      'unicorn/name-replacements': 'off',
      'unicorn/no-global-object-property-assignment': 'off',
      'unicorn/no-top-level-assignment-in-function': 'off',
    },
  },
  {
    files: ['tests/**/*.mjs'],
    rules: {
      'class-methods-use-this': 'off',
      'func-style': 'off',
      'init-declarations': 'off',
      'max-statements': 'off',
      'no-empty-function': 'off',
      'one-var': 'off',
      'require-atomic-updates': 'off',
    },
  },
  {
    files: ['remote/remote.mjs', 'remote/remote-*.mjs'],
    rules: {
      'unicorn/no-this-outside-of-class': 'off',
      'unicorn/no-unnecessary-global-this': 'off',
    },
  },
  {
    files: ['**/*.mjs'],
    ignores: ['remote/remote.mjs', 'remote/remote-*.mjs', 'tests/**/*.mjs'],
    plugins: { js },
    extends: ['js/all', stylistic.configs.all],
    rules: {
      'import-x/no-unresolved': ['error', { ignore: ['eslint/config'] }],
      'no-magic-numbers': 'off',
      'sort-keys': 'off',
    },
  },
  {
    files: [
      'MMM-Remote-Control.js',
      'node_helper.js',
      'API/api.js',
    ],
    rules: {
      'unicorn/no-this-outside-of-class': 'off',
    },
  },
  { files: ['**/*.json'], ignores: ['package-lock.json'], plugins: { json }, extends: ['json/recommended'], language: 'json/json' },
  { files: ['docs/**/*.js'], rules: { 'unicorn/no-global-object-property-assignment': 'off' } },
  { files: ['**/*.md'], plugins: { markdown }, extends: ['markdown/recommended'], language: 'markdown/gfm' },
  {
    files: ['eslint.config.mjs'],
    rules: { 'one-var': 'off' },
  },
])

export default config
