#!/usr/bin/env bash
set -eu

if [[ ! -x backend/.venv/bin/python || ! -x frontend/node_modules/.bin/vite ]]; then
    echo "Missing dependencies. Run 'make install' once, then 'make start'." >&2
    exit 1
fi

# Track only the two processes we start. Uvicorn manages its reload worker.
servers=()
cleanup() {
    trap - INT TERM HUP
    if (( ${#servers[@]} )); then
        kill -TERM "${servers[@]}" 2>/dev/null || true
        wait || true
    fi
}
trap cleanup EXIT
trap 'exit 0' INT TERM HUP

echo "Starting Seg2Sim. Press Ctrl+C to stop both servers."
(cd backend && exec .venv/bin/python -m uvicorn app.main:app --reload --reload-dir app --host 127.0.0.1 --port 8000) &
servers+=("$!")

# The editor requests its first scene on page load, so start Vite after FastAPI.
until curl --noproxy '*' -fs --max-time 1 http://127.0.0.1:8000/api/health >/dev/null; do
    if ! kill -0 "${servers[0]}" 2>/dev/null; then
        echo "Seg2Sim API stopped during startup. Check the error above." >&2
        exit 1
    fi
    if (( SECONDS >= 60 )); then
        echo "Timed out waiting for the Seg2Sim API." >&2
        exit 1
    fi
    sleep 0.25
done

(cd frontend && exec node_modules/.bin/vite --host 127.0.0.1 --port 5173 --strictPort --clearScreen false) &
servers+=("$!")
wait -n "${servers[@]}"
