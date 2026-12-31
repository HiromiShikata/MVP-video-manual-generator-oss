#!/usr/bin/env bash
set -e

pnpm run build && playwright test --grep-invert "@flag-on|@brand-on" && E2E_FEATURE_FLAGS=e2e-base,recording,manual,work-sharing,work-list,user-edit,settings,manual-step-scenes,skill-map,bulk-upload playwright test --grep-invert "@flag-off|@brand" && E2E_FEATURE_FLAGS=e2e-base,recording,manual,work-sharing,work-list,brand playwright test --grep @brand-on && E2E_FEATURE_FLAGS=e2e-base,recording,manual,work-sharing,work-list,empty-state,bulk-upload playwright test src/ui/empty-state
