/** Lower-cases and strips Polish diacritics, including ł, which Unicode decomposition leaves intact. */
export function foldAddressText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replaceAll('ł', 'l')
    .replaceAll('Ł', 'l')
    .toLocaleLowerCase('pl');
}

/** Splits folded text into the letter and digit runs the FTS tokenizer would produce. */
export function foldedTokens(value: string): string[] {
  return foldAddressText(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
