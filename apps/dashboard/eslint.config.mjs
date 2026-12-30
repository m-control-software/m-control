import angular from 'angular-eslint';
import { defineConfig } from 'eslint/config';
import root from '../../eslint.config.mjs';

export default defineConfig([
  ...root,
  {
    files: ['src/**/*.ts'],
    extends: [angular.configs.tsRecommended],
    // A template inside of a component is checked by the last block.
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'mc', style: 'kebab-case' },
      ],
    },
  },
  {
    files: ['src/**/*.html'],
    ignores: ['src/index.html'],
    extends: [
      angular.configs.templateRecommended,
      angular.configs.templateAccessibility,
    ],
  },
]);
