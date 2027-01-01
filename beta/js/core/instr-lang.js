/* ======================================================================
   Sprache der Anleitungen (Einstellung appState.print.lang)
   Alle Übersetzungen an einer Stelle. Deutsch steht unverändert an den bisherigen Stellen
   (app-body.html, instructions.js, heft-texts.js). Bei Regeländerungen dort auch hier ändern.
   ====================================================================== */
'use strict';
(function () {
  var LANGS = [['de', 'Deutsch (Standard)'], ['en', 'Englisch (English)'], ['pt', 'Portugiesisch-BR (Português-BR)'], ['fr', 'Französisch (Français)']];
  var T = {};

  T.en = {
    head: 'Rules &amp; <strong>controls</strong>', rules: 'Rules', how: 'How to play',
    sudoku: function (n, r, c, boxes, forPrint) {
      var a = ['Goal: Fill every empty cell with a number from 1 to ' + n + '. The given numbers stay where they are.',
        'Rule 1: Every number from 1 to ' + n + ' appears exactly once in each row (across) and each column (down).',
        boxes ? 'Rule 2: Every number from 1 to ' + n + ' also appears exactly once in each thickly outlined ' + r + '×' + c + ' block.'
          : 'There are no blocks here, only rows and columns count (' + n + ' cannot be split into blocks of equal size).'];
      if (!forPrint) a.push('Controls: Tap a cell, then choose the number on the number pad. On a computer you can also type the number and move between cells with the arrow keys.');
      return a;
    },
    ws: function (n, uml, d, forPrint) {
      var dirs = [d.h && 'horizontally', d.v && 'vertically', d.d && 'diagonally'].filter(Boolean).join(', ') || 'horizontally';
      var u = uml ? 'Umlauts (Ä, Ö, Ü) appear directly in the grid.' : 'Umlauts are spelled out (AE, OE, UE).';
      return ['Goal: Find all the words from the list in the ' + n + '×' + n + ' letter grid.',
        'The words run ' + dirs + (d.r ? ' and may also be written backwards.' : ' and always read forwards.'),
        (forPrint ? 'Mark each word you find in the grid and cross it off the list. ' : 'Controls: Tap the first letter of a word, then its last letter. The word is then highlighted and crossed off the list. ') + u];
    },
    print: {
      sudoku: ['Fill the grid so that every number appears exactly once in each row, each column and each marked block.',
        'The numbers range from 1 to the side length of the grid (so 1 to 9 for 9×9). The given numbers do not change.',
        'Tip: Start with rows, columns or blocks that are missing only a few numbers and rule out options in your head.'],
      ws: ['All words from the word list are hidden in the letter grid. They run horizontally, vertically or diagonally – at higher levels also backwards.',
        'Circle each word you find and cross it off the list. Umlauts (Ä, Ö, Ü) take up one cell in the grid.',
        'Tip: Look for rare letters such as Q, X or Z first to find words faster.'],
      binoxxo: ['Fill every empty cell with an X or an O.',
        'Rule 1: Never more than two identical symbols next to each other – neither in a row nor in a column.',
        'Rule 2: Every row and every column contains as many X as O.',
        'Rule 3: No two rows and no two columns are identical.',
        'Tip: Two identical symbols side by side? The cell next to them takes the other symbol. A gap between two identical symbols also takes the other one.'],
      maze: ['Find the way from the start (opening at the top) to the finish (opening at the bottom).',
        'You may only follow the corridors, never cross the walls. Draw your path with a pen.',
        'Tip: In a dead end, go back to the last junction. Sometimes it helps to search backwards from the finish.'],
      hitori: ['Shade some cells so that no number is visible more than once in any row or column.',
        'Shaded cells must not touch along a side – diagonally is allowed.',
        'All unshaded cells must be connected: moving horizontally and vertically, you can get from any visible cell to every other one.',
        'Tip: If the same number appears twice side by side, exactly one of the two cells must be shaded. Next to a shaded cell there is always a visible one.'],
      mauer: ['A number wall is made of bricks. Each brick is linked to the two bricks directly below it by the chosen operation.',
        'Plus: the upper brick is the sum. Minus: the difference (larger minus smaller). Times: the product. Divided: larger by smaller, with no remainder.',
        'Work out the empty bricks. You can calculate from bottom to top – or from top to bottom by reversing the operation.',
        'Tip: Start where two bricks of one calculation are already known.'],
      magic: ['Enter every number from 1 to the number of cells exactly once (3×3: 1 to 9, 4×4: 1 to 16, 5×5: 1 to 25 …).',
        'Every row, every column and both diagonals add up to the same total – the magic number (3×3: 15, 4×4: 34, 5×5: 65, 6×6: 111, 7×7: 175).',
        'Tip: Find a row, column or diagonal with only one number missing. The magic number minus the other numbers gives it.']
    },
    online: {
      bx: ['<b>Goal:</b> Fill all empty cells with <b>X</b> or <b>O</b>.',
        '<b>Rule 1:</b> There must never be <b>three identical</b> symbols in a row – neither across nor down.',
        '<b>Rule 2:</b> Every row and column has <b>as many X as O</b> (3 of each for 6×6).',
        '<b>Rule 3:</b> No two rows and no two columns look exactly the same.',
        '<b>Controls:</b> Tap a cell: first it becomes an X, on the next tap an O, then empty again. On a computer you can also use the X, O and Delete keys and move with the arrow keys.'],
      rl: ['<b>Goal:</b> Draw a path from <b>S</b> (start) to <b>Z</b> (finish) on the <b>left</b> half. Drag from cell to cell with your finger or mouse, or use the arrow keys. Drag back (or press Backspace) to shorten the path.',
        '<b>Your twin:</b> On the <b>right</b> half a twin follows your path at the same time – but mirrored. If you go <b>right</b>, the twin goes <b>left</b>. Up and down are the same for both. The twin starts at S′ and has to reach Z′.',
        '<b>Obstacles:</b> Neither of you may step on a cell with a cross. The crosses are in <b>different</b> places left and right: a cell that is free for you may be blocked for the twin.',
        '<b>More rules:</b> Your path must not cross itself or use a cell twice. You may not cross the middle line.',
        '<b>Check:</b> Red cells show where you break a rule. There can be several correct solutions; every valid path counts.',
        '<b>Extra rules (optional):</b> <b>Twin also mirrors up/down</b>: if you go up, the twin goes down. <b>Required cells ★</b>: these cells in your half must be on your path. If you reach the finish without breaking a rule but without all the stars, the missing cells are marked red.'],
      ht: ['<b>Goal:</b> Shade individual cells until all three rules are met at once.',
        '<b>Rule 1:</b> In every row and column each number may be <b>visible only once</b>. If a number appears twice, you have to shade one of the cells.',
        '<b>Rule 2:</b> Shaded cells must <b>not touch along a side</b>. Only corner to corner (diagonal) is allowed.',
        '<b>Rule 3:</b> All <b>unshaded</b> cells must be connected: you can get from any visible cell to every other one by moving only up, down, left or right.',
        '<b>Controls:</b> Tap or click a cell to shade it. Tap it again to clear it. On a computer: arrow keys move, S shades, Delete clears.'],
      mg: ['<b>Goal:</b> Enter a number in every empty cell. Each number from <b>1 to the number of cells</b> appears exactly once (3×3: 1–9, 4×4: 1–16 …). Given numbers stay.',
        '<b>Rule:</b> All <b>rows, columns and both diagonals</b> add up to the same total, the <b>magic number</b>.',
        '<b>Check:</b> On the right and at the bottom you see the totals of your entries so far: <b>green</b> = correct, <b>red</b> = wrong.',
        '<b>Controls:</b> Tap a cell and enter the number. On a phone use the number pad below the puzzle, on a computer the keyboard and arrow keys.'],
      mw: ['<b>Goal:</b> Fill all empty bricks of the wall with numbers.',
        '<b>Basic idea:</b> Each brick is linked to the <b>two bricks directly below it</b>. The settings show which operation applies.',
        '<b>Plus:</b> the upper brick is the sum of the two below. <b>Minus:</b> the difference (larger minus smaller). <b>Times:</b> the product. <b>Divided:</b> larger by smaller, with no remainder.',
        '<b>Tip:</b> Start where two bricks of one calculation are already known. You can also work backwards: if you know the upper brick and one lower brick, you can find the other.',
        '<b>Controls:</b> Tap a brick and enter the number. On a phone use the number pad below the puzzle.'],
      mz: ['<b>Goal:</b> Find the way from the <b>start</b> (opening top left) to the <b>finish</b> (opening bottom right).',
        '<b>Moving:</b> Swipe with your finger (or drag with the mouse) anywhere on the maze in the direction you want to go. Your finger does not have to be on the character. You can also use the arrow buttons or the arrow/WASD keys. Shift+arrow runs to the next junction.',
        '<b>Walls:</b> You can only follow the corridors, not go through walls.',
        '<b>Dead end?</b> Just go back: your path gets shorter again automatically.'],
      esc: ['<b>Goal:</b> You are locked in. Solve all puzzles one after another, then all locks open and you escape.',
        '<b>Solving:</b> Read the story, solve the task and type in the answer. Use „Prüfen“ (check) or the Enter key to open the lock. Puzzles with cells (Sudoku, lights) are solved directly on the board.',
        '<b>Hints:</b> Each puzzle has up to three hints. After that you can skip it, but it counts as skipped.',
        '<b>Stars:</b> The fewer hints you need and the fewer puzzles you skip, the more stars you get at the end.',
        '<b>Settings:</b> At the top you choose the number (5 to 30 puzzles) and the difficulty. Every game is shuffled anew. With „Schwierige Rätselarten öfter“ (hard types more often), the types you take long for or need hints on come up more often. „Neues Spiel“ (new game) starts with your settings; your progress is saved automatically.']
    }
  };

  T.pt = {
    head: 'Regras &amp; <strong>controles</strong>', rules: 'Regras', how: 'Como jogar',
    sudoku: function (n, r, c, boxes, forPrint) {
      var a = ['Objetivo: preencha cada casa vazia com um número de 1 a ' + n + '. Os números dados não mudam.',
        'Regra 1: em cada linha (horizontal) e cada coluna (vertical), cada número de 1 a ' + n + ' aparece exatamente uma vez.',
        boxes ? 'Regra 2: em cada bloco ' + r + '×' + c + ' de borda grossa, cada número de 1 a ' + n + ' também aparece exatamente uma vez.'
          : 'Aqui não há blocos, só contam as linhas e as colunas (' + n + ' não pode ser dividido em blocos iguais).'];
      if (!forPrint) a.push('Controles: toque em uma casa e escolha o número no teclado numérico. No computador, você também pode digitar o número e mudar de casa com as setas.');
      return a;
    },
    ws: function (n, uml, d, forPrint) {
      var dirs = [d.h && 'na horizontal', d.v && 'na vertical', d.d && 'na diagonal'].filter(Boolean).join(', ') || 'na horizontal';
      var u = uml ? 'As letras com trema (Ä, Ö, Ü) aparecem direto na grade.' : 'As letras com trema são escritas como AE, OE, UE.';
      return ['Objetivo: encontre todas as palavras da lista na grade de letras ' + n + '×' + n + '.',
        'As palavras aparecem ' + dirs + (d.r ? ' e também podem estar escritas de trás para frente.' : ' e sempre são lidas do começo para o fim.'),
        (forPrint ? 'Marque na grade cada palavra encontrada e risque-a da lista. ' : 'Controles: toque na primeira letra de uma palavra e depois na última. A palavra é marcada e riscada da lista. ') + u];
    },
    print: {
      sudoku: ['Preencha a grade de modo que cada número apareça exatamente uma vez em cada linha, coluna e bloco marcado.',
        'Os números vão de 1 até o tamanho do lado da grade (em 9×9, de 1 a 9). Os números dados não mudam.',
        'Dica: comece por linhas, colunas ou blocos em que faltam poucos números e elimine possibilidades.'],
      ws: ['Todas as palavras da lista estão escondidas na grade de letras. Elas aparecem na horizontal, vertical ou diagonal – nos níveis mais altos, também de trás para frente.',
        'Circule cada palavra encontrada e risque-a da lista. As letras com trema (Ä, Ö, Ü) ocupam uma só casa.',
        'Dica: procure primeiro letras raras como Q, X ou Z para achar as palavras mais rápido.'],
      binoxxo: ['Preencha cada casa vazia com um X ou um O.',
        'Regra 1: nunca mais de dois símbolos iguais lado a lado – nem na linha, nem na coluna.',
        'Regra 2: cada linha e cada coluna tem a mesma quantidade de X e de O.',
        'Regra 3: não há duas linhas nem duas colunas idênticas.',
        'Dica: dois símbolos iguais juntos? A casa ao lado recebe o outro símbolo. Uma lacuna entre dois símbolos iguais também.'],
      maze: ['Encontre o caminho da largada (abertura em cima) até a chegada (abertura embaixo).',
        'Siga apenas pelos corredores, sem atravessar paredes. Desenhe o caminho com uma caneta.',
        'Dica: em um beco sem saída, volte até o último cruzamento. Às vezes ajuda procurar a partir da chegada.'],
      hitori: ['Pinte algumas casas para que nenhum número fique visível mais de uma vez em cada linha e coluna.',
        'Casas pintadas não podem se tocar pelos lados – na diagonal é permitido.',
        'Todas as casas não pintadas devem ficar ligadas: andando na horizontal e na vertical, é possível ir de qualquer casa visível a todas as outras.',
        'Dica: se um número aparece duas vezes lado a lado, exatamente uma das duas casas deve ser pintada. Ao lado de uma casa pintada sempre há uma visível.'],
      mauer: ['Um muro de números é feito de blocos. Cada bloco se liga aos dois blocos logo abaixo pela operação escolhida.',
        'Mais: o bloco de cima é a soma. Menos: a diferença (maior menos menor). Vezes: o produto. Dividido: maior pelo menor, sem resto.',
        'Calcule os blocos vazios. Você pode calcular de baixo para cima – ou de cima para baixo, invertendo a operação.',
        'Dica: comece onde dois blocos de uma conta já são conhecidos.'],
      magic: ['Escreva cada número de 1 até a quantidade de casas exatamente uma vez (3×3: 1 a 9, 4×4: 1 a 16, 5×5: 1 a 25 …).',
        'Cada linha, cada coluna e as duas diagonais têm a mesma soma – o número mágico (3×3: 15, 4×4: 34, 5×5: 65, 6×6: 111, 7×7: 175).',
        'Dica: procure uma linha, coluna ou diagonal em que falta só um número. O número mágico menos os outros dá o que falta.']
    },
    online: {
      bx: ['<b>Objetivo:</b> preencha todas as casas vazias com <b>X</b> ou <b>O</b>.',
        '<b>Regra 1:</b> nunca pode haver <b>três símbolos iguais</b> seguidos – nem na linha, nem na coluna.',
        '<b>Regra 2:</b> cada linha e coluna tem <b>a mesma quantidade de X e O</b> (em 6×6, 3 de cada).',
        '<b>Regra 3:</b> não há duas linhas nem duas colunas exatamente iguais.',
        '<b>Controles:</b> toque em uma casa: primeiro vira X, no próximo toque O, depois fica vazia. No computador, você também pode usar as teclas X, O e Delete e mudar de casa com as setas.'],
      rl: ['<b>Objetivo:</b> trace um caminho de <b>S</b> (largada) até <b>Z</b> (chegada) na metade <b>esquerda</b>. Arraste o dedo ou o mouse de casa em casa ou use as setas. Arraste de volta (ou aperte Backspace) para encurtar o caminho.',
        '<b>Seu gêmeo:</b> na metade <b>direita</b>, um gêmeo segue seu caminho ao mesmo tempo – mas espelhado. Se você vai para a <b>direita</b>, ele vai para a <b>esquerda</b>. Para cima e para baixo é igual para os dois. Ele começa em S′ e precisa chegar a Z′.',
        '<b>Obstáculos:</b> nenhum dos dois pode pisar em uma casa com cruz. À esquerda e à direita as cruzes estão em lugares <b>diferentes</b>: uma casa livre para você pode estar bloqueada para o gêmeo.',
        '<b>Outras regras:</b> seu caminho não pode se cruzar nem usar uma casa duas vezes. Você não pode passar da linha do meio.',
        '<b>Conferência:</b> casas vermelhas mostram onde uma regra foi quebrada. Pode haver várias soluções; todo caminho válido conta.',
        '<b>Regras extras (opcionais):</b> <b>Gêmeo também espelha cima/baixo</b>: se você sobe, ele desce. <b>Casas obrigatórias ★</b>: essas casas da sua metade precisam estar no caminho. Se você chegar sem quebrar regras, mas sem todas as estrelas, as que faltam ficam vermelhas.'],
      ht: ['<b>Objetivo:</b> pinte casas até que as três regras sejam cumpridas ao mesmo tempo.',
        '<b>Regra 1:</b> em cada linha e coluna, cada número pode ficar <b>visível só uma vez</b>. Se um número se repete, pinte uma das casas.',
        '<b>Regra 2:</b> casas pintadas <b>não podem se tocar pelos lados</b>. Só pelos cantos (diagonal) é permitido.',
        '<b>Regra 3:</b> todas as casas <b>não pintadas</b> devem ficar ligadas: é possível ir de qualquer casa visível a todas as outras andando só para cima, baixo, esquerda ou direita.',
        '<b>Controles:</b> toque ou clique em uma casa para pintá-la. Toque de novo para limpar. No computador: setas mudam de casa, S pinta, Delete limpa.'],
      mg: ['<b>Objetivo:</b> escreva um número em cada casa vazia. Cada número de <b>1 até a quantidade de casas</b> aparece exatamente uma vez (3×3: 1–9, 4×4: 1–16 …). Os números dados ficam.',
        '<b>Regra:</b> todas as <b>linhas, colunas e as duas diagonais</b> têm a mesma soma, o <b>número mágico</b>.',
        '<b>Conferência:</b> à direita e embaixo aparece a soma do que você já escreveu: <b>verde</b> = certo, <b>vermelho</b> = errado.',
        '<b>Controles:</b> toque em uma casa e escreva o número. No celular, use o teclado numérico abaixo do jogo; no computador, o teclado e as setas.'],
      mw: ['<b>Objetivo:</b> preencha todos os blocos vazios do muro com números.',
        '<b>Ideia básica:</b> cada bloco se liga aos <b>dois blocos logo abaixo</b>. A operação usada aparece nas configurações.',
        '<b>Mais:</b> o bloco de cima é a soma dos dois de baixo. <b>Menos:</b> a diferença (maior menos menor). <b>Vezes:</b> o produto. <b>Dividido:</b> maior pelo menor, sem resto.',
        '<b>Dica:</b> comece onde dois blocos de uma conta já são conhecidos. Também dá para calcular ao contrário: com o bloco de cima e um de baixo, você acha o outro.',
        '<b>Controles:</b> toque em um bloco e escreva o número. No celular, use o teclado numérico abaixo do jogo.'],
      mz: ['<b>Objetivo:</b> encontre o caminho da <b>largada</b> (abertura em cima à esquerda) até a <b>chegada</b> (abertura embaixo à direita).',
        '<b>Movimento:</b> deslize o dedo (ou arraste o mouse) em qualquer lugar do labirinto na direção desejada. O dedo não precisa estar sobre o personagem. Você também pode usar os botões de seta ou as teclas de seta/WASD. Shift+seta corre até o próximo cruzamento.',
        '<b>Paredes:</b> só é possível andar pelos corredores, não através das paredes.',
        '<b>Beco sem saída?</b> É só voltar: o caminho encurta automaticamente.'],
      esc: ['<b>Objetivo:</b> você está preso. Resolva todos os enigmas em sequência; assim todos os cadeados se abrem e você escapa.',
        '<b>Como resolver:</b> leia a história, resolva a tarefa e digite a resposta. Com „Prüfen“ (conferir) ou a tecla Enter você abre o cadeado. Enigmas com casas (Sudoku, luzes) são resolvidos direto no tabuleiro.',
        '<b>Pistas:</b> cada enigma tem até três pistas. Depois disso você pode pular, mas ele conta como pulado.',
        '<b>Estrelas:</b> quanto menos pistas usar e menos enigmas pular, mais estrelas você ganha no final.',
        '<b>Configurações:</b> em cima você escolhe a quantidade (5 a 30 enigmas) e a dificuldade. Cada jogo é sorteado de novo. Com „Schwierige Rätselarten öfter“ (tipos difíceis com mais frequência), aparecem mais os tipos em que você demora ou usa pistas. „Neues Spiel“ (novo jogo) começa com suas configurações; o progresso é salvo automaticamente.']
    }
  };

  T.fr = {
    head: 'Règles &amp; <strong>commandes</strong>', rules: 'Règles du jeu', how: 'Comment jouer',
    sudoku: function (n, r, c, boxes, forPrint) {
      var a = ['But : remplis chaque case vide avec un nombre de 1 à ' + n + '. Les nombres donnés restent en place.',
        'Règle 1 : dans chaque ligne (horizontale) et chaque colonne (verticale), chaque nombre de 1 à ' + n + ' apparaît exactement une fois.',
        boxes ? 'Règle 2 : dans chaque bloc ' + r + '×' + c + ' au contour épais, chaque nombre de 1 à ' + n + ' apparaît aussi exactement une fois.'
          : 'Ici il n’y a pas de blocs, seules les lignes et les colonnes comptent (' + n + ' ne se divise pas en blocs de même taille).'];
      if (!forPrint) a.push('Commandes : touche une case puis choisis le nombre sur le pavé numérique. Sur ordinateur, tu peux aussi taper le nombre et changer de case avec les flèches.');
      return a;
    },
    ws: function (n, uml, d, forPrint) {
      var dirs = [d.h && 'à l’horizontale', d.v && 'à la verticale', d.d && 'en diagonale'].filter(Boolean).join(', ') || 'à l’horizontale';
      var u = uml ? 'Les lettres avec tréma (Ä, Ö, Ü) figurent telles quelles dans la grille.' : 'Les lettres avec tréma sont écrites AE, OE, UE.';
      return ['But : trouve tous les mots de la liste dans la grille de lettres ' + n + '×' + n + '.',
        'Les mots sont placés ' + dirs + (d.r ? ' et peuvent aussi être écrits à l’envers.' : ' et se lisent toujours à l’endroit.'),
        (forPrint ? 'Entoure chaque mot trouvé dans la grille et barre-le dans la liste. ' : 'Commandes : touche la première lettre d’un mot puis la dernière. Le mot est alors surligné et barré dans la liste. ') + u];
    },
    print: {
      sudoku: ['Remplis la grille pour que chaque nombre apparaisse exactement une fois dans chaque ligne, colonne et bloc délimité.',
        'Les nombres vont de 1 à la longueur du côté de la grille (de 1 à 9 pour 9×9). Les nombres donnés ne changent pas.',
        'Astuce : commence par les lignes, colonnes ou blocs où il manque peu de nombres et élimine les possibilités.'],
      ws: ['Tous les mots de la liste sont cachés dans la grille. Ils sont horizontaux, verticaux ou en diagonale – aux niveaux élevés aussi à l’envers.',
        'Entoure chaque mot trouvé et barre-le dans la liste. Les lettres avec tréma (Ä, Ö, Ü) occupent une seule case.',
        'Astuce : cherche d’abord les lettres rares comme Q, X ou Z pour trouver les mots plus vite.'],
      binoxxo: ['Remplis chaque case vide avec un X ou un O.',
        'Règle 1 : jamais plus de deux symboles identiques côte à côte – ni en ligne ni en colonne.',
        'Règle 2 : chaque ligne et chaque colonne contient autant de X que de O.',
        'Règle 3 : il n’y a ni deux lignes ni deux colonnes identiques.',
        'Astuce : deux symboles identiques côte à côte ? La case voisine reçoit l’autre. Un vide entre deux symboles identiques aussi.'],
      maze: ['Trouve le chemin du départ (ouverture en haut) à l’arrivée (ouverture en bas).',
        'Suis uniquement les couloirs, sans traverser les murs. Trace ton chemin au stylo.',
        'Astuce : dans un cul-de-sac, reviens au dernier croisement. Chercher depuis l’arrivée peut aider.'],
      hitori: ['Noircis des cases pour qu’aucun nombre ne reste visible plus d’une fois dans chaque ligne et colonne.',
        'Les cases noircies ne doivent pas se toucher par un côté – en diagonale, c’est permis.',
        'Toutes les cases non noircies doivent être reliées : horizontalement et verticalement, on peut aller de chaque case visible à toutes les autres.',
        'Astuce : si un nombre figure deux fois côte à côte, exactement l’une des deux cases doit être noircie. À côté d’une case noircie, il y a toujours une case visible.'],
      mauer: ['Un mur de nombres est fait de briques. Chaque brique est liée aux deux briques juste en dessous par l’opération choisie.',
        'Plus : la brique du haut est la somme. Moins : la différence (grand moins petit). Fois : le produit. Divisé : grand par petit, sans reste.',
        'Calcule les briques vides, de bas en haut – ou de haut en bas en inversant l’opération.',
        'Astuce : commence là où deux briques d’un calcul sont déjà connues.'],
      magic: ['Inscris chaque nombre de 1 au nombre de cases exactement une fois (3×3 : 1 à 9, 4×4 : 1 à 16, 5×5 : 1 à 25 …).',
        'Chaque ligne, chaque colonne et les deux diagonales ont la même somme – le nombre magique (3×3 : 15, 4×4 : 34, 5×5 : 65, 6×6 : 111, 7×7 : 175).',
        'Astuce : cherche une ligne, colonne ou diagonale où il manque un seul nombre. Le nombre magique moins les autres le donne.']
    },
    online: {
      bx: ['<b>But :</b> remplis toutes les cases vides avec <b>X</b> ou <b>O</b>.',
        '<b>Règle 1 :</b> jamais <b>trois symboles identiques</b> à la suite – ni en ligne ni en colonne.',
        '<b>Règle 2 :</b> chaque ligne et colonne contient <b>autant de X que de O</b> (3 de chaque en 6×6).',
        '<b>Règle 3 :</b> il n’y a ni deux lignes ni deux colonnes exactement pareilles.',
        '<b>Commandes :</b> touche une case : d’abord un X, puis un O au toucher suivant, puis de nouveau vide. Sur ordinateur, tu peux aussi utiliser les touches X, O et Suppr et te déplacer avec les flèches.'],
      rl: ['<b>But :</b> trace un chemin de <b>S</b> (départ) à <b>Z</b> (arrivée) sur la moitié <b>gauche</b>. Glisse le doigt ou la souris de case en case ou utilise les flèches. Reviens en arrière (ou appuie sur Retour arrière) pour raccourcir le chemin.',
        '<b>Ton jumeau :</b> sur la moitié <b>droite</b>, un jumeau suit ton chemin en même temps – mais en miroir. Si tu vas à <b>droite</b>, il va à <b>gauche</b>. Haut et bas sont identiques pour vous deux. Il part de S′ et doit arriver en Z′.',
        '<b>Obstacles :</b> aucun de vous ne peut aller sur une case avec une croix. Les croix sont à des endroits <b>différents</b> à gauche et à droite : une case libre pour toi peut être bloquée pour le jumeau.',
        '<b>Autres règles :</b> ton chemin ne doit ni se croiser ni utiliser une case deux fois. Tu ne dois pas franchir la ligne du milieu.',
        '<b>Contrôle :</b> les cases rouges montrent où une règle n’est pas respectée. Il peut y avoir plusieurs solutions ; tout chemin valable compte.',
        '<b>Règles supplémentaires (facultatives) :</b> <b>Le jumeau inverse aussi haut/bas</b> : si tu montes, il descend. <b>Cases obligatoires ★</b> : ces cases de ta moitié doivent être sur ton chemin. Si tu arrives sans faute mais sans toutes les étoiles, les cases manquantes deviennent rouges.'],
      ht: ['<b>But :</b> noircis des cases jusqu’à respecter les trois règles à la fois.',
        '<b>Règle 1 :</b> dans chaque ligne et colonne, chaque nombre ne doit être <b>visible qu’une fois</b>. S’il apparaît deux fois, noircis l’une des cases.',
        '<b>Règle 2 :</b> les cases noircies ne doivent <b>pas se toucher par un côté</b>. Seul le contact par un coin (diagonale) est permis.',
        '<b>Règle 3 :</b> toutes les cases <b>non noircies</b> doivent être reliées : on peut aller de chaque case visible à toutes les autres en se déplaçant seulement vers le haut, le bas, la gauche ou la droite.',
        '<b>Commandes :</b> touche ou clique une case pour la noircir. Touche-la à nouveau pour l’effacer. Sur ordinateur : les flèches changent de case, S noircit, Suppr efface.'],
      mg: ['<b>But :</b> inscris un nombre dans chaque case vide. Chaque nombre de <b>1 au nombre de cases</b> apparaît exactement une fois (3×3 : 1–9, 4×4 : 1–16 …). Les nombres donnés restent.',
        '<b>Règle :</b> toutes les <b>lignes, colonnes et les deux diagonales</b> ont la même somme, le <b>nombre magique</b>.',
        '<b>Contrôle :</b> à droite et en bas figure la somme de tes saisies : <b>vert</b> = juste, <b>rouge</b> = faux.',
        '<b>Commandes :</b> touche une case et saisis le nombre. Sur téléphone, utilise le pavé numérique sous le jeu ; sur ordinateur, le clavier et les flèches.'],
      mw: ['<b>But :</b> remplis toutes les briques vides du mur avec des nombres.',
        '<b>Principe :</b> chaque brique est liée aux <b>deux briques juste en dessous</b>. L’opération utilisée est indiquée dans les réglages.',
        '<b>Plus :</b> la brique du haut est la somme des deux du bas. <b>Moins :</b> la différence (grand moins petit). <b>Fois :</b> le produit. <b>Divisé :</b> grand par petit, sans reste.',
        '<b>Astuce :</b> commence là où deux briques d’un calcul sont connues. Tu peux aussi calculer à rebours : avec la brique du haut et une du bas, tu trouves l’autre.',
        '<b>Commandes :</b> touche une brique et saisis le nombre. Sur téléphone, utilise le pavé numérique sous le jeu.'],
      mz: ['<b>But :</b> trouve le chemin du <b>départ</b> (ouverture en haut à gauche) à l’<b>arrivée</b> (ouverture en bas à droite).',
        '<b>Déplacement :</b> glisse le doigt (ou la souris) n’importe où sur le labyrinthe dans la direction voulue. Le doigt n’a pas besoin d’être sur le personnage. Tu peux aussi utiliser les boutons fléchés ou les touches flèches/WASD. Maj+flèche avance jusqu’au prochain croisement.',
        '<b>Murs :</b> tu ne peux suivre que les couloirs, pas traverser les murs.',
        '<b>Cul-de-sac ?</b> Reviens simplement en arrière : ton chemin raccourcit automatiquement.'],
      esc: ['<b>But :</b> tu es enfermé. Résous toutes les énigmes les unes après les autres, les serrures s’ouvrent et tu t’échappes.',
        '<b>Résoudre :</b> lis l’histoire, résous l’énigme et saisis la réponse. Avec „Prüfen“ (vérifier) ou la touche Entrée, tu ouvres la serrure. Les énigmes à cases (Sudoku, lumières) se résolvent directement sur la grille.',
        '<b>Indices :</b> chaque énigme a jusqu’à trois indices. Ensuite tu peux la passer, mais elle compte comme passée.',
        '<b>Étoiles :</b> moins tu utilises d’indices et moins tu passes d’énigmes, plus tu gagnes d’étoiles à la fin.',
        '<b>Réglages :</b> en haut, tu choisis le nombre (5 à 30 énigmes) et la difficulté. Chaque partie est remélangée. Avec „Schwierige Rätselarten öfter“ (types difficiles plus souvent), les types qui te prennent du temps ou des indices reviennent plus souvent. „Neues Spiel“ (nouvelle partie) démarre avec tes réglages ; ta progression est enregistrée automatiquement.']
    }
  };

  /* „i“ in den Einstellungen: dieselbe Hinweiskarte wie bei „Display beim Rätseln“ (keep-awake.js) */
  function info(from) {
    var m = document.createElement('div');
    m.id = 'sc-info-card'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true');
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'lang-info-t');
    m.innerHTML = '<div class="modal-card"><button type="button" class="sc-info-x" aria-label="Schließen">×</button><h2 id="lang-info-t" class="section-title">Hinweise</h2>'
      + '<p>Nur die Anleitungen der Rätsel (Spielregeln und Bedienungshinweise) werden übersetzt: im Spiel, auf Arbeitsblättern und im Rätselheft. Alles andere bleibt Deutsch.</p></div>';
    var x = m.querySelector('.sc-info-x');
    function end() { document.removeEventListener('keydown', key, true); m.remove(); from.focus(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } else if (e.key === 'Tab') { e.preventDefault(); x.focus(); } }
    x.onclick = end; m.onclick = function (e) { if (e.target === m) end(); };
    document.addEventListener('keydown', key, true);
    document.body.appendChild(m); x.focus();
  }
  if (document.addEventListener) document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-lang-info]'); if (b) { e.preventDefault(); info(b); } });

  var de = {};
  function lang() { var p = window.appState && window.appState.print; return p && T.hasOwnProperty(p.lang) ? p.lang : 'de'; }
  function tr() { return T[lang()] || null; }
  window.RS_LANGS = LANGS;
  window.rsTr = tr;
  window.rsRules = function (type) { var t = tr(); return t ? t.print[type] : RULES[type]; };
  window.rsRulesTitle = function () { var t = tr(); return t ? t.rules : 'Spielregeln'; };
  window.rsHowTitle = function () { var t = tr(); return t ? t.how : 'So geht’s'; };
  /* Anzeige im Spiel: feste Listen und Überschriften tauschen, Sudoku/Suchsel neu zeichnen */
  window.rsLangApply = function () {
    var t = tr();
    Array.prototype.forEach.call(document.querySelectorAll('.rules-strip'), function (sec) {
      var ol = sec.querySelector('ol.rules-list'), h = sec.querySelector('.section-title');
      if (!ol || !h) return;
      var key = ol.getAttribute('data-rsl') || ol.id;
      if (!(key in de)) de[key] = { h: h.innerHTML, l: ol.innerHTML };
      h.innerHTML = t ? t.head : de[key].h;
      ol.setAttribute('lang', lang());
      if (ol.getAttribute('data-rsl')) ol.innerHTML = t ? t.online[key].map(function (x) { return '<li>' + x + '</li>'; }).join('') : de[key].l;
    });
    if (window.appState && typeof window.renderSudokuRules === 'function') window.renderSudokuRules();
    if (window.appState && typeof window.renderWsRules === 'function') window.renderWsRules();
  };
})();
