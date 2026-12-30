// Aplica el tema guardado antes de pintar.
try { var t = localStorage.getItem('negocios-tema'); if (t === 'claro' || t === 'oscuro') document.documentElement.dataset.tema = t; } catch (e) { /* sin almacenamiento */ }
// Si el navegador guardó un error al pedir la aplicación mientras se publicaba, se pide de nuevo sin caché y se recarga una vez.
addEventListener('error', function (e) {
  var s = e.target;
  if (!s || s.tagName !== 'SCRIPT' || s.src.indexOf(location.origin + '/assets/') !== 0) return;
  try { if (Date.now() - Number(sessionStorage.getItem('rescate') || 0) < 30000) return; sessionStorage.setItem('rescate', String(Date.now())); } catch (x) { return; }
  fetch(s.src, { cache: 'reload' }).then(function (r) { if (r.ok) location.reload(); });
}, true);
