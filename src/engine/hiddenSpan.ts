/**
 * The hidden indices a span touches: the ones inside it, the run that ends right in front
 * of it and the run that begins right behind it. `hiddenBeside` answers the same question
 * for a single head, the way the menu of a head asks it; a chord works on the selection,
 * which is a span, and takes the hidden indices inside it along.
 */
export function hiddenAroundSpan(list: number[] | undefined, from: number, to: number): number[] {
  if (!list || list.length === 0) return [];
  const hidden = new Set(list);
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const found: number[] = [];
  for (let index = lo; index <= hi; index++) {
    if (hidden.has(index)) found.push(index);
  }
  for (let index = lo - 1; index >= 0 && hidden.has(index); index--) found.push(index);
  for (let index = hi + 1; hidden.has(index); index++) found.push(index);
  return [...new Set(found)].sort((a, b) => a - b);
}
