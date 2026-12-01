/**
 * Pure argv helpers for RetroArch / emulator launch (no Electron deps).
 * Keeps spaced ROM/core paths intact under spawn(…, args, { shell: false }).
 */

/**
 * Quote-aware `{rom}` / `{core}` expansion.
 * Tokenize the template first (placeholders are single tokens), then substitute
 * so paths with spaces stay intact even when the template omits quotes
 * (`-L {core} {rom}`). Quoted forms (`-L "{core}" "{rom}"`) still work.
 */
export function expandArgs(
  template: string,
  vars: { rom: string; core?: string },
): string[] {
  const tokens: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(template))) {
    let token = m[1] ?? m[2] ?? m[3] ?? "";
    token = token.replaceAll("{rom}", vars.rom);
    if (vars.core != null) {
      token = token.replaceAll("{core}", vars.core);
    }
    if (token.length > 0) tokens.push(token);
  }
  return tokens;
}

/** Shell-safe display of argv (quotes tokens that contain whitespace). */
export function formatArgvForDisplay(args: string[]): string {
  return args
    .map((a) => (/\s/.test(a) ? `"${a.replaceAll('"', '\\"')}"` : a))
    .join(" ");
}

/** Default auto launch: `-L <absolute-core> <absolute-rom>` (no shell). */
export function buildAutoCoreArgv(corePath: string, romPath: string): string[] {
  return ["-L", corePath, romPath];
}
