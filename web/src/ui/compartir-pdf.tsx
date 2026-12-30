import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, FileText, Image, ZoomIn, ZoomOut } from 'lucide-react';
import { avisar } from './avisos.ts';
import { Carga, Ventana } from './base.tsx';

const VisorPdf = lazy(() => import('./visor-pdf.tsx'));
const ZOOMS = [1, 1.5, 2, 3];
const sePuede = (files: File[]) => typeof navigator.canShare === 'function' && navigator.canShare({ files });
// Solo el archivo: si también va un título, algunos teléfonos envían el texto en vez del documento.
const compartir = (files: File[]) => void navigator.share({ files }).catch((e: Error) => { if (e.name !== 'AbortError') avisar('No se pudo compartir. Descárguelo y envíelo.', 'error'); });
const descargar = (archivos: File[]) => archivos.forEach((archivo) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(archivo);
  a.download = archivo.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
});
// Con el sistema instalado en un iPhone, descargar deja la pantalla sin salida: ahí se guarda desde el menú de compartir.
const guardar = (archivos: File[]) => ((navigator as { standalone?: boolean }).standalone && sePuede(archivos) ? compartir : descargar)(archivos);
export const enTelefono = () => window.matchMedia('(pointer: coarse)').matches;
export const aBase64 = (archivo: Blob) => new Promise<string>((ok, mal) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1] ?? ''); l.onerror = () => mal(l.error); l.readAsDataURL(archivo); });

/** Cualquier PDF del sistema se ve aquí mismo, con sus botones para descargarlo o compartirlo. `botones` agrega los propios de cada documento. */
export function CompartirPdf({ titulo, preparar, cerrar, ventana = titulo, arriba, botones }: { titulo: string; preparar: () => Promise<Blob>; cerrar: () => void; ventana?: string; arriba?: ReactNode; botones?: (archivo: File) => ReactNode }) {
  const [pdf, setPdf] = useState<File | null>(null);
  const [fotos, setFotos] = useState<File[]>([]);
  const [fallo, setFallo] = useState(false);
  const [zoom, setZoom] = useState(0);
  const inicial = useRef({ titulo, preparar });
  // Se prepara al abrirse: así el teléfono deja compartirlo con un solo toque.
  useEffect(() => {
    let vivo = true;
    inicial.current.preparar().then((blob) => {
      if (!vivo) return;
      const nombre = `${inicial.current.titulo.normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'documento'}.pdf`;
      const archivo = new File([blob], nombre, { type: 'application/pdf' });
      setPdf(archivo);
      void import('../pdf-imagen.ts').then((m) => m.imagenesDePdf(archivo)).then((f) => { if (vivo) setFotos(f); }).catch((e: unknown) => console.error(e));
    }).catch((e: unknown) => { console.error(e); if (vivo) setFallo(true); });
    return () => { vivo = false; };
  }, []);
  const compartirFotos = enTelefono() && pdf !== null && sePuede([pdf]);
  return (
    <Ventana titulo={ventana} cerrar={cerrar} ancha>
      {arriba && <div className="visor-arriba">{arriba}</div>}
      <div className="visor-marco"><div className="visor-caja">
        {fallo ? <p className="nota-aviso">No se pudo preparar el PDF. Cierre esta ventana e intente de nuevo.</p> : !pdf ? <Carga /> : <Suspense fallback={<Carga />}><VisorPdf archivo={pdf} zoom={ZOOMS[zoom]!} /></Suspense>}
      </div>
        {pdf && <span className="visor-zoom"><button type="button" className="icono" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)} aria-label="Alejar" title="Alejar"><ZoomOut size={18} /></button><button type="button" className="icono" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)} aria-label="Acercar" title="Acercar"><ZoomIn size={18} /></button></span>}
      </div>
      {pdf && <footer className="visor-pie">
        {sePuede([pdf]) && <button type="button" className="boton primario" onClick={() => compartir([pdf])}><FileText size={16} aria-hidden />Compartir PDF</button>}
        <button type="button" className={compartirFotos ? 'boton primario' : 'boton'} disabled={!fotos.length} onClick={() => (compartirFotos ? compartir : guardar)(fotos)}><Image size={16} aria-hidden />{compartirFotos ? 'Compartir imagen' : 'Descargar imagen'}</button>
        <button type="button" className={sePuede([pdf]) ? 'boton' : 'boton primario'} onClick={() => guardar([pdf])}><Download size={16} aria-hidden />Descargar PDF</button>
        {botones?.(pdf)}
      </footer>}
    </Ventana>
  );
}
