/** `items` sorted by `order`. Ones it doesn't list, like a link added since, stay at the end. */
export function inOrder<T extends { id: string }>(items: T[], order: string[]): T[] {
  const place = new Map(order.map((id, i) => [id, i]));
  const of = (item: T) => place.get(item.id) ?? order.length;
  return [...items].sort((a, b) => of(a) - of(b));
}
