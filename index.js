import plugin from "./plugin.js";
import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";

const TS_GLOBS = ["**/*.ts", "**/*.tsx", "**/*.mts", "**/*.js", "**/*.mjs"];

// typescript-eslint's recommended set on TypeScript files, its `base` entry's parser
// included. Its `plugins` key is stripped: a namespace takes one plugin object ("Cannot
// redefine plugin"), and eslint-config-next declares its own copy, so the rules resolve
// against next's in an app and against `typescript` below in a package.
export const typescriptRules = (tsPlugin.configs["flat/recommended"] ?? []).map((c) => {
    const { plugins: _plugins, ...rest } = c;
    return { ...rest, files: ["**/*.ts", "**/*.tsx", "**/*.mts"] };
});

// Scoped to TS files, not folded into `house`: `house` also matches .js/.mjs, where
// the @typescript-eslint namespace is not declared and naming one of its rules fails
// the whole run. A leading underscore is how you say "deliberately discarded".
typescriptRules.push({
    files: ["**/*.ts", "**/*.tsx", "**/*.mts"],
    rules: {
        "@typescript-eslint/no-unused-vars": ["error", {
            argsIgnorePattern: "^_",
            varsIgnorePattern: "^_",
            caughtErrorsIgnorePattern: "^_",
            destructuredArrayIgnorePattern: "^_",
        }],
    },
});

// Every rule here encodes a convention already written down.
export const house = [
    ...typescriptRules,
    {
        files: TS_GLOBS,
        plugins: { mslmio: plugin },
        rules: {
            "mslmio/no-property-shorthand": "error",
            curly: ["error", "all"],
            "mslmio/us-spelling": "error",
            "mslmio/no-express-json-spaces": "error",
            "mslmio/no-upward-import": "error",
            "mslmio/no-invisible-characters": "error",
        },
    },
];

// The plugin for `.ts`/`.tsx`, for a package that has no framework config supplying one.
// Deliberately NOT in `house`/`ui`, which bring the parser alone: a namespace takes one
// plugin object, and a Next app has eslint-config-next's.
export const typescript = {
    files: ["**/*.ts", "**/*.tsx", "**/*.mts"],
    plugins: { "@typescript-eslint": tsPlugin },
    languageOptions: {
        parser: tsParser,
        parserOptions: { ecmaFeatures: { jsx: true } },
    },
};

// Type-aware rules, opt-in per package because they need that package's tsconfig.
//
//   import { uiLib, typeChecked } from "@mslmio/eslint-config";
//   export default [...uiLib, typeChecked(import.meta.dirname)];
//
// Deliberately NOT the full `recommended-type-checked`: the no-unsafe-* family reports
// every read off an `any`, which on a codebase with untyped edges is thousands of hits
// that bury these four. These catch real bugs - an un-awaited promise silently does
// nothing, and a promise in a boolean position is always truthy.
export function typeChecked(tsconfigRootDir, extraProjectOptions = {}) {
    return {
        files: ["**/*.ts", "**/*.tsx", "**/*.mts"],
        // Type-aware rules need the file to be in a tsconfig project. Tests and tool
        // configs are routinely NOT - a separate tsconfig.test.json, or nothing at all -
        // and the parser then fails the file outright rather than skipping it.
        // `allowDefaultProject` is not the answer: it errors the other way round for a
        // package whose tests ARE in the project, so it cannot be a shared default.
        // They still get every non-type-aware rule from `typescript`.
        ignores: ["**/*.test.ts", "**/*.test.tsx", "**/*.config.ts", "**/*.config.mts", "**/*.config.js"],
        languageOptions: {
            parser: tsParser,
            parserOptions: {
                projectService: true,
                tsconfigRootDir: tsconfigRootDir,
                ...extraProjectOptions,
            },
        },
        rules: {
            "@typescript-eslint/no-floating-promises": "error",
            "@typescript-eslint/no-misused-promises": "error",
            "@typescript-eslint/await-thenable": "error",
            "@typescript-eslint/require-await": "warn",
        },
    };
}

// Where Node request handlers live: a service, or a library of them.
const NODE = {
    files: TS_GLOBS,
    rules: { "mslmio/no-request-close": "error" },
};

// A runnable service. Reads process.env and builds clients at startup by design, so
// it gets the house rules and a parser but NOT the library-only bans.
export const svc = [
    typescript,
    ...house,
    NODE,
];

export const lib = [
    typescript,
    ...house,
    NODE,
    {
        files: TS_GLOBS,
        rules: {
            "mslmio/no-lib-process-env": "error",
            "mslmio/no-module-scope-init": "error",
        },
    },
];

export default {
    house: house,
    svc: svc,
    lib: lib,
    typescript: typescript,
    typescriptRules: typescriptRules,
    typeChecked: typeChecked,
    plugin: plugin,
};
