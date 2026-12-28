let counter = Math.floor(Math.random() * 1_000_000);
const fingerprint = Math.random().toString(36).slice(2, 6);

const pad = (n: number, size = 4): string =>
  n.toString(36).padStart(size, '0').slice(-size);

const rand = (): string => pad(Math.floor(Math.random() * 36 ** 4));

export function cuid(): string {
  counter = (counter + 1) % 36 ** 4;
  return (
    'c' +
    Date.now().toString(36) +
    pad(counter) +
    fingerprint +
    rand() +
    rand()
  ).slice(0, 25);
}