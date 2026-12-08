import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildTarget } from './build-platform.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

async function main() {
  const privateKeyPath = process.env.WECHAT_UPLOAD_KEY || process.argv[2];
  if (!privateKeyPath || !fs.existsSync(privateKeyPath)) {
    throw new Error('请设置环境变量 WECHAT_UPLOAD_KEY 指向微信代码上传密钥文件路径');
  }
  let ci;
  try {
    ci = require('miniprogram-ci');
  } catch {
    throw new Error('请先安装 miniprogram-ci：npm install --no-save --package-lock=false miniprogram-ci@2.1.31');
  }

  const defaultProjectPath = path.join(root, 'minigame');
  const projectPath = process.env.WECHAT_PROJECT_PATH
    ? path.resolve(process.env.WECHAT_PROJECT_PATH)
    : defaultProjectPath;
  let existingAppId = process.env.WECHAT_APPID || '';
  const cfgFile = path.join(projectPath, 'project.config.json');
  if (!existingAppId && fs.existsSync(cfgFile)) {
    try {
      existingAppId = JSON.parse(fs.readFileSync(cfgFile, 'utf8')).appid || '';
    } catch {
      existingAppId = '';
    }
  }
  if (projectPath === defaultProjectPath) {
    buildTarget('wechat', { appid: existingAppId });
  }
  const config = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  if (!config.appid || config.appid === 'touristappid' || config.compileType !== 'game') {
    throw new Error('请设置环境变量 WECHAT_APPID 或在 minigame/project.config.json 填入真实小游戏 appid（不能为 touristappid）');
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const version = process.env.WECHAT_UPLOAD_VERSION || pkg.version;
  const desc = process.env.WECHAT_UPLOAD_DESC || `积木小队 ${version} · 3D物理崩解积木战车闯关肉鸽`;

  const project = new ci.Project({
    appid: config.appid,
    type: 'miniGame',
    projectPath,
    privateKeyPath,
    ignores: ['node_modules/**/*', '**/*.key', '**/*.pem', 'project.private.config.json'],
  });

  const result = await ci.upload({
    project,
    version,
    desc,
    setting: { useProjectConfig: true, codeProtect: true, minifyJS: true },
    robot: 1,
    threads: 2,
  });
  console.log('UPLOAD_SUCCESS', JSON.stringify({ appid: config.appid, version, result }));
}

main().catch((err) => {
  console.error(
    'UPLOAD_FAILED',
    String(err.message || err).replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g, '[REDACTED]')
  );
  process.exitCode = 1;
});
