import { createClient, type InValue, type Transaction } from '@libsql/client';
import { config } from './config.ts';
import { MIGRACIONES } from './esquema.ts';

const esArchivo = config.baseDatos.startsWith('file:');
export const cliente = createClient({ url: config.baseDatos, authToken: config.tokenBase, intMode: 'number' });

export type Args = InValue[];
type Ejecutor = Pick<Transaction, 'execute'>;

/** Consultas siempre con parámetros; los valores nunca se concatenan en el SQL. */
export interface Consultas {
  todos<T>(sql: string, args?: Args): Promise<T[]>;
  uno<T>(sql: string, args?: Args): Promise<T | null>;
  correr(sql: string, args?: Args): Promise<{ id: number; filas: number }>;
}

function consultas(ejecutor: Ejecutor): Consultas {
  const todos = async <T,>(sql: string, args: Args = []): Promise<T[]> => {
    const r = await ejecutor.execute({ sql, args });
    return r.rows.map((fila) => Object.fromEntries(r.columns.map((c, i) => [c, fila[i]])) as T);
  };
  return {
    todos,
    uno: async <T,>(sql: string, args: Args = []) => (await todos<T>(sql, args))[0] ?? null,
    correr: async (sql, args = []) => {
      const r = await ejecutor.execute({ sql, args });
      return { id: Number(r.lastInsertRowid ?? 0), filas: r.rowsAffected };
    },
  };
}

// SQLite admite un solo escritor: las escrituras del proceso se ponen en fila.
let fila: Promise<unknown> = Promise.resolve();
function enFila<T>(tarea: () => Promise<T>): Promise<T> {
  const turno = fila.then(tarea, tarea);
  fila = turno.catch(() => undefined);
  return turno;
}

const directas = consultas(cliente);
export const db: Consultas = { ...directas, correr: (sql, args) => enFila(() => directas.correr(sql, args)) };

/** Dentro de `tarea` use solo `t`; usar `db` ahí esperaría a que termine esta misma transacción. */
export function transaccion<T>(tarea: (t: Consultas) => Promise<T>): Promise<T> {
  return enFila(async () => {
    const tx = await cliente.transaction('write');
    try {
      const resultado = await tarea(consultas(tx));
      await tx.commit();
      return resultado;
    } finally {
      tx.close();
    }
  });
}

export async function migrar(): Promise<void> {
  if (esArchivo) await cliente.execute('PRAGMA journal_mode = WAL');
  await cliente.execute('CREATE TABLE IF NOT EXISTS migraciones (version INTEGER PRIMARY KEY, fecha TEXT NOT NULL)');
  const actual = (await db.uno<{ v: number | null }>('SELECT MAX(version) v FROM migraciones'))?.v ?? 0;
  for (let i = actual; i < MIGRACIONES.length; i += 1) {
    await cliente.batch([
      ...MIGRACIONES[i]!,
      { sql: 'INSERT INTO migraciones (version, fecha) VALUES (?, ?)', args: [i + 1, new Date().toISOString()] },
    ], 'write');
  }
}
