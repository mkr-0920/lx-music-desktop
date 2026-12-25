const { copyLib } = require('./deps')

const legacy = require('electron/package.json').version.startsWith('22.')
copyLib(process.arch, legacy)
