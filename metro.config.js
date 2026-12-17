// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Prevent V8 "Zone Allocation failed - process out of memory" crashes on Windows
// when Metro spawns many parallel transform workers across high-core CPUs while
// system virtual/commit memory is shared with browsers and IDEs.
config.maxWorkers = Number(process.env.METRO_MAX_WORKERS) || (process.platform === 'win32' ? 1 : 2);

module.exports = config;
