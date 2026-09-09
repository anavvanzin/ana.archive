import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Target, RotateCcw, Plus, Trash2, ShieldAlert, Sparkles } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import corpusRaw from '../data/corpus-data.json';
import { ImageWithFallback } from './CorpusExplorer';

interface Indicadores {
  desincorporacao?: number;
  rigidez_postural?: number;
  dessexualizacao?: number;
  uniformizacao_facial?: number;
  heraldizacao?: number;
  enquadramento_arquitetonico?: number;
  apagamento_narrativo?: number;
  monocromatizacao?: number;
  serialidade?: number;
  inscricao_estatal?: number;
  [key: string]: number | undefined;
}

interface CorpusItem {
  id: string;
  title: string;
  country?: string;
  countryCode?: string;
  year?: string;
  yearValue?: number;
  date?: string;
  support?: string;
  medium?: string;
  regime?: string;
  endurecimento_score?: number;
  indicadores?: Indicadores;
}

interface SavedComparison {
  id: number;
  name: string;
  itemIds: string[];
  date: string;
}

const INDICATOR_KEYS: (keyof Indicadores)[] = [
  "desincorporacao", "rigidez_postural", "dessexualizacao", "uniformizacao_facial",
  "heraldizacao", "enquadramento_arquitetonico", "apagamento_narrativo", "monocromatizacao",
  "serialidade", "inscricao_estatal"
];

const INDICATOR_NAMES = [
  "desincorporação", "rigidez postural", "dessexualização", "uniformização facial",
  "heraldicização", "enquadramento arq.", "apagamento narrativo", "monocromatização",
  "serialidade", "inscrição estatal"
];

const RAD_COLORS = ["#7C2D12", "#0C4A6E", "#6D28D9", "#047857", "#B91C1C", "#B45309", "#4338CA", "#0F766E", "#9333EA", "#C2410C"];

const COUNTRY_FLAGS: Record<string, string> = {
  FR: "🇫🇷", US: "🇺🇸", DE: "🇩🇪", BR: "🇧🇷", UK: "🇬🇧", BE: "🇧🇪", NL: "🇳🇱", AR: "🇦🇷", PT: "🇵🇹", ES: "🇪🇸", MX: "🇲🇽", UY: "🇺🇾", IT: "🇮🇹", AT: "🇦🇹", CH: "🇨🇭"
};

const COUNTRY_LABELS: Record<string, string> = {
  FR: "França", US: "EUA", DE: "Alemanha", BR: "Brasil", UK: "Reino Unido", BE: "Bélgica", NL: "Países Baixos", AR: "Argentina", PT: "Portugal", ES: "Espanha", MX: "México", UY: "Uruguai", IT: "Itália", AT: "Áustria", CH: "Suíça"
};

