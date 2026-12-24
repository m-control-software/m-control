import js from '@eslint/js';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  // Build output, and dot-directories (ESLint skips only .git and
  // node_modules by itself). The Claude Code hooks are code too.
  globalIgnores(['**/dist/', '**/.*', '!.claude/']),

  js.configs.recommended,
  prettierRecommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      // globals 13 on purpose: later versions add names such as localStorage
      // and Temporal, and no-undef would stop reporting them.
      globals: globals.node,
    },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: {
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      'no-console': 'off',

      // The rules and options of ESLint 8, where the defaults of ESLint 10
      // differ. Taking over a new default is a decision of its own.
      'no-constant-condition': ['error', { checkLoops: 'all' }],
      'no-inner-declarations': [
        'error',
        'functions',
        { blockScopedFunctions: 'disallow' },
      ],
      'no-new-symbol': 'error',
      'no-shadow-restricted-names': ['error', { reportGlobalThis: false }],
      'no-constant-binary-expression': 'off',
      'no-empty-static-block': 'off',
      'no-new-native-nonconstructor': 'off',
      'no-unassigned-vars': 'off',
      'no-unused-private-class-members': 'off',
      'no-useless-assignment': 'off',
      'preserve-caught-error': 'off',
    },
  },

  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommended],
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
  // CommonJS: ESLint would take .js for a module.
  { files: ['**/*.js'], languageOptions: { sourceType: 'commonjs' } },
]);
