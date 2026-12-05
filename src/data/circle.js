export function personKey(name) {
  return typeof name === 'string' ? name.trim().normalize('NFKC').toLowerCase() : '';
}

export function uniquePeople(names) {
  return [...new Map(names.filter(personKey).map(name => [personKey(name), name])).values()];
}
