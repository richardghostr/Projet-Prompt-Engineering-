#!/usr/bin/env bash
# Runs our inspector test suite against the function generated in P2 (chain step 2).
# Usage (from the project root): docs/prompts/p2-check/run.sh
set -u
dir=docs/prompts/p2-check
sed -e "s#'../src/inspector.ts'#'./generated-inspect.ts'#" \
    -e "s#'./fake-reader.ts'#'../../../backend/test/fake-reader.ts'#" \
    backend/test/inspector.test.ts > "$dir/generated.check.ts"
echo "=== Type check of the generated function"
npx tsc --noEmit --strict --target es2023 --module nodenext --moduleResolution nodenext \
  --allowImportingTsExtensions --verbatimModuleSyntax --skipLibCheck --types node "$dir/generated-inspect.ts"
echo "=== Our inspector tests run against the generated function"
node --test "$dir/generated.check.ts"
