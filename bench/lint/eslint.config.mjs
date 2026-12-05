// TS-A: the linter setup of a careful TypeScript team (bench/SPEC-runda-A.md, point 1).
// Preset strictTypeChecked, plus exhaustive switch, no unused expressions, and no effects
// that bypass the parameters a function is given (clock, randomness, console).
import tseslint from "typescript-eslint";

export default tseslint.config(
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: process.cwd() } },
    rules: {
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-unused-expressions": "error",
      "no-restricted-globals": ["error",
        { name: "Date", message: "read time through the clock parameter" },
        { name: "console", message: "print through the output parameter" },
        { name: "performance", message: "read time through the clock parameter" },
        { name: "process", message: "no environment access" }],
      "no-restricted-properties": ["error", { object: "Math", property: "random", message: "use the rng parameter" }],
    },
  },
);
