#!/usr/bin/env bash
# Replays the plugin's helper CLI and hooks on a real generated JHipster app.
# Scripted, not a live agent session: each "agent" step is a fixed command or hook input.
#
#   demo/run-demo.sh                 # run in a fresh temp folder, print the trace
#   demo/run-demo.sh > demo/trace.txt   # refresh the recorded trace
#
# Needs: Node 22+, generator-jhipster on PATH (the trace was recorded with 9.5.0), git.
# Env: DEMO_DIR=<folder> to choose where the app is generated (default: a new temp folder).
set -uo pipefail

PLUGIN="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$PLUGIN/demo"
JH="node $PLUGIN/scripts/jh.mjs"
WORK="${DEMO_DIR:-$(mktemp -d)}"
mkdir -p "$WORK"
WORK="$(cd "$WORK" && pwd -P)"
export NO_COLOR=1 FORCE_COLOR=0 CI=true JHIPSTER_AGENT_HOME="$PLUGIN"
unset JHIPSTER_AGENT_FULL JHIPSTER_AGENT_ALLOW_CONFIG_EDITS

# Keep the trace stable: paths of this run are replaced by placeholders.
# Timestamps and random ids are replaced too, so two runs give the same trace.
clean() { sed -E -e "s#$PLUGIN#<plugin>#g" -e "s#$WORK#<demo>#g" -e 's#[0-9]{14}_#<timestamp>_#g' -e 's#\.jhipster-agent-[0-9a-f]+\.jdl#.jhipster-agent-<id>.jdl#g'; }
step() { printf '\n==== %s ====\n' "$1"; }
say()  { printf '$ %s\n' "$1"; }
# run <cmd...>: print the command, run it, print its output and exit code.
run() {
  say "$*" | clean
  local out; out="$("$@" 2>&1)"; local rc=$?
  [ -n "$out" ] && printf '%s\n' "$out" | clean
  echo "[exit $rc]"
}
# hook <name> <json>: feed a hook input to `jh.mjs hook <name>`, like the agent does.
hook() {
  say "echo '$2' | jh.mjs hook $1" | clean
  local out; out="$(printf '%s' "$2" | $JH hook "$1" 2>&1)"
  if [ -n "$out" ]; then printf '%s\n' "$out" | clean; else echo "(no output: the hook has nothing to say)"; fi
}

cd "$WORK" || exit 1
echo "Plugin $(node -p "require('$PLUGIN/package.json').version"), generator-jhipster $(jhipster --version 2>&1 | tail -1), Node $(node -v)"

step "0. Session start in an empty folder: the hook stays silent"
hook session-start "{\"cwd\":\"$WORK\"}"
run $JH context

step "1. The agent writes app.jdl; the validate-jdl hook checks it"
cp "$SRC/app.jdl" app.jdl
cat app.jdl
hook validate-jdl "{\"cwd\":\"$WORK\",\"tool_name\":\"Write\",\"tool_input\":{\"file_path\":\"$WORK/app.jdl\"}}"
run $JH validate app.jdl

step "2. A broken JDL is caught before anything is generated"
cp "$SRC/broken.jdl" broken.jdl
hook validate-jdl "{\"cwd\":\"$WORK\",\"tool_name\":\"Write\",\"tool_input\":{\"file_path\":\"$WORK/broken.jdl\"}}"
run $JH validate broken.jdl
rm broken.jdl

step "3. Generate the application (the new-app skill runs the real generator)"
say "jhipster jdl app.jdl --force --skip-git --skip-install"
jhipster jdl app.jdl --force --skip-git --skip-install 2>&1 | grep -E "generated successfully|ERROR" | clean
echo "Generated: $(find src -type f | wc -l | tr -d ' ') files under src/, entities in .jhipster/: $(ls .jhipster | tr '\n' ' ')"
git init -q . && git add -A && git -c user.name=demo -c user.email=demo@example.com commit -q -m "Generated app" && echo "Committed the generated app as the baseline for the diffs below."

step "4. New session in the project: the hook now describes it"
hook session-start "{\"cwd\":\"$WORK\"}"
run $JH context

step "5. The guards refuse the shortcuts"
hook guard-bash "{\"cwd\":\"$WORK\",\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"jhipster jdl app.jdl --force\"}}"
hook guard-edit "{\"cwd\":\"$WORK\",\"tool_name\":\"Edit\",\"tool_input\":{\"file_path\":\"$WORK/.jhipster/Product.json\"}}"

step "6. Add an entity: edit the model, validate, preview"
say "# the agent edits the model: Review entity + Review -> Product relationship"
cp "$SRC/add-review.jdl" model.jdl
cat model.jdl
hook validate-jdl "{\"cwd\":\"$WORK\",\"tool_name\":\"Write\",\"tool_input\":{\"file_path\":\"$WORK/model.jdl\"}}"
run $JH validate model.jdl
run $JH apply model.jdl --dry-run
echo "Files changed in the project by the preview: $(git status --porcelain | grep -v 'model.jdl' | wc -l | tr -d ' ')"

step "7. Apply: only what changed is regenerated"
run $JH apply model.jdl
git add -A >/dev/null
echo "git diff against the baseline (Category and Product were not regenerated):"
git diff --cached --name-status | clean
echo "Product.java and Category.java unchanged: $(git diff --cached --quiet -- src/main/java/com/example/shop/domain/Product.java src/main/java/com/example/shop/domain/Category.java && echo yes || echo NO)"

step "8. List the files generated for the new entity"
run $JH files Review

step "9. Session start now lists the three entities"
hook session-start "{\"cwd\":\"$WORK\"}"
echo
echo "Demo folder: <demo>"
