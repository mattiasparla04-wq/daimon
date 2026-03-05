#!/bin/bash
# eye.sh — L'occhio di Daimon su Mac/Linux
# Installazione: crontab -e → */10 * * * * /path/to/eye.sh

DAIMON_URL="${DAIMON_URL:-https://your-server:3000/api/perception/eye}"
DAIMON_KEY="${DAIMON_KEY:-daimon-eye-secret-change-me}"
TMP_FILE="/tmp/daimon_eye.jpg"

# Screenshot (macOS)
if command -v screencapture &> /dev/null; then
  screencapture -x -t jpg "$TMP_FILE"
# Screenshot (Linux with scrot)
elif command -v scrot &> /dev/null; then
  scrot -q 60 "$TMP_FILE"
else
  echo "No screenshot tool found (need screencapture or scrot)"
  exit 1
fi

# Resize to save tokens (800px wide is enough for Vision)
if command -v sips &> /dev/null; then
  sips -Z 800 "$TMP_FILE" > /dev/null 2>&1
elif command -v convert &> /dev/null; then
  convert "$TMP_FILE" -resize 800x "$TMP_FILE"
fi

# Base64 encode
B64=$(base64 -w 0 "$TMP_FILE" 2>/dev/null || base64 "$TMP_FILE")

# Send to Daimon
curl -s -X POST "$DAIMON_URL" \
  -H "Authorization: Bearer $DAIMON_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"screenshot\": \"$B64\", \"device\": \"$(hostname)\", \"timestamp\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}"

# Cleanup
rm -f "$TMP_FILE"
