import React, { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { Globe, BarChart3, Clock, HelpCircle, Sparkles, Target } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import corpusRaw from '../data/corpus-data.json';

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

const COUNTRY_FLAGS: Record<string, string> = {
  FR: "🇫🇷", US: "🇺🇸", DE: "🇩🇪", BR: "🇧🇷", UK: "🇬🇧", BE: "🇧🇪", NL: "🇳🇱", AR: "🇦🇷", PT: "🇵🇹", ES: "🇪🇸", MX: "🇲🇽", UY: "🇺🇾", IT: "🇮🇹", AT: "🇦🇹", CH: "🇨🇭"
};

const COUNTRY_LABELS: Record<string, string> = {
  FR: "França", US: "EUA", DE: "Alemanha", BR: "Brasil", UK: "Reino Unido", BE: "Bélgica", NL: "Países Baixos", AR: "Argentina", PT: "Portugal", ES: "Espanha", MX: "México", UY: "Uruguai", IT: "Itália", AT: "Áustria", CH: "Suíça"
};

const REGIME_LABELS: Record<string, string> = {
  FUNDACIONAL: "Fundacional",
  NORMATIVO: "Normativo",
  MILITAR: "Militar",
  CONTRA_ALEGORIA: "Contra-Alegoria"
};

const CHART_COLORS = ['#8B3A1A', '#1A3A5C', '#9E7B2F', '#5B3FA0', '#2A7A5A', '#A02828', '#7A7168', '#4A6741', '#6B4226', '#3A5A8C', '#8B6914', '#5C3A6E'];
const REGIME_CHART_COLORS: Record<string, string> = {
  FUNDACIONAL: "#5B3FA0",
  NORMATIVO: "#2A7A5A",
  MILITAR: "#A02828",
  CONTRA_ALEGORIA: "#c84b31"
};

export function AnalyticsPage() {
  const corpus = corpusRaw as unknown as CorpusItem[];

  const stats = useMemo(() => {
    const countries: Record<string, number> = {};
    const regimes: Record<string, number> = { FUNDACIONAL: 0, NORMATIVO: 0, MILITAR: 0, CONTRA_ALEGORIA: 0 };
    const supports: Record<string, number> = {};
    const decades: Record<number, number> = {};
    
    let totalScore = 0;
    let scoredCount = 0;
    let minYear = 9999;
    let maxYear = 0;

    corpus.forEach(item => {
      // Country
      const c = item.countryCode || (item.id ? item.id.slice(0, 2) : '?');
      countries[c] = (countries[c] || 0) + 1;

      // Regime
      if (item.regime && regimes[item.regime] !== undefined) {
        regimes[item.regime]++;
      }

      // Support
      const s = item.support || item.medium || '?';
      supports[s] = (supports[s] || 0) + 1;

      // Date / Decade
      const y = item.yearValue;
      if (y) {
        const d = Math.floor(y / 10) * 10;
        decades[d] = (decades[d] || 0) + 1;
        if (y < minYear) minYear = y;
        if (y > maxYear) maxYear = y;
      }

      // Score
      if (item.endurecimento_score !== undefined && item.endurecimento_score !== null) {
        totalScore += item.endurecimento_score;
        scoredCount++;
      }
    });

    const dominantRegime = Object.entries(regimes).sort((a, b) => b[1] - a[1])[0];

    return {
      countries,
      regimes,
      supports,
      decades: Object.entries(decades).map(([decade, count]) => ({ decade: `${decade}s`, count })).sort((a, b) => a.decade.localeCompare(b.decade)),
      total: corpus.length,
      countryCount: Object.keys(countries).length,
      avgScore: scoredCount ? +(totalScore / scoredCount).toFixed(2) : 0,
      codedPct: corpus.length ? Math.round((scoredCount / corpus.length) * 100) : 0,
      dominantRegime: dominantRegime ? dominantRegime[0] : "—",
      period: minYear < 9999 ? `${minYear}–${maxYear}` : "—"
    };
  }, [corpus]);

  // Format country data for PieChart
  const countryPieData = useMemo(() => {
    return Object.entries(stats.countries)
      .map(([code, count]) => ({
        name: `${COUNTRY_FLAGS[code] || ""} ${COUNTRY_LABELS[code] || code}`,
        value: count
      }))
      .sort((a, b) => b.value - a.value);
  }, [stats]);

  // Format regimes data for PieChart
  const regimePieData = useMemo(() => {
    return Object.entries(stats.regimes)
      .map(([key, count]) => ({
        name: REGIME_LABELS[key] || key,
        value: count,
        color: REGIME_CHART_COLORS[key] || '#8b5a2b'
      }));
  }, [stats]);

  // Format supports for Horizontal BarChart
  const supportBarData = useMemo(() => {
    return Object.entries(stats.supports)
      .map(([name, count]) => ({ name, quantidade: count }))
      .sort((a, b) => b.quantidade - a.quantidade)
      .slice(0, 8);
  }, [stats]);

  // Format Average Score by Regime for BarChart
  const regimeScoreData = useMemo(() => {
    const scores: Record<string, { total: number; count: number }> = {
      FUNDACIONAL: { total: 0, count: 0 },
      NORMATIVO: { total: 0, count: 0 },
      MILITAR: { total: 0, count: 0 },
      CONTRA_ALEGORIA: { total: 0, count: 0 }
    };

    corpus.forEach(item => {
      if (item.regime && item.endurecimento_score !== undefined && item.endurecimento_score !== null) {
        if (scores[item.regime] !== undefined) {
          scores[item.regime].total += item.endurecimento_score;
          scores[item.regime].count++;
        }
      }
    });

    return Object.entries(scores).map(([key, data]) => ({
      regime: REGIME_LABELS[key] || key,
      media: data.count ? +(data.total / data.count).toFixed(2) : 0,
      color: REGIME_CHART_COLORS[key] || "#8b5a2b"
    }));
  }, [corpus]);

  // Format Stacked Country x Regime Data
  const stackedBarData = useMemo(() => {
    const countries = [...new Set(corpus.map(i => i.countryCode || (i.id ? i.id.slice(0, 2) : '')).filter(Boolean))].sort();
    return countries.map(c => {
      const row: Record<string, any> = { name: `${COUNTRY_FLAGS[c] || ""} ${COUNTRY_LABELS[c] || c}` };
      Object.keys(REGIME_LABELS).forEach(r => {
        row[r] = corpus.filter(item => {
          const code = item.countryCode || (item.id ? item.id.slice(0, 2) : '');
          return code === c && item.regime === r;
        }).length;
      });
      return row;
    });
  }, [corpus]);

  const panelClass = "bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-4 sm:p-6 shadow-[4px_4px_0px_0px_rgba(139,90,43,0.3)]";
  const headerClass = "px-6 py-4 border-b-4 border-[#8b5a2b] bg-[#e9dcc9]";
  const titleClass = "font-pixel text-xs text-[#5c3a21] uppercase tracking-wide flex items-center gap-1.5";

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 min-h-screen">
      <div className="max-w-5xl mx-auto space-y-6">
        
        <header>
          <h2 className="text-3xl sm:text-4xl font-pixel text-[#5c3a21] drop-shadow-sm flex items-center gap-3">
            <BarChart3 className="w-8 h-8 text-[#c84b31]" />
            Análise Estatística
          </h2>
          <p className="text-[#8b5a2b] font-medium mt-1">Visão quantitativa de distribuições e tendências do corpus iconográfico</p>
        </header>

        {/* KPIs Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
          {[
            { label: "Itens totais", val: stats.total },
            { label: "Países", val: stats.countryCount },
            { label: "Média Endurec.", val: stats.avgScore },
            { label: "Codificados", val: `${stats.codedPct}%` },
            { label: "Regime dom.", val: REGIME_LABELS[stats.dominantRegime] || stats.dominantRegime },
            { label: "Período", val: stats.period }
          ].map((kpi, idx) => (
            <div key={idx} className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-3 text-center shadow-[2px_2px_0px_0px_rgba(139,90,43,0.2)]">
              <div className="text-lg sm:text-xl font-pixel text-[#c84b31] font-bold mt-1 truncate">{kpi.val}</div>
              <div className="text-[10px] font-pixel text-[#8b5a2b] uppercase tracking-wide mt-1">{kpi.label}</div>
            </div>
          ))}
        </div>

        {/* First Row of Charts (Pie Charts) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Countries Chart */}
          <div className={panelClass}>
            <h4 className={titleClass}><Globe className="w-4 h-4 text-[#c84b31]" /> Distribuição por País</h4>
            <div className="h-[260px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={countryPieData}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {countryPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fdf6e3', border: '2px solid #8b5a2b', fontFamily: 'monospace', fontSize: '10px' }} 
                  />
                  <Legend 
                    layout="horizontal" 
                    verticalAlign="bottom" 
                    align="center"
                    iconSize={8}
                    wrapperStyle={{ fontFamily: 'monospace', fontSize: '9px', color: '#5c3a21', paddingTop: '10px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Regimes Chart */}
          <div className={panelClass}>
            <h4 className={titleClass}><BarChart3 className="w-4 h-4 text-[#c84b31]" /> Regimes Iconocráticos</h4>
            <div className="h-[260px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={regimePieData}
                    cx="50%"
                    cy="45%"
                    innerRadius={0}
                    outerRadius={80}
                    paddingAngle={0}
                    dataKey="value"
                  >
                    {regimePieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fdf6e3', border: '2px solid #8b5a2b', fontFamily: 'monospace', fontSize: '10px' }} 
                  />
                  <Legend 
                    layout="horizontal" 
                    verticalAlign="bottom" 
                    align="center"
                    iconSize={8}
                    wrapperStyle={{ fontFamily: 'monospace', fontSize: '9px', color: '#5c3a21', paddingTop: '10px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Second Row of Charts (Bar Charts) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Supports */}
          <div className={panelClass}>
            <h4 className={titleClass}><Sparkles className="w-4 h-4 text-[#c84b31]" /> Suporte Físico / Mídia</h4>
            <div className="h-[260px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={supportBarData}
                  layout="vertical"
                  margin={{ left: 15, right: 10, top: 10, bottom: 10 }}
                >
                  <XAxis type="number" stroke="#8b5a2b" fontSize={9} fontFamily="monospace" />
                  <YAxis dataKey="name" type="category" stroke="#8b5a2b" fontSize={9} fontFamily="monospace" width={80} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fdf6e3', border: '2px solid #8b5a2b', fontFamily: 'monospace', fontSize: '10px' }} 
                  />
                  <Bar dataKey="quantidade" fill="#8B3A1A" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Timeline Decades */}
          <div className={panelClass}>
            <h4 className={titleClass}><Clock className="w-4 h-4 text-[#c84b31]" /> Distribuição por Década</h4>
            <div className="h-[260px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.decades}
                  margin={{ left: 5, right: 5, top: 10, bottom: 10 }}
                >
                  <XAxis dataKey="decade" stroke="#8b5a2b" fontSize={9} fontFamily="monospace" />
                  <YAxis stroke="#8b5a2b" fontSize={9} fontFamily="monospace" />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fdf6e3', border: '2px solid #8b5a2b', fontFamily: 'monospace', fontSize: '10px' }} 
                  />
                  <Bar dataKey="count" fill="#1A3A5C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Third Row of Charts (Endurecimento & Stacked Countries) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Endurecimento por Regime */}
          <div className={panelClass}>
            <h4 className={titleClass}><Target className="w-4 h-4 text-[#c84b31]" /> Média de Endurecimento por Regime</h4>
            <div className="h-[260px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={regimeScoreData}
                  margin={{ left: 5, right: 5, top: 10, bottom: 10 }}
                >
                  <XAxis dataKey="regime" stroke="#8b5a2b" fontSize={9} fontFamily="monospace" />
                  <YAxis stroke="#8b5a2b" fontSize={9} fontFamily="monospace" domain={[0, 3]} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fdf6e3', border: '2px solid #8b5a2b', fontFamily: 'monospace', fontSize: '10px' }} 
                  />
                  <Bar dataKey="media" radius={[4, 4, 0, 0]}>
                    {regimeScoreData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Stacked Countries x Regimes */}
          <div className={panelClass}>
            <h4 className={titleClass}><Globe className="w-4 h-4 text-[#c84b31]" /> Regimes por País (Empilhado)</h4>
            <div className="h-[260px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stackedBarData}
                  margin={{ left: 5, right: 5, top: 10, bottom: 10 }}
                >
                  <XAxis dataKey="name" stroke="#8b5a2b" fontSize={9} fontFamily="monospace" />
                  <YAxis stroke="#8b5a2b" fontSize={9} fontFamily="monospace" />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fdf6e3', border: '2px solid #8b5a2b', fontFamily: 'monospace', fontSize: '10px' }} 
                  />
                  <Legend 
                    layout="horizontal" 
                    verticalAlign="bottom" 
                    align="center"
                    iconSize={8}
                    wrapperStyle={{ fontFamily: 'monospace', fontSize: '8px', color: '#5c3a21', paddingTop: '10px' }}
                  />
                  {Object.keys(REGIME_LABELS).map(key => (
                    <Bar 
                      key={key} 
                      dataKey={key} 
                      name={REGIME_LABELS[key]} 
                      stackId="a" 
                      fill={REGIME_CHART_COLORS[key]} 
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
