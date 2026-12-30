import { useEffect, useRef, useState } from 'react';
import { formatoCorto, formatoDinero } from '../../../shared/dinero.ts';
import { diaDe, fechaLarga, mesCorto, nombreMes } from '../../../shared/fechas.ts';

function usarAncho() {
  const ref = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const o = new ResizeObserver(([e]) => setAncho(Math.floor(e!.contentRect.width)));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, ancho] as const;
}
/** Marcas redondas (1, 2 o 5 por potencia de diez) que cubren el rango. */
function marcas(min: number, max: number, n = 4): number[] {
  const bruto = Math.max(max - min, 100) / n;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 5, 10].map((k) => k * pot).find((k) => k >= bruto)!;
  const r: number[] = [];
  for (let x = Math.floor(min / paso) * paso; x < max + paso; x += paso) r.push(x);
  return r;
}

export interface Serie { clave: string; nombre: string; color: number }
/** Columnas agrupadas por mes, con leyenda, detalle al pasar y tabla equivalente. */
/** Un punto puede ser un mes (AAAA-MM) o un día (AAAA-MM-DD). */
const corto = (k: string) => (k.length > 7 ? String(diaDe(k)) : mesCorto(k));
const largo = (k: string) => (k.length > 7 ? fechaLarga(k) : nombreMes(k));
export function Columnas({ datos, series, alto = 220 }: { datos: ({ mes: string } & Record<string, number | string>)[]; series: Serie[]; alto?: number }) {
  const [ref, ancho] = usarAncho();
  const [sobre, setSobre] = useState<number | null>(null);
  const m = { i: 58, d: 6, a: 10, b: 26 };
  const v = (d: Record<string, number | string>, k: string) => Number(d[k]) || 0;
  const valores = datos.flatMap((d) => series.map((s) => v(d, s.clave)));
  const ejes = marcas(Math.min(0, ...valores), Math.max(...valores, 1));
  const [min, max] = [ejes[0]!, ejes.at(-1)!];
  const banda = Math.max(ancho - m.i - m.d, 1) / datos.length;
  const grosor = Math.max(3, Math.min(24, (banda * 0.7 - 2 * (series.length - 1)) / series.length));
  const y = (n: number) => m.a + (max - n) / (max - min) * (alto - m.a - m.b);
  const punto = sobre != null ? datos[sobre] : undefined;
  return (
    <figure className="figura">
      {series.length > 1 && <div className="leyenda">{series.map((s) => <span key={s.clave}><i data-color={s.color} />{s.nombre}</span>)}</div>}
      <div className="grafico" ref={ref} style={{ height: alto }}>
        {ancho > 0 && (
          <svg width={ancho} height={alto} role="img" aria-label={`${series.map((s) => s.nombre).join(', ')} por fecha. Los valores están en la tabla.`} onPointerLeave={() => setSobre(null)}>
            {ejes.map((n) => <g key={n}><line className={n === 0 ? 'eje' : 'guia'} x1={m.i} x2={ancho - m.d} y1={y(n)} y2={y(n)} /><text x={m.i - 8} y={y(n) + 4} textAnchor="end">{formatoCorto(n)}</text></g>)}
            {datos.map((d, i) => {
              const centro = m.i + banda * (i + 0.5);
              const inicio = centro - (grosor * series.length + 2 * (series.length - 1)) / 2;
              return (
                <g key={d.mes} opacity={sobre == null || sobre === i ? 1 : 0.45}>
                  {series.map((s, k) => {
                    const valor = v(d, s.clave);
                    const alt = Math.abs(y(valor) - y(0));
                    const h = valor < 0 ? -1 : 1; // una pérdida se dibuja hacia abajo del cero
                    const r = Math.min(4, alt, grosor / 2);
                    const x0 = inicio + k * (grosor + 2);
                    return alt > 0 && <path key={s.clave} data-color={s.color} className="columna" d={`M${x0},${y(0)}v${-h * (alt - r)}q0,${-h * r} ${r},${-h * r}h${grosor - 2 * r}q${r},0 ${r},${h * r}v${h * (alt - r)}z`} />;
                  })}
                  {(datos.length - 1 - i) % Math.ceil(28 / banda) === 0 && <text x={centro} y={alto - 6} textAnchor="middle">{corto(d.mes)}</text>}
                  <rect x={m.i + banda * i} y={0} width={banda} height={alto} fill="transparent" onPointerEnter={() => setSobre(i)} onPointerDown={() => setSobre(i)} />
                </g>
              );
            })}
          </svg>
        )}
        {punto && <div className="globo" style={{ left: Math.min(Math.max(m.i + banda * (sobre! + 0.5), 100), Math.max(ancho - 100, 100)) }}><b>{largo(punto.mes)}</b>{series.map((s) => <span key={s.clave}>{s.nombre}: {formatoDinero(v(punto, s.clave))}</span>)}</div>}
      </div>
      <details><summary>Ver en tabla</summary><div className="tabla-caja"><table><thead><tr><th>Fecha</th>{series.map((s) => <th key={s.clave} className="num">{s.nombre}</th>)}</tr></thead>
        <tbody>{datos.map((d) => <tr key={d.mes}><td>{largo(d.mes)}</td>{series.map((s) => <td key={s.clave} className="num">{formatoDinero(v(d, s.clave))}</td>)}</tr>)}</tbody></table></div></details>
    </figure>
  );
}

