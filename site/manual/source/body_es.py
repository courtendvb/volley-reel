# The Spanish manual: the same chapters and anchors as the Japanese one in gen.py. gen.py calls build().
# Names of buttons and tabs are the app's own Spanish ones (src/shared/i18n-es.ts).

CH = [
    ('index.html', 'Manual', 'Índice'),
    ('01-start.html', 'Primeros pasos', 'Instalación, inicio de sesión y prueba de 14 días, palabras de la app'),
    ('02-import.html', 'Importar partidos', 'Guardar videos y archivos DVW en la biblioteca'),
    ('03-project.html', 'Crear un proyecto', 'Elegir el equipo analizado y ajustar la cancha'),
    ('04-find.html', 'Buscar jugadas', 'La lista de jugadas, los filtros y la búsqueda detallada'),
    ('05-scene.html', 'Escenas y videos', 'Ordenar clips por marcador y exportar un MP4'),
    ('06-draw.html', 'Dibujar sobre el video', 'Objetos y texto, tiempos, cámara lenta y pausas, tarjetas, diapositivas'),
    ('07-court.html', 'Vistas sobre la cancha', 'El marcador, zonas, trayectorias, mapas de calor, distribución'),
    ('08-data.html', 'Diapositivas de datos y reportes', 'Diapositivas, plantillas, reporte del partido, análisis'),
    ('09-compare.html', 'Videos comparativos', 'Ver dos videos a la vez'),
    ('10-export.html', 'La exportación en detalle', 'Configuración del video, qué exportar, diapositivas y PDF'),
    ('player-views.html', 'Vista del jugador', 'Crear un video de un ataque o una defensa tal como lo vio el jugador'),
    ('11-help.html', 'Solución de problemas', 'Preguntas frecuentes y contacto'),
]

UI = {
    'html_lang': 'es', 'manual': 'Manual', 'toc': 'Índice', 'toc_label': 'Capítulos', 'prev': 'Anterior', 'next': 'Siguiente',
    'pager_label': 'Capítulo anterior y siguiente', 'site_label': 'Sitio', 'site': 'Sitio del producto (en inglés)', 'download': 'Descargar',
    'site_page': '../../index.html',
    'lead': 'Cómo convertir los archivos de scouting de DataVolley o VolleyStation y el video del partido en material para la charla del equipo. Leyendo en orden llegarás a exportar tu primer video.',
    'note': 'Las pantallas de este manual muestran datos ficticios de un equipo ficticio, los Riverside Herons, y están tomadas con la app en inglés. La app ha cambiado un poco desde entonces, así que algunos botones pueden verse distintos o estar en otro lugar; el texto sigue la app actual.',
}


