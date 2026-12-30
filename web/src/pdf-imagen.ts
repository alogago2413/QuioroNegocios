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
      const foto = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
      canvas.width = 0;
      if (!foto) throw new Error('No se pudo crear la imagen');
      fotos.push(new File([foto], archivo.name.replace(/\.pdf$/, `${paginas.length > 1 ? `-${i + 1}` : ''}.png`), { type: 'image/png' }));
    }
    return fotos;
  } finally { cerrar(); }
}
