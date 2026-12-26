/** O link abre fora do computador do dono? (localhost e rede de casa, não.) */
export function abreFora(link: string): boolean {
  try {
    return !/^(localhost|\[::1\]|0\.0\.0\.0|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(new URL(link).hostname);
  } catch {
    return false;
  }
}
