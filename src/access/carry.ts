// What to do with a person's settings on this device and those kept with their account, setting by setting. No DOM here, so it is unit-tested.
export type Values = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const kind = (x: unknown) => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x);

// mine: this device now; start: the built-in settings; base: what this device and the account last agreed on; theirs: the account.
// A setting changed here since then goes up, also back to its built-in value; every other one comes from the account. What the account
// does not have yet goes up once it is not the built-in value: a device nobody set up must not decide for the others.
export function carry(mine: Values, start: Values, base: Values, theirs: Values): { take: Values; send: Values } {
  const take: Values = {}, send: Values = {};
  for (const k of Object.keys(start)) {
    if ((k in base && !same(mine[k], base[k])) || (!(k in theirs) && !same(mine[k], start[k]))) { if (!same(mine[k], theirs[k])) send[k] = mine[k]; }
    else if (k in theirs && kind(theirs[k]) === kind(start[k]) && !same(mine[k], theirs[k])) take[k] = theirs[k];
  }
  return { take, send };
}

// One text in the database, where 1.7.1 kept only the shortcuts: they stay at the top so that it still finds them, the rest is under '+'.
const MORE = '+';
export function pack({ keys, ...rest }: Values): string {
  const some = keys && Object.keys(keys).length;
  return JSON.stringify({ ...(some ? keys : {}), [MORE]: keys && !some ? { ...rest, keys } : rest }); // keys put back to the built-in ones: said, not left out
}
export function unpack(text: unknown): Values {
  if (typeof text !== 'string') return {};
  const { [MORE]: rest, ...keys } = JSON.parse(text);
  return { ...rest, ...(!rest || Object.keys(keys).length ? { keys } : {}) };
}
