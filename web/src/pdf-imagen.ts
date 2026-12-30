import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import trabajador from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = trabajador;
export type Pagina = pdfjs.PDFPageProxy;

export async function abrirPdf(archivo: Blob) {
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) });
  const doc = await tarea.promise;
  const paginas = await Promise.all(Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1)));
  return { paginas, cerrar: () => void tarea.destroy() };
}

/** Junta lo de arriba con el pie: una hoja con poco escrito no debe salir medio en blanco. */
function sinVacio(hoja: HTMLCanvasElement): HTMLCanvasElement {
  const { width: ancho, height: alto } = hoja;
  const puntos = new Uint32Array(hoja.getContext('2d')!.getImageData(0, 0, ancho, alto).data.buffer);
  let desde = 0, largo = 0; // la franja blanca más alta
  for (let y = 0, inicio = 0; y < alto; y++) {
    if (puntos.subarray(y * ancho, (y + 1) * ancho).some((c) => c !== 0xffffffff)) inicio = y + 1;
    else if (y + 1 - inicio > largo) { desde = inicio; largo = y + 1 - inicio; }
  }
  const sobra = largo - 90;
  if (sobra <= 0) return hoja;
  const corta = document.createElement('canvas');
  corta.width = ancho;
  corta.height = alto - sobra;
  const c = corta.getContext('2d')!;
  c.drawImage(hoja, 0, 0, ancho, desde + 90, 0, 0, ancho, desde + 90);
  c.drawImage(hoja, 0, desde + largo, ancho, alto - desde - largo, 0, desde + 90, ancho, alto - desde - largo);
  hoja.width = 0;
  return corta;
}
/** El mismo documento como fotos, una por hoja, con buena letra para leerlas en el teléfono. */
export async function imagenesDePdf(archivo: File): Promise<File[]> {
  const { paginas, cerrar } = await abrirPdf(archivo);
  try {
    const fotos: File[] = [];
    // Una a la vez: los teléfonos tienen poca memoria para dibujar.
    for (const [i, pagina] of paginas.entries()) {
      const viewport = pagina.getViewport({ scale: Math.min(4, 1500 / pagina.getViewport({ scale: 1 }).width) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await pagina.render({ canvas, viewport }).promise;
      const hoja = sinVacio(canvas);
      const foto = await new Promise<Blob | null>((ok) => hoja.toBlob(ok, 'image/png'));
      hoja.width = 0;
      if (!foto) throw new Error('No se pudo crear la imagen');
      fotos.push(new File([foto], archivo.name.replace(/\.pdf$/, `${paginas.length > 1 ? `-${i + 1}` : ''}.png`), { type: 'image/png' }));
    }
    return fotos;
  } finally { cerrar(); }
}
