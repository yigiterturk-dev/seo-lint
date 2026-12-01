/**
 * Testler için minik glob eşleştirici — fast-glob'un desteklediği alt kümeyi
 * (brace {a,b}, **, *, kaçışlı \[ \]) bellek içi dosya adlarına uygular.
 */
export function minimatch(name: string, pattern: string): boolean {
  // Brace expansion: {a,b,c}
  const expand = (p: string): string[] => {
    const m = p.match(/\{([^{}]*)\}/);
    if (!m) return [p];
    const opts = m[1].split(",");
    return opts.flatMap((o) => expand(p.replace(m[0], o)));
  };

  const toRegex = (p: string): RegExp => {
    let re = "";
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (c === "\\") {
        // kaçışlı sonraki karakter literal
        re += "\\" + (p[++i] ?? "");
      } else if (c === "*") {
        if (p[i + 1] === "*") {
          // ** → herhangi (slash dahil)
          i++;
          if (p[i + 1] === "/") i++;
          re += ".*";
        } else {
          re += "[^/]*";
        }
      } else if (".+^$()|".includes(c)) {
        re += "\\" + c;
      } else {
        re += c;
      }
    }
    return new RegExp("^" + re + "$");
  };

  return expand(pattern).some((p) => toRegex(p).test(name));
}
