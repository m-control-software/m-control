import { defineConfig } from 'eslint/config';
import hooks from 'eslint-plugin-react-hooks';
import root from '../../eslint.config.mjs';

export default defineConfig([...root, hooks.configs.flat.recommended]);
