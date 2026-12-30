// Levanta la API (puerto 8880) y la interfaz con recarga (puerto 5280).
import { spawn } from 'node:child_process';
const procesos = [
  spawn(process.execPath, ['--watch', '--env-file-if-exists=.env', 'server/index.ts'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit' }),
];
const cerrar = () => { for (const p of procesos) p.kill(); process.exit(); };
for (const p of procesos) p.on('exit', cerrar);
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
