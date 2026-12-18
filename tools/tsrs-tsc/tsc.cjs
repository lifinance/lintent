#!/usr/bin/env node
// `svelte-check --tsgo` writes the Svelte files as TypeScript and then runs
// `node <@typescript/native>/tsc.cjs -p <overlay tsconfig> …`. Run tsrs there.
"use strict";
const path = require("node:path");

require(path.join(path.dirname(require.resolve("tsrs/package.json")), "bin", "tsrs"));
