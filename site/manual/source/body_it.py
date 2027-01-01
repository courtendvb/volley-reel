# The Italian manual: the same chapters and anchors as the Japanese one in gen.py. gen.py calls build().
# Names of buttons and tabs are the app's own Italian ones (src/shared/i18n-it.ts).

CH = [
    ('index.html', 'Manuale', 'Indice'),
    ('01-start.html', 'Per iniziare', 'Installazione, accesso e prova di 14 giorni, parole usate nell\'app'),
    ('02-import.html', 'Importare le partite', 'Mettere video e file DVW nella libreria'),
    ('03-project.html', 'Creare un progetto', 'Scegliere la squadra analizzata e adattare il campo'),
    ('04-find.html', 'Trovare le azioni', 'L\'elenco delle azioni, i filtri e la ricerca dettagliata'),
    ('05-scene.html', 'Scene e video', 'Ordinare le clip per marcatore ed esportare un MP4'),
    ('06-draw.html', 'Disegnare sul video', 'Oggetti e testo, tempi, rallentatore e fermi, cartelli, slide'),
    ('07-court.html', 'Grafiche sul campo', 'Il tabellone, zone, traiettorie, heatmap, distribuzione delle alzate'),
    ('08-data.html', 'Slide dati e report', 'Slide dati, preset, report della partita, analisi'),
    ('09-compare.html', 'Video di confronto', 'Guardare due video affiancati'),
    ('10-export.html', 'L\'esportazione in dettaglio', 'Impostazioni del video, cosa esportare, slide e PDF'),
    ('player-views.html', 'Vista del giocatore', "Creare un video di un attacco o di una difesa come l'ha visto il giocatore"),
    ('11-help.html', 'Risoluzione dei problemi', 'Domande frequenti e come contattarci'),
]

UI = {
    'html_lang': 'it', 'manual': 'Manuale', 'toc': 'Indice', 'toc_label': 'Capitoli', 'prev': 'Precedente', 'next': 'Successivo',
    'pager_label': 'Capitolo precedente e successivo', 'site_label': 'Sito', 'site': 'Sito del prodotto', 'download': 'Scarica',
    'site_page': '../../index.html',
    'lead': 'Come trasformare i file di scout di DataVolley o VolleyStation e il video della partita nel materiale per la riunione di squadra. Leggendo dall\'inizio arriverai al primo video esportato.',
    'note': 'Le schermate di questo manuale sono in inglese e mostrano dati di scout fittizi di una squadra inventata, i Riverside Herons. Da quando sono state fatte l\'app è un po\' cambiata, quindi alcuni pulsanti possono essere diversi o altrove; il testo segue l\'app attuale.',
}


