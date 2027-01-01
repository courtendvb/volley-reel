# The Portuguese (Brazil) manual: the same chapters and anchors as the Japanese one in gen.py. gen.py calls build().
# Names of buttons and tabs are the app's own Portuguese ones (src/shared/i18n-pt.ts).

CH = [
    ('index.html', 'Manual', 'Sumário'),
    ('01-start.html', 'Primeiros passos', 'Instalação, acesso e o teste de 14 dias, palavras usadas no app'),
    ('02-import.html', 'Importar partidas', 'Colocar vídeos e arquivos DVW na biblioteca'),
    ('03-project.html', 'Criar um projeto', 'Escolher a equipe analisada e ajustar a quadra'),
    ('04-find.html', 'Encontrar jogadas', 'A lista de jogadas, os filtros e a consulta detalhada'),
    ('05-scene.html', 'Cenas e vídeos', 'Organizar clipes por marcador e exportar um MP4'),
    ('06-draw.html', 'Desenhar no vídeo', 'Objetos e texto, tempo, câmera lenta e pausas, cartões de título, slides'),
    ('07-court.html', 'Sobreposições na quadra', 'O placar, zonas, trajetórias, mapas de calor, distribuição de levantamentos'),
    ('08-data.html', 'Slides de dados e relatórios', 'Slides de dados, modelos, relatório da partida, análise'),
    ('09-compare.html', 'Vídeos de comparação', 'Assistir a dois vídeos lado a lado'),
    ('10-export.html', 'Exportação em detalhes', 'Configurações do vídeo, o que exportar, slides e PDF'),
    ('player-views.html', 'Visão do jogador', 'Criar um vídeo de um ataque ou de uma defesa como o jogador viu'),
    ('11-help.html', 'Solução de problemas', 'Perguntas comuns e como falar conosco'),
]

UI = {
    'html_lang': 'pt-BR', 'manual': 'Manual', 'toc': 'Sumário', 'toc_label': 'Capítulos', 'prev': 'Anterior', 'next': 'Próximo',
    'pager_label': 'Capítulo anterior e próximo', 'site_label': 'Site', 'site': 'Site do produto', 'download': 'Baixar',
    'site_page': '../../index.html',
    'lead': 'Como transformar arquivos de scout do DataVolley ou do VolleyStation e o vídeo da partida em material para a reunião da equipe. Leia do começo e você chegará ao primeiro vídeo exportado.',
    'note': 'As telas deste manual estão em inglês e mostram dados de scout fictícios de uma equipe fictícia, o Riverside Herons. O app mudou um pouco desde que elas foram feitas, por isso alguns botões podem estar diferentes ou em outro lugar; o texto segue o app atual.',
}


