# Nodus Makefile
# Development workflow automation

.PHONY: help beta rc install dev build test clean docker-dev docker-build lint fmt audit kill docs docs-build docs-rust build-mac install-mac build-inspect

# Default target
help:
	@echo "Nodus Development Commands"
	@echo ""
	@echo "Setup:"
	@echo "  make install      Install dependencies"
	@echo "  make docker-build Build Docker dev environment"
	@echo ""
	@echo "Development:"
	@echo "  make dev          Start development server"
	@echo "  make docker-dev   Start dev in Docker"
	@echo "  make test         Run all tests"
	@echo "  make lint         Run linters"
	@echo "  make fmt          Format code"
	@echo ""
	@echo "Build:"
	@echo "  make build        Production build"
	@echo "  make build-inspect Production build with the web inspector (measurement only)"
	@echo "  make install-mac  Build and install to /Applications (macOS)"
	@echo "  make clean        Clean build artifacts"
	@echo ""
	@echo "Release:"
	@echo "  make beta            1.8.0-beta.2 -> 1.8.0-beta.3, 1.7.0 -> 1.8.0-beta.1"
	@echo "  make rc              1.8.0-beta.3 -> 1.8.0-rc.1, 1.8.0-rc.1 -> 1.8.0-rc.2"
	@echo "  make release-patch   0.4.7 -> 0.4.8"
	@echo "  make release-minor   0.4.7 -> 0.5.0"
	@echo "  make release-major   0.4.7 -> 1.0.0"

# =============================================================================
# Setup
# =============================================================================

install:
	npm install
	cd src-tauri && cargo fetch

docker-build:
	docker-compose build

# =============================================================================
# Development
# =============================================================================

dev:
	npm run tauri dev

docker-dev:
	docker-compose up dev

# Run frontend only (no Tauri)
dev-web:
	npm run dev

# =============================================================================
# Testing
# =============================================================================

test: test-frontend test-backend

test-frontend:
	npm run test

test-backend:
	cd src-tauri && cargo test

test-watch:
	npm run test -- --watch

test-coverage:
	npm run test:coverage
	cd src-tauri && cargo tarpaulin --out Html

# Integrity test: concurrent edit simulation
test-integrity:
	cd src-tauri && cargo test watcher::tests --nocapture

# =============================================================================
# Linting & Formatting
# =============================================================================

lint: lint-frontend lint-backend

lint-frontend:
	npm run lint

lint-backend:
	cd src-tauri && cargo clippy -- -D warnings

fmt: fmt-frontend fmt-backend

fmt-frontend:
	npm run fmt

fmt-backend:
	cd src-tauri && cargo fmt

# =============================================================================
# Security Auditing
# =============================================================================

audit: audit-frontend audit-backend

audit-frontend:
	npm audit

audit-backend:
	cd src-tauri && cargo audit

audit-fix:
	npm audit fix

# =============================================================================
# Build
# =============================================================================

build:
	npm run tauri build -- --config src-tauri/tauri.bundle.conf.json

build-debug:
	npm run tauri build -- --config src-tauri/tauri.bundle.conf.json --debug

# A release build with the web inspector, for performance measurement only
# (development.md > Measuring canvas performance)
build-inspect:
	npm run tauri build -- --config src-tauri/tauri.bundle.conf.json --features inspector

# =============================================================================
# Install (macOS)
# =============================================================================

build-mac:
	npm run tauri build -- --config src-tauri/tauri.bundle.conf.json --bundles app

install-mac: build-mac
	@echo "Installing Nodus to /Applications..."
	@rm -rf /Applications/Nodus.app
	@cp -r src-tauri/target/release/bundle/macos/Nodus.app /Applications/
	@echo "Nodus installed to /Applications/Nodus.app"

# =============================================================================
# Database
# =============================================================================

db-reset:
	rm -f ~/.local/share/nodus/nodus.db
	@echo "Database reset. Will be recreated on next run."

db-migrate:
	@echo "Migrations run automatically on app start"

# =============================================================================
# Clean
# =============================================================================

clean:
	rm -rf dist
	rm -rf node_modules
	cd src-tauri && cargo clean

clean-build:
	rm -rf dist
	cd src-tauri && cargo clean --release

# =============================================================================
# Documentation
# =============================================================================

docs:
	cd docs && uvx --from zensical==0.1.4 zensical serve

docs-build:
	cd docs && uvx --from zensical==0.1.4 zensical build

docs-rust:
	cd src-tauri && cargo doc --open

# =============================================================================
# Release
# =============================================================================

# Next beta or release candidate (development.md > Continuous integration and releases)
beta:
	./scripts/prerelease.sh beta

rc:
	./scripts/prerelease.sh rc

# Auto-increment and release
release-patch:
	@VERSION=$$(./scripts/bump-version.sh patch) && \
	git add -A && \
	git commit -m "Release v$$VERSION" && \
	git tag v$$VERSION && \
	git push && git push --tags && \
	echo "Released v$$VERSION"

release-minor:
	@VERSION=$$(./scripts/bump-version.sh minor) && \
	git add -A && \
	git commit -m "Release v$$VERSION" && \
	git tag v$$VERSION && \
	git push && git push --tags && \
	echo "Released v$$VERSION"

release-major:
	@VERSION=$$(./scripts/bump-version.sh major) && \
	git add -A && \
	git commit -m "Release v$$VERSION" && \
	git tag v$$VERSION && \
	git push && git push --tags && \
	echo "Released v$$VERSION"

# =============================================================================
# Utilities
# =============================================================================

kill:
	pkill -f vite || true
	pkill -f "tauri dev" || true
	@echo "Dev servers stopped"
