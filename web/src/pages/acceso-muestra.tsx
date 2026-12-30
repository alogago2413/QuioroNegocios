/** Muestra del sistema en la entrada: cifras de ejemplo, no datos de nadie. */
const DATOS = [['Ganancia', '₡97 939'], ['Le deben', '₡66 840'], ['Facturas', '69']] as const;
export const Muestra = () => (
  <div className="muestra">
    <header><span>Ventas del mes</span><small>Ejemplo</small></header>
    <b><i>₡</i>665 480,00</b>
    <svg viewBox="0 0 520 150" preserveAspectRatio="none"><path className="guia" d="M0 30H520M0 75H520M0 120H520" /><rect x="4" y="98" width="28" height="52" rx="4" fill="#b9ddd6" /><rect x="48" y="86" width="28" height="64" rx="4" fill="#b9ddd6" /><rect x="92" y="92" width="28" height="58" rx="4" fill="#b9ddd6" /><rect x="136" y="74" width="28" height="76" rx="4" fill="#b9ddd6" /><rect x="180" y="80" width="28" height="70" rx="4" fill="#b9ddd6" /><rect x="224" y="62" width="28" height="88" rx="4" fill="#b9ddd6" /><rect x="268" y="68" width="28" height="82" rx="4" fill="#b9ddd6" /><rect x="312" y="52" width="28" height="98" rx="4" fill="#b9ddd6" /><rect x="356" y="60" width="28" height="90" rx="4" fill="#b9ddd6" /><rect x="400" y="38" width="28" height="112" rx="4" fill="#b9ddd6" /><rect x="444" y="46" width="28" height="104" rx="4" fill="#b9ddd6" /><rect x="488" y="20" width="28" height="130" rx="4" fill="#0b7a75" /></svg>
    <dl>{DATOS.map(([t, v]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}</dl>
  </div>
);