// SVG-based Radar Chart Component
function RadarChart({ items, size = 360 }: { items: CorpusItem[]; size?: number }) {
  const n = INDICATOR_KEYS.length;
  const cx = size / 2, cy = size / 2, maxR = size / 2 - 50;
  const angleStep = (2 * Math.PI) / n;
  const startAngle = -Math.PI / 2;

  const pointAt = (i: number, r: number) => {
    const a = startAngle + i * angleStep;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };

  const gridLevels = [1, 2, 3];
  const gridPaths = gridLevels.map(lv => {
    const r = (lv / 3) * maxR;
    const pts = Array.from({ length: n }, (_, i) => pointAt(i, r));
    return pts.map((p, i) => i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`).join(" ") + "Z";
  });

  const axisLines = Array.from({ length: n }, (_, i) => {
    const [ex, ey] = pointAt(i, maxR);
    return { x1: cx, y1: cy, x2: ex, y2: ey };
  });

  const labels = INDICATOR_NAMES.map((name, i) => {
    const [lx, ly] = pointAt(i, maxR + 22);
    const angle = startAngle + i * angleStep;
    const deg = (angle * 180 / Math.PI) % 360;
    let anchor: "start" | "middle" | "end" = "middle";
    if (deg > 10 && deg < 170) anchor = "start";
    if (deg > 190 && deg < 350) anchor = "end";
    return { x: lx, y: ly, name, anchor };
  });

  const polygons = items.map((item, idx) => {
    const ind = item.indicadores || {};
    const pts = INDICATOR_KEYS.map((k, i) => {
      const val = ind[k] ?? 0;
      return pointAt(i, (val / 3) * maxR);
    });
    const d = pts.map((p, i) => i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`).join(" ") + "Z";
    return { d, color: RAD_COLORS[idx % RAD_COLORS.length], id: item.id };
  });

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[400px] mx-auto" xmlns="http://www.w3.org/2000/svg">
      {gridPaths.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="#8b5a2b" strokeOpacity={0.15} strokeWidth={i === gridLevels.length - 1 ? 1.5 : 0.8} />
      ))}
      {axisLines.map((l, i) => (
        <line key={i} {...l} stroke="#8b5a2b" strokeOpacity={0.15} strokeWidth="0.6" />
      ))}
      {gridLevels.map((lv, i) => {
        const [tx, ty] = pointAt(0, (lv / 3) * maxR);
        return <text key={i} x={tx + 4} y={ty - 4} fontSize="9" fill="#8b5a2b" opacity={0.6} fontFamily="monospace">{lv}</text>;
      })}
      {polygons.map((p) => (
        <path key={p.id} d={p.d} fill={p.color} fillOpacity="0.1" stroke={p.color} strokeWidth="2.5" strokeLinejoin="round" />
      ))}
      {polygons.map((p, idx) => {
        const ind = items[idx].indicadores || {};
        return INDICATOR_KEYS.map((k, i) => {
          const val = ind[k] ?? 0;
          if (val === 0) return null;
          const [px, py] = pointAt(i, (val / 3) * maxR);
          return <circle key={`${p.id}-${i}`} cx={px} cy={py} r="4.5" fill={p.color} stroke="#fdf6e3" strokeWidth="1.5" />;
        });
      })}
      {labels.map((l, i) => (
        <text key={i} x={l.x} y={l.y} textAnchor={l.anchor} fontSize="9.5" fill="#5c3a21" fontWeight="bold" fontFamily="monospace" dominantBaseline="central">{l.name}</text>
      ))}
    </svg>
  );
}