def build(shot, site_shot):
    B = {}

    B['01-start.html'] = '''
<h1>1. Per iniziare</h1>
<p class="m-lead">Installa l'app, accedi e impara le parole che usa.</p>

<h2 id="install">Installazione</h2>
<p>Scarica la versione per il tuo computer dalla <a href="../../index.html#download">sezione download del sito del prodotto</a>. I video e i file di scout restano sul tuo computer; non vengono mai caricati.</p>
<h3>Windows</h3>
<ol class="m-steps">
  <li>Premi Download, salva il programma di installazione (<code>syncscout-video-editor-setup-…exe</code>) e aprilo.</li>
  <li>Se compare "PC protetto da Windows", premi <span class="ui">Ulteriori informazioni</span> e poi <span class="ui">Esegui comunque</span>. Compare perché l'app non è ancora firmata.</li>
  <li>Segui i passaggi a schermo. SyncScout Video Editor viene aggiunto al desktop e al menu Start.</li>
</ol>
<p>Quando esce una nuova versione, l'app lo segnala in cima alla finestra. Premi <span class="ui">Riavvia per aggiornare</span>, oppure si aggiorna quando chiudi l'app.</p>
<h3>Mac</h3>
<ol class="m-steps">
  <li>Apri "Informazioni su questo Mac" dal menu Apple. Scarica la versione Apple silicon se alla voce "Chip" c'è Apple M…, oppure la versione Intel se alla voce "Processore" c'è Intel.</li>
  <li>Apri l'immagine disco e trascina l'app nella cartella Applicazioni.</li>
  <li>La prima volta aprila da Impostazioni di Sistema → Privacy e sicurezza → <span class="ui">Apri comunque</span>, perché non ha ancora la firma di Apple.</li>
</ol>
<p>Anche l'app per Mac segnala in cima alla finestra quando c'è una nuova versione, e <span class="ui">Riavvia per aggiornare</span> la installa. Apri l'app dalla cartella Applicazioni: se gira dall'immagine disco o da dove è stata scaricata, può solo avvisarti, e la nuova versione si installa dal sito del prodotto. Per Mac le nuove versioni escono meno spesso che per Windows.</p>
<h3 id="language">La lingua dell'app</h3>
<p><span class="ui">Impostazioni</span> → <span class="ui">Lingua e schermo</span> offre 日本語, English, Español, Português (Brasil) e Italiano.</p>

<h2 id="login">Accesso e prova di 14 giorni</h2>
<p>Senza accedere puoi importare una partita e lavorarci. Per importare una seconda partita e per qualsiasi esportazione devi accedere.</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Senza accesso</th><th>Con accesso (prova o abbonamento)</th></tr></thead>
  <tbody><tr>
    <td>Importare una partita<br>Creare e modificare progetti, scene e video con quella<br>Creare e vedere in anteprima oggetti, slide e slide dati</td>
    <td>Importare la seconda partita e le successive<br>Esportare video (MP4)<br>Esportare slide (PNG, PDF, PowerPoint)<br>Salvare il report della partita in PDF</td>
  </tr></tbody>
</table></div>
<ol class="m-steps">
  <li>Nella schermata iniziale premi <span class="ui">Accedi</span> in alto a destra, accanto ai progetti.</li>
  <li>Inserisci il tuo indirizzo e-mail, premi <span class="ui">Invia codice</span> e scrivi il codice ricevuto. Non c'è password. Se il codice non arriva, controlla la cartella spam.</li>
  <li>Scegli la squadra.
    <ul class="dots">
      <li><b>Prima volta</b>: <span class="ui">Inizia la prova gratuita</span> crea la tua squadra, e tutto funziona per 14 giorni. Non serve la carta, e alla fine della prova non viene addebitato nulla in automatico. L'ID squadra e i codici di accesso vengono creati per te e inviati al tuo indirizzo e-mail (vedi sotto).</li>
      <li><b>Usi già SyncScout</b>: entra con l'ID squadra e il codice di accesso o il codice amministratore che ti ha dato l'amministratore della squadra. Usi l'abbonamento della squadra. Per gestirlo o disdirlo, entra con il codice amministratore.</li>
    </ul>
  </li>
</ol>
<h3 id="web">Accedere a SyncScout Web</h3>
<p>Avviando la prova dall'app si creano anche l'ID squadra, il codice di accesso e il codice amministratore di SyncScout Web (<code>app.syncscout.courtend.net</code>). Mostrare le partite a giocatori e staff, pubblicare o eliminare partite e cambiare i codici si fa sul web.</p>
<ul class="dots">
  <li><b>Via e-mail</b>: i tre valori e l'indirizzo web vengono inviati alla tua e-mail all'inizio della prova.</li>
  <li><b>Nell'app</b>: <span class="ui">Dati di accesso a SyncScout Web</span>, nella schermata dell'account, mostra i valori attuali, anche dopo che li hai cambiati sul web. Ci sono anche <span class="ui">Copia</span>, <span class="ui">Apri SyncScout Web</span> e <span class="ui">Apri la pagina amministratore</span>. Solo gli amministratori della squadra vedono i codici.</li>
</ul>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Valore</th><th>A cosa serve</th></tr></thead>
  <tbody>
    <tr><td>ID squadra</td><td>Si scrive insieme a uno dei codici per accedere sul web.</td></tr>
    <tr><td>Codice di accesso</td><td>Giocatori e staff guardano le partite sul web con questo. Con questo codice altri possono anche unirsi alla tua squadra nell'app.</td></tr>
    <tr><td>Codice amministratore</td><td>Apre la pagina di amministrazione sul web. Non darlo ai giocatori. Chi entra con questo nell'app diventa amministratore della squadra.</td></tr>
  </tbody>
</table></div>
<p>Nella pagina di amministrazione sul web puoi cambiare l'ID squadra e i due codici con altri più comodi.</p>
<div class="m-note">
  <strong>Quando finisce la prova o l'abbonamento</strong>
  <p>Non puoi più aggiungere partite, creare progetti né esportare. I progetti già creati si aprono ancora e si possono modificare, e nulla sul computer viene cancellato. Avvia un abbonamento da <span class="ui">Controlla il tuo piano</span>.</p>
</div>
<div class="m-note">
  <strong>Per disdire</strong>
  <p>L'amministratore della squadra o chi paga usa <span class="ui">Gestisci piano / disdici</span> nella schermata dell'account (<a href="11-help.html#cancel">capitolo 12</a>).</p>
</div>
<div class="m-note">
  <strong>In un palazzetto senza internet</strong>
  <p>L'accesso resta valido per 30 giorni senza connessione. Dopo, connettiti una volta e apri l'app per rinnovarlo.</p>
</div>

<h2 id="words">Parole usate nell'app</h2>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Parola</th><th>Significato</th></tr></thead>
  <tbody>
    <tr><td><b>Libreria</b></td><td>L'elenco delle partite importate (un video e il suo DVW). La crei sul computer e tutti i progetti la usano. Video e file DVW non vengono copiati; si usano dove sono.</td></tr>
    <tr><td><b>Progetto</b></td><td>Una squadra analizzata e le sue partite. L'ideale è un progetto per squadra.</td></tr>
    <tr><td><b>Azione</b></td><td>Una riga del DVW (battuta, ricezione, attacco e così via).</td></tr>
    <tr><td><b>Clip</b></td><td>Un breve pezzo di video tagliato intorno a un'azione.</td></tr>
    <tr><td><b>Marcatore</b></td><td>Un numero da 1 a 6 dato a una clip. La scena raggruppa le clip per marcatore.</td></tr>
    <tr><td><b>Scena</b></td><td>Clip ordinate per marcatore: un tema che vuoi mostrare, come gli ace o gli errori di ricezione.</td></tr>
    <tr><td><b>Video</b></td><td>Scene in ordine. È ciò che esporti come MP4, con un cartello prima di ogni scena.</td></tr>
  </tbody>
</table></div>
'''

    B['02-import.html'] = '''
<h1>2. Importare le partite</h1>
<p class="m-lead">Abbina il video di ogni partita al suo DVW (file di scout di DataVolley o VolleyStation) e mettili nella libreria.</p>
<h2 id="library">Scegliere la libreria</h2>
<p>La prima volta l'app chiede una cartella da usare come libreria. Una cartella vuota diventa una libreria nuova; la cartella di una libreria già usata riprende da dove eri rimasto. <span class="ui">Cambia libreria</span> permette di cambiarla in seguito.</p>
<div class="m-note warn">
  <strong>Non spostare i video o i file DVW</strong>
  <p>La libreria non li copia; ricorda dove sono. Se sposti o rinomini un file, risulta mancante. In quel caso premi <span class="ui">Individua…</span> accanto e scegli la nuova posizione.</p>
</div>

<h2 id="folders">Importare da cartelle</h2>
<ol class="m-steps">
  <li>Nella schermata iniziale premi <span class="ui">Importa da cartelle</span> e scegli le cartelle con i video e i file DVW.</li>
  <li>I file DVW e i video trovati vengono abbinati per data e codici squadra. La colonna di controllo dice come è stata fatta ogni coppia.</li>
  <li>Se una coppia è sbagliata, scegli un altro video nella riga. Togli la spunta alle righe che non vuoi.</li>
  <li>Premi il pulsante di importazione.</li>
</ol>
''' + shot('import-scan', 'Importazione da cartelle: ogni DVW abbinato al suo video.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Controllo</th><th>Significato</th></tr></thead>
  <tbody>
    <tr><td>Data e squadre</td><td>La data e i due codici squadra corrispondono al nome del file.</td></tr>
    <tr><td>Data e una squadra</td><td>Corrispondono la data e un codice squadra.</td></tr>
    <tr><td>Solo data (controlla)</td><td>Corrisponde solo la data. Verifica che il video sia quello giusto.</td></tr>
    <tr><td>Stessa cartella</td><td>Un video nella stessa cartella del DVW.</td></tr>
    <tr><td>Nessun video</td><td>Nessun video va bene. Sceglilo tu.</td></tr>
  </tbody>
</table></div>
<p>Dando ai video un nome con la data e i codici squadra, come <code>2026-10-10 RSH vs HCF.mp4</code>, gli abbinamenti riescono.</p>

<h2 id="one">Importare una partita</h2>
<p>Premi <span class="ui">Importa una partita</span>, scegli il video della partita e poi il file di scout (.dvw o .vsm).</p>

<h2 id="notes">Buono a sapersi</h2>
<ul class="dots">
  <li><b>Usa il DVW sincronizzato con quel video.</b> Le clip vengono tagliate ai tempi registrati nel DVW, quindi prima sincronizzalo con il video in DataVolley o VolleyStation. Se tutta la partita è sfasata della stessa quantità, correggi nell'app con <b>Sincronia</b> (<a href="11-help.html#timing">capitolo 12</a>). All'importazione l'app avvisa se i tempi del DVW superano la fine del video.</li>
  <li><b>I video in un formato che non si può riprodurre così com'è</b> vengono convertiti all'importazione. Con i video lunghi ci vuole tempo.</li>
  <li>Senza accesso la libreria contiene una sola partita.</li>
</ul>

<h2 id="list">L'elenco della libreria</h2>
''' + shot('library', 'Una libreria con quattro partite. A destra il progetto creato con quelle.') + '''
<ul class="dots">
  <li>Scrivi codici squadra o date nella casella in alto per restringere l'elenco (per esempio <code>RSH 2026-10</code>).</li>
  <li>Il pulsante di apertura su una partita crea un progetto solo con quella, con la squadra scelta come analizzata, per una rapida occhiata.</li>
  <li>L'elenco è diviso in schede per <b>stagione</b> (<a href="#season">descritte sotto</a>).</li>
  <li><span class="ui">Elimina</span>, nel menu "…" di una partita, chiede <span class="ui">Solo dalla libreria</span> o <span class="ui">Anche i file nel cestino</span>. La prima conserva il video e il file di scout. La seconda sposta anche il video della partita (e, per un video di soli scambi, il .segments.json accanto) nel cestino, da dove si può ripristinare. Il file di scout resta: è piccolo, e a volte l'originale serve in seguito. Quando si elimina il video completo di una partita che ha la versione soli scambi, i progetti che la usano passano alla versione soli scambi alla prossima apertura, e le clip delle scene e i segni delle battute si spostano lì. I file usati anche da un'altra partita vengono conservati.</li>
</ul>
<h3 id="season">Stagioni</h3>
<p>Una partita importata finisce da sola nella stagione della sua data (da luglio, per esempio <code>2026/27</code>). Se quella stagione non esiste ancora, l'app la crea. Una partita senza data va in <span class="ui">Non impostato</span>.</p>
<ul class="dots">
  <li>Per spostare una partita, scegli <span class="ui">Cambia stagione…</span> nel suo menu "…".</li>
  <li>Con l'elenco filtrato, e nella scheda <span class="ui">Non impostato</span>, <span class="ui">Cambia la stagione delle partite mostrate</span> sposta in una volta tutte le partite visibili.</li>
  <li>Per tenere separati campionato e coppa dello stesso anno, premi <span class="ui">Duplica</span> in <span class="ui">Impostazioni</span> → <span class="ui">Stagione</span> per creare una seconda stagione, poi sposta le partite.</li>
</ul>
<p>Il <a href="08-data.html#season">capitolo 8</a> elenca ciò che ogni stagione può avere di proprio.</p>
'''

    B['03-project.html'] = '''
<h1>3. Creare un progetto</h1>
<p class="m-lead">Scegli una squadra da analizzare e raccogli le sue partite. Fai un progetto per squadra, sia per rivedere la tua sia per studiare un'avversaria.</p>

<h2 id="new">Un nuovo progetto</h2>
<ol class="m-steps">
  <li>Nella schermata iniziale premi <span class="ui">Nuovo progetto</span>.</li>
  <li>Scrivi un nome (per esempio <code>Riverside Herons 2026</code>).</li>
  <li>Scegli la <b>Squadra analizzata</b> tra quelle della libreria. Le partite che ha giocato diventano le candidate.</li>
  <li>Spunta le partite da usare. <span class="ui">Seleziona tutte le candidate</span> le spunta tutte.</li>
  <li>Premi <span class="ui">Crea</span>. Il progetto viene creato nella cartella dei progetti della libreria; usa <span class="ui">Scegli dove e crea…</span> per metterlo altrove.</li>
</ol>
''' + shot('new-project', 'RSH scelta come squadra analizzata, con le partite spuntate.') + '''
<div class="m-note">
  <strong>La squadra analizzata è la "nostra squadra" nel progetto</strong>
  <p>In casa o in trasferta, la squadra analizzata conta come la nostra: sta a sinistra sul tabellone e il filtro squadra la tratta come nostra. Per studiare un'avversaria, crea un progetto con lei come squadra analizzata.</p>
</div>
<p>Il progetto parte con la stagione della maggior parte delle sue partite. Cambiala in <span class="ui">Impostazioni</span> → <span class="ui">Stagione</span>.</p>
<p>Per aggiungere o togliere partite in seguito, premi il pulsante delle partite in cima allo schermo.</p>

<h2 id="court">Controllare la griglia del campo</h2>
<p>Quando apri una partita per la prima volta, l'app trova le linee del campo nel video e adatta una griglia. Con quella vengono disegnate sul campo zone, traiettorie e heatmap.</p>
''' + site_shot('court-autofit.jpg', 'Subito dopo l\'adattamento automatico. Controlla che le quattro maniglie siano sugli angoli del campo, poi premi Fatto.') + '''
<ol class="m-steps">
  <li>Verifica che le quattro maniglie siano dove le linee di fondo incontrano le laterali. Trascina quelle fuori posto.</li>
  <li>Controlla <b>Squadra vicina (1º set)</b>: la squadra dal lato della telecamera. L'app calcola i set successivi e il cambio campo a 8 punti nel 5º set.</li>
  <li>Premi <span class="ui">Fatto</span>. La griglia viene salvata con la partita e usata anche da altri progetti.</li>
</ol>
<p>Se non è stata trovata, o per correggerla in seguito, apri <span class="ui">Impostazione campo</span> in fondo alla scheda <span class="ui">Mostra</span>, sotto il video.</p>

<h2 id="screen">La schermata di modifica</h2>
''' + shot('scene', 'Un progetto aperto: elenco delle azioni a sinistra, video al centro, scena a destra.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Dove</th><th>Cosa</th></tr></thead>
  <tbody>
    <tr><td>A sinistra</td><td>Filtri ed elenco delle azioni (<a href="04-find.html">capitolo 4</a>).</td></tr>
    <tr><td>Al centro</td><td>Il video e sotto quattro schede: <b>Clip</b> per l'intervallo della clip e il rallentatore, <b>Oggetti</b> per ciò che disegni, <b>Mostra</b> per il tabellone e le grafiche sul campo, <b>Correggi dati</b> per il tempo e i punti dell'azione scelta, lo scostamento di tempo della partita e il controllo degli inserimenti.</td></tr>
    <tr><td>A destra</td><td>Tre schede: la scena, il video ed Esporta (<a href="05-scene.html">capitolo 5</a>).</td></tr>
    <tr><td>In alto</td><td>Home, partite, Crea (preset, slide dati, report e altro), report della partita, analisi, scorciatoie e impostazioni.</td></tr>
  </tbody>
</table></div>
<p>Premi <kbd>?</kbd> o <span class="ui">Scorciatoie</span> per l'elenco dei tasti.</p>
<p>▶ sotto il video (<kbd>Space</kbd>) riproduce e mette in pausa l'immagine sullo schermo. A destra, <span class="ui">Riproduci scena</span> riproduce la scena aperta e <span class="ui">Riproduci video</span> tutto il video, dall'inizio. <span class="ui">Interrompi</span> lo ferma.</p>
<h3 id="settings">Impostazioni</h3>
<p><span class="ui">Impostazioni</span>, in alto, ha cinque gruppi: <b>Squadre e dati</b>, <b>Aspetto</b>, <b>Campo e azioni</b>, <b>Riproduzione e clip</b> e <b>App</b>. Scrivi una parola in <span class="ui">Cerca impostazioni</span> per trovare una pagina. Ogni pagina dice dove viene conservata e se si salva subito o con <span class="ui">Salva</span>. Prima di perdere modifiche non salvate l'app chiede conferma.</p>
'''

    B['04-find.html'] = '''
<h1>4. Trovare le azioni</h1>
<p class="m-lead">Restringi l'elenco a sinistra a ciò che vuoi mostrare. Premi un'azione per guardarla.</p>

<h2 id="list">L'elenco delle azioni</h2>
<p>Ogni riga è un'azione del DVW: set, punteggio, squadra, numero e nome, direzione della palla (↑↓), fondamentale e valutazione, e la combinazione d'attacco o le zone.</p>
<ul class="dots">
  <li>Premi una riga per riprodurre da poco prima (l'intervallo si ripete).</li>
  <li><kbd>↑</kbd> <kbd>↓</kbd> passa tra le azioni, <kbd>Space</kbd> riproduce e mette in pausa, <kbd>←</kbd> <kbd>→</kbd> va indietro e avanti, <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> sposta di un fotogramma.</li>
  <li><b>1–6</b>, all'estremità destra, mette l'azione nella scena (<a href="05-scene.html">capitolo 5</a>).</li>
  <li>Un punto accanto al numero del set indica che l'azione è in una scena del progetto. Passa il mouse sulla riga per vedere in quali scene e video.</li>
</ul>

<h2 id="filter">Filtri</h2>
''' + shot('filter', 'I filtri che restringono l\'elenco per squadra, fondamentale e valutazione.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Filtro</th><th>Come si usa</th></tr></thead>
  <tbody>
    <tr><td>Partite</td><td>La casella in alto sceglie tutte le partite o una. <span class="ui">Prima le più vecchie</span> e <span class="ui">Prima le più recenti</span> cambiano l'ordine.</td></tr>
    <tr><td>Squadra</td><td>Tutte, la nostra squadra (quella analizzata) o l'avversaria.</td></tr>
    <tr><td>Taglio</td><td>La durata della clip. <b>Intorno all'azione</b> va da qualche secondo prima a qualcuno dopo; <b>Fino a fine scambio</b> va fino alla fine dello scambio. <b>Scambio intero</b> riproduce scambio per scambio a partire dalla battuta.</td></tr>
    <tr><td>Direzione</td><td>Se la palla va in alto o in basso sullo schermo. Serve il campo adattato.</td></tr>
    <tr><td>Giocatore</td><td>Uno o più giocatori.</td></tr>
    <tr><td>Fondamentale</td><td>Battuta, Ricezione, Attacco, Muro, Difesa, Alzata. Scegline quanti vuoi.</td></tr>
    <tr><td>Valutazione</td><td># + ! - / =. Scelto un fondamentale, compare il significato per quello.</td></tr>
    <tr><td>Situazione di gara</td><td>Set, punteggio, rotazione, rotazione avversaria, giocatori in campo, fase (cambio palla o transizione) e valutazione della ricezione. <b>Punteggio</b> (0–9, 10–19, 20–) usa i punti della squadra in vantaggio prima dello scambio. <b>In campo</b> tiene le azioni mentre il giocatore scelto è in campo (ovunque, in prima o in seconda linea). Più giocatori nella stessa riga significa uno qualsiasi; ogni riga aggiunta con <span class="ui">+ Aggiungi condizione</span> deve valere anch'essa (per esempio, A in prima linea e B in seconda).</td></tr>
    <tr><td>Azioni vicine</td><td>Fondamentale, valutazione e squadra dell'azione subito prima o dopo nello scambio. La propria alzata viene saltata (per esempio, attacchi dopo ricezione). Per trovare le alzate stesse, scegli Alzata in Fondamentale.</td></tr>
    <tr><td>Dettagli</td><td>Tempo, combinazione (combinazioni d'attacco e chiamate del palleggiatore), tipo di colpo e zone.</td></tr>
    <tr><td>Ricerca dettagliata</td><td>Scrivi numeri e codici come testo breve (<a href="#query">descritto sotto</a>).</td></tr>
  </tbody>
</table></div>
<p>Un filtro senza scelte vale per tutto. Sotto vedi quante azioni corrispondono sul totale.</p>
<ul class="dots">
  <li><span class="ui">Azzera filtri</span> li toglie tutti.</li>
  <li><span class="ui">+ Salva condizioni</span> conserva un insieme di filtri con un nome; premilo per tornarci.</li>
  <li><span class="ui">Aggiungi i risultati a un marcatore…</span> mette tutte le azioni trovate nel marcatore scelto.</li>
</ul>

<h2 id="query">Ricerca dettagliata</h2>
<p>Apri <span class="ui">Ricerca dettagliata (possesso, scambio, azione)</span> sotto i filtri per scrivere le condizioni come testo breve. Mentre scrivi compaiono suggerimenti: scegline uno con <kbd>↑</kbd> <kbd>↓</kbd> e premi <kbd>Enter</kbd>. Ogni condizione diventa un'etichetta; premila per toglierla. Un testo che può voler dire due cose le propone entrambe, quindi controlla le parole sull'etichetta. Maiuscole e minuscole sono uguali.</p>

<h3 id="query-who">Squadra e numero</h3>
<p><kbd>*</kbd> è la squadra analizzata e <kbd>a</kbd> l'avversaria, che nella partita giocassero in casa o fuori. (Dove la squadra analizzata non è nota, l'* del DVW è quella di casa e a l'ospite.) Un numero è letto come giocatore quando una delle partite cercate ha un giocatore con quel numero.</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Scrivi</th><th>Significato</th></tr></thead>
  <tbody>
    <tr><td><kbd>*17</kbd></td><td>Tutte le azioni del numero 17 della squadra analizzata</td></tr>
    <tr><td><kbd>a17PV</kbd></td><td>Il numero 17 avversario, combinazione PV</td></tr>
    <tr><td><kbd>a17PV#</kbd></td><td>Tra quelle, le valutate #</td></tr>
    <tr><td><kbd>*5R=</kbd></td><td>Errori di ricezione del numero 5 della squadra analizzata</td></tr>
    <tr><td><kbd>aKB</kbd></td><td>Alzate avversarie con chiamata KB</td></tr>
    <tr><td><kbd>aS</kbd></td><td>Le battute avversarie</td></tr>
  </tbody>
</table></div>
<p>Con più avversarie, <kbd>a17</kbd> corrisponde al numero 17 di una qualsiasi.</p>

<h3 id="query-play">Fondamentale, valutazione, combinazione, zone</h3>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Scrivi</th><th>Significato</th></tr></thead>
  <tbody>
    <tr><td><kbd>S</kbd> <kbd>R</kbd> <kbd>E</kbd> <kbd>A</kbd> <kbd>D</kbd> <kbd>B</kbd> <kbd>F</kbd></td><td>Battuta, ricezione, alzata, attacco, difesa, muro, palla facile</td></tr>
    <tr><td><kbd>R#</kbd></td><td>Una valutazione (# + ! - / =)</td></tr>
    <tr><td><kbd>PV#+</kbd> <kbd>aS=/</kbd></td><td>Più valutazioni insieme; ne basta una</td></tr>
    <tr><td><kbd>AH</kbd> <kbd>*80AH#</kbd></td><td>La lettera subito dopo il fondamentale è il tipo di palla (H M Q T U N O, come il filtro Tempo). AH è un attacco di palla alta</td></tr>
    <tr><td><kbd>X5</kbd> <kbd>KB</kbd></td><td>Combinazione d'attacco, chiamata del palleggiatore</td></tr>
    <tr><td><kbd>KBF</kbd></td><td>Chiamata del palleggiatore e attaccante a cui va: F è la zona 4, B zona 2/1, C zona 3, P pipe, S palleggiatore</td></tr>
    <tr><td><kbd>A40</kbd> <kbd>A4</kbd></td><td>Zone. Due cifre sono inizio e fine, 0 significa qualsiasi (A40: attacchi dalla zona 4). Una cifra è la fine (A4: verso la zona 4)</td></tr>
  </tbody>
</table></div>

<h3 id="query-comma">Dopo la virgola: rotazione e ricezione</h3>
<p>Una virgola (o un punto e virgola, <kbd>;</kbd>) aggiunge una condizione di rotazione o di ricezione. La rotazione va da <kbd>Z1</kbd> a <kbd>Z6</kbd> (la zona in cui si trova il palleggiatore). Più cifre indicano una qualsiasi di quelle rotazioni (<kbd>Z165</kbd> è Z1, Z6 o Z5).</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Scrivi</th><th>Significato</th></tr></thead>
  <tbody>
    <tr><td><kbd>a17PV,Z1</kbd></td><td>Il numero 17 avversario, PV, con la squadra che attacca (qui l'avversaria) in Z1</td></tr>
    <tr><td><kbd>a17PV,*Z1</kbd></td><td>Lo stesso, con la squadra analizzata in Z1</td></tr>
    <tr><td><kbd>aZ1</kbd></td><td>Azioni di entrambe le squadre mentre l'avversaria è in Z1</td></tr>
    <tr><td><kbd>*KA;aZ165</kbd></td><td>La chiamata KA della squadra analizzata con l'avversaria in Z1, Z6 o Z5</td></tr>
    <tr><td><kbd>*Z12345</kbd></td><td>Azioni con la squadra analizzata in una rotazione diversa da Z6</td></tr>
    <tr><td><kbd>*80A,R#+</kbd></td><td>Attacchi del numero 80 della squadra analizzata dopo una ricezione # o +</td></tr>
    <tr><td><kbd>aKBF,R-,*Z4</kbd></td><td>Combinato: KBF avversaria dopo ricezione -, con la squadra analizzata in Z4</td></tr>
  </tbody>
</table></div>
<p>Una condizione sulla ricezione riguarda solo l'attacco che segue quella ricezione, non la transizione. <kbd>R#+</kbd> da solo cerca le ricezioni stesse.</p>

<h3 id="query-rows">Combinare con le azioni vicine</h3>
<p>Più etichette nella stessa riga devono valere per la stessa azione. Le tre scelte sotto la riga cambiano il modo di cercare.</p>
<ul class="dots">
  <li><b>Corrisponde / Non corrisponde</b>: se la condizione c'è o no.</li>
  <li><b>Stesso / Precedente / Successiva</b>: dove guardare.</li>
  <li><b>Azione / Possesso / Scambio</b>: l'unità. Un possesso sono le azioni di una squadra finché la palla va dall'altra parte. Con Scambio puoi scegliere anche stessa squadra, avversaria o una delle due (non compare quando un'etichetta indica già una squadra).</li>
</ul>
<p>Scrivendo un numero nella prima riga l'unità diventa Azione, quindi vedi solo le azioni di quel giocatore. Passa a Possesso o Scambio per vedere cosa è successo intorno. <span class="ui">+ Aggiungi condizione</span> aggiunge una riga; le azioni devono soddisfare tutte le righe.</p>

<h2 id="code">Correggere i codici</h2>
<p>Gli errori di scout, come una valutazione o un giocatore sbagliato, si correggono nell'app. Il modo più rapido è selezionare l'azione e premere <kbd>Enter</kbd>: il codice si apre su una riga; modificalo e premi <kbd>Enter</kbd> per salvare e aprire l'azione successiva. <kbd>↑</kbd> <kbd>↓</kbd> passa tra le azioni (salvando le modifiche) e <kbd>Esc</kbd> chiude. Per scegliere ogni parte da elenchi, o per eliminare e aggiungere azioni, fai <b>clic destro</b> sulla riga, apri <span class="ui">Correggi il codice</span>, scegli giocatore, fondamentale, tipo, valutazione, combinazione e zone, oppure modifica il codice, e premi <span class="ui">Salva</span>.</p>
<ul class="dots">
  <li>Le azioni corrette sono segnate nell'elenco: ✎ codice, ⌖ punti, ＋ aggiunta. Filtri, report, slide dati e grafiche sul campo usano i codici corretti.</li>
  <li>In una partita con correzioni compaiono sopra l'elenco <span class="ui">Solo azioni corrette</span> e <span class="ui">Mostra azioni eliminate</span>.</li>
  <li>Le correzioni stanno nella libreria; il file di scout non viene cambiato. <span class="ui">Torna al codice del file</span> le annulla in qualsiasi momento.</li>
  <li>Se in seguito sostituisci il file di scout e il codice di quella riga è cambiato, la correzione non viene usata.</li>
</ul>
<h3>Correggere da dove è stata colpita la palla e dove è caduta</h3>
<p>Puoi correggere anche il punto iniziale e quello finale di un'azione. I punti corretti vengono usati dalle grafiche sul campo.</p>
<ul class="dots">
  <li><b>Sul video</b>: seleziona l'azione, premi <span class="ui">Correggi i punti sul campo</span> nella scheda <span class="ui">Correggi dati</span> e trascina sul campo dal punto iniziale a quello finale. I punti attuali sono in verde (inizio) e rosso (fine); trascinane uno o traccia una nuova linea. Premi <kbd>Esc</kbd> per finire. Serve il campo adattato.</li>
  <li><b>Su uno schema del campo</b>: trascina allo stesso modo nella finestra <span class="ui">Correggi il codice</span>, oppure con <span class="ui">Correggi su uno schema del campo…</span>. La squadra dell'azione è in basso.</li>
</ul>
<p>Per battute e attacchi, se la zona di un punto è diversa da quella del codice, premi <span class="ui">Adegua anche le zone</span> per scrivere nel codice le zone dei punti.</p>
<p><span class="ui">Cancella i punti</span> li toglie e <span class="ui">Torna ai punti del file</span> li ripristina. Le linee di ricezione e difesa partono dai punti della battuta o dell'attacco avversario.</p>
<h3>Eliminare e aggiungere azioni</h3>
<p><span class="ui">Elimina questa azione</span> toglie senza chiedere un'azione inserita per errore; annulla dall'avviso in alto o con <kbd>Ctrl</kbd> + <kbd>Z</kbd>. Più tardi attiva <span class="ui">Mostra azioni eliminate</span> e fai clic destro sulla riga sbiadita. La clip di un'azione eliminata non si riproduce più.</p>
<p><span class="ui">Aggiungi un'azione dopo questa…</span> inserisce un'azione mancata. Il tempo parte dalla posizione del video o un secondo dopo l'azione sopra; <span class="ui">Cursore</span> prende la posizione attuale e <span class="ui">−1f</span> <span class="ui">+1f</span> avanzano a fotogrammi.</p>
<h3>Scrivere il file di scout corretto</h3>
<p><span class="ui">Correzioni ed esportazione di questa partita…</span> elenca le correzioni della partita, che puoi annullare una per una o tutte insieme.</p>
<ul class="dots">
  <li><span class="ui">Scrivi come DVW…</span> scrive un nuovo .dvw con le correzioni, separato dall'originale. DataVolley può aprirlo.</li>
  <li><span class="ui">Scrivi come VSM…</span> è per le partite importate da un .vsm di VolleyStation.</li>
</ul>
<p>Il file di scout originale non viene mai sovrascritto.</p>

<h2 id="check">Controllare gli inserimenti</h2>
<p><b>Controllo dei dati</b>, in fondo alla scheda <span class="ui">Correggi dati</span>, esamina lo scout della partita alla ricerca di azioni forse inserite in modo sbagliato. Non guarda il video: elenca ciò che non torna con le regole della pallavolo o con le azioni prima e dopo.</p>
<ul class="dots">
  <li>Battuta di un giocatore fuori dall'ordine di battuta</li>
  <li>Quarto tocco della stessa squadra, o due tocchi di fila dello stesso giocatore</li>
  <li>Giocatore di seconda linea che mura, o attacca dalla prima linea</li>
  <li>Scambio la cui ultima azione non corrisponde a chi ha fatto punto, o non lo chiude</li>
  <li>Tempo precedente a quello dell'azione prima</li>
</ul>
<ol class="m-steps">
  <li>Seleziona un'azione, apri la scheda <span class="ui">Correggi dati</span> e premi <span class="ui">Apri l'elenco</span>.</li>
  <li>Premi una riga per vedere l'azione nel video.</li>
  <li>Se è sbagliata, premi <span class="ui">Correggi…</span> per correggere il codice. Per il tempo, sposta la linea rossa sotto "Questa azione", sopra.</li>
  <li>Se è giusta, <span class="ui">Corretta</span> la toglie dall'elenco. Puoi riportarla in seguito.</li>
</ol>
<p>L'elenco viene ricalcolato dopo ogni correzione. Possono comparire anche azioni giuste, come uno scambio chiuso per decisione arbitrale. In una partita in cui tutte le azioni sono state inserite sulla squadra di casa si controllano solo i tempi.</p>
'''

    B['05-scene.html'] = '''
<h1>5. Scene e video</h1>
<p class="m-lead">Metti le azioni in una scena, raggruppale per marcatore, ordina le scene in un video ed esporta un MP4.</p>

<h2 id="scene">Mettere azioni in una scena</h2>
<ol class="m-steps">
  <li>La prima volta premi <span class="ui">Crea un video</span> e <span class="ui">Crea una scena</span> a destra.</li>
  <li>Premi <b>1–6</b> all'estremità destra di un'azione per aggiungerla alla scena attuale con quel marcatore. Selezionare una riga e premere <kbd>1</kbd>–<kbd>6</kbd> fa lo stesso.</li>
  <li>La scena a destra elenca le clip per marcatore.</li>
</ol>
''' + shot('scene', 'Attacchi aggiunti alla scena con due marcatori. Sul video compaiono il tabellone, il nome del giocatore e la traiettoria dell\'attacco.') + '''
<ul class="dots">
  <li>Premi di nuovo lo stesso numero per togliere il marcatore; <kbd>0</kbd> li toglie tutti. Un'azione può avere più marcatori.</li>
  <li>Premi il nome di un marcatore per rinominarlo. Il nome compare sul suo cartello.</li>
  <li>Trascina la maniglia ⠿ per riordinare clip e marcatori.</li>
  <li>Le clip <b>Senza marcatore</b> non vengono né riprodotte né esportate.</li>
  <li><kbd>D</kbd> <kbd>F</kbd> passa alla clip precedente o successiva della scena.</li>
</ul>

<h2 id="clip">Cambiare la durata di una clip</h2>
<p>Seleziona una clip e il suo intervallo compare nella scheda <span class="ui">Clip</span>. Trascina le estremità della barra o scrivi i secondi di IN e OUT, relativi al tempo dell'azione. <kbd>[</kbd> <kbd>]</kbd> impostano IN e OUT alla posizione attuale. <span class="ui">+ Rallentatore</span> e <span class="ui">+ Fermo</span> rallentano o congelano parte della clip.</p>

<h2 id="video">Ordinare le scene in un video</h2>
<ol class="m-steps">
  <li>Apri la scheda <span class="ui">Video</span> a destra.</li>
  <li>Crea un'altra scena con <span class="ui">+ Nuova scena</span>, o aggiungine una con <span class="ui">Aggiungi una scena esistente</span>.</li>
  <li>Trascina le scene nell'ordine. <span class="ui">Card</span> attiva o disattiva il cartello prima di una scena.</li>
</ol>
<p>Una scena può stare in più video. Modificandola cambiano tutti.</p>

<h2 id="export">Esportare un MP4</h2>
''' + shot('export', 'La scheda Esporta: tutto, una scena o un marcatore.', narrow=True) + '''
<ol class="m-steps">
  <li>Apri la scheda <span class="ui">Esporta</span>.</li>
  <li>Scegli cosa esportare: <span class="ui">Esporta tutto</span>, una scena o un marcatore.</li>
  <li>Premi <span class="ui">Esporta in MP4</span> e scegli dove salvare.</li>
</ol>
<ul class="dots">
  <li>Ciò che vedi sul video (griglia, zone, grafici, distribuzione delle alzate e così via) entra anche nell'esportazione.</li>
  <li>Dissolvenze, cartelli e aspetto di tabellone e didascalie si cambiano in <span class="ui">Impostazioni del video</span> (<a href="10-export.html">capitolo 10</a>).</li>
  <li><span class="ui">Esporta anche i capitoli YouTube</span> scrive accanto all'MP4 un file di testo con i capitoli.</li>
  <li>Per esportare devi aver effettuato l'accesso (prova o abbonamento).</li>
</ul>
<div class="m-note">
  <p>Questo è il tuo primo video. Per aggiungere oggetti e testo vedi il <a href="06-draw.html">capitolo 6</a>; per i dati sul campo il <a href="07-court.html">capitolo 7</a>.</p>
</div>
'''

    B['06-draw.html'] = '''
<h1>6. Disegnare sul video</h1>
<p class="m-lead">Disegna titoli, frecce, cerchi, testo e immagini su una clip, decidi quando compaiono e usa rallentatore o fermi per sottolineare il punto.</p>
''' + site_shot('finish-annotate.jpg', 'Un attacco con un titolo, un cerchio sul muro a due, una freccia verso il campo libero e una nota.') + '''
<h2 id="tools">Strumenti di disegno</h2>
<p>Seleziona una clip di una scena, apri la scheda <span class="ui">Oggetti</span>, scegli uno strumento e trascina sul video.</p>
''' + shot('objects', 'La scheda Oggetti: in alto gli strumenti, sotto lo stile del prossimo oggetto.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Strumento</th><th>Tasto</th><th>Come si usa</th></tr></thead>
  <tbody>
    <tr><td>Seleziona</td><td><kbd>V</kbd></td><td>Seleziona e sposta gli oggetti; ridimensiona con le maniglie. <kbd>Shift</kbd> + clic ne seleziona più di uno.</td></tr>
    <tr><td>Testo</td><td><kbd>T</kbd></td><td>Clicca e scrivi. <kbd>Alt</kbd> + <kbd>Enter</kbd> va a capo.</td></tr>
    <tr><td>Freccia, freccia curva</td><td><kbd>A</kbd></td><td>Trascina dall'inizio alla fine. Tieni premuto <kbd>Shift</kbd> per tenerla dritta in verticale o orizzontale. La freccia curva si piega dal punto blu.</td></tr>
    <tr><td>Cerchio, rettangolo, triangolo</td><td><kbd>C</kbd> <kbd>R</kbd> <kbd>G</kbd></td><td>Trascina per disegnare. Un triangolo mostra le direzioni libere da un punto d'attacco.</td></tr>
    <tr><td>Linea spezzata, poligono</td><td><kbd>L</kbd> <kbd>P</kbd></td><td>Clicca per mettere i punti; doppio clic o <kbd>Enter</kbd> per finire. <kbd>Shift</kbd> tiene la linea dritta; <kbd>Backspace</kbd> toglie l'ultimo punto.</td></tr>
    <tr><td>Mano libera</td><td></td><td>Disegna la linea che trascini.</td></tr>
    <tr><td>Cerchi numerati</td><td></td><td>Ogni clic mette il numero successivo.</td></tr>
    <tr><td>Rettangolo e cilindro sul campo</td><td></td><td>Appoggiati al pavimento nella prospettiva del campo. Serve il campo adattato.</td></tr>
    <tr><td>Immagine / PDF</td><td></td><td>Mette sul video un'immagine, o la prima pagina di un PDF.</td></tr>
    <tr><td>Colora zone</td><td></td><td>Scegli le zone (9 o 81 caselle) su un piccolo campo e colorale sul video.</td></tr>
  </tbody>
</table></div>
<p>Imposta lo stile (colore, spessore e tipo di linea, punte di freccia, riempimento, colore e dimensione del testo, grassetto, contorno, riquadro) prima di disegnare, oppure seleziona un oggetto e modificalo. <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>V</kbd> copia gli oggetti e <kbd>Ctrl</kbd> + <kbd>Z</kbd> annulla.</p>

<h2 id="arrange">Allineare gli oggetti</h2>
<p>Con degli oggetti selezionati, nell'area dello stile compare <b>Disponi</b>, anche su cartelli e slide. Gli oggetti raggruppati si muovono insieme.</p>
<ul class="dots">
  <li><b>Allinea</b>: selezionane più di uno e scegli sinistra, centro, destra, alto, mezzo o basso. Un oggetto da solo si allinea all'immagine.</li>
  <li><b>Distribuisci</b>: con tre o più li spazia in modo uguale in orizzontale o verticale; i due alle estremità restano fermi.</li>
  <li><b>Centra sull'immagine</b>: porta la selezione al centro, mantenendo la disposizione.</li>
  <li><b>Guide intelligenti</b>: gli oggetti trascinati si agganciano a bordi e centri degli altri e dell'immagine, con una linea rosa. Tieni premuto <kbd>Alt</kbd> per muovere liberamente.</li>
</ul>

<h2 id="headline">Titolo in evidenza</h2>
<p>Il testo scritto nella casella <b>Titolo in evidenza</b> compare grande al centro in alto del video, per l'unica cosa che la clip deve dire.</p>

<h2 id="time">Tempi e movimento</h2>
<ul class="dots">
  <li>La barra <b>Tempo di visualizzazione</b> mostra quando l'oggetto selezionato compare e scompare; trascina le estremità.</li>
  <li><b>Dissolvenza in entrata</b> imposta quanto ci mette a comparire; <b>Animazione di disegno</b> traccia linee e cerchi a poco a poco.</li>
  <li><b>Enfasi</b> (pulsazione, lampeggio, onda) continua ad attirare l'occhio finché è visibile.</li>
  <li><b>Visibile in</b> sceglie solo questa clip, o tutte le clip del marcatore, della scena o del video.</li>
</ul>

<h2 id="slow">Rallentatore e fermi</h2>
<p>Nella scheda <span class="ui">Clip</span> premi <span class="ui">+ Rallentatore</span> o <span class="ui">+ Fermo</span> nel momento voluto. Il rallentatore riproduce un secondo a metà velocità; il fermo congela l'immagine per due secondi. Intervallo, velocità e durata si cambiano sotto. Mostra degli oggetti durante il fermo per avere il tempo di spiegare.</p>

<h2 id="cards">Cartelli</h2>
''' + site_shot('finish-card.jpg', 'Un cartello all\'inizio di un marcatore.') + '''
<p>I cartelli con un nome possono aprire il video, ogni scena e ogni marcatore; gli interruttori <span class="ui">Card</span> li accendono e spengono. Apri un cartello con ⚙ per modificare il testo, posizione e dimensione del titolo e gli oggetti (i loghi delle squadre si inseriscono come oggetti). La stessa impaginazione si può copiare sugli altri tipi di cartello.</p>

<h2 id="slides">Aggiungere slide</h2>
<p>Inserisci slide di spiegazione tra le clip con il clic destro su una clip della scena o sull'intestazione di un marcatore.</p>
<ul class="dots">
  <li><span class="ui">+ Schermata in slide</span> (scheda Clip): una slide con il fotogramma attuale come sfondo, su cui disegnare.</li>
  <li><span class="ui">Slide vuota</span>: una slide semplice nel colore dei cartelli.</li>
  <li><span class="ui">Carica PDF / immagini…</span>: una slide per pagina, per esempio da un PowerPoint salvato in PDF. Un PDF rivisto si può ricaricare.</li>
</ul>

<h2 id="palette">Tavolozza</h2>
<p>Seleziona una combinazione di oggetti che usi spesso e premi <span class="ui">Salva selezione</span> per tenerla nella tavolozza in basso a destra, disponibile anche in altri progetti.</p>
<p>✎ a destra della barra di riproduzione è la <b>modalità di modifica</b>: mette via le colonne laterali e mostra più grandi il video e la sua modifica. Lì la tavolozza si apre dal pulsante accanto a ✎. Premi di nuovo ✎ per tornare.</p>
'''

    B['07-court.html'] = '''
<h1>7. Grafiche sul campo</h1>
<p class="m-lead">Le posizioni del file di scout si possono disegnare sul campo nel video. Il tabellone e i nomi dei giocatori si mettono e si tolgono nello stesso posto: la scheda <span class="ui">Mostra</span> sotto il video.</p>
''' + shot('view-tab', 'Questa azione, nella scheda Mostra. I disegni con ✓ sono ora nel video.', narrow=True) + '''
<h2 id="use">Mostrare e togliere</h2>
<p>Tutto ciò che si può mostrare è un piccolo disegno, in tre gruppi: <span class="ui">Dati della partita</span>, <span class="ui">Questa azione</span> e <span class="ui">Tendenze di questo giocatore</span>. Il numero accanto al gruppo dice quanti elementi sono nel video.</p>
<ol class="m-steps">
  <li>Clicca su un disegno per mostrarlo nel video. Compare un ✓.</li>
  <li>Le sue opzioni appaiono a destra. Quelle che servono di rado sono ripiegate in <span class="ui">Altre impostazioni</span>.</li>
  <li>Per toglierlo, clicca sul ✓ del disegno o su <span class="ui">Rimuovi</span> a destra.</li>
</ol>
<p>Con la scheda Mostra aperta, puoi anche selezionare un elemento cliccandolo nel video.</p>

<h3 id="scope">Cambiare una sola clip</h3>
<p>Di norma una modifica vale per tutte le clip del video. Per cambiarne una sola, fai la modifica e poi scegli <span class="ui">Solo questa clip</span> in "La modifica vale per", a destra. Se la clip è in un marcatore, apri <span class="ui">Altro ambito</span> per scegliere <span class="ui">Tutte le clip di questo marcatore</span>.</p>
<p>Puoi scegliere l'ambito per l'onda alla caduta, per il dettaglio di Da dove a dove e per le tendenze del giocatore (tranne Valutazione per tocco e Numeri per zona). Il tabellone e la didascalia del giocatore si possono nascondere su una clip. Il resto è uguale su tutte le clip.</p>
<p><span class="ui">Elimina l'aspetto proprio di questa clip</span> riporta le grafiche sul campo di quella clip alle impostazioni del video.</p>

<h2 id="prepare">Impostazione campo</h2>
<p>Questa azione e Tendenze di questo giocatore richiedono una partita con la griglia adattata. Si adatta in <span class="ui">Impostazione campo</span>, ripiegata in fondo alla scheda Mostra. Una volta adattata per la partita, serve raramente.</p>
<p>Adatta qui gli angoli della griglia e <b>Squadra vicina (1º set)</b> (<a href="03-project.html#court">capitolo 3</a>).</p>

<h2 id="auto">Dati della partita</h2>
<p>Il tabellone, le didascalie e gli altri elementi sopra l'immagine. Funzionano anche senza il campo adattato.</p>
<ul class="dots">
  <li><b>Tabellone</b>: punti e set prima dello scambio. La nostra squadra è a sinistra.</li>
  <li><b>Didascalia giocatore</b>: numero, nome, fondamentale e valutazione del giocatore. Il nome si può riscrivere per tutti i video, per questo video o per questa clip.</li>
  <li><b>Numeri del giocatore</b>: percentuali come quelle dei punti e degli errori del giocatore.</li>
  <li><b>Velocità di battuta</b>: segna il colpo di battuta e il tocco del ricevitore nella scheda <span class="ui">Correggi dati</span> per mostrare la velocità media.</li>
  <li><b>Andamento del punteggio</b>: quale squadra ha vinto ognuno degli ultimi 10 punti.</li>
  <li><b>Rotazione</b>: i sei giocatori di ogni squadra su un piccolo campo, la squadra vicina in basso.</li>
  <li><b>Prob. vitt.</b>: la probabilità che la squadra analizzata vinca il set, come numero e linea che si muovono a ogni tocco. Imposta la posizione su <span class="ui">In basso, a tutta larghezza (monitor)</span> per mostrare invece la linea di tutto il set in fondo all'immagine, con una linea verticale sul momento attuale. Con il monitor, spunta <span class="ui">Mostra la variazione vicino all'azione</span> in <span class="ui">Altre impostazioni</span> per vedere ogni variazione sopra il giocatore che ha toccato la palla (nelle partite con la griglia del campo). Il <a href="08-data.html#winprob">capitolo 8</a> spiega i numeri.</li>
  <li><b>Numero della clip</b>: il posto della clip nel suo marcatore, per esempio 2 / 5.</li>
  <li><b>Nome marcatore</b>: il nome che hai dato al marcatore, per tutta la clip.</li>
</ul>
<p>Seleziona un disegno per cambiarne posizione e dimensione a destra. Grafica e colori si cambiano in <span class="ui">Impostazioni del video</span> (<a href="10-export.html">capitolo 10</a>).</p>

<h2 id="one">Questa azione</h2>
<p>Ciò che si disegna sul campo per l'azione selezionata nell'elenco o nella scena. Compare solo ciò che si adatta a quell'azione.</p>
<ul class="dots">
  <li><b>Da dove a dove</b>: la zona di partenza in verde e quella di arrivo in rosso, unite da una freccia. <b>Dettaglio</b> passa alle sottozone o ai punti cliccati dallo scout. In <span class="ui">Altre impostazioni</span> scegli se mostrare un'icona del risultato dopo la caduta (stella per ace o punto, croce per errore, scudo per murato) e se dare alla traiettoria il colore del risultato.</li>
  <li><b>Onda alla caduta</b>: un effetto, come un anello che si allarga, dove cade la battuta o l'attacco. Se non coincide con la palla nel video, regola i secondi in <span class="ui">Altre impostazioni</span>.</li>
  <li><b>Avvicinati al giocatore</b>: zooma sul giocatore solo intorno al suo tocco. Il tabellone e la didascalia mantengono la loro dimensione.</li>
  <li><b>Traiettoria dell'alzata</b>: con un'alzata o un attacco selezionato, la palla reale dell'alzata, ripetuta lungo la traiettoria. Compare dopo qualche secondo e non funziona se la telecamera si muove.</li>
  <li><b>Posizione dell'alzata</b>: con un attacco selezionato, una S dove è stata fatta l'alzata precedente.</li>
  <li><b>Simbolo di valutazione</b>: con una ricezione o difesa selezionata, il simbolo (# + ! − / =) a colori sopra il punto del tocco, per circa 3 secondi dal tocco.</li>
  <li><b>Griglia</b>: linee che dividono il campo in zone. Puoi cambiarne l'ambito (tutto il campo, metà alta o metà bassa), l'intensità, il colore e lo spessore.</li>
  <li><b>Aree di valutazione della ricezione</b>: colori sul pavimento che mostrano dove un passaggio vale # e dove vale +. Si definiscono in <span class="ui">Aree di ricezione</span>, nelle impostazioni.</li>
</ul>
''' + site_shot('court-zone.jpg', 'La zona di partenza (verde) e quella di arrivo (rossa) di un attacco, unite da una freccia.') + site_shot('court-flight.jpg', 'La traiettoria di un attacco, dall\'altezza del colpo a dove è caduto.') + '''
<h2 id="all">Tendenze di questo giocatore</h2>
<p>Le azioni di tutte le partite del giocatore selezionato, disegnate insieme. Battuta, attacco, alzata, e ricezione e difesa conservano ognuna le proprie opzioni. Quando c'è qualcosa nel video, sotto i disegni compare <b>Azioni</b>: scegli tutte le partite, solo questa partita, scena, marcatore o scambio, oppure solo i risultati della ricerca.</p>
''' + shot('view-tendencies', 'Tendenze di questo giocatore con la heatmap attiva. È selezionato un attacco, quindi compare ciò che si adatta a un attacco.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Grafica</th><th>Azione selezionata</th><th>Cosa mostra</th></tr></thead>
  <tbody>
    <tr><td>Heatmap</td><td>Battuta, attacco</td><td>Dove cade più spesso la palla, a colori. Cliccala nel video per elencare le cinque più vicine.</td></tr>
    <tr><td>Traiettorie di battuta</td><td>Battuta</td><td>Tutte le battute del giocatore volano insieme a quella selezionata.</td></tr>
    <tr><td>Punti di caduta</td><td>Battuta, attacco</td><td>Ogni caduta come un puntino. Clicca su un punto per andare a quell'azione.</td></tr>
    <tr><td>Percentuale per direzione</td><td>Attacco</td><td>Cinque direzioni a ventaglio dal punto d'attacco, con la percentuale di ciascuna. Conta le azioni con lo stesso codice d'attacco.</td></tr>
    <tr><td>Grafico delle traiettorie</td><td>Battuta, attacco</td><td>Le direzioni del giocatore viste dall'alto, colorate per esito, in un angolo.</td></tr>
    <tr><td>Grafico della distribuzione</td><td>Attacco, alzata</td><td>A chi ha alzato quel palleggiatore in questa rotazione, in un grafico in un angolo.</td></tr>
    <tr><td>Distribuzione sul campo</td><td>Attacco, alzata</td><td>La stessa distribuzione disegnata direttamente sul campo.</td></tr>
    <tr><td>Valutazione per tocco</td><td>Ricezione, difesa</td><td>Le ricezioni (difese) del giocatore di tutte le partite come simboli di valutazione nel punto del tocco.</td></tr>
    <tr><td>Numeri per zona</td><td>Ricezione, difesa</td><td>La percentuale di # e + di ogni zona e il conteggio di ogni simbolo, sul pavimento: più verde se alta, più rosso se bassa. Le ricezioni si dividono per <b>Dove è stata giocata</b> (aree forti e deboli) o <b>Da dove è arrivata</b> (mostrata dall'altra parte). Le difese si basano sempre su dove sono state giocate.</td></tr>
  </tbody>
</table></div>
<p>Valutazione per tocco e Numeri per zona si possono filtrare ancora accanto ad Azioni. Ricezioni per tipo di <b>battuta</b> (in salto, float in salto, float); difese per <b>tocco del muro</b> (escluse come al solito; oppure incluse, o solo quelle toccate) e per <b>colpo d'attacco</b> (attacchi forti, o pallonetti e colpi leggeri). Il tocco del muro è il muro della propria squadra inserito subito prima della difesa.</p>
<p>Per toglierle tutte insieme, clicca su <span class="ui">Togli tutte le tendenze di questo giocatore</span>.</p>
''' + site_shot('court-serve.jpg', 'Le traiettorie di battuta di un giocatore con una heatmap delle cadute.') + site_shot('court-cones.jpg', 'Cinque direzioni dal punto d\'attacco di un attaccante, con le loro percentuali.') + '''
<h2 id="save">Salvare ed esportare</h2>
<p>Ciò che vedi sul video finisce così com'è nell'esportazione.</p>
<p>Le impostazioni della scheda Mostra vengono salvate con ogni video.</p>
'''

    B['08-data.html'] = '''
<h1>8. Slide dati e report</h1>
<p class="m-lead">Oltre al video, ricava numeri dalle partite del progetto. Le slide dati possono entrare in un video o essere esportate come PNG, PDF o PowerPoint.</p>

<h2 id="slides">Slide dati</h2>
<p>Premi <span class="ui">Crea</span> → <span class="ui">Crea una slide dati</span> in alto, scegli il tipo, la squadra e i giocatori, e premi <span class="ui">Crea</span>. La slide va nel marcatore scelto o diventa il cartello di una scena.</p>
''' + shot('board', 'La finestra della slide dati, con l\'anteprima del risultato.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Tipo</th><th>Cosa mostra</th></tr></thead>
  <tbody>
    <tr><td>Battuta, attacco</td><td>Un grafico delle direzioni per giocatore, con le percentuali di break, errore e punto.</td></tr>
    <tr><td>Alzata</td><td>Dove sono andate le alzate, per qualità della ricezione e chiamata del palleggiatore; oppure il cambio palla per rotazione.</td></tr>
    <tr><td>Rotazione</td><td>Una slide per rotazione: schieramento, coni degli attaccanti principali e quota d'attacco.</td></tr>
    <tr><td>Confronto squadre</td><td>Le squadre di due progetti affiancate su cambio palla, break, attacco, battuta, ricezione e altro.</td></tr>
    <tr><td>Statistiche giocatori</td><td>Numeri di base di battuta, attacco e ricezione per giocatore.</td></tr>
  </tbody>
</table></div>
''' + site_shot('slide-rotation.jpg', 'Una slide di rotazione.') + site_shot('slide-setter.jpg', 'Una slide del palleggiatore: distribuzione per qualità della ricezione e chiamata.') + '''
<p>Le foto vengono dai pacchetti di foto dei giocatori. Dopo si possono spostare testi e foto e aggiungere frecce e forme.</p>

<h2 id="preset">Creare da un preset</h2>
''' + site_shot('preset.jpg', 'Creare da un preset: un video di cambio palla diviso per qualità della ricezione.', narrow=True) + '''
<p><span class="ui">Crea</span> → <span class="ui">Crea un video da un preset</span> costruisce un intero video di un tipo prefissato. Scegli cambio palla, battuta, muro o attacco e come dividerlo (per rotazione, giocatore, zona, esito e così via). Quando hai più partite, <span class="ui">Ricrea</span> lo ricostruisce.</p>

<h2 id="rallycut">Creare un video della partita con i soli scambi</h2>
<p><span class="ui">Crea</span> → <span class="ui">Crea un video dei soli scambi</span> taglia i tempi tra set, timeout e scambi e unisce tutti gli scambi in un unico video. Uno scambio va dalla battuta all'ultima azione, con un margine prima e dopo (all'inizio 5 s prima della battuta e 7 s dopo l'ultima azione). L'immagine non viene ricodificata, e il video di partenza e il file di scout restano come sono. Il menu "…" sulla riga di un video completo nella libreria, nella schermata iniziale, fa lo stesso (lì puoi scegliere <span class="ui">Importa il nuovo video in libreria</span>).</p>
<p>Viene salvato nella cartella della libreria come "nome partita_only_Rally.mp4", se non scegli diversamente. Accanto viene scritto un file di scout (.dvw o .vsm) con i tempi spostati sul video tagliato, con i codici e i nomi che hai corretto qui. Con <span class="ui">Aggiungi il nuovo video al progetto come partita</span> spuntato, viene importato come partita con scostamento 0, mantenendo la griglia del campo e la correzione dell'immagine. Nella libreria mostra <span class="ui">solo scambi</span> sotto la durata, e il video completo mostra <span class="ui">Taglio scambi creato</span>. La libreria lo riconosce dal <code>.segments.json</code> accanto al video, quindi conserva quel file. I tagli cadono sui fotogrammi chiave, per cui ogni scambio può durare un po' più del previsto.</p>
<p>Le scene fatte sul video completo continuano a usarlo. Quando il progetto ha la versione soli scambi, scegli la partita di origine nella stessa finestra e compare <span class="ui">Sposta le clip sulla versione soli scambi</span>. Sposta tutte le clip di quella partita sul taglio e converte inizio e fine, tempi di visualizzazione degli oggetti, rallentatore e periodo della distribuzione delle alzate. Le clip la cui azione non è nello scout del taglio restano sul video completo, e sono elencate insieme alle clip il cui intervallo comprende una parte tagliata. Ctrl+Z (⌘Z su Mac) annulla.</p>

<h2 id="report">Report della partita</h2>
''' + site_shot('report-team.jpg', 'Un report di squadra su più partite.') + '''
<p><span class="ui">Report della partita</span> crea un report A4 di una pagina di una partita o di tutte insieme: punti, battuta, ricezione e attacco per giocatore e i totali di squadra. <b>Premi un numero per elencare solo quelle azioni.</b> Si può salvare in PDF.</p>

<h2 id="sheets">Report</h2>
<p><span class="ui">Crea</span> → <span class="ui">Report</span> mette battute, attacchi o rotazioni di una squadra su pagine A4 verticali, con grafici e numeri. In alto scegli il tipo, la squadra e le partite (quante vuoi). <span class="ui">Impostazioni</span> lì cambia grafici e tabelle, e <span class="ui">Aiuto</span> spiega come si conta. Si può salvare in PDF o Excel, e la finestra si riapre con l'ultimo tipo e la vista usata.</p>
<p>Il foglio delle battute riporta le direzioni di ogni giocatore, BP%, errori, ace e tipi di battuta, con spazio per note a mano. La quota di battute per zona è nel foglio tabellare del file Excel. <b>Angolo del campo</b>, per battute e attacchi, è 1–3 in prospettiva o piatto (2D).</p>
<p>Nel foglio degli attacchi, <span class="ui">Grafici di OH e OP</span> divide i grafici di schiacciatori e opposti per muro avversario, per passaggio o per codice d'attacco. Con <span class="ui">OH/OP: per codice d'attacco</span>, ogni giocatore ha i grafici dei quattro codici che attacca di più. Per ogni giocatore puoi togliere, riordinare o aggiungere codici, o metterne due o più in un grafico. I file PDF ed Excel sono uguali.</p>
<p>Il foglio delle rotazioni ha una pagina per ogni P1–P6, sugli scambi in cui batte l'avversaria. <span class="ui">Modifica posizioni e frecce</span> permette di trascinare giocatori e rincorse. In <span class="ui">Impostazioni</span> puoi scegliere anche:</p>
<ul class="dots">
  <li><b>Grafico</b>: piatto visto dall'alto, o 3D con la rete e i giocatori in piedi.</li>
  <li><b>Inverti alto e basso</b>: mette la squadra analizzata in basso, per la squadra che legge il proprio foglio.</li>
  <li><b>Colore del campo</b>: bianco, campo da gara, zone d'attacco più scure, legno, o sfumato in base alle alzate (più scuro dove ne vanno di più).</li>
</ul>
<p>Ci sono altri due tipi, entrambi salvati in PDF. <b>Per giocatore</b> è un foglio per i giocatori che scegli. <b>Personalizzato</b> parte da un modulo pronto o da una pagina vuota, e disponi grafici, tabelle e testo come vuoi: in <span class="ui">Disposizione</span> trascina un elemento in un altro posto o in un'altra pagina.</p>
<h3 id="season">Impostazioni per stagione</h3>
<p>In <span class="ui">Impostazioni</span> → <span class="ui">Stagione</span> puoi dare nomi tuoi ai codici d'attacco; i codici con lo stesso nome contano come un solo attacco. La tabella viene creata all'importazione delle partite (<a href="02-import.html#season">capitolo 2</a>), e puoi modificarla o prendere codici da altri file DVW e VSM. Una stagione può avere anche colori propri, loghi delle squadre, posizioni e giocatori aggiunti o tolti. Ciò che non cambi segue la libreria.</p>

<h2 id="analysis">Analisi</h2>
''' + site_shot('analysis-rotation.jpg', 'La scheda delle rotazioni dell\'analisi.') + '''
<p><span class="ui">Analisi</span> mostra i numeri della squadra analizzata in tabelle: cambio palla e break, ricezione e attacco, rotazioni, serie di punti, probabilità di vittoria, variazioni nella distribuzione delle alzate e altro.</p>
<p id="winprob"><span class="ui">Probabilità di vittoria</span> segue la probabilità che la squadra analizzata vinca il set, tocco per tocco. È calcolata dai punteggi e dagli esiti delle azioni delle partite del progetto. Scegli una partita per vedere un grafico per ogni set, con sotto le azioni che hanno spostato di più la probabilità. Premi un punto del grafico o un'azione nella tabella per elencarla. Non è disponibile per le partite in cui tutte le azioni sono state inserite sulla squadra di casa.</p>
<p>Premi un numero in una tabella per elencare le azioni che conta. Da lì puoi aggiungerle a un marcatore, o creare un nuovo video con <span class="ui">Crea un video con questi risultati</span>.</p>
'''

    B['09-compare.html'] = '''
<h1>9. Video di confronto</h1>
<p class="m-lead">Metti due video affiancati o uno sopra l'altro, allineali sullo stesso momento e confrontali. Utile per la tecnica, o per la stessa situazione in partite diverse. Funziona a parte dai progetti, anche con video senza DVW.</p>
''' + shot('compare', 'Due azioni affiancate, sincronizzate sullo stesso momento.') + '''
<h2 id="new">Creare un confronto</h2>
<ol class="m-steps">
  <li>Nella schermata iniziale apri <span class="ui">Confronta video</span> e premi <span class="ui">Nuovo confronto</span>.</li>
  <li>Per ogni lato, <span class="ui">Scegli un video</span> dalla libreria, o <span class="ui">Scegli file…</span> per un video senza DVW.</li>
  <li>Nelle partite della libreria, scegli un'azione per saltarci.</li>
  <li>Porta entrambi allo stesso momento (come il colpo di battuta) e premi <span class="ui">Sincronizza in questa posizione</span>.</li>
</ol>
<p>Una volta sincronizzati, <span class="ui">Riproduci entrambi</span> (<kbd>Space</kbd>) li muove insieme; <span class="ui">−1f</span> <span class="ui">+1f</span> regola lo scostamento.</p>

<h2 id="layout">Disposizione e zoom</h2>
<ul class="dots">
  <li><b>Affiancati</b>, <b>Uno sopra l'altro</b> o <b>Sovrapponi</b>; con la sovrapposizione un cursore regola quanto traspare il secondo.</li>
  <li>Fai zoom con la rotella e trascina per spostare. <b>Collega zoom</b> lo applica a entrambi.</li>
  <li><span class="ui">Uguaglia la scala dal campo</span> allinea i due campi, quando entrambi sono partite della libreria con il campo adattato.</li>
</ul>

<h2 id="save">Salvare ed esportare</h2>
<p>I confronti si salvano da soli e si riaprono dall'elenco <span class="ui">Confronta video</span>. Se il salvataggio fallisce, premi <span class="ui">Riprova</span> accanto al messaggio. <span class="ui">Esporta MP4</span> crea un MP4 dei secondi intorno alla posizione attuale, con lo zoom impostato. Senza audio.</p>
'''

    B['10-export.html'] = '''
<h1>10. L'esportazione in dettaglio</h1>
<p class="m-lead">Impostazioni del video per l'aspetto dell'MP4, cosa si può esportare, ed esportazione di slide e report. Per esportare devi aver effettuato l'accesso.</p>

<h2 id="settings">Impostazioni del video</h2>
<p>Si aprono con ⚙ accanto al nome del video, o con <span class="ui">Impostazioni del video</span> nella scheda Esporta. Appartengono a ogni video, con anteprima.</p>
''' + shot('video-settings', 'Impostazioni del video: grafica, posizione e dimensione delle sovrimpressioni.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Voce</th><th>Cosa imposta</th></tr></thead>
  <tbody>
    <tr><td>Colori</td><td>I colori di tabellone, didascalie e cartelli, condivisi dai video del progetto.</td></tr>
    <tr><td>Grafica</td><td>Inclinato, Riquadro, Chiaro o Float.</td></tr>
    <tr><td>Tabellone</td><td>Se compare, posizione, dimensione e conteggio dei set.</td></tr>
    <tr><td>Didascalia del giocatore</td><td>Posizione, dimensione e quali tra numero, nome, fondamentale, valutazione, statistiche, quote per tipo e foto. Le <b>Quote per tipo</b> sono come si dividono per tipo gli attacchi o le battute del giocatore, in tutte le partite del progetto; per come sono stati colpiti gli attacchi, sono quote degli attacchi dello stesso tempo dell'azione a schermo. Per le statistiche scegli le partite conteggiate.</td></tr>
    <tr><td>Velocità di battuta, rotazione, probabilità di vittoria</td><td>Posizione e dimensione. La probabilità di vittoria può anche essere un monitor in fondo all'immagine, con o senza la variazione vicino all'azione (<a href="07-court.html#auto">capitolo 7</a>).</td></tr>
    <tr><td>Cartelli</td><td>Se aprono video, scene e marcatori, e per quanto tempo.</td></tr>
    <tr><td>Dissolvenza</td><td>Se clip e cartelli sfumano, e per quanto.</td></tr>
  </tbody>
</table></div>

<h2 id="range">Cosa esportare</h2>
<p>Scegli nella scheda <span class="ui">Esporta</span> (<a href="05-scene.html#export">capitolo 5</a>).</p>
<ul class="dots">
  <li><span class="ui">Esporta tutto</span>: tutto il video in un MP4.</li>
  <li><span class="ui">Esporta ogni scena</span>: un file per scena, con il suo nome.</li>
  <li><b>Una scena o un marcatore</b>.</li>
  <li><b>Una clip</b>: clic destro e scegli <span class="ui">Esporta solo questa clip…</span> (senza cartello).</li>
</ul>
<p>Prima di sovrascrivere un file l'app chiede conferma. Se un altro programma, come un lettore, tiene aperto quel file, l'app lo dice prima di iniziare: chiudilo lì ed esporta di nuovo. Se viene aperto durante l'esportazione, il video viene salvato con un altro nome, come <code>video (2).mp4</code>. L'esportazione si può annullare, e chiudendo l'app mentre è in corso viene chiesta conferma.</p>

<h2 id="quality">Qualità</h2>
<p>Di norma l'esportazione è in 720p. La scelta di <b>Qualità</b> tra 720p e 1080p compare <b>solo quando tutti i video di partita usati sono almeno in 1080p</b>. I file 1080p sono più grandi e richiedono più tempo.</p>

<h2 id="youtube">Capitoli YouTube</h2>
<p><span class="ui">Esporta anche i capitoli YouTube</span> scrive accanto all'MP4 un .txt con l'inizio di ogni scena. Incollalo nella descrizione di YouTube. YouTube mostra i capitoli solo se sono almeno tre, ciascuno di 10 secondi o più.</p>

<h2 id="slides">Esportare slide e cartelli</h2>
<p>Apri una slide o un cartello, premi <span class="ui">Esporta</span> e scegli il formato.</p>
<ul class="dots">
  <li><span class="ui">Salva come PNG…</span>: la slide aperta come immagine.</li>
  <li><span class="ui">Salva come PDF…</span>: cartelli e slide della scena in un unico PDF.</li>
  <li><span class="ui">Salva come PowerPoint</span>: le slide scelte in un file PowerPoint, volendo con oggetti ancora spostabili lì.</li>
</ul>
<p>Il report della partita si salva in PDF dalla sua finestra (<a href="08-data.html#report">capitolo 8</a>).</p>
'''

    B['player-views.html'] = '''
<h1>11. Vista del giocatore</h1>
<p class="m-lead">Crea un breve video di un attacco o di una difesa come l'ha visto il giocatore. La telecamera vola dal video della partita fino agli occhi del giocatore, mostra le mani del muro e gli spazi tra loro, o la palla in arrivo, e torna alla partita.</p>
''' + shot('views-marks', 'Le mani e la palla segnate sul video. In basso a destra, quello che ha visto l\'attaccante.') + '''
<h2 id="open">Aprirla</h2>
<p>Apri un progetto e premi <span class="ui">Vista del giocatore</span> in alto. Ci sono due schede.</p>
<ul class="dots">
  <li><b>Vista dell'attaccante</b>: come l'attaccante ha visto il muro. Il video dura circa 13 secondi.</li>
  <li><b>Vista del difensore</b>: come la palla è arrivata a chi ha difeso l'attacco. Il video dura circa 15 secondi.</li>
</ul>
<p>Scegli la partita in alto a destra, e la squadra o il giocatore sopra l'elenco. <span class="ui">Torna alla modifica</span> riporta alla schermata di modifica.</p>
<div class="m-note">
  <p>Funziona con le partite che hanno gli angoli del campo impostati (<a href="03-project.html#court">capitolo 3</a>). La posizione della telecamera è calcolata dagli angoli: se sono fuori posto, lo saranno anche le mani e i giocatori.</p>
</div>

<h2 id="attack">Vista dell'attaccante</h2>
<ol class="m-steps">
  <li>Scegli nell'elenco un attacco con il muro. Se nello scout quell'attacco non ha muratori, l'app te lo dice.</li>
  <li>Vai al fotogramma del colpo. <kbd>←</kbd> <kbd>→</kbd> spostano di un fotogramma alla volta. <span class="ui">Al tempo dello scout</span> torna al momento registrato nel file di scout.</li>
  <li>Fai clic al centro di ogni palmo dei muratori: 4 clic per un muro a due, 6 per un muro a tre. Se una mano è nascosta, fai clic più o meno dove si trova.</li>
  <li>Controlla i segni. Il cerchio giallo deve stare sulla palla e i cerchi più grandi, tratteggiati, sulla testa dei muratori; trascina quelli fuori posto. Se un muratore salta inclinato, mettendo il cerchio più grande sulla sua testa il corpo prende la stessa inclinazione.</li>
</ol>
<p>La prima mano segnata fissa il fotogramma del colpo. Se è quello sbagliato, premi <span class="ui">Scegli di nuovo il fotogramma</span>. Se sbagli una mano, premi <span class="ui">Togli una</span> (<kbd>Backspace</kbd>).</p>
<p>L'app stima i numeri dei muratori; se sono sbagliati, correggili in <span class="ui">Muratori</span>. La <span class="ui">Mano d'attacco</span> all'inizio è la destra. Per un mancino scegli <span class="ui">Sinistra</span> una volta, e questo computer lo ricorda per quel giocatore.</p>

<h2 id="dig">Vista del difensore</h2>
<p>L'elenco mostra gli attacchi che sono stati difesi. Puoi filtrarlo per difensore.</p>
<ol class="m-steps">
  <li>Come nella vista dell'attaccante, segna le mani dei muratori nel fotogramma del colpo. Le due schede condividono i segni dello stesso attacco: se ci sono già, non serve rifarli.</li>
  <li>Premi <span class="ui">Avanti: la difesa</span>.</li>
  <li>Vai al fotogramma in cui la palla tocca le braccia del difensore e fai clic sulla palla. Trascina il segno per correggerlo. Se fai clic in un altro fotogramma, il momento della difesa diventa quello.</li>
</ol>
<p><span class="ui">Torna al colpo</span> e <span class="ui">Vai alla difesa</span> passano da un fotogramma all'altro.</p>

<h2 id="players">Correggere la posizione degli altri giocatori</h2>
<p>L'app legge dal video dove si trovano gli altri giocatori. Quando le mani sono segnate, compare un piccolo campo in <span class="ui">Posizione dei giocatori</span>, dove puoi correggerli. La parte bassa del disegno è il lato della telecamera.</p>
''' + shot('views-court', 'Con il puntatore sul disegno del campo, il video mostra un anello ai piedi di ogni giocatore, così puoi confrontare.') + '''
<ul class="dots">
  <li><b>Spostare</b>: trascina il punto del giocatore.</li>
  <li><b>Aggiungere</b>: se manca un giocatore, premi un punto vuoto del disegno.</li>
  <li><b>Togliere</b>: se c'è un giocatore di troppo, trascinalo fuori dal disegno e rilascia.</li>
  <li><b>Annullare</b>: <span class="ui">Torna all'automatico</span> riporta tutti dove li ha letti l'app.</li>
</ul>
<p>L'attaccante e i muratori sono posizionati dai segni sul video, quindi non si possono spostare sul disegno. Il punto con il bordo spesso è il giocatore di cui si vede la vista. Nella vista del difensore, spostando il difensore si sposta anche la vista.</p>

<h2 id="save">Anteprima e salvataggio del video</h2>
<ul class="dots">
  <li><span class="ui">Anteprima</span> (<kbd>Space</kbd>) riproduce subito il risultato. Funziona senza accedere. Può volerci qualche secondo prima che parta.</li>
  <li><span class="ui">Crea il video</span> chiede dove salvare e crea un MP4, senza audio. Alla fine, <span class="ui">Apri cartella</span> mostra il file.</li>
</ul>
<p>Per salvare il video devi accedere, con la prova o un abbonamento (<a href="01-start.html#login">capitolo 1</a>).</p>
<div class="m-note warn">
  <p><strong>I segni restano finché non chiudi l'app</strong>I segni e le posizioni corrette restano quando passi a un'altra azione o scheda, ma si perdono quando l'app viene chiusa. Salva prima i video che vuoi tenere.</p>
</div>
<p>Le mani e la palla sono calcolate dai tuoi clic. I corpi, la postura degli altri giocatori e la traiettoria della palla sono stime. Per controllare un movimento nei dettagli, usa il video della partita.</p>
'''

    B['11-help.html'] = '''
<h1>12. Risoluzione dei problemi</h1>
<p class="m-lead">Problemi comuni e come risolverli. Se il tuo resta, contattaci.</p>

<h2 id="files">Manca un video o un DVW</h2>
<p>Spostando o rinominando i file, o scollegando un disco esterno, risultano mancanti. Premi <span class="ui">Individua…</span> accanto al file e scegli dove si trova ora. Non serve reimportare.</p>

<h2 id="timing">Le clip mostrano il momento sbagliato</h2>
<p>Le clip sono tagliate ai tempi del DVW. Se tutta la partita è sfasata della stessa quantità, correggi nell'app.</p>
<ol class="m-steps">
  <li>Seleziona una battuta nell'elenco e apri la scheda <span class="ui">Correggi dati</span>.</li>
  <li>Porta il video al momento in cui la battuta è colpita (<kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> per i singoli fotogrammi).</li>
  <li>Sotto <b>Sincronia</b> premi <span class="ui">Questo è il momento dell'azione</span>. Tutte le azioni della partita si spostano della stessa quantità.</li>
</ol>
<p>Puoi anche spostare di mezzo secondo alla volta o usare <span class="ui">Azzera lo scostamento</span>. Se lo scostamento cambia a metà partita, risincronizza il DVW in DataVolley o VolleyStation e caricalo con <span class="ui">Individua…</span>. Per una sola azione, cambia IN e OUT di quella clip.</p>

<h2 id="court">Le grafiche sul campo sono fuori posto</h2>
<p>Gli angoli della griglia non sono sugli angoli del campo, o la squadra vicina è sbagliata. Apri <span class="ui">Impostazione campo</span> nella scheda <span class="ui">Mostra</span> e correggi (<a href="03-project.html#court">capitolo 3</a>). Se la telecamera si muove durante la partita, alcuni momenti non combaceranno.</p>

<h2 id="play">Il video non parte, o l'importazione è lenta</h2>
<p>I video in un formato che non si può riprodurre vengono convertiti all'importazione, e per quelli lunghi possono servire minuti.</p>

<h2 id="export">Non riesco a esportare o importare</h2>
<ul class="dots">
  <li><b>Senza accesso</b>: esportazione e seconda partita richiedono l'accesso (<a href="01-start.html#login">capitolo 1</a>).</li>
  <li><b>Prova o abbonamento scaduti</b>: abbonati da <span class="ui">Controlla il tuo piano</span>. I tuoi progetti si aprono ancora.</li>
  <li><b>Un rinnovo non è stato pagato</b>: premi <span class="ui">Paga la fattura non saldata</span> e paga nella pagina fattura di Stripe.</li>
  <li><b>Molto tempo offline</b>: l'accesso vale 30 giorni. Connettiti una volta e apri l'app.</li>
  <li><b>Nessun codice di conferma</b>: controlla lo spam, poi <span class="ui">Invia di nuovo</span>.</li>
</ul>

<h2 id="cancel">Disdire</h2>
<p>L'amministratore della squadra o chi paga può disdire dall'app, o dalla pagina di amministrazione di SyncScout Web.</p>
<ol class="m-steps">
  <li>Premi il tuo account (indirizzo e-mail) in alto a destra nella schermata iniziale.</li>
  <li>Premi <span class="ui">Gestisci piano / disdici</span>. La pagina di Stripe si apre nel browser.</li>
  <li>Scegli lì di disdire. Puoi anche cambiare la carta e vedere le fatture.</li>
</ol>
<ul class="dots">
  <li>Dopo la disdetta puoi usare l'app fino alla fine del periodo pagato, e fino ad allora puoi annullarla.</li>
  <li>Progetti e video esportati restano sul computer.</li>
  <li>Il pulsante compare solo con un abbonamento a pagamento o un rinnovo non pagato. La prova non va disdetta; nulla viene addebitato in automatico.</li>
  <li>Si apre per gli amministratori della squadra e per chi paga (entrato con l'e-mail usata per il pagamento o con l'indirizzo di contatto della squadra).</li>
  <li>Se sei entrato con il codice di visualizzazione, chiede il codice amministratore. Se non lo conosci, chiedilo all'amministratore della squadra.</li>
  <li>Chi paga può disdire anche sul sito Link di Stripe, che gestisce i pagamenti.</li>
</ul>

<h2 id="update">Non riesco ad aggiornare</h2>
<p>Se un aggiornamento fallisce su Windows, usa <span class="ui">Apri la pagina di download</span> e installa da lì la nuova versione. Il software di sicurezza potrebbe bloccarlo. <span class="ui">Mostra il registro</span> apre update.log; allegalo quando ci contatti. Se l'app per Mac non riesce a sostituirsi, spostala nella cartella Applicazioni e aprila da lì, o installa la nuova versione dal sito del prodotto.</p>

<h2 id="data">Dove sono i tuoi dati</h2>
<ul class="dots">
  <li>Video e file DVW restano dov'erano. L'app non li copia né li sposta mai.</li>
  <li>La cartella della libreria contiene l'elenco delle partite, le griglie del campo e i progetti. Per passare a un altro computer, sposta l'intera cartella e sceglila con <span class="ui">Cambia libreria</span>; usa <span class="ui">Individua…</span> se cambiano i percorsi di video e DVW.</li>
  <li>Scene, video e partite eliminati vanno in una cartella "deleted", non sono cancellati subito.</li>
</ul>

<h2 id="contact">Contatti</h2>
<p>Scrivi a <a href="mailto:syncscout@courtend.net">syncscout@courtend.net</a> indicando la versione dell'app (in alto a sinistra nella finestra), Windows o Mac, cosa è successo e uno screenshot.</p>
'''
    return B
