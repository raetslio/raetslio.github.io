/* ======================================================================
   Spielregeln für Sudoku und Suchsel
   Eine einzige Textquelle für die Anzeige im Spiel und für den Druck.
   ====================================================================== */

/* forPrint: auf dem Arbeitsblatt ohne die Bedienung am Bildschirm */
function getSudokuRules(size, subR, subC, forPrint) {
  var hasBoxes = subR > 1 && subC > 1;
  if (window.rsTr && rsTr()) return rsTr().sudoku(size, subR, subC, hasBoxes, forPrint);
  var rules = [
    `Ziel: Fülle jedes leere Feld mit einer Zahl von 1 bis ${size}. Die vorgegebenen Zahlen bleiben stehen.`,
    `Regel 1: In jeder Zeile (waagerecht) und jeder Spalte (senkrecht) kommt jede Zahl von 1 bis ${size} genau einmal vor.`
  ];
  if (hasBoxes) {
    rules.push(`Regel 2: Auch in jedem dick umrandeten ${subR}×${subC}-Block kommt jede Zahl von 1 bis ${size} genau einmal vor.`);
  } else {
    rules.push(`Hier gibt es keine Blöcke, nur Zeilen und Spalten zählen (${size} lässt sich nicht in gleich große Blöcke teilen).`);
  }
  if (!forPrint) rules.push('Bedienung: Tippe ein Feld an und wähle dann die Zahl im Zahlenfeld. Am Computer kannst du die Zahl auch tippen und mit den Pfeiltasten das Feld wechseln.');
  return rules;
}

function getWsRules(size, umlautDirect, dirs, forPrint) {
  if (window.rsTr && rsTr()) return rsTr().ws(size, umlautDirect, dirs, forPrint);
  var dirNames = [];
  if (dirs.h) dirNames.push('waagerecht');
  if (dirs.v) dirNames.push('senkrecht');
  if (dirs.d) dirNames.push('diagonal');
  var dirText = dirNames.length > 0 ? dirNames.join(', ') : 'waagerecht';
  var revText = dirs.r ? ' auch rückwärts' : ' ausschließlich vorwärts';
  var umlautText = umlautDirect
    ? 'Umlaute (Ä, Ö, Ü) stehen direkt im Gitter.'
    : 'Umlaute werden umgeschrieben (AE, OE, UE).';
  return [
    `Ziel: Finde alle Wörter aus der Liste im ${size}×${size}-Buchstabengitter.`,
    `Die Wörter laufen ${dirText}${dirs.r ? ' und können auch rückwärts geschrieben sein' : ' und sind immer von vorn nach hinten lesbar'}.`,
    forPrint ? `Markiere jedes gefundene Wort im Gitter und streiche es in der Liste durch. ${umlautText}` : `Bedienung: Tippe den ersten Buchstaben eines Wortes an und danach den letzten Buchstaben. Das Wort wird dann markiert und in der Liste durchgestrichen. ${umlautText}`
  ];
}
