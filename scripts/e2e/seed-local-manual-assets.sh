#!/usr/bin/env bash
set -euo pipefail
state_dir="$1"
document_file="$state_dir/manual-document.json"
video_file="$(pwd)/src/e2e/source-recording.webm"
cat > "$document_file" <<'EOF'
{"manualId":"manual-e2e","manualVersionNumber":1,"prerequisites":["ログインする"],"completionCriteria":"操作手順を完了する","steps":[{"stepNumber":1,"heading":"電源を入れる","instruction":"操作手順","sceneRecordingId":"recording-e2e","sceneRecordingOffsetSeconds":0}]}
EOF
pnpm exec wrangler r2 object put mvp-vmg-v2-staging-recordings/manuals/manual-e2e/versions/1/document.json --local --env staging --persist-to "$state_dir" --file "$document_file"
pnpm exec wrangler r2 object put mvp-vmg-v2-staging-recordings/recordings/recording-e2e/000001.webm --local --env staging --persist-to "$state_dir" --file "$video_file"
pnpm exec wrangler r2 object put mvp-vmg-v2-staging-recordings/recordings/recording-e2e-monthly-close/000001.webm --local --env staging --persist-to "$state_dir" --file "$video_file"
printf '%s' '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAqf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AR//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AR//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/Aqf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IV//2gAMAwEAAgADAAAAEP/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQMBAT8QH//EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8QH//EABQQAQAAAAAAAAAAAAAAAAAAABD/2gAIAQEAAT8QH//Z' | base64 --decode > "$state_dir/step-frame.jpg"
pnpm exec wrangler r2 object put mvp-vmg-v2-staging-recordings/recordings/recording-e2e/frames/000000.jpg --local --env staging --persist-to "$state_dir" --file "$state_dir/step-frame.jpg"
