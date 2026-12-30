import { useNavigate, useParams } from 'react-router';
import { usar } from '../api.ts';
import type { Producto } from '../tipos.ts';
import { Carga, Encabezado } from '../ui/base.tsx';
import { Volver } from '../ui/negocio.tsx';
import { FormaProducto } from '../ui/producto.tsx';

export default function ProductoEditar() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { data: p, error } = usar<Producto>(`/productos/${id}`, Boolean(id));
  const atras = id ? `/productos/${id}` : '/productos';
  return <>
    <Volver a={atras}>{p?.nombre ?? 'Productos'}</Volver>
    <Encabezado titulo={id ? 'Editar producto' : 'Producto nuevo'} bajada={id ? undefined : 'El código lo pone el sistema según la categoría.'} />
    {id && !p ? <Carga error={error} /> : <FormaProducto producto={p} cancelar={() => navegar(atras)} listo={(n) => navegar(`/productos/${n}`, { replace: true })} />}
  </>;
}
