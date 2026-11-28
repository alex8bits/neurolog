import { FlatCompat } from '@eslint/eslintrc';
import stylistic from '@stylistic/eslint-plugin';
import tsPlugin from '@typescript-eslint/eslint-plugin';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

export default [
    {
        ignores: [
            '.expo/',
            '.smoke-logs/',
            'android/',
            'modules/*/android/build/',
            'ios/',
            'dist/',
            'web-build/',
            'coverage/',
            'expo-env.d.ts',
        ],
    },
    ...compat.extends('eslint-config-expo'),
    {
        rules: {
            'import/order': [
                'error',
                {
                    groups: [
                        'builtin',
                        'external',
                        'internal',
                        'parent',
                        'sibling',
                        'index',
                    ],
                    alphabetize: { order: 'asc', caseInsensitive: true },
                },
            ],
            'import/consistent-type-specifier-style': [
                'error',
                'prefer-top-level',
            ],
        },
    },
    {
        files: ['**/*.ts', '**/*.tsx'],
        plugins: {
            '@typescript-eslint': tsPlugin,
        },
        rules: {
            '@typescript-eslint/consistent-type-imports': [
                'error',
                {
                    prefer: 'type-imports',
                    fixStyle: 'separate-type-imports',
                },
            ],
        },
    },
    {
        plugins: {
            '@stylistic': stylistic,
        },
        rules: {
            '@stylistic/brace-style': [
                'error',
                '1tbs',
                { allowSingleLine: false },
            ],
            '@stylistic/padding-line-between-statements': [
                'error',
                ...[
                    'if',
                    'return',
                    'for',
                    'while',
                    'do',
                    'switch',
                    'try',
                    'throw',
                ].flatMap((statement) => [
                    { blankLine: 'always', prev: '*', next: statement },
                    { blankLine: 'always', prev: statement, next: '*' },
                ]),
            ],
        },
    },
];
