import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Every visible word lives in src/i18n/messages, so a page can never show English in the Urdu version.
    files: ["src/**/*.tsx"],
    rules: {
      "react/jsx-no-literals": ["error", { noStrings: false, allowedStrings: [], ignoreProps: true }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name=/^(aria-label|aria-description|placeholder|title|alt)$/] > Literal[value!='']",
          message: "Put this text in src/i18n/messages.",
        },
      ],
    },
  },
  globalIgnores([".next/**", "next-env.d.ts", "src/lib/supabase/database.types.ts", "test-results/**", "playwright-report/**"]),
]);

export default eslintConfig;
