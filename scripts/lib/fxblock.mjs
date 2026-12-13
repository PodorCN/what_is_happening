// 由 data/<DATE>.json 的 fx 序列构造快照 FX 块（fx.mjs 与 fill.mjs 共用，保证同源）
export function buildFX(d, DATE) {
  const pairs = Object.values(d.fx?.pairs || {});
  if (!pairs.length) return null;
  return {
    asOf: DATE,
    src: d.fx.src,
    bases: { mtd: d.bases.mtdBase, qtd: d.bases.qtdBase, ytd: d.bases.ytd },
    pairs: pairs.map((p) => ({
      id: p.id, name: p.name, dp: p.dp, ...(p.inv ? { inv: p.inv } : {}),
      series: p.series.map(([dt, c]) => [dt, +c.toFixed(p.dp + 2)]),
    })),
  };
}