def build(shot, site_shot):
    B = {}

    B['01-start.html'] = '''
<h1>1. Primeiros passos</h1>
<p class="m-lead">Instale o app, entre na sua conta e conheça as palavras que ele usa.</p>

<h2 id="install">Instalação</h2>
<p>Baixe a versão para o seu computador na <a href="../../index.html#download">seção de download do site do produto</a>. Os vídeos e os arquivos de scout ficam no seu computador; eles nunca são enviados.</p>
<h3>Windows</h3>
<ol class="m-steps">
  <li>Clique em Download, salve o instalador (<code>syncscout-video-editor-setup-…exe</code>) e abra-o.</li>
  <li>Se aparecer "O Windows protegeu o computador", clique em <span class="ui">Mais informações</span> e depois em <span class="ui">Executar assim mesmo</span>. Isso aparece porque o app ainda não é assinado.</li>
  <li>Siga os passos na tela. O SyncScout Video Editor é adicionado à área de trabalho e ao menu Iniciar.</li>
</ol>
<p>Quando há uma versão nova, o app avisa no topo da janela. Clique em <span class="ui">Reiniciar para atualizar</span>, ou ele se atualiza quando você fechar o app.</p>
<h3>Mac</h3>
<ol class="m-steps">
  <li>Abra "Sobre Este Mac" no menu Apple. Baixe a versão Apple silicon se "Chip" mostrar Apple M…, ou a versão Intel se "Processador" mostrar Intel.</li>
  <li>Abra a imagem de disco e arraste o app para a pasta Aplicativos.</li>
  <li>Na primeira vez, abra pelos Ajustes do Sistema → Privacidade e Segurança → <span class="ui">Abrir Mesmo Assim</span>, porque ele ainda não tem assinatura da Apple.</li>
</ol>
<p>O app para Mac também avisa no topo da janela quando há uma versão nova, e <span class="ui">Reiniciar para atualizar</span> a instala. Abra o app pela pasta Aplicativos: quando ele roda a partir da imagem de disco ou de onde foi baixado, só consegue avisar, e você instala a versão nova pelo site do produto. As versões novas para Mac saem com menos frequência que as do Windows.</p>
<h3 id="language">O idioma do app</h3>
<p><span class="ui">Configurações</span> → <span class="ui">Idioma e tela</span> oferece 日本語, English, Español, Português (Brasil) e Italiano.</p>

<h2 id="login">Entrar na conta e o teste de 14 dias</h2>
<p>Sem entrar na conta você pode importar uma partida e editar com ela. Para importar uma segunda partida e para qualquer exportação é preciso entrar.</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Sem entrar</th><th>Conectado (teste ou assinatura)</th></tr></thead>
  <tbody><tr>
    <td>Importar uma partida<br>Criar e editar projetos, cenas e vídeos com ela<br>Criar e pré-visualizar objetos, slides e slides de dados</td>
    <td>Importar a segunda partida em diante<br>Exportar vídeos (MP4)<br>Exportar slides (PNG, PDF, PowerPoint)<br>Salvar o relatório da partida em PDF</td>
  </tr></tbody>
</table></div>
<ol class="m-steps">
  <li>Na tela inicial, clique em <span class="ui">Entrar</span> no canto superior direito, ao lado dos projetos.</li>
  <li>Digite seu e-mail, clique em <span class="ui">Enviar código</span> e digite o código recebido. Não há senha. Se o código não chegar, veja a pasta de spam.</li>
  <li>Escolha a equipe.
    <ul class="dots">
      <li><b>Primeira vez</b>: <span class="ui">Começar o teste grátis</span> cria a sua própria equipe, e tudo funciona por 14 dias. Não é preciso cartão, e nada é cobrado automaticamente quando o teste termina. O ID da equipe e os códigos de acesso são criados para você e enviados ao seu e-mail (veja abaixo).</li>
      <li><b>Já usa o SyncScout</b>: entre com o ID da equipe e o código de acesso ou o código de administrador que o administrador da equipe passou. Você usa a assinatura da equipe. Para gerenciar ou cancelar a assinatura, entre com o código de administrador.</li>
    </ul>
  </li>
</ol>
<h3 id="web">Entrar no SyncScout Web</h3>
<p>Começar o teste pelo app também cria o ID da equipe, o código de acesso e o código de administrador do SyncScout Web (<code>app.syncscout.courtend.net</code>). Mostrar partidas a jogadores e comissão, publicar ou excluir partidas e trocar os códigos se faz na web.</p>
<ul class="dots">
  <li><b>Por e-mail</b>: os três valores e o endereço da web são enviados ao seu e-mail quando o teste começa.</li>
  <li><b>No app</b>: <span class="ui">Dados de acesso do SyncScout Web</span>, na tela da conta, mostra os valores atuais, mesmo depois de você mudá-los na web. Ali também há <span class="ui">Copiar</span>, <span class="ui">Abrir o SyncScout Web</span> e <span class="ui">Abrir a página de administração</span>. Só os administradores da equipe veem os códigos.</li>
</ul>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Valor</th><th>Para que serve</th></tr></thead>
  <tbody>
    <tr><td>ID da equipe</td><td>Digitado junto com um dos códigos para entrar na web.</td></tr>
    <tr><td>Código de acesso</td><td>Jogadores e comissão assistem às partidas na web com ele. Outras pessoas também entram na sua equipe neste app com ele.</td></tr>
    <tr><td>Código de administrador</td><td>Abre a página de administração na web. Não passe aos jogadores. Quem entra com ele no app se torna administrador da equipe.</td></tr>
  </tbody>
</table></div>
<p>Na página de administração na web você pode trocar o ID da equipe e os dois códigos por outros mais fáceis.</p>
<div class="m-note">
  <strong>Quando o teste ou a assinatura termina</strong>
  <p>Não é mais possível adicionar partidas, criar projetos nem exportar. Os projetos que você criou continuam abrindo e podem ser editados, e nada no seu computador é apagado. Comece uma assinatura em <span class="ui">Ver seu plano</span>.</p>
</div>
<div class="m-note">
  <strong>Para cancelar</strong>
  <p>O administrador da equipe ou quem paga usa <span class="ui">Gerenciar plano / cancelar</span> na tela da conta (<a href="11-help.html#cancel">capítulo 12</a>).</p>
</div>
<div class="m-note">
  <strong>Em um ginásio sem internet</strong>
  <p>O acesso continua válido por 30 dias sem conexão. Depois disso, conecte-se uma vez e abra o app para renová-lo.</p>
</div>

<h2 id="words">Palavras usadas no app</h2>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Palavra</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td><b>Biblioteca</b></td><td>A lista de partidas importadas (um vídeo e seu DVW). Você cria uma no computador e todos os projetos a usam. Os vídeos e arquivos DVW não são copiados; são usados onde estão.</td></tr>
    <tr><td><b>Projeto</b></td><td>Uma equipe analisada e suas partidas. O melhor é um projeto por equipe.</td></tr>
    <tr><td><b>Jogada</b></td><td>Uma linha do DVW (saque, recepção, ataque e assim por diante).</td></tr>
    <tr><td><b>Clipe</b></td><td>Um trecho curto de vídeo cortado em torno de uma jogada.</td></tr>
    <tr><td><b>Marcador</b></td><td>Um número de 1 a 6 dado a um clipe. A cena agrupa os clipes por marcador.</td></tr>
    <tr><td><b>Cena</b></td><td>Clipes organizados por marcador: um tema que você quer mostrar, como aces ou erros de recepção.</td></tr>
    <tr><td><b>Vídeo</b></td><td>Cenas em ordem. É o que você exporta como MP4, com um cartão de título antes de cada cena.</td></tr>
  </tbody>
</table></div>
'''

    B['02-import.html'] = '''
<h1>2. Importar partidas</h1>
<p class="m-lead">Junte o vídeo de cada partida com o DVW dela (arquivo de scout do DataVolley ou do VolleyStation) e coloque na biblioteca.</p>
<h2 id="library">Escolher a biblioteca</h2>
<p>Na primeira vez, o app pede uma pasta para usar como biblioteca. Uma pasta vazia vira uma biblioteca nova; a pasta de uma biblioteca já usada continua de onde parou. <span class="ui">Trocar biblioteca</span> muda depois.</p>
<div class="m-note warn">
  <strong>Não mova os vídeos nem os arquivos DVW</strong>
  <p>A biblioteca não os copia; ela lembra onde estão. Se você mover ou renomear um arquivo, ele some. Nesse caso, clique em <span class="ui">Localizar…</span> ao lado dele e escolha o novo lugar.</p>
</div>

<h2 id="folders">Importar de pastas</h2>
<ol class="m-steps">
  <li>Na tela inicial, clique em <span class="ui">Importar de pastas</span> e escolha as pastas com seus vídeos e arquivos DVW.</li>
  <li>Os arquivos DVW e os vídeos encontrados são emparelhados pela data e pelos códigos das equipes. A coluna de conferência diz como cada par foi feito.</li>
  <li>Se um par estiver errado, escolha outro vídeo na linha. Desmarque as linhas que não quiser.</li>
  <li>Clique no botão de importar.</li>
</ol>
''' + shot('import-scan', 'Importando de pastas: cada DVW emparelhado com seu vídeo.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Conferência</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td>Data e equipes</td><td>A data e os dois códigos de equipe bateram com o nome do arquivo.</td></tr>
    <tr><td>Data e uma equipe</td><td>A data e um código de equipe bateram.</td></tr>
    <tr><td>Só a data (confira)</td><td>Só a data bateu. Confira se o vídeo é o certo.</td></tr>
    <tr><td>Mesma pasta</td><td>Um vídeo na mesma pasta do DVW.</td></tr>
    <tr><td>Sem vídeo</td><td>Nenhum vídeo serve. Escolha você mesmo.</td></tr>
  </tbody>
</table></div>
<p>Dar aos vídeos um nome com a data e os códigos das equipes, como <code>2026-10-10 RSH vs HCF.mp4</code>, faz o emparelhamento sair certo.</p>

<h2 id="one">Importar uma partida</h2>
<p>Clique em <span class="ui">Importar uma partida</span>, escolha o vídeo da partida e depois o arquivo de scout (.dvw ou .vsm).</p>

<h2 id="notes">Bom saber</h2>
<ul class="dots">
  <li><b>Use o DVW sincronizado com aquele vídeo.</b> Os clipes são cortados nos tempos gravados no DVW, então sincronize-o com o vídeo no DataVolley ou no VolleyStation antes. Se a partida inteira estiver deslocada pelo mesmo tanto, corrija no app com <b>Tempo</b> (<a href="11-help.html#timing">capítulo 12</a>). O app avisa na importação se os tempos do DVW passam do fim do vídeo.</li>
  <li><b>Vídeos em um formato que não dá para reproduzir como estão</b> são convertidos na importação. Vídeos longos demoram.</li>
  <li>Sem entrar na conta, a biblioteca guarda uma partida.</li>
</ul>

<h2 id="list">A lista da biblioteca</h2>
''' + shot('library', 'Uma biblioteca com quatro partidas. O projeto feito com elas está à direita.') + '''
<ul class="dots">
  <li>Digite códigos de equipe ou datas na caixa do topo para reduzir a lista (por exemplo <code>RSH 2026-10</code>).</li>
  <li>O botão de abrir em uma partida cria um projeto só dela, com a equipe escolhida como analisada, para uma olhada rápida.</li>
  <li>A lista é dividida em abas por <b>temporada</b> (<a href="#season">descrito abaixo</a>).</li>
  <li><span class="ui">Excluir</span>, no menu "…" de uma partida, pergunta entre <span class="ui">Só da biblioteca</span> e <span class="ui">Arquivos para a lixeira também</span>. A primeira opção mantém o vídeo e o arquivo de scout. A segunda também move o vídeo da partida (e, num vídeo só de ralis, o .segments.json ao lado) para a lixeira, de onde pode ser restaurado. O arquivo de scout é mantido: é pequeno, e às vezes o original é necessário depois. Quando o vídeo completo de uma partida que tem a versão só de ralis é excluído, os projetos que usam a partida passam para a versão só de ralis na próxima abertura, e os clipes das cenas e as marcas de saque vão para ela. Arquivos que outra partida também usa são mantidos.</li>
</ul>
<h3 id="season">Temporadas</h3>
<p>A partida importada vai sozinha para a temporada da sua data (a partir de julho, por exemplo <code>2026/27</code>). Se ainda não existe essa temporada, o app a cria. Partida sem data fica em <span class="ui">Não definida</span>.</p>
<ul class="dots">
  <li>Para mover uma partida, escolha <span class="ui">Mudar temporada…</span> no menu "…" dela.</li>
  <li>Com a lista filtrada, e na aba <span class="ui">Não definida</span>, <span class="ui">Mudar a temporada das partidas exibidas</span> move de uma vez todas as partidas mostradas.</li>
  <li>Para separar liga e copa do mesmo ano, clique em <span class="ui">Duplicar</span> em <span class="ui">Configurações</span> → <span class="ui">Temporada</span> para criar uma segunda temporada e mova as partidas.</li>
</ul>
<p>O <a href="08-data.html#season">capítulo 8</a> lista o que cada temporada pode ter de próprio.</p>
'''

    B['03-project.html'] = '''
<h1>3. Criar um projeto</h1>
<p class="m-lead">Escolha uma equipe para analisar e reúna as partidas dela. Faça um projeto por equipe, seja para revisar o seu time, seja para estudar um adversário.</p>

<h2 id="new">Um projeto novo</h2>
<ol class="m-steps">
  <li>Na tela inicial, clique em <span class="ui">Novo projeto</span>.</li>
  <li>Digite um nome (por exemplo <code>Riverside Herons 2026</code>).</li>
  <li>Escolha a <b>Equipe analisada</b> entre as equipes da biblioteca. As partidas que ela jogou viram as candidatas.</li>
  <li>Marque as partidas a usar. <span class="ui">Marcar todas as candidatas</span> marca todas.</li>
  <li>Clique em <span class="ui">Criar</span>. O projeto é criado na pasta de projetos da biblioteca; use <span class="ui">Escolher um local e criar…</span> para colocar em outro lugar.</li>
</ol>
''' + shot('new-project', 'RSH escolhida como equipe analisada, com as partidas marcadas.') + '''
<div class="m-note">
  <strong>A equipe analisada é a "nossa equipe" no projeto</strong>
  <p>Jogando em casa ou fora, a equipe analisada conta como a nossa: fica à esquerda no placar e o filtro de equipe a trata como nossa. Para estudar um adversário, crie um projeto com ele como equipe analisada.</p>
</div>
<p>O projeto começa com a temporada da maioria das partidas. Mude em <span class="ui">Configurações</span> → <span class="ui">Temporada</span>.</p>
<p>Para adicionar ou tirar partidas depois, clique no botão de partidas no topo da tela.</p>

<h2 id="court">Conferir a grade da quadra</h2>
<p>Quando você abre uma partida pela primeira vez, o app encontra as linhas da quadra no vídeo e ajusta uma grade. Zonas, trajetórias e mapas de calor são desenhados na quadra com ela.</p>
''' + site_shot('court-autofit.jpg', 'Logo após o ajuste automático. Confira se os quatro pontos estão nos cantos da quadra e clique em Concluído.') + '''
<ol class="m-steps">
  <li>Veja se os quatro pontos estão onde as linhas de fundo encontram as laterais. Arraste os que estiverem fora.</li>
  <li>Confira <b>Equipe próxima (1º set)</b>: a equipe do lado da câmera. O app calcula os sets seguintes e a troca de lado aos 8 pontos no 5º set.</li>
  <li>Clique em <span class="ui">Concluído</span>. A grade é salva com a partida e usada também por outros projetos.</li>
</ol>
<p>Se ela não foi encontrada, ou para corrigir depois, abra <span class="ui">Configuração da quadra</span> no fim da aba <span class="ui">Exibir</span>, abaixo do vídeo.</p>

<h2 id="screen">A tela de edição</h2>
''' + shot('scene', 'Um projeto aberto: lista de jogadas à esquerda, vídeo no meio, cena à direita.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Onde</th><th>O quê</th></tr></thead>
  <tbody>
    <tr><td>Esquerda</td><td>Filtros e lista de jogadas (<a href="04-find.html">capítulo 4</a>).</td></tr>
    <tr><td>Meio</td><td>O vídeo e quatro abas abaixo dele: <b>Clipes</b> para o trecho do clipe e a câmera lenta, <b>Objetos</b> para o que você desenha, <b>Exibir</b> para o placar e as sobreposições na quadra, <b>Corrigir dados</b> para o tempo e os pontos da jogada selecionada, o deslocamento de tempo da partida e a conferência dos lançamentos.</td></tr>
    <tr><td>Direita</td><td>Três abas: a cena, o vídeo e Exportar (<a href="05-scene.html">capítulo 5</a>).</td></tr>
    <tr><td>Topo</td><td>Início, partidas, Criar (modelos, slides de dados, relatórios e mais), relatório da partida, análise, atalhos e configurações.</td></tr>
  </tbody>
</table></div>
<p>Pressione <kbd>?</kbd> ou <span class="ui">Atalhos</span> para ver a lista de teclas.</p>
<p>▶ abaixo do vídeo (<kbd>Space</kbd>) reproduz e pausa a imagem da tela. À direita, <span class="ui">Reproduzir cena</span> toca a cena aberta e <span class="ui">Reproduzir vídeo</span> o vídeo inteiro, do começo. <span class="ui">Parar</span> encerra.</p>
<h3 id="settings">Configurações</h3>
<p><span class="ui">Configurações</span>, no topo, tem cinco grupos: <b>Equipes e dados</b>, <b>Visual</b>, <b>Quadra e jogadas</b>, <b>Reprodução e clipes</b> e <b>Aplicativo</b>. Digite uma palavra em <span class="ui">Buscar configurações</span> para achar uma página. Cada página diz onde é guardada e se salva na hora ou com <span class="ui">Salvar</span>. Antes de descartar mudanças não salvas, o app pergunta.</p>
'''

    B['04-find.html'] = '''
<h1>4. Encontrar jogadas</h1>
<p class="m-lead">Reduza a lista de jogadas à esquerda até o que você quer mostrar. Clique numa jogada para assistir.</p>

<h2 id="list">A lista de jogadas</h2>
<p>Cada linha é uma jogada do DVW: set, placar, equipe, número e nome, direção da bola (↑↓), fundamento e avaliação, e a combinação de ataque ou as zonas.</p>
<ul class="dots">
  <li>Clique numa linha para reproduzir a partir de um pouco antes dela (o trecho se repete).</li>
  <li><kbd>↑</kbd> <kbd>↓</kbd> passa entre as jogadas, <kbd>Space</kbd> reproduz e pausa, <kbd>←</kbd> <kbd>→</kbd> volta e avança, <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> move um quadro.</li>
  <li><b>1–6</b>, na ponta direita, coloca a jogada na cena (<a href="05-scene.html">capítulo 5</a>).</li>
  <li>Um ponto ao lado do número do set indica que a jogada está em alguma cena do projeto. Passe o mouse na linha para ver em quais cenas e vídeos.</li>
</ul>

<h2 id="filter">Filtros</h2>
''' + shot('filter', 'Os filtros reduzindo a lista por equipe, fundamento e avaliação.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Filtro</th><th>Como usar</th></tr></thead>
  <tbody>
    <tr><td>Partidas</td><td>A caixa do topo escolhe todas as partidas ou uma. <span class="ui">Mais antigas primeiro</span> e <span class="ui">Mais recentes primeiro</span> mudam a ordem.</td></tr>
    <tr><td>Equipe</td><td>Todas, nossa equipe (a analisada) ou o adversário.</td></tr>
    <tr><td>Corte</td><td>A duração do clipe. <b>Em torno da jogada</b> vai de alguns segundos antes a alguns depois; <b>Até o fim do rali</b> vai até o fim do rali. <b>Rali completo</b> reproduz rali por rali a partir do saque.</td></tr>
    <tr><td>Direção</td><td>Se a bola sobe ou desce na tela. Precisa da quadra ajustada.</td></tr>
    <tr><td>Jogador</td><td>Um ou vários jogadores.</td></tr>
    <tr><td>Fundamento</td><td>Saque, Recepção, Ataque, Bloqueio, Defesa, Levantamento. Escolha quantos quiser.</td></tr>
    <tr><td>Avaliação</td><td># + ! - / =. Com um fundamento escolhido, aparece o significado para ele.</td></tr>
    <tr><td>Situação de jogo</td><td>Set, placar, rotação, rotação do adversário, jogadores em quadra, fase (após recepção ou transição) e a avaliação da recepção. <b>Placar</b> (0–9, 10–19, 20–) usa os pontos da equipe que está na frente antes do rali. <b>Em quadra</b> mantém as jogadas enquanto o jogador escolhido está em quadra (em qualquer lugar, na rede ou no fundo). Vários jogadores na mesma linha significam qualquer um deles; cada linha criada com <span class="ui">+ Adicionar condição</span> também precisa valer (por exemplo, A na rede e B no fundo).</td></tr>
    <tr><td>Jogadas vizinhas</td><td>O fundamento, a avaliação e a equipe da jogada logo antes ou depois no rali. O próprio levantamento é pulado (por exemplo, ataques após a recepção). Para achar os levantamentos, escolha Levantamento em Fundamento.</td></tr>
    <tr><td>Detalhes</td><td>Tempo, combinação (combinações de ataque e chamadas do levantador), tipo de golpe e zonas.</td></tr>
    <tr><td>Consulta detalhada</td><td>Digite números e códigos como texto curto (<a href="#query">descrito abaixo</a>).</td></tr>
  </tbody>
</table></div>
<p>Um filtro sem nada escolhido significa todos. Abaixo você vê quantas jogadas atendem, do total.</p>
<ul class="dots">
  <li><span class="ui">Limpar filtros</span> remove todos.</li>
  <li><span class="ui">+ Salvar condições</span> guarda um conjunto de filtros com um nome; clique nele para voltar.</li>
  <li><span class="ui">Adicionar os resultados a um marcador…</span> coloca todas as jogadas encontradas no marcador escolhido.</li>
</ul>

<h2 id="query">Consulta detalhada</h2>
<p>Abra <span class="ui">Consulta detalhada (posse, rali, jogada)</span> abaixo dos filtros para digitar condições como texto curto. Sugestões aparecem enquanto você digita: escolha com <kbd>↑</kbd> <kbd>↓</kbd> e pressione <kbd>Enter</kbd>. Cada condição vira uma etiqueta; clique nela para remover. Um texto que pode significar duas coisas oferece as duas, então confira as palavras na etiqueta. Maiúsculas e minúsculas são iguais.</p>

<h3 id="query-who">Equipe e número</h3>
<p><kbd>*</kbd> é a equipe analisada e <kbd>a</kbd> o adversário, tenha cada uma jogado em casa ou fora. (Quando a equipe analisada não é conhecida, o * do próprio DVW é o mandante e a o visitante.) Um número é lido como jogador quando alguma partida pesquisada tem um jogador com ele.</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Digite</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td><kbd>*17</kbd></td><td>Todas as jogadas do número 17 da equipe analisada</td></tr>
    <tr><td><kbd>a17PV</kbd></td><td>Número 17 do adversário, combinação PV</td></tr>
    <tr><td><kbd>a17PV#</kbd></td><td>Dessas, as avaliadas com #</td></tr>
    <tr><td><kbd>*5R=</kbd></td><td>Erros de recepção do número 5 da equipe analisada</td></tr>
    <tr><td><kbd>aKB</kbd></td><td>Levantamentos do adversário com a chamada KB</td></tr>
    <tr><td><kbd>aS</kbd></td><td>Saques do adversário</td></tr>
  </tbody>
</table></div>
<p>Com vários adversários, <kbd>a17</kbd> corresponde ao número 17 de qualquer um deles.</p>

<h3 id="query-play">Fundamento, avaliação, combinação, zonas</h3>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Digite</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td><kbd>S</kbd> <kbd>R</kbd> <kbd>E</kbd> <kbd>A</kbd> <kbd>D</kbd> <kbd>B</kbd> <kbd>F</kbd></td><td>Saque, recepção, levantamento, ataque, defesa, bloqueio, bola de graça</td></tr>
    <tr><td><kbd>R#</kbd></td><td>Uma avaliação (# + ! - / =)</td></tr>
    <tr><td><kbd>PV#+</kbd> <kbd>aS=/</kbd></td><td>Várias avaliações de uma vez; qualquer uma serve</td></tr>
    <tr><td><kbd>AH</kbd> <kbd>*80AH#</kbd></td><td>A letra logo após o fundamento é o tipo de bola (H M Q T U N O, o mesmo do filtro Tempo). AH é um ataque de bola alta</td></tr>
    <tr><td><kbd>X5</kbd> <kbd>KB</kbd></td><td>Combinação de ataque, chamada do levantador</td></tr>
    <tr><td><kbd>KBF</kbd></td><td>Chamada do levantador e atacante alvo: F é a zona 4, B zona 2/1, C zona 3, P pipe, S levantador</td></tr>
    <tr><td><kbd>A40</kbd> <kbd>A4</kbd></td><td>Zonas. Dois dígitos são início e fim, 0 significa qualquer (A40: ataques da zona 4). Um dígito é o fim (A4: para a zona 4)</td></tr>
  </tbody>
</table></div>

<h3 id="query-comma">Depois da vírgula: rotação e recepção</h3>
<p>Uma vírgula (ou ponto e vírgula, <kbd>;</kbd>) acrescenta uma condição de rotação ou de recepção. A rotação vai de <kbd>Z1</kbd> a <kbd>Z6</kbd> (a zona em que está o levantador). Vários dígitos significam qualquer uma dessas rotações (<kbd>Z165</kbd> é Z1, Z6 ou Z5).</p>
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Digite</th><th>Significado</th></tr></thead>
  <tbody>
    <tr><td><kbd>a17PV,Z1</kbd></td><td>Número 17 do adversário, PV, com a equipe que ataca (aqui o adversário) na Z1</td></tr>
    <tr><td><kbd>a17PV,*Z1</kbd></td><td>O mesmo, com a equipe analisada na Z1</td></tr>
    <tr><td><kbd>aZ1</kbd></td><td>Jogadas das duas equipes enquanto o adversário está na Z1</td></tr>
    <tr><td><kbd>*KA;aZ165</kbd></td><td>Chamada KA da equipe analisada com o adversário na Z1, Z6 ou Z5</td></tr>
    <tr><td><kbd>*Z12345</kbd></td><td>Jogadas com a equipe analisada em qualquer rotação menos a Z6</td></tr>
    <tr><td><kbd>*80A,R#+</kbd></td><td>Ataques do número 80 da equipe analisada após recepção # ou +</td></tr>
    <tr><td><kbd>aKBF,R-,*Z4</kbd></td><td>Combinado: KBF do adversário após recepção -, com a equipe analisada na Z4</td></tr>
  </tbody>
</table></div>
<p>Uma condição de recepção vale só para o ataque que vem dessa recepção, não para a transição. <kbd>R#+</kbd> sozinho busca as próprias recepções.</p>

<h3 id="query-rows">Combinar com as jogadas vizinhas</h3>
<p>Várias etiquetas na mesma linha precisam valer para a mesma jogada. As três opções sob a linha mudam a busca.</p>
<ul class="dots">
  <li><b>Atende / Não atende</b>: se a condição está presente ou não.</li>
  <li><b>Mesmo / Anterior / Próxima</b>: onde procurar.</li>
  <li><b>Jogada / Posse / Rali</b>: a unidade. A posse são as jogadas de uma equipe até a bola passar para o outro lado. Com Rali você também escolhe mesma equipe, adversário ou qualquer (não aparece quando uma etiqueta já nomeia uma equipe).</li>
</ul>
<p>Digitar um número na primeira linha define a unidade como Jogada, então você vê só as jogadas desse jogador. Mude para Posse ou Rali para ver o que aconteceu em volta. <span class="ui">+ Adicionar condição</span> cria uma linha; as jogadas precisam atender a todas as linhas.</p>

<h2 id="code">Corrigir códigos</h2>
<p>Erros de scout, como avaliação ou jogador errado, podem ser corrigidos no app. O jeito mais rápido é selecionar a jogada e pressionar <kbd>Enter</kbd>: o código abre em uma linha; edite e pressione <kbd>Enter</kbd> para salvar e abrir a próxima jogada. <kbd>↑</kbd> <kbd>↓</kbd> passa entre as jogadas (salvando as mudanças) e <kbd>Esc</kbd> fecha. Para escolher cada parte em listas, ou excluir e adicionar jogadas, <b>clique com o botão direito</b> na linha, abra <span class="ui">Corrigir o código</span>, escolha jogador, fundamento, tipo, avaliação, combinação e zonas, ou edite o código, e clique em <span class="ui">Salvar</span>.</p>
<ul class="dots">
  <li>As jogadas corrigidas aparecem marcadas na lista: ✎ código, ⌖ pontos, ＋ adicionada. Filtros, relatórios, slides de dados e sobreposições usam os códigos corrigidos.</li>
  <li>Numa partida com correções, <span class="ui">Só jogadas corrigidas</span> e <span class="ui">Mostrar jogadas excluídas</span> aparecem acima da lista.</li>
  <li>As correções ficam na biblioteca; o arquivo de scout não é alterado. <span class="ui">Voltar ao código do arquivo</span> desfaz a qualquer momento.</li>
  <li>Se depois você trocar o arquivo de scout e o código daquela linha tiver mudado, a correção não é usada.</li>
</ul>
<h3>Corrigir onde a bola foi tocada e onde caiu</h3>
<p>Você também pode corrigir o ponto inicial e o final de uma jogada. Os pontos corrigidos são usados nas sobreposições da quadra.</p>
<ul class="dots">
  <li><b>No vídeo</b>: selecione a jogada, clique em <span class="ui">Corrigir os pontos na quadra</span> na aba <span class="ui">Corrigir dados</span> e arraste na quadra do ponto inicial ao final. Os pontos atuais aparecem em verde (início) e vermelho (fim); arraste um deles ou trace uma linha nova. Pressione <kbd>Esc</kbd> para terminar. Precisa da quadra ajustada.</li>
  <li><b>Num diagrama da quadra</b>: arraste do mesmo jeito na janela <span class="ui">Corrigir o código</span>, ou por <span class="ui">Corrigir num diagrama da quadra…</span>. A equipe da jogada fica embaixo.</li>
</ul>
<p>Em saques e ataques, se a zona de um ponto difere da do código, clique em <span class="ui">Ajustar as zonas também</span> para pôr no código as zonas dos pontos.</p>
<p><span class="ui">Limpar os pontos</span> os remove e <span class="ui">Voltar aos pontos do arquivo</span> os restaura. As linhas de recepção e defesa são desenhadas a partir dos pontos do saque ou ataque adversário.</p>
<h3>Excluir e adicionar jogadas</h3>
<p><span class="ui">Excluir esta jogada</span> remove uma jogada lançada por engano, sem perguntar; desfaça pelo aviso no topo ou com <kbd>Ctrl</kbd> + <kbd>Z</kbd>. Mais tarde, ative <span class="ui">Mostrar jogadas excluídas</span> e clique com o botão direito na linha apagada. O clipe de uma jogada excluída não toca mais.</p>
<p><span class="ui">Adicionar uma jogada depois desta…</span> insere uma jogada que faltou. O tempo começa na posição do vídeo ou um segundo depois da jogada de cima; <span class="ui">Indicador</span> usa a posição atual e <span class="ui">−1f</span> <span class="ui">+1f</span> andam por quadros.</p>
<h3>Gravar o arquivo de scout corrigido</h3>
<p><span class="ui">Correções e exportação desta partida…</span> lista as correções da partida, que você desfaz uma a uma ou todas de uma vez.</p>
<ul class="dots">
  <li><span class="ui">Gravar como DVW…</span> grava um .dvw novo com as correções, separado do original. O DataVolley abre esse arquivo.</li>
  <li><span class="ui">Gravar como VSM…</span> é para partidas importadas de um .vsm do VolleyStation.</li>
</ul>
<p>O arquivo de scout original nunca é sobrescrito.</p>

<h2 id="check">Conferir os lançamentos</h2>
<p><b>Conferir os dados</b>, no fim da aba <span class="ui">Corrigir dados</span>, percorre o scout da partida em busca de jogadas que talvez tenham sido lançadas errado. Não olha o vídeo: lista o que não bate com as regras do vôlei ou com as jogadas antes e depois.</p>
<ul class="dots">
  <li>Saque de um jogador fora da ordem de saque</li>
  <li>Quarto toque da mesma equipe, ou dois toques seguidos do mesmo jogador</li>
  <li>Jogador do fundo que bloqueia, ou ataca na frente</li>
  <li>Rali cuja última jogada não combina com quem pontuou, ou não o encerra</li>
  <li>Tempo anterior ao da jogada de antes</li>
</ul>
<ol class="m-steps">
  <li>Selecione uma jogada, abra a aba <span class="ui">Corrigir dados</span> e clique em <span class="ui">Abrir a lista</span>.</li>
  <li>Clique numa linha para ver a jogada no vídeo.</li>
  <li>Se estiver errada, clique em <span class="ui">Corrigir…</span> para corrigir o código. Para o tempo, mova a linha vermelha em "Esta jogada", acima.</li>
  <li>Se estiver certa, <span class="ui">Correta</span> a tira da lista. Você pode trazê-la de volta depois.</li>
</ol>
<p>A lista é refeita após cada correção. Jogadas certas também podem aparecer, como um rali encerrado por decisão do árbitro. Numa partida em que todas as jogadas foram lançadas do lado mandante, só os tempos são conferidos.</p>
'''

    B['05-scene.html'] = '''
<h1>5. Cenas e vídeos</h1>
<p class="m-lead">Coloque jogadas numa cena, agrupe por marcador, organize cenas em um vídeo e exporte um MP4.</p>

<h2 id="scene">Colocar jogadas numa cena</h2>
<ol class="m-steps">
  <li>Na primeira vez, clique em <span class="ui">Criar um vídeo</span> e <span class="ui">Criar uma cena</span>, à direita.</li>
  <li>Clique em <b>1–6</b> na ponta direita de uma jogada para adicioná-la à cena atual com aquele marcador. Selecionar a linha e pressionar <kbd>1</kbd>–<kbd>6</kbd> faz o mesmo.</li>
  <li>A cena à direita lista os clipes por marcador.</li>
</ol>
''' + shot('scene', 'Ataques adicionados à cena em dois marcadores. O placar, o nome do jogador e a trajetória do ataque aparecem no vídeo.') + '''
<ul class="dots">
  <li>Pressione o mesmo número de novo para tirar o marcador; <kbd>0</kbd> tira todos. Uma jogada pode ter vários marcadores.</li>
  <li>Clique no nome de um marcador para renomear. O nome aparece no cartão de título.</li>
  <li>Arraste a alça ⠿ para reordenar clipes e marcadores.</li>
  <li>Clipes <b>Sem marcador</b> não são reproduzidos nem exportados.</li>
  <li><kbd>D</kbd> <kbd>F</kbd> vai para o clipe anterior ou seguinte da cena.</li>
</ul>

<h2 id="clip">Mudar a duração de um clipe</h2>
<p>Selecione um clipe e o trecho dele aparece na aba <span class="ui">Clipes</span>. Arraste as pontas da barra, ou digite os segundos de IN e OUT, relativos ao tempo da jogada. <kbd>[</kbd> <kbd>]</kbd> marcam IN e OUT na posição atual. <span class="ui">+ Lenta</span> e <span class="ui">+ Pausa</span> deixam parte do clipe em câmera lenta ou congelada.</p>

<h2 id="video">Organizar cenas em um vídeo</h2>
<ol class="m-steps">
  <li>Abra a aba <span class="ui">Vídeo</span>, à direita.</li>
  <li>Crie outra cena com <span class="ui">+ Nova cena</span>, ou adicione uma com <span class="ui">Adicionar uma cena existente</span>.</li>
  <li>Arraste as cenas para ordenar. <span class="ui">Cartão</span> liga ou desliga o cartão de título antes de uma cena.</li>
</ol>
<p>Uma cena pode estar em vários vídeos. Editá-la muda todos.</p>

<h2 id="export">Exportar um MP4</h2>
''' + shot('export', 'A aba Exportar: tudo, uma cena ou um marcador.', narrow=True) + '''
<ol class="m-steps">
  <li>Abra a aba <span class="ui">Exportar</span>.</li>
  <li>Escolha o que exportar: <span class="ui">Exportar tudo</span>, uma cena ou um marcador.</li>
  <li>Clique em <span class="ui">Exportar para MP4</span> e escolha onde salvar.</li>
</ol>
<ul class="dots">
  <li>O que você vê no vídeo (grade, zonas, gráficos, distribuição de levantamentos e assim por diante) também vai para a exportação.</li>
  <li>Mude transições, cartões de título e o visual do placar e das legendas em <span class="ui">Configurações do vídeo</span> (<a href="10-export.html">capítulo 10</a>).</li>
  <li><span class="ui">Exportar também os capítulos do YouTube</span> grava um arquivo de texto com os capítulos ao lado do MP4.</li>
  <li>Para exportar é preciso entrar na conta (teste ou assinatura).</li>
</ul>
<div class="m-note">
  <p>Esse é o seu primeiro vídeo. Para adicionar objetos e texto, veja o <a href="06-draw.html">capítulo 6</a>; para dados na quadra, o <a href="07-court.html">capítulo 7</a>.</p>
</div>
'''

    B['06-draw.html'] = '''
<h1>6. Desenhar no vídeo</h1>
<p class="m-lead">Desenhe manchetes, setas, círculos, texto e imagens num clipe, defina quando aparecem e use câmera lenta ou pausas para marcar o ponto.</p>
''' + site_shot('finish-annotate.jpg', 'Um ataque com manchete, um círculo no bloqueio duplo, uma seta para a quadra livre e uma nota.') + '''
<h2 id="tools">Ferramentas de desenho</h2>
<p>Selecione um clipe de uma cena, abra a aba <span class="ui">Objetos</span>, escolha uma ferramenta e arraste sobre o vídeo.</p>
''' + shot('objects', 'A aba Objetos: ferramentas em cima, o estilo do próximo objeto embaixo.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Ferramenta</th><th>Tecla</th><th>Como usar</th></tr></thead>
  <tbody>
    <tr><td>Selecionar</td><td><kbd>V</kbd></td><td>Selecione e mova objetos; redimensione pelas alças. <kbd>Shift</kbd> + clique seleciona vários.</td></tr>
    <tr><td>Texto</td><td><kbd>T</kbd></td><td>Clique e digite. <kbd>Alt</kbd> + <kbd>Enter</kbd> começa uma linha nova.</td></tr>
    <tr><td>Seta, seta curva</td><td><kbd>A</kbd></td><td>Arraste do início ao fim. Segure <kbd>Shift</kbd> para ficar reta na vertical ou horizontal. Curve a seta curva pelo ponto azul.</td></tr>
    <tr><td>Círculo, retângulo, triângulo</td><td><kbd>C</kbd> <kbd>R</kbd> <kbd>G</kbd></td><td>Arraste para desenhar. Um triângulo mostra os caminhos abertos a partir de um ponto de ataque.</td></tr>
    <tr><td>Linha quebrada, polígono</td><td><kbd>L</kbd> <kbd>P</kbd></td><td>Clique para marcar os pontos; clique duplo ou <kbd>Enter</kbd> para terminar. <kbd>Shift</kbd> mantém a linha reta; <kbd>Backspace</kbd> tira o último ponto.</td></tr>
    <tr><td>Mão livre</td><td></td><td>Desenha a linha que você arrasta.</td></tr>
    <tr><td>Círculos numerados</td><td></td><td>Cada clique coloca o número seguinte.</td></tr>
    <tr><td>Retângulo e cilindro na quadra</td><td></td><td>Colocados no chão na perspectiva da quadra. Precisa da quadra ajustada.</td></tr>
    <tr><td>Imagem / PDF</td><td></td><td>Põe no vídeo uma imagem, ou a primeira página de um PDF.</td></tr>
    <tr><td>Pintar zonas</td><td></td><td>Escolha zonas (9 ou 81 casas) numa quadra pequena e pinte-as no vídeo.</td></tr>
  </tbody>
</table></div>
<p>Defina o estilo (cor, espessura e tipo de linha, pontas de seta, preenchimento, cor e tamanho do texto, negrito, contorno, caixa) antes de desenhar, ou selecione um objeto e altere. <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>V</kbd> copia objetos e <kbd>Ctrl</kbd> + <kbd>Z</kbd> desfaz.</p>

<h2 id="arrange">Alinhar objetos</h2>
<p>Com objetos selecionados, aparece <b>Organizar</b> na área de estilo, também em cartões de título e slides. Objetos agrupados movem juntos.</p>
<ul class="dots">
  <li><b>Alinhar</b>: selecione vários e escolha esquerda, centro, direita, topo, meio ou base. Um objeto sozinho se alinha à imagem.</li>
  <li><b>Distribuir</b>: com três ou mais, espaça por igual na horizontal ou vertical; os dois das pontas ficam.</li>
  <li><b>Centralizar na imagem</b>: leva a seleção ao meio, mantendo a disposição.</li>
  <li><b>Guias inteligentes</b>: objetos arrastados se prendem às bordas e centros dos outros e da imagem, com uma linha rosa. Segure <kbd>Alt</kbd> para mover livremente.</li>
</ul>

<h2 id="headline">Manchete</h2>
<p>O texto digitado na caixa <b>Manchete</b> aparece grande no centro superior do vídeo, para a única coisa que o clipe deve dizer.</p>

<h2 id="time">Tempo e movimento</h2>
<ul class="dots">
  <li>A barra <b>Tempo de exibição</b> mostra quando o objeto selecionado aparece e some; arraste as pontas.</li>
  <li><b>Fade de entrada</b> define quanto demora a aparecer; <b>Animação de desenho</b> desenha linhas e círculos aos poucos.</li>
  <li><b>Destaque</b> (pulsar, piscar, onda) continua chamando o olhar enquanto aparece.</li>
  <li><b>Aparece em</b> escolhe só este clipe, ou todos os clipes do marcador, da cena ou do vídeo.</li>
</ul>

<h2 id="slow">Câmera lenta e pausas</h2>
<p>Na aba <span class="ui">Clipes</span>, clique em <span class="ui">+ Lenta</span> ou <span class="ui">+ Pausa</span> no momento desejado. A câmera lenta toca um segundo na metade da velocidade; a pausa congela a imagem por dois segundos. Mude o trecho, a velocidade e a duração embaixo. Mostre objetos durante a pausa para ter tempo de explicar.</p>

<h2 id="cards">Cartões de título</h2>
''' + site_shot('finish-card.jpg', 'Um cartão de título no começo de um marcador.') + '''
<p>Cartões com um nome podem abrir o vídeo, cada cena e cada marcador; as chaves <span class="ui">Cartão</span> ligam e desligam. Abra um cartão com ⚙ para editar o texto, o lugar e o tamanho do título, e os objetos (logos das equipes entram como objetos). O mesmo layout pode ser copiado para os outros tipos de cartão.</p>

<h2 id="slides">Adicionar slides</h2>
<p>Coloque slides de explicação entre clipes clicando com o botão direito num clipe da cena ou no título de um marcador.</p>
<ul class="dots">
  <li><span class="ui">+ Tela como slide</span> (aba Clipes): um slide com o quadro atual de fundo, para desenhar em cima.</li>
  <li><span class="ui">Slide em branco</span>: um slide liso na cor do cartão de título.</li>
  <li><span class="ui">Carregar PDF / imagens…</span>: um slide por página, por exemplo de um PowerPoint salvo em PDF. Um PDF revisado pode ser carregado de novo.</li>
</ul>

<h2 id="palette">Paleta</h2>
<p>Selecione uma combinação de objetos que você usa muito e clique em <span class="ui">Salvar seleção</span> para guardá-la na paleta, no canto inferior direito, disponível também em outros projetos.</p>
<p>✎ à direita da barra de reprodução é o <b>modo de edição</b>: recolhe as colunas laterais e mostra o vídeo e a edição maiores. Ali, a paleta abre no botão ao lado de ✎. Clique em ✎ de novo para voltar.</p>
'''

    B['07-court.html'] = '''
<h1>7. Sobreposições na quadra</h1>
<p class="m-lead">As posições do arquivo de scout podem ser desenhadas na quadra do vídeo. O placar e os nomes dos jogadores são ligados e desligados no mesmo lugar: a aba <span class="ui">Exibir</span>, abaixo do vídeo.</p>
''' + shot('view-tab', 'Esta jogada, na aba Exibir. Os desenhos com ✓ estão agora no vídeo.', narrow=True) + '''
<h2 id="use">Mostrar e remover</h2>
<p>Tudo o que dá para mostrar é um desenho pequeno, em três grupos: <span class="ui">Dados da partida</span>, <span class="ui">Esta jogada</span> e <span class="ui">Tendências deste jogador</span>. O número ao lado do grupo diz quantos itens estão no vídeo.</p>
<ol class="m-steps">
  <li>Clique num desenho para mostrá-lo no vídeo. Ele ganha um ✓.</li>
  <li>As opções dele aparecem à direita. As menos usadas ficam recolhidas em <span class="ui">Mais configurações</span>.</li>
  <li>Para tirar, clique no ✓ do desenho ou em <span class="ui">Remover</span>, à direita.</li>
</ol>
<p>Com a aba Exibir aberta, você também pode selecionar um item clicando nele no vídeo.</p>

<h3 id="scope">Mudar só um clipe</h3>
<p>Normalmente uma mudança vale para todos os clipes do vídeo. Para mudar só um, faça a mudança e escolha <span class="ui">Só este clipe</span> em "A mudança vale para", à direita. Se o clipe está num marcador, abra <span class="ui">Outro alcance</span> para escolher <span class="ui">Todos os clipes deste marcador</span>.</p>
<p>Dá para escolher o alcance da ondulação na queda, do detalhe de De onde para onde e das tendências do jogador (menos Avaliação por toque e Números por zona). O placar e a legenda do jogador podem ser escondidos num clipe. O resto é igual em todos os clipes.</p>
<p><span class="ui">Remover o visual próprio deste clipe</span> devolve as sobreposições da quadra desse clipe às opções do vídeo.</p>

<h2 id="prepare">Configuração da quadra</h2>
<p>Esta jogada e Tendências deste jogador precisam de uma partida com a grade ajustada. O ajuste fica em <span class="ui">Configuração da quadra</span>, recolhida no fim da aba Exibir. Depois de ajustada para a partida, quase não é necessária.</p>
<p>Ajuste aqui os cantos da grade e a <b>Equipe próxima (1º set)</b> (<a href="03-project.html#court">capítulo 3</a>).</p>

<h2 id="auto">Dados da partida</h2>
<p>O placar, as legendas e os outros itens sobre a imagem. Funcionam também sem a quadra ajustada.</p>
<ul class="dots">
  <li><b>Placar</b>: pontos e sets antes do rali. A nossa equipe fica à esquerda.</li>
  <li><b>Legenda do jogador</b>: número, nome, fundamento e avaliação do jogador. O nome pode ser reescrito para todos os vídeos, este vídeo ou este clipe.</li>
  <li><b>Números do jogador</b>: percentuais como os de pontos e de erros do jogador.</li>
  <li><b>Velocidade do saque</b>: marque o golpe do saque e o toque do receptor na aba <span class="ui">Corrigir dados</span> para mostrar a velocidade média.</li>
  <li><b>Evolução do placar</b>: qual equipe ganhou cada um dos últimos 10 pontos.</li>
  <li><b>Rotação</b>: os seis jogadores de cada equipe numa quadra pequena, a equipe próxima embaixo.</li>
  <li><b>Prob. vit.</b>: a chance de a equipe analisada ganhar o set, como número e linha que se movem a cada toque. Coloque a posição em <span class="ui">Base da imagem, largura total (monitor)</span> para mostrar a linha do set inteiro na base da imagem, com uma linha vertical no momento atual. Com o monitor, marque <span class="ui">Mostrar a variação perto da jogada</span> em <span class="ui">Mais configurações</span> para ver cada variação acima do jogador que tocou na bola (em partidas com grade da quadra). O <a href="08-data.html#winprob">capítulo 8</a> explica os números.</li>
  <li><b>Número do clipe</b>: o lugar do clipe no marcador, como 2 / 5.</li>
  <li><b>Nome do marcador</b>: o nome que você deu ao marcador, durante o clipe inteiro.</li>
</ul>
<p>Selecione um desenho para mudar a posição e o tamanho à direita. O design e as cores mudam em <span class="ui">Configurações do vídeo</span> (<a href="10-export.html">capítulo 10</a>).</p>

<h2 id="one">Esta jogada</h2>
<p>O que é desenhado na quadra para a jogada selecionada na lista ou na cena. Só aparece o que serve para essa jogada.</p>
<ul class="dots">
  <li><b>De onde para onde</b>: a zona de início em verde e a de fim em vermelho, unidas por uma seta. <b>Detalhe</b> troca para subzonas ou para os pontos clicados no scout. Em <span class="ui">Mais configurações</span>, escolha se aparece um ícone do resultado após a queda (estrela para ace ou ponto, xis para erro, escudo para bloqueado) e se a trajetória ganha a cor do resultado.</li>
  <li><b>Ondulação na queda</b>: um efeito, como um anel que se abre, onde o saque ou o ataque cai. Se não coincidir com a bola no vídeo, ajuste os segundos em <span class="ui">Mais configurações</span>.</li>
  <li><b>Aproximar do jogador</b>: dá zoom no jogador só em torno do toque. O placar e a legenda mantêm o tamanho.</li>
  <li><b>Trajetória do levantamento</b>: com um levantamento ou ataque selecionado, a bola real do levantamento, repetida ao longo da trajetória. Leva alguns segundos para aparecer e não funciona quando a câmera se move.</li>
  <li><b>Posição do levantamento</b>: com um ataque selecionado, um S onde foi feito o levantamento anterior.</li>
  <li><b>Símbolo de avaliação</b>: com uma recepção ou defesa selecionada, o símbolo (# + ! − / =) colorido sobre o lugar do toque, por cerca de 3 segundos a partir dele.</li>
  <li><b>Grade</b>: linhas que dividem a quadra em zonas. Dá para mudar o alcance (quadra inteira, metade de cima ou de baixo), a intensidade, a cor e a espessura.</li>
  <li><b>Áreas de avaliação da recepção</b>: cores no chão que mostram onde um passe é # e onde é +. Elas são definidas em <span class="ui">Áreas de recepção</span>, nas configurações.</li>
</ul>
''' + site_shot('court-zone.jpg', 'A zona de início (verde) e a de fim (vermelho) de um ataque, unidas por uma seta.') + site_shot('court-flight.jpg', 'A trajetória de um ataque, da altura do golpe até onde caiu.') + '''
<h2 id="all">Tendências deste jogador</h2>
<p>As jogadas do jogador selecionado em todas as partidas, desenhadas juntas. Saque, ataque, levantamento, e recepção e defesa guardam cada um as próprias opções. Quando há algo ligado, <b>Jogadas</b> aparece abaixo dos desenhos: escolha todas as partidas, só esta partida, cena, marcador ou rali, ou só os resultados da busca.</p>
''' + shot('view-tendencies', 'Tendências deste jogador com o mapa de calor ligado. Há um ataque selecionado, então aparece o que serve para um ataque.', narrow=True) + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Sobreposição</th><th>Jogada selecionada</th><th>O que mostra</th></tr></thead>
  <tbody>
    <tr><td>Mapa de calor</td><td>Saque, ataque</td><td>Onde a bola mais cai, em cores. Clique nele no vídeo para listar as cinco mais próximas.</td></tr>
    <tr><td>Trajetórias de saque</td><td>Saque</td><td>Todos os saques do jogador voam junto com o selecionado.</td></tr>
    <tr><td>Pontos de queda</td><td>Saque, ataque</td><td>Cada queda como um pontinho. Clique num ponto para ir à jogada.</td></tr>
    <tr><td>Percentual por direção</td><td>Ataque</td><td>Cinco direções abertas a partir do ponto de ataque, com o percentual de cada uma. Conta as jogadas com o mesmo código de ataque.</td></tr>
    <tr><td>Gráfico de trajetórias</td><td>Saque, ataque</td><td>As direções do jogador vistas de cima, coloridas pelo resultado, num canto.</td></tr>
    <tr><td>Gráfico de distribuição</td><td>Ataque, levantamento</td><td>Para quem esse levantador levantou nesta rotação, num gráfico no canto.</td></tr>
    <tr><td>Distribuição na quadra</td><td>Ataque, levantamento</td><td>A mesma distribuição desenhada na própria quadra.</td></tr>
    <tr><td>Avaliação por toque</td><td>Recepção, defesa</td><td>As recepções (defesas) do jogador em todas as partidas como símbolos de avaliação no lugar do toque.</td></tr>
    <tr><td>Números por zona</td><td>Recepção, defesa</td><td>O percentual de # e + de cada zona e a contagem de cada símbolo, no chão: mais verde quando é maior, mais vermelho quando é menor. As recepções são separadas por <b>Onde foi jogada</b> (áreas fortes e fracas) ou <b>De onde veio</b> (mostrado do outro lado). Defesas sempre vão pelo lugar onde foram jogadas.</td></tr>
  </tbody>
</table></div>
<p>Avaliação por toque e Números por zona podem ser filtrados ao lado de Jogadas. Recepções pelo tipo de <b>saque</b> (em suspensão, flutuante em suspensão, flutuante); defesas pelo <b>toque no bloqueio</b> (deixadas de fora, como padrão; ou incluídas, ou só as tocadas) e pelo <b>golpe do ataque</b> (ataques fortes, ou largadas e golpes leves). Toque no bloqueio é o bloqueio da própria equipe lançado logo antes da defesa.</p>
<p>Para tirar tudo de uma vez, clique em <span class="ui">Tirar todas as tendências deste jogador</span>.</p>
''' + site_shot('court-serve.jpg', 'As trajetórias de saque de um jogador com um mapa de calor das quedas.') + site_shot('court-cones.jpg', 'Cinco direções a partir do ponto de ataque de um atacante, com os percentuais.') + '''
<h2 id="save">Salvar e exportar</h2>
<p>O que você vê sobre o vídeo sai igual na exportação.</p>
<p>As opções da aba Exibir são salvas com cada vídeo.</p>
'''

    B['08-data.html'] = '''
<h1>8. Slides de dados e relatórios</h1>
<p class="m-lead">Além do vídeo, gere números das partidas do projeto. Slides de dados podem entrar num vídeo ou ser exportados como PNG, PDF ou PowerPoint.</p>

<h2 id="slides">Slides de dados</h2>
<p>Clique em <span class="ui">Criar</span> → <span class="ui">Criar um slide de dados</span> no topo, escolha o tipo, a equipe e os jogadores, e clique em <span class="ui">Criar</span>. O slide vai para o marcador escolhido ou vira o cartão de título de uma cena.</p>
''' + shot('board', 'A janela do slide de dados, com a prévia do resultado.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Tipo</th><th>O que mostra</th></tr></thead>
  <tbody>
    <tr><td>Saque, ataque</td><td>Um gráfico de direções por jogador, com as taxas de break, erro e ponto.</td></tr>
    <tr><td>Levantamento</td><td>Para onde foram os levantamentos, por qualidade da recepção e chamada do levantador; ou o side-out por rotação.</td></tr>
    <tr><td>Rotação</td><td>Um slide por rotação: formação, cones dos principais atacantes e a parte de ataque de cada um.</td></tr>
    <tr><td>Comparação de equipes</td><td>As equipes de dois projetos lado a lado em side-out, break, ataque, saque, recepção e mais.</td></tr>
    <tr><td>Estatísticas dos jogadores</td><td>Números básicos de saque, ataque e recepção por jogador.</td></tr>
  </tbody>
</table></div>
''' + site_shot('slide-rotation.jpg', 'Um slide de rotação.') + site_shot('slide-setter.jpg', 'Um slide do levantador: distribuição por qualidade da recepção e chamada.') + '''
<p>As fotos vêm dos pacotes de fotos de jogadores. Depois você pode mover textos e fotos e adicionar setas e formas.</p>

<h2 id="preset">Criar a partir de um modelo</h2>
''' + site_shot('preset.jpg', 'Criar a partir de um modelo: um vídeo de side-out separado pela qualidade da recepção.', narrow=True) + '''
<p><span class="ui">Criar</span> → <span class="ui">Criar um vídeo a partir de um modelo</span> monta um vídeo inteiro de um tipo fixo. Escolha side-out, saque, bloqueio ou ataque e como separar (por rotação, jogador, zona, resultado e assim por diante). Quando houver mais partidas, <span class="ui">Refazer</span> o reconstrói.</p>

<h2 id="rallycut">Criar um vídeo da partida só com os ralis</h2>
<p><span class="ui">Criar</span> → <span class="ui">Criar um vídeo só de ralis</span> corta o tempo entre sets, pedidos de tempo e ralis e junta todos os ralis num vídeo. Um rali vai do saque à última jogada, com uma margem antes e depois (inicialmente 5 s antes do saque e 7 s depois da última jogada). A imagem não é recodificada, e o vídeo de origem e o arquivo de scout ficam como estão. O menu "…" da linha de um vídeo completo na biblioteca, na tela inicial, faz o mesmo (ali você pode escolher <span class="ui">Importar o vídeo novo para a biblioteca</span>).</p>
<p>Ele é salvo na pasta da biblioteca como "nome da partida_only_Rally.mp4", a menos que você escolha outra coisa. Um arquivo de scout (.dvw ou .vsm) com os tempos ajustados ao vídeo cortado é gravado ao lado, com os códigos e nomes que você corrigiu aqui. Com <span class="ui">Adicionar o vídeo novo a este projeto como partida</span> marcado, ele é importado como partida com deslocamento 0, mantendo a grade da quadra e a correção de imagem. Na biblioteca ele mostra <span class="ui">só ralis</span> sob a duração, e o vídeo completo mostra <span class="ui">Corte de ralis criado</span>. A biblioteca o reconhece pelo <code>.segments.json</code> ao lado do vídeo, então mantenha esse arquivo. Os cortes caem em quadros-chave, por isso cada rali pode ficar um pouco mais longo que o definido.</p>
<p>Cenas feitas no vídeo completo continuam usando-o. Quando o projeto tem a versão só de ralis, escolha a partida de origem na mesma janela e aparece <span class="ui">Mover os clipes para a versão só de ralis</span>. Isso move todos os clipes dessa partida para o corte e converte o início e o fim, os tempos de exibição dos objetos, a câmera lenta e o período da distribuição de levantamentos. Clipes cuja jogada não está no scout do corte ficam no vídeo completo, e são listados junto com os clipes cujo trecho inclui uma parte cortada. Ctrl+Z (⌘Z no Mac) desfaz.</p>

<h2 id="report">Relatório da partida</h2>
''' + site_shot('report-team.jpg', 'Um relatório de equipe com várias partidas.') + '''
<p><span class="ui">Relatório da partida</span> faz um relatório A4 de uma página de uma partida ou de todas juntas: pontos, saque, recepção e ataque por jogador e os totais da equipe. <b>Clique num número para listar só aquelas jogadas.</b> Pode ser salvo em PDF.</p>

<h2 id="sheets">Relatórios</h2>
<p><span class="ui">Criar</span> → <span class="ui">Relatórios</span> põe os saques, ataques ou rotações de uma equipe em páginas A4 em retrato, com gráficos e números. Escolha no topo o tipo, a equipe e as partidas (quantas quiser). <span class="ui">Configurações</span> ali muda os gráficos e tabelas, e <span class="ui">Ajuda</span> explica como as contagens são feitas. Pode ser salvo em PDF ou Excel, e a janela reabre com o último tipo e visual.</p>
<p>A folha de saque tem as direções de cada jogador, BP%, erros, aces e tipos de saque, com espaço para anotações à mão. A parte de saques em cada zona está na folha de tabela do arquivo Excel. <b>Ângulo da quadra</b>, para saques e ataques, é 1–3 em perspectiva ou plano (2D).</p>
<p>Na folha de ataque, <span class="ui">Gráficos de OH e OP</span> separa os gráficos dos ponteiros e opostos por bloqueador adversário, por passe ou por código de ataque. Com <span class="ui">OH/OP: por código de ataque</span>, cada jogador tem gráficos dos quatro códigos que mais ataca. Para cada jogador você pode tirar, reordenar ou adicionar códigos, ou juntar dois ou mais num gráfico. Os arquivos PDF e Excel saem iguais.</p>
<p>A folha de rotação tem uma página para cada P1–P6, nos ralis em que o adversário saca. <span class="ui">Editar posições e setas</span> permite arrastar os jogadores e as corridas. Em <span class="ui">Configurações</span> você também escolhe:</p>
<ul class="dots">
  <li><b>Gráfico</b>: plano visto de cima, ou 3D com a rede e jogadores em pé.</li>
  <li><b>Inverter em cima e embaixo</b>: põe a equipe analisada embaixo, para a equipe que lê a própria folha.</li>
  <li><b>Cor da quadra</b>: branca, quadra de competição, zonas de frente mais escuras, madeira, ou sombreada pelos levantamentos (mais escura onde vão mais).</li>
</ul>
<p>Há mais dois tipos, ambos salvos em PDF. <b>Por jogador</b> é uma folha para os jogadores que você escolher. <b>Personalizado</b> parte de um formulário pronto ou de uma página em branco, e você organiza gráficos, tabelas e texto como quiser: em <span class="ui">Layout</span>, arraste um item para outro lugar ou página.</p>
<h3 id="season">Configurações por temporada</h3>
<p>Em <span class="ui">Configurações</span> → <span class="ui">Temporada</span> você pode dar nomes próprios aos códigos de ataque; códigos com o mesmo nome contam como um ataque só. A tabela é criada quando as partidas são importadas (<a href="02-import.html#season">capítulo 2</a>), e você pode editá-la ou trazer códigos de outros arquivos DVW e VSM. A temporada também pode ter suas próprias cores, logos das equipes, posições e jogadores adicionados ou removidos. O que você não muda segue a biblioteca.</p>

<h2 id="analysis">Análise</h2>
''' + site_shot('analysis-rotation.jpg', 'A aba de rotação da análise.') + '''
<p><span class="ui">Análise</span> mostra os números da equipe analisada em tabelas: side-out e break, recepção e ataque, rotações, sequências de pontos, probabilidade de vitória, mudanças na distribuição de levantamentos e mais.</p>
<p id="winprob"><span class="ui">Probabilidade de vitória</span> acompanha a chance de a equipe analisada ganhar o set, toque a toque. É calculada a partir dos placares e resultados das jogadas das partidas do projeto. Escolha uma partida para ver um gráfico de cada set, com as jogadas que mais mexeram na chance embaixo. Clique num ponto do gráfico ou numa jogada da tabela para listar essa jogada. Não está disponível em partidas em que todas as jogadas foram lançadas do lado mandante.</p>
<p>Clique num número de uma tabela para listar as jogadas que ele conta. Dali você pode adicioná-las a um marcador, ou criar um vídeo novo com <span class="ui">Fazer um vídeo destes resultados</span>.</p>
'''

    B['09-compare.html'] = '''
<h1>9. Vídeos de comparação</h1>
<p class="m-lead">Coloque dois vídeos lado a lado ou empilhados, alinhe no mesmo momento e compare. Bom para técnica, ou para a mesma situação em partidas diferentes. Funciona à parte dos projetos, também com vídeos sem DVW.</p>
''' + shot('compare', 'Duas jogadas lado a lado, sincronizadas no mesmo momento.') + '''
<h2 id="new">Criar uma comparação</h2>
<ol class="m-steps">
  <li>Na tela inicial, abra <span class="ui">Comparar vídeos</span> e clique em <span class="ui">Nova comparação</span>.</li>
  <li>Em cada lado, use <span class="ui">Escolher um vídeo</span> da biblioteca, ou <span class="ui">Escolher arquivo…</span> para um vídeo sem DVW.</li>
  <li>Em partidas da biblioteca, escolha uma jogada para ir até ela.</li>
  <li>Leve os dois ao mesmo momento (como o contato do saque) e clique em <span class="ui">Sincronizar nesta posição</span>.</li>
</ol>
<p>Depois de sincronizados, <span class="ui">Reproduzir os dois</span> (<kbd>Space</kbd>) os move juntos; <span class="ui">−1f</span> <span class="ui">+1f</span> ajusta o deslocamento.</p>

<h2 id="layout">Disposição e zoom</h2>
<ul class="dots">
  <li><b>Lado a lado</b>, <b>Empilhados</b> ou <b>Sobrepor</b>; na sobreposição, um controle define o quanto o segundo aparece.</li>
  <li>Dê zoom com a roda do mouse e arraste para mover. <b>Vincular zoom</b> aplica aos dois.</li>
  <li><span class="ui">Igualar a escala pela quadra</span> alinha as duas quadras, quando ambas são partidas da biblioteca com a quadra ajustada.</li>
</ul>

<h2 id="save">Salvar e exportar</h2>
<p>As comparações são salvas automaticamente e reabrem pela lista <span class="ui">Comparar vídeos</span>. Se não der para salvar, clique em <span class="ui">Tentar de novo</span> ao lado da mensagem. <span class="ui">Exportar MP4</span> gera um MP4 com os segundos em torno da posição atual, como está o zoom. Sem som.</p>
'''

    B['10-export.html'] = '''
<h1>10. Exportação em detalhes</h1>
<p class="m-lead">Configurações do vídeo para o visual do MP4, o que pode ser exportado, e a exportação de slides e relatórios. Para exportar é preciso entrar na conta.</p>

<h2 id="settings">Configurações do vídeo</h2>
<p>Abra com ⚙ ao lado do nome do vídeo, ou <span class="ui">Configurações do vídeo</span> na aba Exportar. Elas pertencem a cada vídeo, com prévia.</p>
''' + shot('video-settings', 'Configurações do vídeo: design e o lugar e tamanho das sobreposições.') + '''
<div class="m-scroll"><table class="m-table">
  <thead><tr><th>Item</th><th>O que define</th></tr></thead>
  <tbody>
    <tr><td>Cores</td><td>As cores do placar, das legendas e dos cartões de título, compartilhadas pelos vídeos do projeto.</td></tr>
    <tr><td>Design</td><td>Inclinado, Caixa, Claro ou Flutuante.</td></tr>
    <tr><td>Placar</td><td>Se aparece, lugar, tamanho e contagem de sets.</td></tr>
    <tr><td>Legenda do jogador</td><td>Lugar, tamanho e quais de número, nome, fundamento, avaliação, estatísticas, partes por tipo e foto. As <b>Partes por tipo</b> são como os ataques ou saques do jogador se dividem por tipo, em todas as partidas do projeto; para como os ataques foram batidos, são partes dos ataques do mesmo tempo da jogada na tela. Nas estatísticas, você escolhe as partidas contadas.</td></tr>
    <tr><td>Velocidade do saque, rotação, probabilidade de vitória</td><td>Lugar e tamanho. A probabilidade de vitória também pode ser um monitor na base da imagem, com ou sem a variação perto da jogada (<a href="07-court.html#auto">capítulo 7</a>).</td></tr>
    <tr><td>Cartões de título</td><td>Se abrem o vídeo, as cenas e os marcadores, e por quanto tempo.</td></tr>
    <tr><td>Transição</td><td>Se clipes e cartões têm fade, e por quanto tempo.</td></tr>
  </tbody>
</table></div>

<h2 id="range">O que exportar</h2>
<p>Escolha na aba <span class="ui">Exportar</span> (<a href="05-scene.html#export">capítulo 5</a>).</p>
<ul class="dots">
  <li><span class="ui">Exportar tudo</span>: o vídeo inteiro num MP4.</li>
  <li><span class="ui">Exportar cada cena</span>: um arquivo por cena, com o nome dela.</li>
  <li><b>Uma cena ou um marcador</b>.</li>
  <li><b>Um clipe</b>: clique nele com o botão direito e escolha <span class="ui">Exportar só este clipe…</span> (sem cartão de título).</li>
</ul>
<p>O app pergunta antes de sobrescrever um arquivo. Se outro programa, como um player, estiver com o arquivo aberto, o app avisa antes de começar: feche-o lá e exporte de novo. Se for aberto durante a exportação, o vídeo é salvo com outro nome, como <code>video (2).mp4</code>. A exportação pode ser cancelada, e fechar o app no meio dela pede confirmação.</p>

<h2 id="quality">Qualidade</h2>
<p>A exportação normalmente é em 720p. A escolha de <b>Qualidade</b> entre 720p e 1080p aparece <b>só quando todos os vídeos de partida usados são 1080p ou melhor</b>. Arquivos 1080p são maiores e demoram mais.</p>

<h2 id="youtube">Capítulos do YouTube</h2>
<p><span class="ui">Exportar também os capítulos do YouTube</span> grava ao lado do MP4 um .txt com o início de cada cena. Cole na descrição do YouTube. O YouTube só mostra capítulos quando há pelo menos três, cada um com 10 segundos ou mais.</p>

<h2 id="slides">Exportar slides e cartões</h2>
<p>Abra um slide ou cartão de título, clique em <span class="ui">Exportar</span> e escolha o formato.</p>
<ul class="dots">
  <li><span class="ui">Salvar como PNG…</span>: o slide aberto como imagem.</li>
  <li><span class="ui">Salvar como PDF…</span>: os cartões e slides da cena em um PDF.</li>
  <li><span class="ui">Salvar como PowerPoint</span>: os slides escolhidos num arquivo PowerPoint, opcionalmente com objetos que ainda dá para mover lá.</li>
</ul>
<p>Salve o relatório da partida em PDF pela janela do relatório (<a href="08-data.html#report">capítulo 8</a>).</p>
'''

    B['player-views.html'] = '''
<h1>11. Visão do jogador</h1>
<p class="m-lead">Crie um vídeo curto de um ataque ou de uma defesa como o jogador viu. A câmera voa do vídeo da partida até os olhos do jogador, mostra as mãos do bloqueio e os espaços entre elas, ou a bola chegando, e volta para a partida.</p>
''' + shot('views-marks', 'As mãos e a bola marcadas no vídeo. Embaixo, à direita, o que o atacante viu.') + '''
<h2 id="open">Abrir</h2>
<p>Abra um projeto e clique em <span class="ui">Visão do jogador</span> no alto da tela. Há duas abas.</p>
<ul class="dots">
  <li><b>Visão do atacante</b>: como o atacante viu o bloqueio. O vídeo tem cerca de 13 segundos.</li>
  <li><b>Visão do defensor</b>: como a bola chegou a quem defendeu o ataque. O vídeo tem cerca de 15 segundos.</li>
</ul>
<p>Escolha a partida no canto superior direito, e a equipe ou o jogador acima da lista. <span class="ui">Voltar à edição</span> leva de volta à tela de edição.</p>
<div class="m-note">
  <p>Funciona com partidas que têm os cantos da quadra ajustados (<a href="03-project.html#court">capítulo 3</a>). A posição da câmera é calculada a partir dos cantos: se eles estiverem fora do lugar, as mãos e os jogadores também ficarão.</p>
</div>

<h2 id="attack">Visão do atacante</h2>
<ol class="m-steps">
  <li>Escolha na lista um ataque com bloqueio. Se no scout esse ataque não tiver bloqueadores, o app avisa.</li>
  <li>Vá até o quadro em que a bola é batida. <kbd>←</kbd> <kbd>→</kbd> movem um quadro por vez. <span class="ui">Ir para o tempo do scout</span> volta ao momento registrado no arquivo de scout.</li>
  <li>Clique no meio de cada palma dos bloqueadores: 4 cliques em um bloqueio duplo, 6 em um triplo. Se uma mão estiver escondida, clique mais ou menos onde ela está.</li>
  <li>Confira as marcas. O círculo amarelo deve estar na bola, e os círculos maiores, tracejados, na cabeça dos bloqueadores; arraste os que estiverem fora. Se um bloqueador saltar inclinado, colocar o círculo maior sobre a cabeça dele dá ao corpo a mesma inclinação.</li>
</ol>
<p>A primeira mão marcada define o quadro da batida. Se for o quadro errado, clique em <span class="ui">Escolher o quadro de novo</span>. Se errar uma mão, clique em <span class="ui">Remover uma</span> (<kbd>Backspace</kbd>).</p>
<p>O app estima os números dos bloqueadores; se estiverem errados, corrija em <span class="ui">Bloqueadores</span>. A <span class="ui">Mão de ataque</span> começa como direita. Para um canhoto, escolha <span class="ui">Esquerda</span> uma vez, e este computador se lembra disso para esse jogador.</p>

<h2 id="dig">Visão do defensor</h2>
<p>A lista mostra os ataques que foram defendidos. Você pode filtrar por defensor.</p>
<ol class="m-steps">
  <li>Como na visão do atacante, marque as mãos dos bloqueadores no quadro da batida. As duas abas compartilham as marcas do mesmo ataque: se elas já estiverem lá, não é preciso repetir.</li>
  <li>Clique em <span class="ui">Próximo: a defesa</span>.</li>
  <li>Vá até o quadro em que a bola toca os braços do defensor e clique na bola. Arraste a marca para corrigir. Se clicar em outro quadro, o momento da defesa passa a ser ele.</li>
</ol>
<p><span class="ui">Voltar ao ataque</span> e <span class="ui">Ir para a defesa</span> alternam entre os dois quadros.</p>

<h2 id="players">Corrigir a posição dos outros jogadores</h2>
<p>O app lê no vídeo onde estão os outros jogadores. Depois que as mãos são marcadas, aparece uma quadra pequena em <span class="ui">Posição dos jogadores</span>, onde você pode corrigi-los. A parte de baixo do desenho é o lado da câmera.</p>
''' + shot('views-court', 'Com o ponteiro sobre o desenho da quadra, o vídeo mostra um anel nos pés de cada jogador, para você comparar.') + '''
<ul class="dots">
  <li><b>Mover</b>: arraste o ponto do jogador.</li>
  <li><b>Adicionar</b>: se faltar um jogador, clique em um lugar vazio do desenho.</li>
  <li><b>Remover</b>: se sobrar um jogador, arraste-o para fora do desenho e solte.</li>
  <li><b>Desfazer</b>: <span class="ui">Voltar ao automático</span> devolve todos para onde o app os leu.</li>
</ul>
<p>O atacante e os bloqueadores são posicionados pelas marcas no vídeo, por isso não podem ser movidos no desenho. O ponto de contorno grosso é o jogador cuja visão aparece. Na visão do defensor, mover o defensor move a visão junto.</p>

<h2 id="save">Pré-visualizar e salvar o vídeo</h2>
<ul class="dots">
  <li><span class="ui">Pré-visualização</span> (<kbd>Space</kbd>) reproduz o resultado ali mesmo. Funciona sem entrar na conta. Pode levar alguns segundos para começar.</li>
  <li><span class="ui">Criar o vídeo</span> pergunta onde salvar e cria um MP4, sem som. No fim, <span class="ui">Abrir pasta</span> mostra o arquivo.</li>
</ul>
<p>Para salvar o vídeo é preciso entrar na conta, com o teste ou uma assinatura (<a href="01-start.html#login">capítulo 1</a>).</p>
<div class="m-note warn">
  <p><strong>As marcas duram até você fechar o app</strong>As marcas e as posições corrigidas continuam quando você passa para outra jogada ou aba, mas se perdem quando o app é fechado. Salve antes os vídeos que quiser.</p>
</div>
<p>As mãos e a bola são calculadas a partir dos seus cliques. Os corpos, a postura dos outros jogadores e a trajetória da bola são estimativas. Para conferir um movimento em detalhe, use o próprio vídeo da partida.</p>
'''

    B['11-help.html'] = '''
<h1>12. Solução de problemas</h1>
<p class="m-lead">Problemas comuns e como resolver. Se o seu continuar, fale conosco.</p>

<h2 id="files">Um vídeo ou DVW sumiu</h2>
<p>Mover ou renomear arquivos, ou desconectar um disco externo, faz com que sumam. Clique em <span class="ui">Localizar…</span> ao lado do arquivo e escolha onde ele está agora. Não é preciso importar de novo.</p>

<h2 id="timing">Os clipes mostram o momento errado</h2>
<p>Os clipes são cortados nos tempos do DVW. Se a partida inteira estiver deslocada pelo mesmo tanto, corrija no app.</p>
<ol class="m-steps">
  <li>Selecione um saque na lista e abra a aba <span class="ui">Corrigir dados</span>.</li>
  <li>Leve o vídeo ao momento em que o saque é batido (<kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> para quadro a quadro).</li>
  <li>Em <b>Tempo</b>, clique em <span class="ui">Este é o momento da jogada</span>. Todas as jogadas da partida se movem o mesmo tanto.</li>
</ol>
<p>Você também pode ajustar de meio em meio segundo ou <span class="ui">Zerar o deslocamento</span>. Se o deslocamento muda no meio da partida, ressincronize o DVW no DataVolley ou no VolleyStation e carregue com <span class="ui">Localizar…</span>. Para uma única jogada, mude o IN e o OUT daquele clipe.</p>

<h2 id="court">As sobreposições na quadra estão deslocadas</h2>
<p>Os cantos da grade não estão nos cantos da quadra, ou a equipe próxima está errada. Abra <span class="ui">Configuração da quadra</span> na aba <span class="ui">Exibir</span> e corrija (<a href="03-project.html#court">capítulo 3</a>). Se a câmera se move durante a partida, alguns momentos não vão encaixar.</p>

<h2 id="play">O vídeo não toca, ou a importação é lenta</h2>
<p>Vídeos em um formato que não dá para reproduzir são convertidos na importação, o que pode levar minutos nos longos.</p>

<h2 id="export">Não consigo exportar ou importar</h2>
<ul class="dots">
  <li><b>Sem entrar na conta</b>: exportar e importar a segunda partida exigem entrar (<a href="01-start.html#login">capítulo 1</a>).</li>
  <li><b>Teste ou assinatura encerrado</b>: assine em <span class="ui">Ver seu plano</span>. Seus projetos continuam abrindo.</li>
  <li><b>Uma renovação não foi paga</b>: clique em <span class="ui">Pagar a fatura em aberto</span> e pague na página de fatura do Stripe.</li>
  <li><b>Muito tempo sem internet</b>: o acesso vale por 30 dias. Conecte-se uma vez e abra o app.</li>
  <li><b>Sem código de confirmação</b>: veja o spam e use <span class="ui">Enviar de novo</span>.</li>
</ul>

<h2 id="cancel">Cancelar</h2>
<p>O administrador da equipe ou quem paga pode cancelar pelo app, ou pela página de administração do SyncScout Web.</p>
<ol class="m-steps">
  <li>Clique na sua conta (e-mail) no canto superior direito da tela inicial.</li>
  <li>Clique em <span class="ui">Gerenciar plano / cancelar</span>. A página do Stripe abre no navegador.</li>
  <li>Escolha cancelar ali. Você também pode trocar o cartão e ver as faturas.</li>
</ol>
<ul class="dots">
  <li>Depois de cancelar, você pode usar o app até o fim do período pago, e pode desfazer o cancelamento até lá.</li>
  <li>Seus projetos e vídeos exportados continuam no computador.</li>
  <li>O botão só aparece com uma assinatura paga ou uma renovação não paga. O teste não precisa ser cancelado; nada é cobrado automaticamente.</li>
  <li>Ele abre para administradores da equipe e para quem paga (conectado com o e-mail usado no pagamento ou com o e-mail de contato da equipe).</li>
  <li>Se você entrou com o código de visualização, ele pede o código de administrador. Se não souber, pergunte ao administrador da equipe.</li>
  <li>Quem paga também pode cancelar no site Link da Stripe, que processa os pagamentos.</li>
</ul>

<h2 id="update">Não consigo atualizar</h2>
<p>Se uma atualização falhar no Windows, use <span class="ui">Abrir a página de download</span> e instale a versão nova por lá. Um programa de segurança pode estar bloqueando. <span class="ui">Mostrar o registro</span> abre o update.log; anexe-o quando falar conosco. Se o app no Mac não conseguir se substituir, mova-o para a pasta Aplicativos e abra de lá, ou instale a versão nova pelo site do produto.</p>

<h2 id="data">Onde ficam seus dados</h2>
<ul class="dots">
  <li>Os vídeos e arquivos DVW ficam onde estavam. O app nunca os copia nem move.</li>
  <li>A pasta da biblioteca guarda a lista de partidas, as grades das quadras e os projetos. Para mudar de computador, leve a pasta inteira e escolha-a com <span class="ui">Trocar biblioteca</span>; use <span class="ui">Localizar…</span> se os caminhos dos vídeos e DVW mudarem.</li>
  <li>Cenas, vídeos e partidas excluídos vão para uma pasta "deleted", e não são apagados na hora.</li>
</ul>

<h2 id="contact">Contato</h2>
<p>Escreva para <a href="mailto:syncscout@courtend.net">syncscout@courtend.net</a> com a versão do app (canto superior esquerdo da janela), Windows ou Mac, o que aconteceu e uma captura de tela.</p>
'''
    return B
