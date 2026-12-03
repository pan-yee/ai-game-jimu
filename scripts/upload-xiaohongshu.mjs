import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildTarget } from './build-platform.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

async function main() {
  const appId = process.env.XHS_APPID || '';
  const token = process.env.XHS_UPLOAD_TOKEN || '';
  if (!appId || !token) {
    throw new Error('请设置环境变量 XHS_APPID 和 XHS_UPLOAD_TOKEN（小红书开放平台小游戏 AppID 与上传密钥）');
  }
  let xmc;
  try {
    xmc = require('xhs-mp-cli');
  } catch {
    throw new Error('未安装 xhs-mp-cli，请先执行: npm install -g xhs-mp-cli');
  }

  const { outDir } = buildTarget('xiaohongshu');
  const cfgPath = path.join(outDir, 'project.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  cfg.appid = appId;
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const version = process.env.XHS_UPLOAD_VERSION || pkg.version;
  const desc = process.env.XHS_UPLOAD_DESC || `积木小队 ${version} 小红书小游戏`;
  await xmc.setAppConfig({ appId, config: { token } });
  const result = await xmc.upload({ project: { projectPath: outDir }, version, desc });
  console.log('XHS_UPLOAD_SUCCESS', JSON.stringify({ appId, version, outDir, result }));
}

main().catch((err) => {
  console.error('XHS_UPLOAD_FAILED', err.message || err);
  process.exitCode = 1;
});
