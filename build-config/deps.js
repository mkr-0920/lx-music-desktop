const fs = require('fs')
const path = require('path')
const bindingFilePath = path.join(__dirname, '../node_modules/better-sqlite3/binding.gyp')
const bindingBakFilePath = path.join(__dirname, '../node_modules/better-sqlite3/binding.gyp.bak')
exports.beforePack = async() => {
  if (!fs.existsSync(bindingFilePath)) return
  fs.renameSync(bindingFilePath, bindingBakFilePath)
  // try {
  //   fs.writeFileSync(
  //     bindingFilePath,
  //     fs.readFileSync(bindingFilePath, 'utf-8').replace('\'force_build%\': 0,', '\'force_build%\': 1,'),
  //   )
  // } catch (error) {
  //   console.error(error)
  // }
}
exports.afterPack = async() => {
  if (fs.existsSync(bindingFilePath)) return
  fs.renameSync(bindingBakFilePath, bindingFilePath)
  // try {
  //   fs.writeFileSync(
  //     bindingFilePath,
  //     fs.readFileSync(bindingFilePath, 'utf-8').replace('\'force_build%\': 1,', '\'force_build%\': 0,'),
  //   )
  // } catch (error) {
  //   console.error(error)
  // }
}


exports.copyLib = async(arch = process.arch, useLegacyBinding = false) => {
  // Electron 22 的 Win7 构建使用项目自带的旧版绑定。现代构建使用与锁文件匹配的原生模块。
  const target = process.platform === 'linux' && !process.report.getReport().header.glibcVersionRuntime
    ? 'linuxmusl'
    : process.platform
  const libPath = useLegacyBinding
    ? path.join(__dirname, `lib/better_sqlite3_${process.platform}-${arch}.node`)
    : path.join(__dirname, `../node_modules/better-sqlite3/prebuilds/${target}-${arch}.node`)
  const targetPath = path.join(__dirname, '../node_modules/better-sqlite3/build/Release/better_sqlite3.node')
  await fs.promises.mkdir(path.dirname(targetPath), { recursive: true })
  await fs.promises.copyFile(libPath, targetPath)
}
