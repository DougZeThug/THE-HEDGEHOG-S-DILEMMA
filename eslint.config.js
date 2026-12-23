import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';

// Strict, typed rules for src: the compiler and these rules are what keep the code simple and
// honest for whoever (or whatever) edits it next. Errors must be 0; the complexity caps at the end
// are warnings, a ratchet: new code should not add to them.
export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'test-output', 'scripts/**', 'tests/**', 'public', '.golden'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  {
    files: ['src/**/*.ts'],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    plugins: { sonarjs, unicorn },
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-this-alias': 'error',
      'no-useless-assignment': 'error',
      '@typescript-eslint/no-unused-expressions': ['error', { allowTernary: true, allowShortCircuit: true, allowTaggedTemplates: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],

      // Every member of a union is named in its switch; a `default` only where the type is open.
      '@typescript-eslint/switch-exhaustiveness-check': ['error', {
        considerDefaultExhaustiveForUnions: false,
        requireDefaultForNonUnion: true,
        allowDefaultCaseForExhaustiveSwitch: false,
      }],
      // Unions, not enums; one honest cast, never a cast through another (`as unknown as T`).
      'no-restricted-syntax': ['error',
        { selector: 'TSEnumDeclaration', message: 'Use a union of string literals, not an enum.' },
        { selector: 'TSAsExpression > TSAsExpression', message: 'No double casts: fix the type instead.' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/consistent-type-exports': 'error',
      '@typescript-eslint/prefer-readonly': 'error',
      'no-shadow': 'off',
      '@typescript-eslint/no-shadow': 'error',
      'no-nested-ternary': 'error',
      eqeqeq: ['error', 'always'],
      'no-param-reassign': 'error',
      'max-depth': ['error', 4],
      'unicorn/no-for-each': 'error',
      'unicorn/prefer-array-some': 'error',
      'unicorn/no-lonely-if': 'error',

      // Numbers in template strings are the normal way to build labels, CSS and shader text here.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // `cond && call()` / arrow bodies that return a void call are the house style for effects.
      '@typescript-eslint/no-confusing-void-expression': 'off',
      // `||` on numbers and strings is deliberate (0 and '' fall back); `??` would change behaviour.
      '@typescript-eslint/prefer-nullish-coalescing': ['error', { ignorePrimitives: { number: true, string: true, boolean: true } }],

      // Without noUncheckedIndexedAccess (left off: see tsconfig) an index read is typed as always
      // present, so this rule calls real guards on records and arrays "unnecessary".
      '@typescript-eslint/no-unnecessary-condition': 'off',

      // The ratchet: warnings, not errors.
      complexity: ['warn', 15],
      'sonarjs/cognitive-complexity': ['warn', 15],
      'max-params': ['warn', 4],
      'max-statements': ['warn', 25],
      'max-lines-per-function': ['warn', { max: 60, skipBlankLines: true, skipComments: true }],
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
);
