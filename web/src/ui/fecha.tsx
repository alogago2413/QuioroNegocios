import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { diaDe, diasDelMes, esFecha, fechaEnMes, fechaLarga, hoy, mesCorto, mesDe, nombreMes, sumarDias, sumarMeses } from '../../../shared/fechas.ts';

const DIAS = [['lu', 'lunes'], ['ma', 'martes'], ['mi', 'miércoles'], ['ju', 'jueves'], ['vi', 'viernes'], ['sá', 'sábado'], ['do', 'domingo']] as const;
const [ANCHO, ALTO] = [304, 372];
const enTexto = (iso: string) => iso.split('-').reverse().join('/');
/** Lee 5/8/2026, 05-08-2026 o 05082026; null si no es una fecha que exista. */
function leer(texto: string): string | null {
  const p = /^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{4})$/.exec(texto.trim()) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(texto.trim());
  const iso = p ? `${p[3]}-${p[2]!.padStart(2, '0')}-${p[1]!.padStart(2, '0')}` : '';
  return esFecha(iso) ? iso : null;
}

/** Fecha o mes con calendario propio: el del navegador sale en el idioma del navegador, no en español. */
export function CampoFecha({ tipo = 'fecha', valor, cambiar, required, ...resto }: { tipo?: 'fecha' | 'mes'; valor: string; cambiar: (v: string) => void; required?: boolean; id?: string; 'aria-label'?: string; 'aria-describedby'?: string }) {
  const caja = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [borrador, setBorrador] = useState<string | null>(null);
  const [vista, setVista] = useState<'dias' | 'meses'>('dias');
  const [cursor, setCursor] = useState(hoy()); // día al que llegan las flechas; también dice qué mes se muestra
  const [enfocar, setEnfocar] = useState(false);
  const idCaja = useId();
  const mes = mesDe(cursor);
  const invalida = borrador !== null && borrador.trim() !== '' && !leer(borrador);

  useEffect(() => { campo.current?.setCustomValidity(invalida ? 'Escriba la fecha como día/mes/año.' : required && !valor ? 'Escoja una fecha.' : ''); }, [invalida, required, valor]);
  useEffect(() => { if (abierto && enfocar) { caja.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus(); setEnfocar(false); } }, [abierto, enfocar, cursor, vista]);
  useEffect(() => {
    if (!abierto) return;
    // La caja no sigue al campo: si la página se mueve, se cierra.
    const cerrarla = (e: Event) => { if (!(e.target instanceof Node && caja.current?.contains(e.target))) caja.current?.hidePopover(); };
    window.addEventListener('scroll', cerrarla, true); window.addEventListener('resize', cerrarla);
    return () => { window.removeEventListener('scroll', cerrarla, true); window.removeEventListener('resize', cerrarla); };
  }, [abierto]);

  const abrir = (conFoco = false) => {
    const c = caja.current;
    if (!c || !campo.current) return;
    setVista(tipo === 'mes' ? 'meses' : 'dias');
    setCursor(tipo === 'mes' ? `${valor || mesDe(hoy())}-01` : valor || hoy());
    const r = campo.current.getBoundingClientRect();
    const abajo = r.bottom + 5 + ALTO <= innerHeight;
    c.style.left = `${Math.max(8, Math.min(r.left, innerWidth - ANCHO - 8))}px`;
    c.style.top = `${abajo ? r.bottom + 5 : Math.max(8, r.top - ALTO - 5)}px`;
    if (!c.matches(':popover-open')) c.showPopover();
    if (conFoco) setEnfocar(true);
  };
  const escoger = (v: string) => { cambiar(v); setBorrador(null); caja.current?.hidePopover(); campo.current?.focus({ preventScroll: true }); };
  const mover = (e: KeyboardEvent) => {
    const paso = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: vista === 'dias' ? -7 : -3, ArrowDown: vista === 'dias' ? 7 : 3 }[e.key];
    const pagina = { PageUp: -1, PageDown: 1 }[e.key];
    if (paso === undefined && pagina === undefined) return;
    e.preventDefault();
    const enMeses = (n: number) => fechaEnMes(sumarMeses(mes, n), diaDe(cursor));
    setCursor(paso === undefined ? enMeses(vista === 'dias' ? pagina! : pagina! * 12) : vista === 'dias' ? sumarDias(cursor, paso) : enMeses(paso));
    setEnfocar(true);
  };
  const saltar = (n: number) => setCursor(fechaEnMes(sumarMeses(mes, vista === 'dias' ? n : n * 12), diaDe(cursor)));
  const huecos = (new Date(`${mes}-01T00:00:00Z`).getUTCDay() + 6) % 7; // la semana empieza el lunes
  const ahora = hoy();
  return (
    <span className="fecha" onKeyDown={(e) => { if (e.key === 'Escape' && abierto) { e.preventDefault(); e.stopPropagation(); caja.current?.hidePopover(); campo.current?.focus({ preventScroll: true }); } }}>
      <input {...resto} ref={campo} type="text" inputMode="none" autoComplete="off" required={required} readOnly={tipo === 'mes'} aria-haspopup="dialog" aria-expanded={abierto} aria-controls={idCaja} aria-invalid={invalida || undefined}
        placeholder={tipo === 'mes' ? 'Escoja el mes' : 'día/mes/año'} value={borrador ?? (!valor ? '' : tipo === 'mes' ? nombreMes(valor).replace(/^./, (l) => l.toUpperCase()) : enTexto(valor))}
        onClick={() => abrir()} onKeyDown={(e) => { if (e.key === 'ArrowDown' || (tipo === 'mes' && (e.key === 'Enter' || e.key === ' '))) { e.preventDefault(); abrir(true); } }}
        onChange={(e) => { const t = e.target.value; setBorrador(t); const iso = leer(t); if (iso) { cambiar(iso); setCursor(iso); } else if (!t.trim()) cambiar(''); }}
        onBlur={() => { if (!invalida) setBorrador(null); }} />
      <CalendarDays size={16} aria-hidden />
      <div ref={caja} id={idCaja} popover="auto" role="dialog" aria-label={tipo === 'mes' ? 'Escoger el mes' : 'Escoger la fecha'} className="calendario" onToggle={(e) => setAbierto(e.newState === 'open')}>
        {abierto && <>
          <div className="calendario-alto">
            <button type="button" className="icono" aria-label={vista === 'dias' ? 'Mes anterior' : 'Año anterior'} onClick={() => saltar(-1)}><ChevronLeft size={18} /></button>
            {vista === 'dias' ? <button type="button" className="calendario-titulo" aria-live="polite" title="Escoger otro mes" onClick={() => setVista('meses')}>{nombreMes(mes)}</button> : <b className="calendario-titulo" aria-live="polite">{mes.slice(0, 4)}</b>}
            <button type="button" className="icono" aria-label={vista === 'dias' ? 'Mes siguiente' : 'Año siguiente'} onClick={() => saltar(1)}><ChevronRight size={18} /></button>
          </div>
          {vista === 'dias' ? <div className="calendario-dias" onKeyDown={mover}>
            {DIAS.map(([d, largo]) => <abbr key={d} title={largo}>{d}</abbr>)}
            {Array.from({ length: diasDelMes(mes) }, (_, i) => { const f = fechaEnMes(mes, i + 1); return (
              <button key={f} type="button" style={i === 0 ? { gridColumnStart: huecos + 1 } : undefined} tabIndex={f === cursor ? 0 : -1} aria-label={fechaLarga(f)} aria-pressed={f === valor} aria-current={f === ahora ? 'date' : undefined} onClick={() => escoger(f)}>{i + 1}</button>); })}
          </div> : <div className="calendario-meses" onKeyDown={mover}>
            {Array.from({ length: 12 }, (_, i) => { const m = `${mes.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`; return (
              <button key={m} type="button" tabIndex={m === mes ? 0 : -1} aria-label={nombreMes(m)} aria-pressed={m === (tipo === 'mes' ? valor : mesDe(valor))} aria-current={m === mesDe(ahora) ? 'date' : undefined}
                onClick={() => { if (tipo === 'mes') escoger(m); else { setCursor(fechaEnMes(m, diaDe(cursor))); setVista('dias'); setEnfocar(true); } }}>{mesCorto(m)}</button>); })}
          </div>}
          <div className="calendario-pie"><button type="button" className="boton chico" onClick={() => escoger(tipo === 'mes' ? mesDe(ahora) : ahora)}>{tipo === 'mes' ? 'Este mes' : 'Hoy'}</button>{!required && valor && <button type="button" className="boton chico" onClick={() => escoger('')}>Quitar</button>}</div>
        </>}
      </div>
    </span>
  );
}
