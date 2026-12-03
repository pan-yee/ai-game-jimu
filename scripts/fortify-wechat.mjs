import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const configPath = path.join(root, 'wechat.fortify.config.json');
const projectConfigPath = path.join(root, 'minigame', 'project.config.json');

async function main() {
  const secretPath = process.env.WECHAT_FORTIFY_SECRET;
  if (!secretPath || !fs.existsSync(secretPath)) {
    throw new Error('需要 WECHAT_FORTIFY_SECRET 指向已登记公钥对应的专用加固密钥配置（不能使用普通代码上传密钥替代）。');
  }
  const projectCfg = JSON.parse(fs.readFileSync(projectConfigPath, 'utf8'));
  const appid = projectCfg.appid;
  if (!appid || appid === 'touristappid') {
    throw new Error('请先在 minigame/project.config.json 中填写真实微信小游戏 AppID 再执行深度加固。');
  }
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const files = config.obfuscation.tasks.flatMap((t) => t.files);
  const source = path.join(root, 'minigame');
  const destination = path.join(root, 'release', `wechat-fortified-${Date.now()}`);
  fs.mkdirSync(destination, { recursive: true });
  fs.cpSync(source, destination, { recursive: true, filter: (f) => !f.endsWith('project.private.config.json') });

  const { protect } = require('minigame-code-fortify-cli');
  const success = await protect(source, destination, {
    secretConfigPath: path.resolve(secretPath),
    protectConfigPath: configPath,
    networkOptions: { timeout_minute: 10 },
  });
  if (!success) throw new Error('微信深度加固未成功，不会自动上传。');

  const manifest = files.map((name) => {
    const compiled = fs.readFileSync(path.join(destination, name));
    return { file: name, sha256: crypto.createHash('sha256').update(compiled).digest('hex') };
  });
  fs.writeFileSync(
    path.join(destination, 'fortify-manifest.json'),
    JSON.stringify({ appid, files: manifest }, null, 2) + '\n',
    'utf8'
  );
  console.log('FORTIFY_SUCCESS', destination);
}

main().catch((err) => {
  console.error('FORTIFY_FAILED', err.message || err);
  process.exitCode = 1;
});
