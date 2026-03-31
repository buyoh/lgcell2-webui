#!/bin/bash

set -eu

npm run lint-fix
npm test
