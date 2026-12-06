// Aplica el tema guardado antes de pintar la pagina (evita el destello).
// localStorage guarda solo la preferencia visual 'oscuro' o 'claro'.
(function () {
  var tema = 'oscuro';
  try {
    var guardado = window.localStorage.getItem('pqrs-tema');
    if (guardado === 'claro' || guardado === 'oscuro') tema = guardado;
  } catch (e) { /* almacenamiento no disponible */ }
  document.documentElement.setAttribute('data-tema', tema);
})();
