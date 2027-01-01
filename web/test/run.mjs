// On Windows, VS Code may open the folder as "d:\" while Node resolves "D:\".
// Vitest then loads itself twice and every test fails, so settle on one spelling.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const upper = (path) => path.replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const root = upper(fileURLToPath(new URL('..', import.meta.url)));
const vitest = `${root}node_modules/vitest/vitest.mjs`;
const { status } = spawnSync(process.execPath, [vitest, 'run', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
process.exit(status ?? 1);
