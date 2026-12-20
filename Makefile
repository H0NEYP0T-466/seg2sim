.PHONY: start install build test

start:
	@bash scripts/start.sh

install:
	cd backend && SAM2_BUILD_CUDA=0 uv sync --locked --python 3.12 --extra sam2
	cd backend && .venv/bin/python download_sam.py all
	cd frontend && npm ci && npm run hand-model

build:
	cd frontend && npm run build

test:
	cd backend && .venv/bin/python -m pytest -q
	cd frontend && npm test
