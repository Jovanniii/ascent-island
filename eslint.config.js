import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'dev-dist', 'coverage', '.claude', '**/socle', '**/_socle']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
  },
  {
    files: ['*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // Le moteur reste pur : aucune dépendance à l'interface, à la 3D, au stockage
    // ni aux API du navigateur. C'est ce qui permet de le tester sans écran.
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^react(-dom)?(/.*)?$', message: 'Le moteur ne doit pas dépendre de React.' },
            { regex: '^three(/.*)?$', message: 'Le moteur ne doit pas dépendre de la 3D.' },
            {
              regex: '(^|/)(ui|scene|storage|sync)(/|$)',
              message: "Le moteur ne doit dépendre ni de l'interface, ni de la scène, ni du stockage.",
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'Le moteur ne doit pas utiliser les API du navigateur.' },
        { name: 'document', message: 'Le moteur ne doit pas utiliser les API du navigateur.' },
        { name: 'localStorage', message: 'Le stockage passe par sa propre couche.' },
        { name: 'navigator', message: 'Le moteur ne doit pas utiliser les API du navigateur.' },
      ],
    },
  },
])