// Heatmap Table Component
function CountryHeatmap({ corpus }: { corpus: CorpusItem[] }) {
  const countries = useMemo(() => {
    const map: Record<string, { counts: number[]; totals: number[]; n: number }> = {};
    corpus.forEach(item => {
      const c = item.countryCode || (item.id ? item.id.slice(0, 2) : '');
      if (!c) return;
      if (!map[c]) map[c] = { counts: Array(10).fill(0), totals: Array(10).fill(0), n: 0 };
      map[c].n++;
      const ind = item.indicadores || {};
      INDICATOR_KEYS.forEach((k, i) => {
        const v = ind[k] ?? 0;
        map[c].totals[i] += v;
        map[c].counts[i]++;
      });
    });

    return Object.entries(map).map(([code, d]) => ({
      code,
      flag: COUNTRY_FLAGS[code] || code,
      avgs: d.totals.map((t, i) => d.counts[i] ? +(t / d.counts[i]).toFixed(2) : 0),
      n: d.n
    })).sort((a, b) => b.n - a.n);
  }, [corpus]);

  const cellColor = (v: number) => {
    if (v < 0.5) return "rgba(200,75,49,0.08)";
    if (v < 1.0) return "rgba(200,75,49,0.22)";
    if (v < 1.5) return "rgba(200,75,49,0.42)";
    if (v < 2.0) return "rgba(200,75,49,0.65)";
    if (v < 2.5) return "rgba(200,75,49,0.85)";
    return "rgba(200,75,49,1.0)";
  };

  return (
    <div className="overflow-x-auto custom-scrollbar">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b-2 border-[#8b5a2b]">
            <th className="text-left py-2 font-pixel text-[#5c3a21] uppercase">País</th>
            {INDICATOR_NAMES.map((n, i) => (
              <th key={i} title={n} className="py-2 text-center text-[10px] font-pixel text-[#8b5a2b] uppercase">{n.slice(0, 4)}</th>
            ))}
            <th className="py-2 text-center font-pixel text-[#8b5a2b]">n</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#8b5a2b]/20">
          {countries.map(c => (
            <tr key={c.code} className="hover:bg-[#f5ebd4]/35">
              <td className="py-2 font-pixel text-[#5c3a21] whitespace-nowrap flex items-center gap-1.5 mt-1">
                <span>{c.flag}</span>
                <span>{COUNTRY_LABELS[c.code] || c.code}</span>
              </td>
              {c.avgs.map((v, i) => (
                <td key={i} className="text-center p-1">
                  <span 
                    className="inline-block w-8 py-1 rounded font-bold font-mono text-[11px]" 
                    style={{ backgroundColor: cellColor(v), color: v >= 1.5 ? '#fdf6e3' : '#5c3a21' }}
                  >
                    {v.toFixed(1)}
                  </span>
                </td>
              ))}
              <td className="text-center font-mono font-bold text-[#8b5a2b]">{c.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RadiografiaPage() {
  const corpus = corpusRaw as unknown as CorpusItem[];
  const [selected, setSelected] = useState<CorpusItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQ, setPickerQ] = useState("");
  const [saved, setSaved] = useState<SavedComparison[]>([]);
  const [saveName, setSaveName] = useState("");
  
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const raw = localStorage.getItem('thesis_radiografias');
    if (raw) {
      try { setSaved(JSON.parse(raw)); } catch (e) { console.error(e); }
    }
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filteredPicker = useMemo(() => {
    const s = pickerQ.toLowerCase();
    return corpus.filter(i => 
      (i.id || "").toLowerCase().includes(s) || 
      (i.title || "").toLowerCase().includes(s) || 
      (i.country || "").toLowerCase().includes(s)
    ).slice(0, 30);
  }, [corpus, pickerQ]);

  const addItem = (item: CorpusItem) => {
    if (selected.find(s => s.id === item.id) || selected.length >= 6) return;
    setSelected(p => [...p, item]);
    setPickerOpen(false);
    setPickerQ("");
  };

  const removeItem = (id: string) => setSelected(p => p.filter(s => s.id !== id));

  const saveComparison = () => {
    if (!selected.length) return;
    const name = saveName.trim() || `Comparação ${saved.length + 1}`;
    const entry: SavedComparison = {
      id: Date.now(),
      name,
      itemIds: selected.map(s => s.id),
      date: new Date().toLocaleDateString('pt-BR')
    };
    const updated = [...saved, entry];
    setSaved(updated);
    localStorage.setItem('thesis_radiografias', JSON.stringify(updated));
    setSaveName("");
  };

  const loadComparison = (entry: SavedComparison) => {
    const items = entry.itemIds.map(id => corpus.find(c => c.id === id)).filter((x): x is CorpusItem => !!x);
    setSelected(items);
  };

  const deleteComparison = (id: number) => {
    const updated = saved.filter(s => s.id !== id);
    setSaved(updated);
    localStorage.setItem('thesis_radiografias', JSON.stringify(updated));
  };

  const rankData = useMemo(() => {
    if (!selected.length) return [];
    return INDICATOR_KEYS.map((k, idx) => {
      const vals = selected.map(item => ({
        id: item.id,
        title: item.title,
        val: item.indicadores?.[k] ?? 0
      }));
      vals.sort((a, b) => b.val - a.val);
      const avg = vals.reduce((s, v) => s + v.val, 0) / vals.length;
      return { key: k as string, name: INDICATOR_NAMES[idx], vals, avg };
    }).sort((a, b) => b.avg - a.avg);
  }, [selected]);

  const panelClass = "bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-4 sm:p-6 shadow-[4px_4px_0px_0px_rgba(139,90,43,0.3)]";
  const headerClass = "px-6 py-4 border-b-4 border-[#8b5a2b] bg-[#e9dcc9]";
  const titleClass = "font-pixel text-xl text-[#5c3a21] uppercase tracking-wide";
  const btnClass = "font-pixel uppercase text-xs px-4 py-2 border-2 border-[#8b5a2b] rounded-lg active:translate-y-[1px] transition-all bg-[#4a7c59] text-white border-[#2d4a35] shadow-[2px_2px_0px_0px_#2d4a35]";

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 min-h-screen">
      <div className="max-w-5xl mx-auto space-y-6">
        
        <header>
          <h2 className="text-3xl sm:text-4xl font-pixel text-[#5c3a21] drop-shadow-sm flex items-center gap-3">
            <Target className="w-8 h-8 text-[#c84b31]" />
            Radiografia
          </h2>
          <p className="text-[#8b5a2b] font-medium mt-1">Análise comparativa dos indicadores de endurecimento de múltiplos itens</p>
        </header>

        {/* Selected Items & Picker */}
        <div className={panelClass}>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex flex-wrap gap-2 flex-1">
              {selected.map((item, idx) => (
                <div 
                  key={item.id} 
                  className="flex items-center gap-2 bg-[#e9dcc9] border-2 border-[#8b5a2b] px-2.5 py-1.5 rounded-lg shadow-sm"
                  style={{ borderColor: RAD_COLORS[idx % RAD_COLORS.length] }}
                >
                  <div className="w-6 h-8 bg-white border border-[#8b5a2b] rounded overflow-hidden">
                    <ImageWithFallback id={item.id} alt="" className="w-full h-full object-cover" />
                  </div>
                  <span className="font-pixel text-xs font-bold" style={{ color: RAD_COLORS[idx % RAD_COLORS.length] }}>{item.id}</span>
                  <button onClick={() => removeItem(item.id)} className="text-[#8b5a2b] hover:text-red-700 font-bold ml-1">×</button>
                </div>
              ))}
              {selected.length === 0 && (
                <span className="text-[#8b5a2b] text-xs font-pixel uppercase italic mt-2">Nenhum item selecionado (max 6)</span>
              )}
            </div>

            <div className="relative" ref={pickerRef}>
              <button 
                onClick={() => setPickerOpen(!pickerOpen)}
                disabled={selected.length >= 6}
                className="font-pixel uppercase text-xs px-4 py-2.5 border-2 border-[#8b5a2b] bg-[#fdf6e3] rounded-lg shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)] text-[#5c3a21] hover:bg-[#ffe6cc] transition-all disabled:opacity-50"
              >
                + Adicionar Item
              </button>
              {pickerOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl shadow-xl z-30 max-h-80 overflow-y-auto p-2 space-y-2">
                  <input 
                    type="text" 
                    placeholder="Buscar ID, título..."
                    value={pickerQ}
                    onChange={e => setPickerQ(e.target.value)}
                    className="w-full px-2.5 py-1.5 border-2 border-[#8b5a2b] rounded bg-white font-pixel text-xs text-[#5c3a21] focus:outline-none"
                    autoFocus
                  />
                  <div className="divide-y divide-[#8b5a2b]/20 max-h-56 overflow-y-auto custom-scrollbar">
                    {filteredPicker.map(item => (
                      <div 
                        key={item.id}
                        onClick={() => addItem(item)}
                        className="p-2 flex gap-2 items-center cursor-pointer hover:bg-[#ffe6cc] rounded transition-colors text-left"
                      >
                        <div className="w-8 h-10 bg-white border border-[#8b5a2b] rounded overflow-hidden shrink-0">
                          <ImageWithFallback id={item.id} alt="" className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-pixel text-[10px] font-bold text-[#5c3a21] truncate">{item.title}</div>
                          <div className="text-[9px] text-[#8b5a2b] font-mono">{item.id} · {item.country}</div>
                        </div>
                      </div>
                    ))}
                    {filteredPicker.length === 0 && (
                      <div className="text-center py-4 text-[#8b5a2b] text-[10px] font-pixel">Nenhum item encontrado</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Charts & Analysis */}
        {selected.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Radar Card */}
            <div className={cn(panelClass, "md:col-span-5 flex flex-col justify-between")}>
              <h3 className="font-pixel text-xs text-[#8b5a2b] uppercase border-b-2 border-[#8b5a2b]/20 pb-2 mb-4">Radar de Indicadores</h3>
              <div className="py-4">
                <RadarChart items={selected} />
              </div>
              <div className="flex flex-wrap gap-3 justify-center border-t border-[#8b5a2b]/20 pt-3">
                {selected.map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-1 text-[10px] font-pixel">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: RAD_COLORS[idx % RAD_COLORS.length] }} />
                    <span className="text-[#5c3a21] font-bold">{item.id}</span>
                    <span className="text-[#8b5a2b] font-mono">({item.endurecimento_score ?? '—'})</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Table Details */}
            <div className={cn(panelClass, "md:col-span-7 overflow-x-auto")}>
              <h3 className="font-pixel text-xs text-[#8b5a2b] uppercase border-b-2 border-[#8b5a2b]/20 pb-2 mb-4">Ranking por Indicador</h3>
              <table className="w-full text-xs text-[#5c3a21] border-collapse">
                <thead>
                  <tr className="border-b border-[#8b5a2b]/30">
                    <th className="text-left pb-2 font-pixel uppercase">Indicador</th>
                    <th className="pb-2 text-center font-pixel text-[#c84b31]">Média</th>
                    {selected.map((s, idx) => (
                      <th key={s.id} className="pb-2 text-center font-pixel" style={{ color: RAD_COLORS[idx % RAD_COLORS.length] }}>{s.id}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#8b5a2b]/10">
                  {rankData.map(r => (
                    <tr key={r.key} className="hover:bg-[#f5ebd4]/20">
                      <td className="py-2.5 font-pixel font-bold capitalize">{r.name}</td>
                      <td className="text-center font-mono font-bold text-[#c84b31]">{r.avg.toFixed(1)}</td>
                      {r.vals.map(v => {
                        const itemIdx = selected.findIndex(s => s.id === v.id);
                        return (
                          <td key={v.id} className="py-2.5 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <div className="h-1.5 rounded-full" style={{ width: `${(v.val / 3) * 30}px`, backgroundColor: RAD_COLORS[itemIdx % RAD_COLORS.length] }} />
                              <span className="font-mono text-[10px]">{v.val}</span>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Save Form */}
            <div className={cn(panelClass, "md:col-span-12 flex gap-3")}>
              <input 
                type="text" 
                placeholder="Nome da comparação..." 
                value={saveName} 
                onChange={e => setSaveName(e.target.value)} 
                className="flex-1 px-4 py-2 border-2 border-[#8b5a2b] rounded-lg text-xs font-pixel text-[#5c3a21] bg-white focus:outline-none"
                onKeyDown={e => { if (e.key === 'Enter') saveComparison(); }}
              />
              <button 
                onClick={saveComparison}
                className={btnClass}
              >
                Salvar Comparação
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center py-12 border-4 border-dashed border-[#8b5a2b] rounded-xl bg-[#fdf6e3] text-[#8b5a2b]">
            <div className="text-3xl mb-2">📐</div>
            <h3 className="font-pixel text-lg text-[#5c3a21] uppercase mb-1">Selecione itens para comparar</h3>
            <p className="text-xs font-medium max-w-sm mx-auto">Adicione até 6 itens do corpus para gerar a sobreposição de indicadores e tabela de rankings.</p>
          </div>
        )}

        {/* Global Country Heatmap */}
        <div className={panelClass}>
          <h3 className="font-pixel text-xs text-[#8b5a2b] uppercase border-b-2 border-[#8b5a2b]/20 pb-2 mb-4 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#c84b31]" />
            Matriz de Purificação: País × Indicador (Média)
          </h3>
          <CountryHeatmap corpus={corpus} />
        </div>

        {/* Saved Comparisons */}
        {saved.length > 0 && (
          <div className="space-y-3">
            <h4 className="font-pixel text-xs text-[#8b5a2b] uppercase tracking-wider">Comparações Salvas</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {saved.map(s => (
                <div 
                  key={s.id} 
                  className="bg-[#fdf6e3] border-4 border-[#8b5a2b] p-4 rounded-xl flex justify-between items-start hover:shadow-md cursor-pointer transition-shadow"
                  onClick={() => loadComparison(s)}
                >
                  <div className="min-w-0">
                    <div className="font-pixel text-[#5c3a21] text-sm font-bold truncate">{s.name}</div>
                    <div className="text-[10px] text-[#8b5a2b] mt-1 font-mono uppercase">{s.itemIds.join(", ")}</div>
                    <div className="text-[9px] text-[#8b5a2b]/60 mt-1">{s.date}</div>
                  </div>
                  <button 
                    onClick={(e) => { e.stopPropagation(); deleteComparison(s.id); }}
                    className="p-1 text-[#8b5a2b] hover:text-red-700 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
