#!/usr/bin/env bash
# Run from the repository root after building. Test the exact archive without rebuilding.
set -euo pipefail
bundle=$(mktemp -d)
trap 'rm -rf -- "$bundle"' EXIT

archive=$(npm pack --offline --ignore-scripts --silent --pack-destination "$bundle")
tar -tzf "$bundle/$archive" | cut -d/ -f2- | sort > "$bundle/packed"
{
  git ls-files LICENSE README.md package.json cordis.patch.yml icon.svg locale skills
  printf '%s\n' dist/{index,client,modules,settings-model,paths,workspace-options,skill-reminder}.js
} | sort > "$bundle/expected"
diff -u "$bundle/expected" "$bundle/packed"

tar -xzf "$bundle/$archive" -C "$bundle"
ln -s "$PWD/node_modules" "$bundle/package/node_modules"
cp test/host.test.js test/model-surface.test.js test/skills.test.js "$bundle/package/"
(
  cd "$bundle/package"
  node --test host.test.js model-surface.test.js skills.test.js
)
