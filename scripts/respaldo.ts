// Copia completa de la base en data/respaldos, sea el archivo local o la de Turso. Solo lee la base de origen.
// Conserva los últimos 30 respaldos de cada tipo.
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { config, RAIZ } from '../server/config.ts';
import { cliente } from '../server/db.ts';

const enArchivo = config.baseDatos.startsWith('file:');
const prefijo = enArchivo ? 'negocios' : 'nube';
const carpeta = join(RAIZ, 'data', 'respaldos');
mkdirSync(carpeta, { recursive: true });
const archivo = join(carpeta, `${prefijo}-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
if (enArchivo) await cliente.execute({ sql: 'VACUUM INTO ?', args: [archivo] });
else {
  const esquema = (await cliente.execute("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_litestream%' AND name NOT LIKE 'libsql_%' ORDER BY type = 'table' DESC")).rows;
  const tablas = esquema.filter((f) => f.type === 'table').map((f) => `"${String(f.name).replaceAll('"', '""')}"`);
  // Una sola lectura para que todas las tablas correspondan al mismo momento.
  const datos = await cliente.batch(tablas.map((t) => `SELECT * FROM ${t}`), 'read');
  const copia = new DatabaseSync(archivo, { enableForeignKeyConstraints: false });
  try {
    copia.exec('BEGIN');
    for (const f of esquema) if (f.type === 'table') copia.exec(String(f.sql));
    let filas = 0;
    tablas.forEach((t, i) => {
      const { columns, rows } = datos[i]!;
      const poner = copia.prepare(`INSERT INTO ${t} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
      for (const r of rows) poner.run(...columns.map((c) => r[c] as SQLInputValue));
      filas += rows.length;
    });
    for (const f of esquema) if (f.type !== 'table') copia.exec(String(f.sql));
    copia.exec('COMMIT');
    if (copia.prepare('PRAGMA integrity_check').get()!.integrity_check !== 'ok' || copia.prepare('PRAGMA foreign_key_check').all().length) throw new Error('El respaldo no quedó íntegro.');
    console.log(`Filas copiadas: ${filas}`);
  } finally { copia.close(); }
}
for (const viejo of readdirSync(carpeta).filter((f) => f.startsWith(`${prefijo}-`) && f.endsWith('.db')).sort().slice(0, -30)) rmSync(join(carpeta, viejo));
console.log(`Respaldo creado: ${archivo}`);
cliente.close();
