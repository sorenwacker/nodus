# Contributing

Setup, commands, tests, linting and the release process are described in the development guide: [docs/content/development.md](docs/content/development.md), published at https://sorenwacker.github.io/nodus/development/.

A pull request that adds or changes a feature also:

- describes it in the user guide, [Features](docs/content/features.md) or [Getting Started](docs/content/getting-started.md), and
- adds an entry under Added or Changed in the `[Unreleased]` section of [CHANGELOG.md](CHANGELOG.md) that names that user guide section, for example `(Features > Editing Notes)`. A version cannot be cut while one of its entries names no section or a heading that does not exist (development guide > Continuous integration and releases).

Fixes and security patches are entered under Fixed and Security and need no user guide section.
