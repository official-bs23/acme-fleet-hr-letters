# The checker runs "make install" and then "make test" on a fresh clone.

.PHONY: install test lint build

install:
	npm ci

test:
	npm test

lint:
	npm run lint

build:
	npm run build