def build(shot, site_shot):
    B = {}

    B['01-start.html'] = '''
<h1>1. Primeros pasos</h1>
<p class="m-lead">Instala la app, inicia sesión y conoce las palabras que usa.</p>

<h2 id="install">Instalación</h2>
<p>Descarga la versión para tu computadora desde <a href="../../index.html#download">la sección de descargas del sitio</a>. Los videos y los archivos de scouting se quedan en tu computadora; nunca se suben a internet.</p>
<h3>Windows</h3>
<ol class="m-steps">
  <li>Pulsa Descargar, guarda el instalador (<code>syncscout-video-editor-setup-…exe</code>) y ábrelo.</li>
  <li>Si aparece «Windows protegió su PC», pulsa <span class="ui">Más información</span> y luego <span class="ui">Ejecutar de todas formas</span>. Aparece porque la app todavía no está firmada.</li>
  <li>Sigue las indicaciones. SyncScout Video Editor se agrega al escritorio y al menú Inicio.</li>
</ol>
<p>Cuando hay una versión nueva, la app lo avisa arriba. Pulsa <span class="ui">Reiniciar para actualizar</span>, o se actualiza al cerrar la app.</p>
<h3>Mac</h3>
<ol class="m-steps">
  <li>En «Acerca de esta Mac», del menú Apple, descarga la versión para Apple silicon si «Chip» indica Apple M…, o la versión Intel si «Procesador» indica Intel.</li>
  <li>Abre la imagen de disco y arrastra la app a la carpeta Aplicaciones.</li>
  <li>La primera vez, ábrela desde Configuración del Sistema → Privacidad y seguridad → <span class="ui">Abrir de todos modos</span>, porque aún no tiene la firma de Apple.</li>
</ol>
<p>La app para Mac también avisa arriba cuando hay una versión nueva, y <span class="ui">Reiniciar para actualizar</span> la instala. Abre la app desde la carpeta Aplicaciones: si se ejecuta desde la imagen de disco o desde donde se descargó, solo puede avisar, y la versión nueva se instala desde el sitio. Para Mac salen versiones nuevas con menos frecuencia que para Windows.</p>
<h3 id="language">El idioma de la app</h3>
<p>En <span class="ui">Configuración</span> → <span class="ui">Idioma y pantalla</span> puedes elegir 日本語, English, Español, Português (Brasil) e Italiano.</p>

<h2 id="login">Inicio de sesión y prueba de 14 días</h2>
<p>Sin iniciar sesión puedes importar un partido y editar con él. Para importar un segundo partido y para cualquier exportación hay que iniciar sesión.</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Sin iniciar sesión</th><th>Con sesión (prueba o suscripción)</th></tr></thead>
  <tbody><tr>
    <td>Importar un partido<br>Crear y editar proyectos, escenas y videos con él<br>Crear y previsualizar objetos y diapositivas</td>
    <td>Importar a partir del segundo partido<br>Exportar videos (MP4)<br>Exportar diapositivas (PNG, PDF, PowerPoint)<br>Guardar el reporte del partido en PDF</td>
  </tr></tbody>
</table></div>
<ol class="m-steps">
  <li>En la pantalla de inicio, pulsa <span class="ui">Iniciar sesión</span> arriba a la derecha, junto a los proyectos.</li>
  <li>Escribe tu correo, pulsa <span class="ui">Enviar código</span> e introduce el código que recibas. No hay contraseña. Si no llega, revisa la carpeta de correo no deseado.</li>
  <li>Elige el equipo.
    <ul class="dots">
      <li><b>Soy nuevo</b>: <span class="ui">Iniciar la prueba gratuita</span> crea tu equipo y todo funciona durante 14 días. No se pide tarjeta y no se cobra nada automáticamente al terminar. El ID de equipo y las contraseñas se generan solos y llegan a tu correo (ver abajo).</li>
      <li><b>Ya uso SyncScout</b>: únete con el ID de equipo y la contraseña, o la contraseña de administrador, que te dio el administrador. Usas la suscripción del equipo. Para gestionarla o cancelarla, únete con la contraseña de administrador.</li>
    </ul>
  </li>
</ol>
<h3 id="web">Entrar en SyncScout Web</h3>
<p>Al iniciar la prueba en la app también se crean el ID de equipo, la contraseña y la contraseña de administrador de SyncScout Web (<code>app.syncscout.courtend.net</code>). Mostrar partidos a jugadores y cuerpo técnico, publicarlos o borrarlos y cambiar contraseñas se hace en la web.</p>
<ul class="dots">
  <li><b>Por correo</b>: al iniciar la prueba se envían a tu correo los tres valores y la dirección de la web.</li>
  <li><b>En la app</b>: <span class="ui">Datos de acceso a SyncScout Web</span>, en la pantalla de la cuenta, muestra los valores actuales, también si los cambias en la web. Ahí están <span class="ui">Copiar</span>, <span class="ui">Abrir SyncScout Web</span> y <span class="ui">Abrir la página de administración</span>. Las contraseñas solo las ven los administradores.</li>
</ul>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Dato</th><th>Para qué sirve</th></tr></thead>
  <tbody>
    <tr><td>ID de equipo</td><td>Se escribe junto con cualquiera de las contraseñas para entrar en la web.</td></tr>
    <tr><td>Contraseña</td><td>Jugadores y cuerpo técnico ven los partidos en la web con ella. También sirve para que otros se unan al equipo en la app.</td></tr>
    <tr><td>Contraseña de administrador</td><td>Abre la página de administración. No la des a los jugadores. Quien se une con ella en la app es administrador.</td></tr>
  </tbody>
</table></div>
<p>En la página de administración puedes cambiar el ID y las contraseñas por otros más fáciles.</p>
<div class="m-note">
  <strong>Cuando termina la prueba o la suscripción</strong>
  <p>Ya no se pueden agregar partidos, crear proyectos ni exportar. Tus proyectos se siguen abriendo y editando, y no se borra nada de tu computadora. Puedes suscribirte desde <span class="ui">Revisar tu plan</span>.</p>
</div>
<div class="m-note">
  <strong>Para cancelar</strong>
  <p>El administrador o quien paga usa <span class="ui">Gestionar o cancelar el plan</span> en la pantalla de la cuenta (<a href="11-help.html#cancel">capítulo 12</a>).</p>
</div>
<div class="m-note">
  <strong>En un gimnasio sin internet</strong>
  <p>La sesión sigue siendo válida 30 días sin conexión. Después, conéctate una vez y abre la app para renovarla.</p>
</div>

<h2 id="words">Palabras de la app</h2>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Palabra</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td><b>Biblioteca</b></td><td>La lista de partidos importados (un video y su DVW). Se crea una en tu computadora y la usan todos los proyectos. Los videos y los DVW no se copian; se usan donde están.</td></tr>
    <tr><td><b>Proyecto</b></td><td>Un equipo analizado y sus partidos. Lo mejor es un proyecto por equipo.</td></tr>
    <tr><td><b>Jugada</b></td><td>Una línea del DVW (saque, recepción, ataque, etc.).</td></tr>
    <tr><td><b>Clip</b></td><td>Un tramo corto de video recortado alrededor de una jugada.</td></tr>
    <tr><td><b>Marcador</b></td><td>Un número del 1 al 6 que se pone a un clip. La escena agrupa sus clips por marcador.</td></tr>
    <tr><td><b>Escena</b></td><td>Clips ordenados por marcador: un tema que quieres mostrar, como los puntos de saque o los errores de recepción.</td></tr>
    <tr><td><b>Video</b></td><td>Escenas en orden. Es lo que se exporta como MP4, con una tarjeta de título antes de cada escena.</td></tr>
  </tbody>
</table></div>
'''

    B['02-import.html'] = '''
<h1>2. Importar partidos</h1>
<p class="m-lead">Empareja cada video con el DVW de ese partido (archivo de scouting de DataVolley o VolleyStation) y guárdalos en la biblioteca.</p>
<h2 id="library">Elegir la biblioteca</h2>
<p>La primera vez, la app pide una carpeta para la biblioteca. Una carpeta vacía se convierte en una biblioteca nueva; la carpeta de una biblioteca anterior continúa donde la dejaste. Luego puedes cambiarla con <span class="ui">Cambiar biblioteca</span>.</p>
<div class="m-note warn">
  <strong>No muevas los videos ni los DVW</strong>
  <p>La biblioteca no los copia: recuerda dónde están. Si mueves o renombras un archivo, deja de encontrarse. En ese caso pulsa <span class="ui">Ubicar…</span> junto a él y elige su nueva ubicación.</p>
</div>

<h2 id="folders">Importar desde carpetas</h2>
<ol class="m-steps">
  <li>En la pantalla de inicio, pulsa <span class="ui">Importar desde carpetas</span> y elige las carpetas con tus videos y DVW.</li>
  <li>Los DVW y videos encontrados se emparejan por fecha y códigos de equipo. La columna de comprobación indica cómo.</li>
  <li>Si un par está mal, elige otro video en esa fila. Desmarca las filas que no quieras.</li>
  <li>Pulsa el botón de importar.</li>
</ol>
''' + shot('import-scan', 'Importación desde carpetas: cada DVW emparejado con su video.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Comprobación</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td>Fecha y equipos</td><td>La fecha y los dos códigos coinciden con el nombre del archivo.</td></tr>
    <tr><td>Fecha y un equipo</td><td>Coinciden la fecha y un código.</td></tr>
    <tr><td>Solo fecha (revísalo)</td><td>Solo coincide la fecha. Comprueba que sea el video correcto.</td></tr>
    <tr><td>Misma carpeta</td><td>Un video en la misma carpeta que el DVW.</td></tr>
    <tr><td>Sin video</td><td>Ningún video coincide. Elígelo tú.</td></tr>
  </tbody>
</table></div>
<p>Si el nombre del video incluye la fecha y los códigos, como <code>2026-10-10 RSH vs HCF.mp4</code>, se empareja bien.</p>

<h2 id="one">Importar un solo partido</h2>
<p>Pulsa <span class="ui">Importar un partido</span> y elige primero el video y luego el archivo de scouting (.dvw o .vsm).</p>

<h2 id="notes">Conviene saber</h2>
<ul class="dots">
  <li><b>Usa el DVW sincronizado con ese video.</b> Los clips se cortan según los tiempos del DVW, así que sincronízalo antes en DataVolley o VolleyStation. Si todo el partido está desfasado lo mismo, corrígelo en la app con <b>Ajuste de tiempo</b> (<a href="11-help.html#timing">capítulo 12</a>). La app avisa al importar si los tiempos superan la duración del video.</li>
  <li><b>Los videos en un formato que no se puede reproducir</b> se convierten al importar. Los largos tardan.</li>
  <li>Sin sesión, la biblioteca admite un partido.</li>
</ul>

<h2 id="list">La lista de la biblioteca</h2>
''' + shot('library', 'Una biblioteca con cuatro partidos. A la derecha, el proyecto creado con ellos.') + '''
<ul class="dots">
  <li>Escribe códigos o fechas arriba para filtrar la lista (por ejemplo <code>RSH 2026-10</code>).</li>
  <li>El botón de abrir de un partido crea un proyecto solo con él, con el equipo elegido como analizado, para verlo rápido.</li>
  <li>La lista se divide en pestañas por <b>temporada</b> (<a href="#season">se explica abajo</a>).</li>
  <li><span class="ui">Eliminar</span>, en el menú «…» del partido, pregunta <span class="ui">Solo de la biblioteca</span> o <span class="ui">Archivos también a la papelera</span>. Solo de la biblioteca conserva los archivos de vídeo y scouting. Archivos también a la papelera mueve además el vídeo del partido (y, en un vídeo solo con los rallies, el .segments.json de al lado) a la papelera, desde donde se puede restaurar. El archivo de scouting se conserva: es pequeño y a veces se necesita el original más tarde. Si se elimina el vídeo completo de un partido que tiene versión solo con los rallies, los proyectos que usan ese partido cambian a esa versión la próxima vez que se abren, y sus clips de escenas y marcas de saque pasan a ella. Se conservan los archivos que usa otro partido.</li>
</ul>
<h3 id="season">Temporadas</h3>
<p>Al importar un partido, entra solo en la temporada de su fecha (desde julio, por ejemplo <code>2026/27</code>). Si esa temporada aún no existe, la app la crea. Un partido sin fecha queda en <span class="ui">Sin fijar</span>.</p>
<ul class="dots">
  <li>Para mover un partido, elige <span class="ui">Cambiar temporada…</span> en su menú «…».</li>
  <li>Con la lista filtrada, y en la pestaña <span class="ui">Sin fijar</span>, <span class="ui">Cambiar la temporada de los partidos mostrados</span> mueve a la vez todos los partidos que se ven.</li>
  <li>Para separar una liga y una copa del mismo año, pulsa <span class="ui">Duplicar</span> en <span class="ui">Configuración</span> → <span class="ui">Temporada</span> para crear otra temporada y mueve los partidos.</li>
</ul>
<p>El <a href="08-data.html#season">capítulo 8</a> explica qué puede tener cada temporada.</p>
'''

    B['03-project.html'] = '''
<h1>3. Crear un proyecto</h1>
<p class="m-lead">Elige un equipo y reúne sus partidos. Crea un proyecto por equipo, tanto para revisar el tuyo como para estudiar a un rival.</p>

<h2 id="new">Un proyecto nuevo</h2>
<ol class="m-steps">
  <li>En la pantalla de inicio, pulsa <span class="ui">Nuevo proyecto</span>.</li>
  <li>Escribe un nombre (por ejemplo <code>Riverside Herons 2026</code>).</li>
  <li>Elige el <b>Equipo analizado</b> entre los equipos de la biblioteca. Sus partidos aparecen como candidatos.</li>
  <li>Marca los partidos. <span class="ui">Elegir todos los candidatos</span> los marca todos.</li>
  <li>Pulsa <span class="ui">Crear</span>. El proyecto se guarda en la carpeta projects de la biblioteca; usa <span class="ui">Elegir un lugar y crear…</span> para otra ubicación.</li>
</ol>
''' + shot('new-project', 'RSH elegido como equipo analizado, con los partidos marcados.') + '''
<div class="m-note">
  <strong>El equipo analizado es «nuestro equipo» en el proyecto</strong>
  <p>Sea local o visitante, cuenta como nuestro equipo: sale a la izquierda del marcador de puntos y el filtro de equipo lo trata como propio. Para estudiar a un rival, crea un proyecto con el rival como equipo analizado.</p>
</div>
<p>El proyecto empieza con la temporada en la que está la mayoría de sus partidos. Se cambia en <span class="ui">Configuración</span> → <span class="ui">Temporada</span>.</p>
<p>Para agregar o quitar partidos después, usa el botón de partidos en la parte superior.</p>

<h2 id="court">Revisar la cuadrícula de la cancha</h2>
<p>La primera vez que abres un partido, la app busca las líneas de la cancha en el video y ajusta una cuadrícula. Con ella se dibujan zonas, trayectorias y mapas de calor.</p>
''' + site_shot('court-autofit.jpg', 'Tras el ajuste automático: comprueba que las cuatro esquinas coincidan con la cancha y pulsa Listo.') + '''
<ol class="m-steps">
  <li>Comprueba que los cuatro puntos estén donde las líneas de fondo cruzan las laterales. Arrastra los que no.</li>
  <li>Revisa el <b>Equipo cercano (set 1)</b>: el del lado de la cámara. La app calcula los sets siguientes y el cambio de campo a los 8 puntos del quinto.</li>
  <li>Pulsa <span class="ui">Listo</span>. La cuadrícula se guarda con el partido y sirve para otros proyectos.</li>
</ol>
<p>Si no se encontró, o para corregirla después, abre <span class="ui">Preparación de la cancha</span> al final de la pestaña <span class="ui">Mostrar</span>, debajo del video.</p>

<h2 id="screen">La pantalla de edición</h2>
''' + shot('scene', 'Un proyecto abierto: jugadas a la izquierda, video en el centro, escena a la derecha.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Lugar</th><th>Contenido</th></tr></thead>
  <tbody>
    <tr><td>Izquierda</td><td>Filtros y lista de jugadas (<a href="04-find.html">capítulo 4</a>).</td></tr>
    <tr><td>Centro</td><td>El video y cuatro pestañas: <b>Clips</b> (rango del clip y cámara lenta), <b>Objetos</b> (lo que dibujas), <b>Mostrar</b> (marcador y vistas sobre la cancha) y <b>Corregir datos</b> (hora y puntos de la jugada elegida, desfase del partido y revisión de los datos).</td></tr>
    <tr><td>Derecha</td><td>Tres pestañas: la escena, el video y Exportar (<a href="05-scene.html">capítulo 5</a>).</td></tr>
    <tr><td>Arriba</td><td>Inicio, partidos, Crear (plantillas, diapositivas de datos, informes y más), reporte, análisis, atajos y configuración.</td></tr>
  </tbody>
</table></div>
<p>Pulsa <kbd>?</kbd> o <span class="ui">Atajos</span> para ver las teclas.</p>
<p>▶, debajo del video (<kbd>Space</kbd>), reproduce y pausa lo que está en pantalla. A la derecha, <span class="ui">Reproducir escena</span> reproduce la escena abierta y <span class="ui">Reproducir video</span> el video entero, desde el principio. <span class="ui">Detener</span> lo termina.</p>
<h3 id="settings">Configuración</h3>
<p><span class="ui">Configuración</span>, arriba, tiene cinco grupos: <b>Equipos y datos</b>, <b>Aspecto</b>, <b>Cancha y jugadas</b>, <b>Reproducción y clips</b> y <b>Aplicación</b>. Escribe una palabra en <span class="ui">Buscar en la configuración</span> para encontrar una página. Cada página indica dónde se guarda y si se guarda al momento o con <span class="ui">Guardar</span>. Antes de descartar cambios sin guardar, la app pregunta.</p>
'''

    B['04-find.html'] = '''
<h1>4. Buscar jugadas</h1>
<p class="m-lead">Reduce la lista de la izquierda a lo que quieres mostrar. Pulsa una jugada para verla.</p>

<h2 id="list">La lista de jugadas</h2>
<p>Cada fila es una jugada del DVW: set, tanteo, equipo, número y nombre, dirección del balón (↑↓), fundamento y evaluación, y la combinación o las zonas del ataque.</p>
<ul class="dots">
  <li>Al pulsar una fila se reproduce desde un poco antes (el rango se repite).</li>
  <li><kbd>↑</kbd> <kbd>↓</kbd> cambia de jugada, <kbd>Space</kbd> reproduce y pausa, <kbd>←</kbd> <kbd>→</kbd> retrocede y avanza, <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> mueve un fotograma.</li>
  <li><b>1–6</b>, a la derecha, agregan la jugada a la escena (<a href="05-scene.html">capítulo 5</a>).</li>
  <li>Un punto junto al número de set indica que la jugada está en alguna escena del proyecto. Deja el ratón sobre la fila para ver en qué escenas y videos.</li>
</ul>

<h2 id="filter">Filtros</h2>
''' + shot('filter', 'Los filtros reducen la lista por equipo, fundamento y evaluación.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Filtro</th><th>Cómo se usa</th></tr></thead>
  <tbody>
    <tr><td>Partidos</td><td>La casilla superior elige todos o uno. <span class="ui">Más antiguos primero</span> y <span class="ui">Más recientes primero</span> cambian el orden.</td></tr>
    <tr><td>Equipo</td><td>Todos, nuestro equipo (el analizado) o el rival.</td></tr>
    <tr><td>Recorte</td><td>La duración del clip. <b>Alrededor de la jugada</b> va de unos segundos antes a unos después; <b>Hasta el fin del rally</b> llega al final del rally. <b>De corrido</b> reproduce rally por rally desde el saque.</td></tr>
    <tr><td>Dirección</td><td>Si el balón sube o baja en la pantalla. Requiere la cancha ajustada.</td></tr>
    <tr><td>Jugador</td><td>Uno o varios.</td></tr>
    <tr><td>Fundamento</td><td>Serve, Reception, Attack, Block, Dig, Set. Los que quieras.</td></tr>
    <tr><td>Evaluación</td><td># + ! - / =. Con un fundamento elegido se muestra su significado.</td></tr>
    <tr><td>Situación del partido</td><td>Set, marcador, rotación, rotación rival, jugadores en cancha, fase (desde recepción o transición) y evaluación de la recepción. <b>Marcador</b> (0–9, 10–19, 20–) usa los puntos del equipo que va ganando antes del rally. <b>En cancha</b> deja las jugadas en que el jugador elegido está en la cancha (en cualquier sitio, delantero o zaguero). Varios jugadores en una fila significa que basta con uno de ellos; cada fila que agregues con <span class="ui">+ Añadir condición</span> también debe cumplirse (por ejemplo, A delantero y B zaguero).</td></tr>
    <tr><td>Jugadas alrededor</td><td>Fundamento, evaluación y equipo de la jugada justo antes o después en el rally. Se salta tu propia colocación (por ejemplo, ataques tras recepción). Para buscar las colocaciones, elige Set en Fundamento.</td></tr>
    <tr><td>Detalles</td><td>Tempo, combinación (de ataque y llamadas del colocador), tipo de golpe y zonas.</td></tr>
    <tr><td>Búsqueda detallada</td><td>Escribir números y códigos como texto corto (<a href="#query">se explica abajo</a>).</td></tr>
  </tbody>
</table></div>
<p>Un filtro sin nada elegido significa todo. Debajo se ve cuántas jugadas coinciden del total.</p>
<ul class="dots">
  <li><span class="ui">Borrar filtros</span> los quita todos.</li>
  <li><span class="ui">+ Guardar condiciones</span> guarda los filtros con un nombre; púlsalo para volver a ellos.</li>
  <li><span class="ui">Añadir resultados a un marcador…</span> mete todas las jugadas encontradas en el marcador que elijas.</li>
</ul>

<h2 id="query">Búsqueda detallada</h2>
<p>Abre <span class="ui">Búsqueda detallada (posesión, rally, jugada)</span> bajo los filtros para escribir condiciones como texto corto. Aparecen sugerencias mientras escribes: elige con <kbd>↑</kbd> <kbd>↓</kbd> y pulsa <kbd>Enter</kbd>. Cada condición queda como una etiqueta; púlsala para quitarla. Un texto con dos significados ofrece ambos: comprueba lo que dice la etiqueta. Da igual mayúsculas o minúsculas.</p>

<h3 id="query-who">Equipo y número</h3>
<p><kbd>*</kbd> es el equipo analizado y <kbd>a</kbd> el rival, hayan jugado de local o de visitante. (Si no se conoce el equipo analizado, * es el local y a el visitante, como en el DVW.) Un número se entiende como jugador cuando algún partido buscado tiene un jugador con él.</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Escribe</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td><kbd>*17</kbd></td><td>Todas las jugadas del 17 del equipo analizado</td></tr>
    <tr><td><kbd>a17PV</kbd></td><td>El 17 rival, combinación PV</td></tr>
    <tr><td><kbd>a17PV#</kbd></td><td>De esas, las evaluadas #</td></tr>
    <tr><td><kbd>*5R=</kbd></td><td>Errores de recepción del 5 del equipo analizado</td></tr>
    <tr><td><kbd>aKB</kbd></td><td>Colocaciones rivales con la llamada KB</td></tr>
    <tr><td><kbd>aS</kbd></td><td>Saques del rival</td></tr>
  </tbody>
</table></div>
<p>Con varios rivales, <kbd>a17</kbd> encuentra el 17 de cualquiera de ellos.</p>

<h3 id="query-play">Fundamento, evaluación, combinación y zonas</h3>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Escribe</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td><kbd>S</kbd> <kbd>R</kbd> <kbd>E</kbd> <kbd>A</kbd> <kbd>D</kbd> <kbd>B</kbd> <kbd>F</kbd></td><td>Saque, recepción, colocación, ataque, defensa, bloqueo, freeball</td></tr>
    <tr><td><kbd>R#</kbd></td><td>Una evaluación (# + ! - / =)</td></tr>
    <tr><td><kbd>PV#+</kbd> <kbd>aS=/</kbd></td><td>Varias evaluaciones a la vez; vale cualquiera</td></tr>
    <tr><td><kbd>AH</kbd> <kbd>*80AH#</kbd></td><td>La letra tras el fundamento es el tipo de balón (H M Q T U N O, como el filtro Tempo). AH es un ataque de balón alto</td></tr>
    <tr><td><kbd>X5</kbd> <kbd>KB</kbd></td><td>Combinación de ataque, llamada del colocador</td></tr>
    <tr><td><kbd>KBF</kbd></td><td>Llamada y atacante objetivo: F es la zona 4, B las zonas 2/1, C la zona 3, P el pipe, S el colocador</td></tr>
    <tr><td><kbd>A40</kbd> <kbd>A4</kbd></td><td>Zonas. Dos cifras son inicio y final, 0 es cualquiera (A40: ataques desde la zona 4). Una cifra es el final (A4: hacia la zona 4)</td></tr>
  </tbody>
</table></div>

<h3 id="query-comma">Tras una coma: rotación y recepción</h3>
<p>Una coma (o un punto y coma, <kbd>;</kbd>) agrega una condición de rotación o de recepción. La rotación va de <kbd>Z1</kbd> a <kbd>Z6</kbd> (la zona donde está el colocador). Varios dígitos son cualquiera de esas rotaciones (<kbd>Z165</kbd> es Z1, Z6 o Z5).</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Escribe</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td><kbd>a17PV,Z1</kbd></td><td>El 17 rival, PV, con el equipo que golpea (aquí el rival) en Z1</td></tr>
    <tr><td><kbd>a17PV,*Z1</kbd></td><td>Lo mismo, con el equipo analizado en Z1</td></tr>
    <tr><td><kbd>aZ1</kbd></td><td>Jugadas de ambos equipos mientras el rival está en Z1</td></tr>
    <tr><td><kbd>*KA;aZ165</kbd></td><td>La llamada del colocador KA del equipo analizado mientras el rival está en Z1, Z6 o Z5</td></tr>
    <tr><td><kbd>*Z12345</kbd></td><td>Jugadas mientras el equipo analizado está en cualquier rotación menos Z6</td></tr>
    <tr><td><kbd>*80A,R#+</kbd></td><td>Ataques del 80 del equipo analizado tras una recepción # o +</td></tr>
    <tr><td><kbd>aKBF,R-,*Z4</kbd></td><td>Combinado: el KBF rival tras una recepción -, con el equipo analizado en Z4</td></tr>
  </tbody>
</table></div>
<p>La condición de recepción abarca solo el ataque que sigue a esa recepción, no la transición. <kbd>R#+</kbd> solo busca las recepciones mismas.</p>

<h3 id="query-rows">Combinar con las jugadas de alrededor</h3>
<p>Varias etiquetas en una fila deben cumplirse en una misma jugada. Las tres opciones bajo la fila cambian cómo busca.</p>
<ul class="dots">
  <li><b>Coincide / No coincide</b>: si la condición está o no.</li>
  <li><b>Igual / Anterior / Siguiente</b>: dónde mirar.</li>
  <li><b>Jugada / Posesión / Rally</b>: la unidad. Una posesión son las jugadas seguidas de un equipo hasta que el balón pasa al otro lado. Con Rally puedes elegir mismo equipo, rival o cualquiera (no aparece si una etiqueta nombra un equipo).</li>
</ul>
<p>Al escribir un número en la primera fila, la unidad pasa a Jugada y se ven solo las jugadas de ese jugador. Cámbiala a Posesión o Rally para ver el contexto. <span class="ui">+ Añadir condición</span> agrega una fila; las jugadas deben cumplir todas.</p>

<h2 id="code">Corregir códigos</h2>
<p>Los errores de scouting, como una evaluación o un jugador equivocado, se corrigen en la app. Lo más rápido es elegir la jugada y pulsar <kbd>Enter</kbd>: el código se abre en una línea; edítalo y pulsa <kbd>Enter</kbd> para guardar y abrir la siguiente. <kbd>↑</kbd> <kbd>↓</kbd> cambia de jugada (guardando) y <kbd>Esc</kbd> cierra. Para elegir cada parte de una lista, o borrar o agregar jugadas, haz <b>clic derecho</b> en la fila, abre <span class="ui">Corregir el código</span>, elige jugador, fundamento, tipo, evaluación, combinación y zonas, o edita el código, y pulsa <span class="ui">Guardar</span>.</p>
<ul class="dots">
  <li>Las jugadas corregidas quedan marcadas: ✎ código, ⌖ puntos, ＋ agregada. Filtros, reportes, diapositivas y vistas usan los códigos corregidos.</li>
  <li>En un partido con correcciones aparecen <span class="ui">Solo jugadas corregidas</span> y <span class="ui">Mostrar jugadas eliminadas</span> sobre la lista.</li>
  <li>Las correcciones se guardan en la biblioteca; el archivo de scouting no cambia. <span class="ui">Volver al código del archivo</span> las deshace.</li>
  <li>Si luego reemplazas el archivo y el código de esa línea cambió, la corrección no se usa.</li>
</ul>
<h3>Corregir dónde se golpeó y dónde cayó</h3>
<p>También puedes corregir los puntos inicial y final de una jugada. Las vistas sobre la cancha usan los puntos corregidos.</p>
<ul class="dots">
  <li><b>Sobre el video</b>: elige la jugada, pulsa <span class="ui">Corregir los puntos en la cancha</span> en la pestaña <span class="ui">Corregir datos</span> y arrastra del inicio al final sobre la cancha. Los puntos actuales salen en verde (inicio) y rojo (final); arrastra uno o traza una línea nueva. <kbd>Esc</kbd> termina. Requiere la cancha ajustada.</li>
  <li><b>En un diagrama</b>: arrastra igual en la ventana <span class="ui">Corregir el código</span>, o con <span class="ui">Corregir en un diagrama de cancha…</span>. El equipo de la jugada queda abajo.</li>
</ul>
<p>En saques y ataques, si la zona del punto no coincide con la del código, <span class="ui">Ajustar también las zonas</span> adapta el código a los puntos.</p>
<p><span class="ui">Borrar los puntos</span> los quita y <span class="ui">Volver a los puntos del archivo</span> los restaura. Las líneas de recepción y defensa se dibujan con los puntos del saque o ataque rival.</p>
<h3>Borrar y agregar jugadas</h3>
<p><span class="ui">Eliminar esta jugada</span> quita una jugada anotada por error, sin preguntar; puedes deshacer desde el aviso o con <kbd>Ctrl</kbd> + <kbd>Z</kbd>. Más tarde, activa <span class="ui">Mostrar jugadas eliminadas</span> y haz clic derecho en la fila atenuada. El clip de una jugada borrada deja de reproducirse.</p>
<p><span class="ui">Agregar una jugada después…</span> inserta una jugada olvidada. Su tiempo empieza en la posición del video o un segundo después de la anterior; <span class="ui">Posición actual</span> toma la del video y <span class="ui">−1f</span> <span class="ui">+1f</span> avanzan por fotogramas.</p>
<h3>Exportar el archivo de scouting corregido</h3>
<p><span class="ui">Correcciones de este partido y exportación…</span> muestra las correcciones, que puedes deshacer una a una o todas.</p>
<ul class="dots">
  <li><span class="ui">Exportar como DVW…</span> crea un .dvw nuevo con las correcciones, aparte del original. DataVolley puede abrirlo.</li>
  <li><span class="ui">Exportar como VSM…</span> sirve para partidos importados de un .vsm de VolleyStation.</li>
</ul>
<p>El archivo original nunca se sobrescribe.</p>

<h2 id="check">Revisar los datos</h2>
<p><b>Revisar los datos</b>, al final de la pestaña <span class="ui">Corregir datos</span>, busca en el scouting del partido jugadas que quizá se registraron mal. No mira el video: muestra lo que no encaja con las reglas del voleibol o con las jugadas de antes y después.</p>
<ul class="dots">
  <li>Saque de un jugador fuera del orden de saque</li>
  <li>Cuarto toque del mismo equipo, o dos toques seguidos del mismo jugador</li>
  <li>Un zaguero que bloquea o ataca desde delante</li>
  <li>Un rally cuya última jugada no coincide con el equipo que anotó, o no lo termina</li>
  <li>Un tiempo anterior al de la jugada previa</li>
</ul>
<ol class="m-steps">
  <li>Elige una jugada, abre la pestaña <span class="ui">Corregir datos</span> y pulsa <span class="ui">Abrir la lista</span>.</li>
  <li>Pulsa una fila para ver la jugada en el video.</li>
  <li>Si está mal, pulsa <span class="ui">Corregir…</span> para corregir el código. Si es el tiempo, mueve la línea roja de «Esta jugada», arriba.</li>
  <li>Si está bien, <span class="ui">Correcta</span> la quita de la lista. Puedes recuperarla después.</li>
</ol>
<p>La lista se vuelve a calcular tras cada corrección. También pueden salir jugadas correctas, como un rally que terminó por decisión del árbitro. En partidos con todas las jugadas registradas en el lado local solo se revisan los tiempos.</p>
'''

    B['05-scene.html'] = '''
<h1>5. Escenas y videos</h1>
<p class="m-lead">Mete jugadas en una escena, agrúpalas por marcador, ordena las escenas en un video y exporta un MP4.</p>

<h2 id="scene">Agregar jugadas a una escena</h2>
<ol class="m-steps">
  <li>La primera vez, pulsa <span class="ui">Crear un video</span> y <span class="ui">Crear una escena</span> a la derecha.</li>
  <li>Pulsa <b>1–6</b> en una jugada para agregarla a la escena con ese marcador. También puedes elegir la fila y pulsar <kbd>1</kbd>–<kbd>6</kbd>.</li>
  <li>La escena, a la derecha, lista los clips por marcador.</li>
</ol>
''' + shot('scene', 'Ataques agregados con dos marcadores. Sobre el video aparecen el marcador de puntos, el nombre y la trayectoria.') + '''
<ul class="dots">
  <li>Pulsa el mismo número otra vez para quitarlo; <kbd>0</kbd> quita todos. Una jugada puede tener varios marcadores.</li>
  <li>Pulsa el nombre de un marcador para cambiarlo. Sale en su tarjeta de título.</li>
  <li>Arrastra ⠿ para cambiar el orden de clips y marcadores.</li>
  <li>Los clips <b>sin marcador</b> no se reproducen ni se exportan.</li>
  <li><kbd>D</kbd> <kbd>F</kbd> pasa al clip anterior o siguiente.</li>
</ul>

<h2 id="clip">Cambiar la duración de un clip</h2>
<p>Al elegir un clip, su rango aparece en la pestaña <span class="ui">Clips</span>. Arrastra los extremos de la barra o escribe los segundos IN y OUT, relativos al momento de la jugada. <kbd>[</kbd> <kbd>]</kbd> fijan IN y OUT en la posición actual. <span class="ui">+ Lento</span> y <span class="ui">+ Pausa</span> ralentizan o detienen una parte.</p>

<h2 id="video">Ordenar escenas en un video</h2>
<ol class="m-steps">
  <li>Abre la pestaña <span class="ui">Video</span> de la derecha.</li>
  <li>Crea otra escena con <span class="ui">+ Nueva escena</span>, o agrega una con <span class="ui">Agregar una escena existente</span>.</li>
  <li>Arrastra para ordenar. <span class="ui">Tarjeta</span> activa o quita la tarjeta de título de la escena.</li>
</ol>
<p>Una escena puede estar en varios videos. Si la editas, cambian todos.</p>

<h2 id="export">Exportar un MP4</h2>
''' + shot('export', 'La pestaña Exportar: todo, una escena o un marcador.', narrow=True) + '''
<ol class="m-steps">
  <li>Abre la pestaña <span class="ui">Exportar</span>.</li>
  <li>Elige qué exportar: <span class="ui">Exportar todo</span>, una escena o un marcador.</li>
  <li>Pulsa <span class="ui">Exportar a MP4</span> y elige dónde guardar.</li>
</ol>
<ul class="dots">
  <li>Lo que ves sobre el video (cuadrícula, zonas, gráficos, distribución…) sale también en la exportación.</li>
  <li>Fundidos, tarjetas y aspecto del marcador y los rótulos se cambian en <span class="ui">Configuración del video</span> (<a href="10-export.html">capítulo 10</a>).</li>
  <li><span class="ui">Exportar también los capítulos de YouTube</span> crea un archivo de texto con capítulos junto al MP4.</li>
  <li>Para exportar hay que tener sesión (prueba o suscripción).</li>
</ul>
<div class="m-note">
  <p>Ya tienes tu primer video. Para agregar objetos y texto, ve al <a href="06-draw.html">capítulo 6</a>; para datos sobre la cancha, al <a href="07-court.html">capítulo 7</a>.</p>
</div>
'''

    B['06-draw.html'] = '''
<h1>6. Dibujar sobre el video</h1>
<p class="m-lead">Dibuja titulares, flechas, círculos, texto e imágenes en un clip, decide cuándo aparecen y agrega cámara lenta o pausas.</p>
''' + site_shot('finish-annotate.jpg', 'Un ataque con titular, un círculo en el bloqueo doble, una flecha al espacio libre y una nota.') + '''
<h2 id="tools">Herramientas de dibujo</h2>
<p>Elige un clip de una escena, abre la pestaña <span class="ui">Objetos</span>, elige una herramienta y arrastra sobre el video.</p>
''' + shot('objects', 'La pestaña Objetos: las herramientas arriba y el estilo del próximo objeto abajo.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Herramienta</th><th>Tecla</th><th>Cómo se usa</th></tr></thead>
  <tbody>
    <tr><td>Seleccionar</td><td><kbd>V</kbd></td><td>Elige y mueve objetos; cambia el tamaño con los tiradores. <kbd>Shift</kbd> + clic elige varios.</td></tr>
    <tr><td>Texto</td><td><kbd>T</kbd></td><td>Haz clic y escribe. <kbd>Alt</kbd> + <kbd>Enter</kbd> salta de línea.</td></tr>
    <tr><td>Flecha, flecha curva</td><td><kbd>A</kbd></td><td>Arrastra del inicio al final. Con <kbd>Shift</kbd> sale vertical u horizontal. La curva se dobla con el punto azul.</td></tr>
    <tr><td>Círculo, rectángulo, triángulo</td><td><kbd>C</kbd> <kbd>R</kbd> <kbd>G</kbd></td><td>Arrastra para dibujar. El triángulo sirve para mostrar las direcciones posibles desde el golpeo.</td></tr>
    <tr><td>Polilínea, polígono</td><td><kbd>L</kbd> <kbd>P</kbd></td><td>Clic para poner puntos; doble clic o <kbd>Enter</kbd> para terminar. <kbd>Shift</kbd> mantiene la línea recta; <kbd>Backspace</kbd> quita el último punto.</td></tr>
    <tr><td>A mano alzada</td><td></td><td>Dibuja la línea que arrastras.</td></tr>
    <tr><td>Números en círculo</td><td></td><td>Cada clic pone el número siguiente.</td></tr>
    <tr><td>Rectángulo y cilindro en la cancha</td><td></td><td>Se colocan en el suelo con la perspectiva de la cancha. Requieren la cancha ajustada.</td></tr>
    <tr><td>Imagen / PDF</td><td></td><td>Pone una imagen, o la primera página de un PDF, sobre el video.</td></tr>
    <tr><td>Pintar zonas</td><td></td><td>Elige zonas (9 u 81 casillas) en una cancha pequeña y píntalas en el video.</td></tr>
  </tbody>
</table></div>
<p>El estilo (color, grosor y tipo de línea, puntas, relleno, color y tamaño del texto, negrita, contorno, recuadro) se puede fijar antes de dibujar o cambiar después. <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>V</kbd> copia objetos y <kbd>Ctrl</kbd> + <kbd>Z</kbd> deshace.</p>

<h2 id="arrange">Alinear objetos</h2>
<p>Con objetos elegidos aparece <b>Organizar</b> junto al estilo, también en tarjetas y diapositivas. Los objetos agrupados se mueven como uno.</p>
<ul class="dots">
  <li><b>Alinear</b>: elige varios y pulsa izquierda, centro, derecha, arriba, medio o abajo. Uno solo se alinea con la imagen.</li>
  <li><b>Distribuir</b>: con tres o más, repártelos a distancias iguales; los de los extremos no se mueven.</li>
  <li><b>Centrar en la imagen</b>: lleva la selección al medio sin cambiar su disposición.</li>
  <li><b>Guías inteligentes</b>: al arrastrar, se ajustan a bordes y centros de otros objetos y de la imagen, con una línea rosa. Con <kbd>Alt</kbd> se mueve libremente.</li>
</ul>

<h2 id="headline">Titular</h2>
<p>El texto de la casilla <b>Titular</b> aparece grande arriba en el centro: la idea principal del clip.</p>

<h2 id="time">Tiempos y movimiento</h2>
<ul class="dots">
  <li>La barra <b>Tiempo en pantalla</b> muestra cuándo aparece y desaparece el objeto elegido; arrastra sus extremos.</li>
  <li><b>Aparecer</b> fija cuánto tarda en fundirse; <b>Animación de trazo</b> dibuja líneas y círculos progresivamente.</li>
  <li><b>Énfasis</b> (pulso, parpadeo, onda) llama la atención mientras se muestra.</li>
  <li><b>Se muestra en</b> elige solo este clip, o todos los clips del marcador, la escena o el video.</li>
</ul>

<h2 id="slow">Cámara lenta y pausas</h2>
<p>En la pestaña <span class="ui">Clips</span>, pulsa <span class="ui">+ Lento</span> o <span class="ui">+ Pausa</span> en el momento deseado. Lento reproduce un segundo a media velocidad; la pausa congela la imagen dos segundos. El rango, la velocidad y la duración se cambian abajo. Muestra objetos durante la pausa para tener tiempo de explicar.</p>

<h2 id="cards">Tarjetas de título</h2>
''' + site_shot('finish-card.jpg', 'Una tarjeta de título al inicio de un marcador.') + '''
<p>Pueden abrir el video, cada escena y cada marcador; los interruptores <span class="ui">Tarjeta</span> las activan. Abre una con ⚙ para editar el texto, la posición y el tamaño del título, y los objetos (los logos se agregan como objetos). La misma disposición se puede copiar a las otras tarjetas.</p>

<h2 id="slides">Agregar diapositivas</h2>
<p>Puedes poner diapositivas explicativas entre clips con clic derecho en un clip de la escena o en el título de un marcador.</p>
<ul class="dots">
  <li><span class="ui">+ Pantalla a diapositiva</span> (pestaña Clips): una diapositiva con el fotograma actual de fondo, para dibujar.</li>
  <li><span class="ui">Diapositiva en blanco</span>: fondo liso con el color de las tarjetas.</li>
  <li><span class="ui">Cargar PDF / imágenes</span>: una diapositiva por página, por ejemplo de un PowerPoint guardado en PDF. Un PDF corregido se puede volver a cargar.</li>
</ul>

<h2 id="palette">Paleta</h2>
<p>Elige un conjunto de objetos que uses a menudo y pulsa <span class="ui">Guardar selección</span>: queda en la paleta de abajo a la derecha, disponible en otros proyectos.</p>
<p>✎, a la derecha de la barra de reproducción, es el <b>modo edición</b>: guarda las columnas laterales y muestra más grandes el video y su edición. Ahí la paleta se abre con el botón junto a ✎. Pulsa ✎ otra vez para volver.</p>
'''

    B['07-court.html'] = '''
<h1>7. Vistas sobre la cancha</h1>
<p class="m-lead">Las posiciones del archivo de scouting se pueden dibujar sobre la cancha del video. El marcador y los nombres de los jugadores se ponen y se quitan en el mismo lugar: la pestaña <span class="ui">Mostrar</span>, debajo del video.</p>
''' + shot('view-tab', 'Esta jugada, en la pestaña Mostrar. Los dibujos con ✓ están ahora en el video.', narrow=True) + '''
<h2 id="use">Mostrar y quitar</h2>
<p>Todo lo que puedes mostrar es un dibujo pequeño, en tres grupos: <span class="ui">Datos del partido</span>, <span class="ui">Esta jugada</span> y <span class="ui">Tendencias del jugador</span>. El número junto al grupo indica cuántos elementos están en el video.</p>
<ol class="m-steps">
  <li>Haz clic en un dibujo para mostrarlo en el video. Aparece un ✓.</li>
  <li>Su configuración sale a la derecha. Lo que se usa poco está plegado en <span class="ui">Más ajustes</span>.</li>
  <li>Para quitarlo, haz clic en el ✓ del dibujo o en <span class="ui">Quitar</span>, a la derecha.</li>
</ol>
<p>Con la pestaña Mostrar abierta, también puedes elegir un elemento haciendo clic en él en el video.</p>

<h3 id="scope">Cambiar un solo clip</h3>
<p>Normalmente un cambio vale para todos los clips del video. Para cambiar uno solo, haz el cambio y elige <span class="ui">Solo este clip</span> en "El cambio se aplica a", a la derecha. Si el clip está en un marcador, abre <span class="ui">Otro alcance</span> para elegir <span class="ui">Todos los clips de este marcador</span>.</p>
<p>Puedes elegir el alcance de la onda de caída, del detalle de De dónde a dónde y de las tendencias del jugador (salvo Evaluación por toque y Cifras por zona). El marcador de puntos y el rótulo del jugador se pueden ocultar en un clip. Lo demás es igual en todos los clips.</p>
<p><span class="ui">Quitar el aspecto propio de este clip</span> devuelve las vistas de la cancha de ese clip a la configuración del video.</p>

<h2 id="prepare">Preparación de la cancha</h2>
<p>Esta jugada y Tendencias del jugador necesitan un partido con la cuadrícula ajustada. Se ajusta en <span class="ui">Preparación de la cancha</span>, plegada al final de la pestaña Mostrar. Una vez ajustada en un partido, casi no se necesita.</p>
<p>Ajusta aquí las esquinas y el <b>Equipo cercano (set 1)</b> (<a href="03-project.html#court">capítulo 3</a>).</p>

<h2 id="auto">Datos del partido</h2>
<p>El marcador, los rótulos y lo demás que va encima de la imagen. Funcionan también sin ajustar la cancha.</p>
<ul class="dots">
  <li><b>Marcador de puntos</b>: puntos y sets antes del rally. Nuestro equipo a la izquierda.</li>
  <li><b>Rótulo del jugador</b>: número, nombre, fundamento y evaluación. El nombre se puede reescribir para todos los videos, este video o este clip.</li>
  <li><b>Cifras del jugador</b>: números como su porcentaje de puntos y de errores.</li>
  <li><b>Velocidad de saque</b>: marca el golpe del saque y el toque del receptor en la pestaña <span class="ui">Corregir datos</span> para ver la velocidad media.</li>
  <li><b>Evolución del marcador</b>: qué equipo ganó cada uno de los últimos 10 puntos.</li>
  <li><b>Rotación</b>: los seis jugadores de cada equipo en una cancha pequeña, el cercano abajo.</li>
  <li><b>Prob. victoria</b>: la probabilidad de que el equipo analizado gane el set, con una cifra y una línea que se mueven en cada toque. Si eliges la posición <span class="ui">Parte inferior, a todo el ancho (monitor)</span>, en su lugar sale la línea de todo el set en la parte baja de la imagen, con una línea vertical en el momento actual. Con el monitor, marca <span class="ui">Mostrar el cambio junto a la jugada</span> en <span class="ui">Más ajustes</span> para ver cada cambio sobre el jugador que tocó el balón (en partidos con la cuadrícula ajustada). El <a href="08-data.html#winprob">capítulo 8</a> explica las cifras.</li>
  <li><b>Número del clip</b>: el lugar del clip en su marcador, como 2 / 5.</li>
  <li><b>Nombre del marcador</b>: el nombre que le diste al marcador, durante todo el clip.</li>
</ul>
<p>Elige un dibujo para cambiar su posición y tamaño a la derecha. El diseño y los colores se cambian en <span class="ui">Configuración del video</span> (<a href="10-export.html">capítulo 10</a>).</p>

<h2 id="one">Esta jugada</h2>
<p>Lo que se dibuja en la cancha para la jugada elegida en la lista o la escena. Solo aparece lo que sirve para esa jugada.</p>
<ul class="dots">
  <li><b>De dónde a dónde</b>: zona inicial en verde y final en rojo, unidas por una flecha. Con <b>Detalle</b> puedes pasar a subzonas o a los puntos marcados por el scout. En <span class="ui">Más ajustes</span> eliges si tras la caída sale un icono del resultado (estrella para punto, cruz para error, escudo para bloqueado) y si la trayectoria toma el color del resultado.</li>
  <li><b>Onda de caída</b>: un efecto, como una onda, donde cae el saque o el ataque. Si no coincide con el balón del video, ajusta los segundos en <span class="ui">Más ajustes</span>.</li>
  <li><b>Acercarse al jugador</b>: acerca la imagen solo alrededor de su toque. El marcador y el rótulo mantienen su tamaño.</li>
  <li><b>Trayectoria de la colocación</b>: con una colocación o un ataque elegidos, el balón real de la colocación, repetido a lo largo de su trayectoria. Tarda unos segundos en aparecer y no funciona si la cámara se mueve.</li>
  <li><b>Posición de la colocación</b>: con un ataque elegido, una S donde se hizo la colocación anterior.</li>
  <li><b>Símbolo de evaluación</b>: con una recepción o defensa elegida, su símbolo (# + ! − / =) en color sobre donde se tocó, durante unos 3 segundos desde el toque.</li>
  <li><b>Cuadrícula</b>: líneas que dividen la cancha en zonas. Puedes cambiar el alcance (cancha entera, mitad superior o inferior), la intensidad, el color y el grosor.</li>
  <li><b>Zonas de evaluación de la recepción</b>: colores en el suelo que indican dónde un pase es # y dónde es +. Se definen en <span class="ui">Zonas de recepción</span>, en la configuración.</li>
</ul>
''' + site_shot('court-zone.jpg', 'Zona inicial (verde) y final (rojo) de un ataque, unidas por una flecha.') + site_shot('court-flight.jpg', 'La trayectoria de un ataque desde la altura de golpeo hasta la caída.') + '''
<h2 id="all">Tendencias del jugador</h2>
<p>Las jugadas de todos los partidos del jugador de la jugada elegida, dibujadas juntas. Saque, ataque, colocación, y recepción y defensa guardan su propia configuración. Cuando hay algo puesto, debajo de los dibujos aparece <b>Jugadas</b>: elige todos los partidos, solo este partido, escena, marcador o rally, o solo los resultados de la búsqueda.</p>
''' + shot('view-tendencies', 'Tendencias del jugador con el mapa de calor puesto. Hay un ataque elegido, así que aparece lo que sirve para un ataque.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Vista</th><th>Jugada elegida</th><th>Qué muestra</th></tr></thead>
  <tbody>
    <tr><td>Mapa de calor</td><td>Saque, ataque</td><td>Dónde cae más el balón, en color. Haz clic en él en el video para listar las cinco más cercanas.</td></tr>
    <tr><td>Trayectorias de saque</td><td>Saque</td><td>Todos sus saques vuelan junto al elegido.</td></tr>
    <tr><td>Puntos de caída</td><td>Saque, ataque</td><td>Cada caída como un punto. Haz clic en uno para ir a esa jugada.</td></tr>
    <tr><td>Porcentaje por dirección</td><td>Ataque</td><td>Cinco direcciones desde el punto de golpeo, con el porcentaje de cada una. Cuenta las jugadas con el mismo código de ataque.</td></tr>
    <tr><td>Gráfico de trayectorias</td><td>Saque, ataque</td><td>Sus direcciones vistas desde arriba, coloreadas por resultado, en una esquina.</td></tr>
    <tr><td>Gráfico de distribución</td><td>Ataque, colocación</td><td>A quién colocó ese colocador en esta rotación, en un gráfico en una esquina.</td></tr>
    <tr><td>Distribución en la cancha</td><td>Ataque, colocación</td><td>La misma distribución, dibujada sobre la cancha.</td></tr>
    <tr><td>Evaluación por toque</td><td>Recepción, defensa</td><td>Las recepciones (defensas) del jugador de todos los partidos, con su símbolo de evaluación donde se tocaron.</td></tr>
    <tr><td>Cifras por zona</td><td>Recepción, defensa</td><td>Por zona, el porcentaje de # y + y el número de cada símbolo, en el suelo: más verde, mayor porcentaje; más rojo, menor. Las recepciones se dividen por <b>Donde se jugó</b> (zonas fuertes y débiles) o <b>De dónde vino</b> (en el lado del rival). Las defensas van siempre por donde se jugaron.</td></tr>
  </tbody>
</table></div>
<p>Evaluación por toque y Cifras por zona se pueden filtrar más junto a Jugadas. Recepciones por tipo de <b>saque</b> (en salto, salto flotante, flotante); defensas por <b>toque de bloqueo</b> (excluidas normalmente; o incluidas, o solo con toque) y por el <b>golpe del ataque</b> (fuertes, o suaves y fintas). Un toque de bloqueo es el bloqueo propio registrado justo antes de la defensa.</p>
<p>Para quitarlas todas a la vez, haz clic en <span class="ui">Quitar todas las tendencias de este jugador</span>.</p>
''' + site_shot('court-serve.jpg', 'Los saques de un jugador con un mapa de calor de las caídas.') + site_shot('court-cones.jpg', 'Cinco direcciones desde el golpeo de un atacante, con sus porcentajes.') + '''
<h2 id="save">Guardar y exportar</h2>
<p>Lo que ves sobre el video sale igual en la exportación.</p>
<p>La configuración de la pestaña Mostrar se guarda con cada video.</p>
'''

    B['08-data.html'] = '''
<h1>8. Diapositivas de datos y reportes</h1>
<p class="m-lead">Además de video, puedes sacar cifras de los partidos del proyecto. Las diapositivas de datos entran en un video o se exportan como PNG, PDF o PowerPoint.</p>

<h2 id="slides">Diapositivas de datos</h2>
<p>Pulsa <span class="ui">Crear</span> → <span class="ui">Crear una diapositiva de datos</span> arriba, elige tipo, equipo y jugadores, y pulsa <span class="ui">Crear</span>. La diapositiva entra en el marcador elegido o pasa a ser la tarjeta de una escena.</p>
''' + shot('board', 'La ventana de diapositivas de datos, con una vista previa.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Tipo</th><th>Qué muestra</th></tr></thead>
  <tbody>
    <tr><td>Saque, ataque</td><td>Un gráfico de direcciones por jugador, con porcentajes de break, error y punto.</td></tr>
    <tr><td>Colocación</td><td>Adónde fueron las colocaciones, según la calidad de recepción y la llamada; o el side-out por rotación.</td></tr>
    <tr><td>Rotación</td><td>Una diapositiva por rotación: formación, conos de los atacantes principales y reparto del ataque.</td></tr>
    <tr><td>Comparación de equipos</td><td>Los equipos de dos proyectos lado a lado en side-out, break, ataque, saque, recepción, etc.</td></tr>
    <tr><td>Estadísticas de jugadores</td><td>Cifras básicas de saque, ataque y recepción por jugador.</td></tr>
  </tbody>
</table></div>
''' + site_shot('slide-rotation.jpg', 'Una diapositiva de rotación.') + site_shot('slide-setter.jpg', 'Una diapositiva del colocador: distribución según recepción y llamada.') + '''
<p>Las fotos vienen de los paquetes de fotos de jugadores. Después puedes mover textos y fotos y agregar flechas y figuras.</p>

<h2 id="preset">Crear desde una plantilla</h2>
''' + site_shot('preset.jpg', 'Crear desde una plantilla: un video de side-out dividido por calidad de recepción.', narrow=True) + '''
<p><span class="ui">Crear</span> → <span class="ui">Crear un video desde una plantilla</span> arma un video completo de un tipo fijo. Elige side-out, saque, bloqueo o ataque y cómo dividirlo (por rotación, jugador, zona, resultado…). Con más partidos, <span class="ui">Rehacer</span> lo reconstruye.</p>

<h2 id="rallycut">Crear un video del partido solo con los rallies</h2>
<p><span class="ui">Crear</span> → <span class="ui">Crear un video del partido solo con los rallies</span> quita el tiempo entre sets, tiempos muertos y rallies, y une todos los rallies en un solo vídeo. Un rally va del saque a la última jugada, con un margen antes y después (al principio, 5 s antes del saque y 7 s después de la última jugada). La imagen no se recodifica, y el vídeo y el archivo de scouting originales no se modifican. El menú «…» en la fila de un vídeo completo de la biblioteca, en la pantalla de inicio, hace lo mismo (ahí puedes elegir <span class="ui">Importar el nuevo video a la biblioteca</span>).</p>
<p>Se guarda en la carpeta de la biblioteca como «nombre del partido_only_Rally.mp4», salvo que elijas otro lugar. Junto al vídeo se guarda un archivo de scouting (.dvw o .vsm) con los tiempos ajustados al vídeo recortado, con los códigos y nombres que corregiste aquí. Con <span class="ui">Añadir el nuevo video a este proyecto como partido</span> marcado, se importa como partido con desfase 0 y conserva la cuadrícula de la pista y la corrección de imagen. En la biblioteca aparece <span class="ui">solo rallies</span> bajo su duración, y su vídeo completo muestra <span class="ui">Con versión de rallies</span>. La biblioteca lo reconoce por el <code>.segments.json</code> junto al vídeo, así que no lo borres. Los cortes caen en fotogramas clave, así que cada rally puede durar un poco más de lo indicado.</p>
<p>Las escenas hechas con el vídeo completo lo siguen usando. Si el proyecto tiene la versión de rallies, elige el partido de origen en la misma ventana y aparece <span class="ui">Mover los clips a la versión de rallies</span>. Pasa todos los clips de ese partido a la versión recortada y ajusta su inicio y fin, los tiempos de los objetos, la cámara lenta y el rango de la distribución de colocación. Los clips cuya jugada no está en el scouting recortado siguen en el vídeo completo y se listan junto con los que incluyen una parte recortada. Ctrl+Z (⌘Z en Mac) lo deshace.</p>

<h2 id="report">Reporte del partido</h2>
''' + site_shot('report-team.jpg', 'Un reporte de equipo de varios partidos.') + '''
<p><span class="ui">Reporte del partido</span> hace un informe A4 de una página de un partido o de todos: puntos, saque, recepción y ataque por jugador y totales. <b>Pulsa una cifra para listar solo esas jugadas.</b> Se puede guardar en PDF.</p>

<h2 id="sheets">Informes</h2>
<p><span class="ui">Crear</span> → <span class="ui">Informes</span> reúne los saques, ataques o rotaciones de un equipo en páginas A4 verticales, con gráficos y cifras. Arriba eliges el tipo, el equipo y los partidos (los que quieras). <span class="ui">Configuración</span>, en esa ventana, cambia los gráficos y las tablas, y <span class="ui">Ayuda</span> explica cómo se cuenta. Se puede guardar en PDF o Excel, y la ventana se vuelve a abrir con el último tipo y la última vista.</p>
<p>La hoja de saque muestra las direcciones de cada jugador, BP%, errores, aces y tipos de saque, con espacio para notas a mano. El porcentaje de saques a cada zona está en la hoja de tablas del Excel. El <b>ángulo de la cancha</b>, en saque y ataque, es 1–3 en perspectiva o plano (2D).</p>
<p>En la hoja de ataque, <span class="ui">Gráficos de OH y OP</span> divide los gráficos de atacantes de punta y opuestos por bloqueador rival, por recepción o por código de ataque. Con <span class="ui">OH/OP: por código de ataque</span>, cada jugador tiene gráficos de los cuatro códigos que más usa. Para cada jugador puedes quitar, ordenar o agregar códigos, o juntar dos o más en un gráfico. El PDF y el Excel salen igual.</p>
<p>La hoja de rotaciones tiene una página para cada una de P1–P6, con los rallies en que saca el rival. Con <span class="ui">Editar posiciones y flechas</span> arrastras a los jugadores y sus carreras. En <span class="ui">Configuración</span> también puedes elegir:</p>
<ul class="dots">
  <li><b>Gráfico</b>: plano, visto desde arriba, o 3D, con la red y los jugadores de pie.</li>
  <li><b>Invertir arriba y abajo</b>: pone abajo al equipo analizado, para un equipo que lee su propia hoja.</li>
  <li><b>Color de la cancha</b>: blanco, cancha oficial, zona delantera más oscura, madera o sombreado por colocaciones (más oscuro donde van más).</li>
</ul>
<p>Hay dos tipos más, que se guardan en PDF. <b>Por jugador</b> es una hoja de los jugadores que elijas. <b>Personalizado</b> parte de una plantilla o de una página en blanco, y ordenas gráficos, tablas y textos como quieras: en <span class="ui">Diseño</span>, arrastra una pieza a otro lugar o a otra página.</p>
<h3 id="season">Ajustes de cada temporada</h3>
<p>En <span class="ui">Configuración</span> → <span class="ui">Temporada</span> puedes dar tus propios nombres a los códigos de ataque; los códigos con el mismo nombre cuentan como un solo ataque. La tabla se crea al importar los partidos (<a href="02-import.html#season">capítulo 2</a>), y puedes editarla o agregar códigos de otros archivos DVW y VSM. Una temporada también puede tener sus propios colores, logos de equipos, posiciones y jugadores agregados o quitados. Lo que no cambies sigue a la biblioteca.</p>

<h2 id="analysis">Análisis</h2>
''' + site_shot('analysis-rotation.jpg', 'La pestaña de rotaciones del análisis.') + '''
<p><span class="ui">Análisis</span> muestra en tablas las cifras del equipo analizado: side-out y break, recepción y ataque, rotaciones, rachas de puntos, probabilidad de victoria, cambios en la distribución de pases y más.</p>
<p id="winprob"><span class="ui">Probabilidad de victoria</span> sigue, toque a toque, la probabilidad de que el equipo analizado gane el set. Se calcula con los tanteos y los resultados de las jugadas de los partidos del proyecto. Elige un partido para ver un gráfico por set y, debajo, las jugadas que más movieron la probabilidad. Pulsa un punto del gráfico o una jugada de la tabla para mostrarla en la lista. No está disponible en partidos con todas las jugadas registradas en el lado local.</p>
<p>Pulsa una cifra de una tabla para listar las jugadas que cuenta. Desde ahí puedes agregarlas a un marcador o crear un video nuevo con <span class="ui">Crear un vídeo con estos resultados</span>.</p>
'''

    B['09-compare.html'] = '''
<h1>9. Videos comparativos</h1>
<p class="m-lead">Pon dos videos lado a lado o uno sobre otro, alinéalos en el mismo instante y compara. Sirve para la técnica o para la misma situación en partidos distintos. Funciona aparte de los proyectos, también con videos sin DVW.</p>
''' + shot('compare', 'Dos jugadas lado a lado, sincronizadas en el mismo instante.') + '''
<h2 id="new">Crear una comparación</h2>
<ol class="m-steps">
  <li>En la pantalla de inicio, abre <span class="ui">Comparar videos</span> y pulsa <span class="ui">Nueva comparación</span>.</li>
  <li>En cada lado, <span class="ui">Elige un video</span> de la biblioteca, o <span class="ui">Elegir un archivo…</span> para un video sin DVW.</li>
  <li>En partidos de la biblioteca, elige una jugada para saltar a ella.</li>
  <li>Lleva ambos al mismo instante (como el golpe del saque) y pulsa <span class="ui">Sincronizar en esta posición</span>.</li>
</ol>
<p>Una vez sincronizados, <span class="ui">Reproducir ambos</span> (<kbd>Space</kbd>) los mueve juntos; <span class="ui">−1f</span> <span class="ui">+1f</span> afina el desfase.</p>

<h2 id="layout">Disposición y zoom</h2>
<ul class="dots">
  <li><b>Lado a lado</b>, <b>Uno sobre otro</b> o <b>Superponer</b>; al superponer, un control fija cuánto se transparenta el segundo.</li>
  <li>Amplía con la rueda del ratón y arrastra para mover. <b>Vincular zoom</b> lo aplica a ambos.</li>
  <li><span class="ui">Igualar escala por la cancha</span> hace coincidir las dos canchas, si son partidos de la biblioteca con la cancha ajustada.</li>
</ul>

<h2 id="save">Guardar y exportar</h2>
<p>Las comparaciones se guardan solas y se reabren desde la lista de <span class="ui">Comparar videos</span>. Si no se pueden guardar, pulsa <span class="ui">Reintentar</span> junto al mensaje. <span class="ui">Exportar MP4</span> crea un MP4 de los segundos alrededor de la posición actual, con el zoom visible. No lleva sonido.</p>
'''

    B['10-export.html'] = '''
<h1>10. La exportación en detalle</h1>
<p class="m-lead">La configuración que define el aspecto del MP4, qué se puede exportar, y cómo exportar diapositivas y reportes. Hay que tener sesión iniciada.</p>

<h2 id="settings">Configuración del video</h2>
<p>Ábrela con ⚙ junto al nombre del video, o con <span class="ui">Configuración del video</span> en la pestaña Exportar. Es propia de cada video y tiene vista previa.</p>
''' + shot('video-settings', 'Configuración del video: diseño, posición y tamaño de las superposiciones.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Elemento</th><th>Qué define</th></tr></thead>
  <tbody>
    <tr><td>Colores</td><td>Colores del marcador, rótulos y tarjetas, comunes a los videos del proyecto.</td></tr>
    <tr><td>Diseño</td><td>Diagonal, Recuadro, Claro o Flotante.</td></tr>
    <tr><td>Marcador de puntos</td><td>Si se muestra, posición, tamaño y número de sets.</td></tr>
    <tr><td>Rótulo del jugador</td><td>Posición, tamaño y cuáles de número, nombre, fundamento, evaluación, estadísticas, porcentaje por tipo y foto. El <b>porcentaje por tipo</b> es cómo se reparten por tipo los ataques o saques del jugador en todos los partidos del proyecto; en la forma de golpear, es el porcentaje entre los ataques del mismo tempo que la jugada en pantalla. En las estadísticas eliges qué partidos se cuentan.</td></tr>
    <tr><td>Velocidad de saque, rotación, probabilidad de victoria</td><td>Posición y tamaño. La probabilidad de victoria también puede ser un monitor en la parte baja de la imagen, con o sin el cambio junto a la jugada (<a href="07-court.html#auto">capítulo 7</a>).</td></tr>
    <tr><td>Tarjetas de título</td><td>Si abren el video, las escenas y los marcadores, y su duración.</td></tr>
    <tr><td>Fundido</td><td>Si clips y tarjetas se funden, y cuánto.</td></tr>
  </tbody>
</table></div>

<h2 id="range">Qué exportar</h2>
<p>Se elige en la pestaña <span class="ui">Exportar</span> (<a href="05-scene.html#export">capítulo 5</a>).</p>
<ul class="dots">
  <li><span class="ui">Exportar todo</span>: el video entero en un MP4.</li>
  <li><span class="ui">Exportar cada escena</span>: un archivo por escena, con su nombre.</li>
  <li><b>Una escena o un marcador</b>.</li>
  <li><b>Un clip</b>: clic derecho y <span class="ui">Exportar solo este clip…</span> (sin tarjeta).</li>
</ul>
<p>Se pregunta antes de sobrescribir un archivo. Si otro programa, como un reproductor, lo tiene abierto, la app lo avisa antes de empezar: ciérralo y vuelve a exportar. Si se abre durante la exportación, el video se guarda con otro nombre, como <code>video (2).mp4</code>. La exportación se puede cancelar, y si cierras la app mientras exporta, pregunta antes.</p>

<h2 id="quality">Calidad</h2>
<p>Normalmente se exporta en 720p. La opción <b>Calidad</b> (720p o 1080p) aparece <b>solo si todos los videos usados son de 1080p o más</b>. En 1080p los archivos pesan más y tardan más.</p>

<h2 id="youtube">Capítulos de YouTube</h2>
<p><span class="ui">Exportar también los capítulos de YouTube</span> crea un .txt con los tiempos de inicio de las escenas junto al MP4. Pégalo en la descripción. YouTube solo muestra capítulos si hay al menos tres, de 10 segundos o más.</p>

<h2 id="slides">Exportar diapositivas y tarjetas</h2>
<p>Abre una diapositiva o tarjeta, pulsa <span class="ui">Exportar</span> y elige el formato.</p>
<ul class="dots">
  <li><span class="ui">Guardar como PNG…</span>: la diapositiva abierta como imagen.</li>
  <li><span class="ui">Guardar como PDF…</span>: las tarjetas y diapositivas de la escena en un PDF.</li>
  <li><span class="ui">Guardar como PowerPoint</span>: las diapositivas elegidas en un archivo, si quieres con objetos que puedas mover allí.</li>
</ul>
<p>El reporte del partido se guarda en PDF desde su ventana (<a href="08-data.html#report">capítulo 8</a>).</p>
'''

    B['player-views.html'] = '''
<h1>11. Vista del jugador</h1>
<p class="m-lead">Crea un video corto de un ataque o una defensa tal como lo vio el jugador. La cámara vuela desde el video del partido hasta los ojos del jugador, muestra las manos del bloqueo y los huecos entre ellas, o el balón que llega, y vuelve al partido.</p>
''' + shot('views-marks', 'Las manos y el balón marcados sobre el video. Abajo a la derecha, lo que vio el atacante.') + '''
<h2 id="open">Abrirla</h2>
<p>Abre un proyecto y pulsa <span class="ui">Vista del jugador</span> arriba. Hay dos pestañas.</p>
<ul class="dots">
  <li><b>Vista del atacante</b>: cómo vio el bloqueo el atacante. El video dura unos 13 segundos.</li>
  <li><b>Vista del defensor</b>: cómo le llegó el balón a quien defendió el ataque. El video dura unos 15 segundos.</li>
</ul>
<p>Elige el partido arriba a la derecha, y el equipo o el jugador encima de la lista. <span class="ui">Volver a editar</span> te lleva de nuevo a la pantalla de edición.</p>
<div class="m-note">
  <p>Funciona con los partidos que tienen ajustadas las esquinas de la cancha (<a href="03-project.html#court">capítulo 3</a>). La posición de la cámara se calcula a partir de las esquinas: si no coinciden, las manos y los jugadores tampoco quedarán en su sitio.</p>
</div>

<h2 id="attack">Vista del atacante</h2>
<ol class="m-steps">
  <li>Elige en la lista un ataque con bloqueo. Si en el scout ese ataque no tiene bloqueadores, la app te avisa.</li>
  <li>Ve al fotograma del golpe. <kbd>←</kbd> <kbd>→</kbd> mueven el video un fotograma. <span class="ui">Al tiempo del scout</span> vuelve al momento registrado en el archivo de scout.</li>
  <li>Haz clic en el centro de cada palma de los bloqueadores: 4 clics en un bloqueo doble, 6 en uno triple. Si una mano no se ve, haz clic donde estaría más o menos.</li>
  <li>Revisa las marcas. El círculo amarillo debe estar sobre el balón y los círculos grandes de línea discontinua sobre la cabeza de los bloqueadores; arrastra los que no coincidan. Si un bloqueador salta inclinado, al poner el círculo grande sobre su cabeza el cuerpo toma la misma inclinación.</li>
</ol>
<p>La primera mano que marcas fija el fotograma del golpe. Si no es el correcto, pulsa <span class="ui">Elegir otro fotograma</span>. Si te equivocas con una mano, pulsa <span class="ui">Quitar una</span> (<kbd>Backspace</kbd>).</p>
<p>La app estima los números de los bloqueadores; si no son correctos, cámbialos en <span class="ui">Bloqueadores</span>. La <span class="ui">Mano de ataque</span> es al principio la derecha. Si el jugador es zurdo, elige <span class="ui">Izquierda</span> una vez y este ordenador lo recordará.</p>

<h2 id="dig">Vista del defensor</h2>
<p>La lista muestra los ataques que fueron defendidos. Puedes filtrarla por defensor.</p>
<ol class="m-steps">
  <li>Como en la vista del atacante, marca las manos de los bloqueadores en el fotograma del golpe. Las dos pestañas comparten las marcas de un mismo ataque: si ya están puestas, no hace falta repetirlas.</li>
  <li>Pulsa <span class="ui">Siguiente: la defensa</span>.</li>
  <li>Ve al fotograma en que el balón toca los brazos del defensor y haz clic en el balón. Arrastra la marca para corregirla. Si haces clic en otro fotograma, el momento de la defensa pasa a ser ese.</li>
</ol>
<p><span class="ui">Volver al golpe</span> e <span class="ui">Ir a la defensa</span> cambian entre los dos fotogramas.</p>

<h2 id="players">Corregir la posición de los demás jugadores</h2>
<p>La app lee en el video dónde están los demás jugadores. Cuando las manos están marcadas, aparece una cancha pequeña en <span class="ui">Posición de los jugadores</span>, donde puedes corregirlos. La parte de abajo del dibujo es el lado de la cámara.</p>
''' + shot('views-court', 'Con el puntero sobre el dibujo de la cancha, el video muestra un aro a los pies de cada jugador para que puedas comparar.') + '''
<ul class="dots">
  <li><b>Mover</b>: arrastra el punto del jugador.</li>
  <li><b>Añadir</b>: si falta un jugador, pulsa un lugar vacío del dibujo.</li>
  <li><b>Quitar</b>: si sobra un jugador, arrástralo fuera del dibujo y suéltalo.</li>
  <li><b>Deshacer</b>: <span class="ui">Volver a automático</span> devuelve a todos a donde los leyó la app.</li>
</ul>
<p>El atacante y los bloqueadores se colocan según las marcas del video, así que no se pueden mover en el dibujo. El punto de borde grueso es el jugador cuya vista se muestra. En la vista del defensor, si mueves al defensor, la vista se mueve con él.</p>

<h2 id="save">Vista previa y guardar el video</h2>
<ul class="dots">
  <li><span class="ui">Vista previa</span> (<kbd>Space</kbd>) reproduce el resultado ahí mismo. Funciona sin iniciar sesión. Puede tardar unos segundos en empezar.</li>
  <li><span class="ui">Crear el video</span> pregunta dónde guardar y crea un MP4, sin sonido. Al terminar, <span class="ui">Abrir carpeta</span> muestra el archivo.</li>
</ul>
<p>Para guardar el video hay que iniciar sesión con una prueba o una suscripción (<a href="01-start.html#login">capítulo 1</a>).</p>
<div class="m-note warn">
  <p><strong>Las marcas duran hasta que cierras la app</strong>Las marcas y las posiciones corregidas se conservan al pasar a otra jugada o pestaña, pero se pierden al cerrar la app. Guarda antes los videos que quieras.</p>
</div>
<p>Las manos y el balón se calculan a partir de tus clics. Los cuerpos, la postura de los demás jugadores y la trayectoria del balón son estimaciones. Para revisar un movimiento en detalle, usa el video del partido.</p>
'''

    B['11-help.html'] = '''
<h1>12. Solución de problemas</h1>
<p class="m-lead">Problemas frecuentes y cómo resolverlos. Si el tuyo continúa, escríbenos.</p>

<h2 id="files">No se encuentra un video o un DVW</h2>
<p>Mover o renombrar archivos, o desconectar un disco externo, hace que no se encuentren. Pulsa <span class="ui">Ubicar…</span> junto al archivo y elige dónde está. No hace falta volver a importar.</p>

<h2 id="timing">Los clips muestran otro momento</h2>
<p>Los clips se cortan según los tiempos del DVW. Si todo el partido está desfasado lo mismo, corrígelo en la app.</p>
<ol class="m-steps">
  <li>Elige un saque en la lista y abre la pestaña <span class="ui">Corregir datos</span>.</li>
  <li>Lleva el video al instante del golpe del saque (<kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> para un fotograma).</li>
  <li>En <b>Ajuste de tiempo</b>, pulsa <span class="ui">Este es el momento de la jugada</span>. Todas las jugadas del partido se mueven lo mismo.</li>
</ol>
<p>También puedes ajustar de medio en medio segundo o usar <span class="ui">Volver el desfase a 0</span>. Si el desfase cambia a mitad del partido, resincroniza el DVW en DataVolley o VolleyStation y cárgalo con <span class="ui">Ubicar…</span>. Para una sola jugada, cambia el IN y OUT del clip.</p>

<h2 id="court">Las vistas no coinciden con la cancha</h2>
<p>Las esquinas de la cuadrícula no están en las de la cancha, o el equipo cercano es incorrecto. Abre <span class="ui">Preparación de la cancha</span> en la pestaña <span class="ui">Mostrar</span> y corrígelo (<a href="03-project.html#court">capítulo 3</a>). Si la cámara se movió durante el partido, habrá momentos que no coincidan.</p>

<h2 id="play">El video no se reproduce o la importación tarda</h2>
<p>Los videos en un formato no reproducible se convierten al importar; los largos pueden tardar varios minutos.</p>

<h2 id="export">No se puede exportar o importar</h2>
<ul class="dots">
  <li><b>Sin sesión</b>: exportar y un segundo partido requieren iniciar sesión (<a href="01-start.html#login">capítulo 1</a>).</li>
  <li><b>Terminó la prueba o la suscripción</b>: suscríbete desde <span class="ui">Revisar tu plan</span>. Tus proyectos se siguen abriendo.</li>
  <li><b>Falta pagar una renovación</b>: pulsa <span class="ui">Pagar la factura pendiente</span> y paga en la página de Stripe.</li>
  <li><b>Mucho tiempo sin conexión</b>: la sesión vale 30 días. Conéctate una vez y abre la app.</li>
  <li><b>No llega el código</b>: revisa el correo no deseado y pulsa <span class="ui">Enviar de nuevo</span>.</li>
</ul>

<h2 id="cancel">Cancelar la suscripción</h2>
<p>Pueden cancelar el administrador del equipo o quien paga, desde la app o desde la página de administración de SyncScout Web.</p>
<ol class="m-steps">
  <li>Pulsa tu cuenta (correo) arriba a la derecha en la pantalla de inicio.</li>
  <li>Pulsa <span class="ui">Gestionar o cancelar el plan</span>. Se abre la página de Stripe en el navegador.</li>
  <li>Elige cancelar. Allí también puedes cambiar la tarjeta y ver facturas.</li>
</ol>
<ul class="dots">
  <li>Tras cancelar puedes usar la app hasta el final del periodo pagado, y deshacer la cancelación hasta entonces.</li>
  <li>Tus proyectos y videos exportados se quedan en tu computadora.</li>
  <li>El botón solo aparece con una suscripción de pago o una renovación sin pagar. La prueba no necesita cancelarse: no se cobra nada solo.</li>
  <li>Lo pueden abrir los administradores y quien paga (con sesión del correo usado para pagar o el de contacto del equipo).</li>
  <li>Si entraste con la contraseña de visualización, se pide la de administrador. Si no la sabes, pídela a tu administrador.</li>
  <li>Quien paga también puede cancelar en el sitio Link de Stripe, que gestiona los pagos.</li>
</ul>

<h2 id="update">No se puede actualizar</h2>
<p>Si falla una actualización en Windows, usa <span class="ui">Abrir la página de descarga</span> e instala la versión nueva desde ahí. Puede que un antivirus la esté bloqueando. <span class="ui">Mostrar el registro</span> abre update.log; adjúntalo al escribirnos. Si en Mac la app no puede reemplazarse, muévela a la carpeta Aplicaciones y ábrela desde ahí, o instala la versión nueva desde el sitio.</p>

<h2 id="data">Dónde están tus datos</h2>
<ul class="dots">
  <li>Los videos y DVW se quedan donde estaban. La app nunca los copia ni los mueve.</li>
  <li>La carpeta de la biblioteca contiene la lista de partidos, las cuadrículas y los proyectos. Para pasar a otra computadora, mueve la carpeta entera y elígela con <span class="ui">Cambiar biblioteca</span>; usa <span class="ui">Ubicar…</span> si cambian las rutas de videos y DVW.</li>
  <li>Las escenas, videos y partidos eliminados pasan a una carpeta «deleted»; no se borran enseguida.</li>
</ul>

<h2 id="contact">Contacto</h2>
<p>Escribe a <a href="mailto:syncscout@courtend.net">syncscout@courtend.net</a> indicando la versión de la app (arriba a la izquierda), Windows o Mac, qué pasó y una captura de pantalla.</p>
'''
    return B
