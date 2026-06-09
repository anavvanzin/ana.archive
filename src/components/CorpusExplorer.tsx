import React, { useState, useMemo, useEffect } from 'react';
import { BookMarked, Save, Loader2, Maximize2, Minimize2, ExternalLink, Quote, Search, Grid, List, ArrowUpDown, ChevronLeft, ChevronRight, X, Sparkles } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useAuth } from '../lib/AuthContext';
import { db } from '../lib/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { GoogleGenAI } from '@google/genai';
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
  description?: string;
  country?: string;
  countryCode?: string;
  year?: string;
  yearValue?: number;
  date?: string;
  support?: string;
  medium?: string;
  regime?: string;
  regimeLabel?: string;
  endurecimento_score?: number;
  citation_abnt?: string;
  citation_chicago?: string;
  url?: string;
  motif?: string[];
  atlasPanels?: number[];
  indicadores?: Indicadores;
  audit_flags?: string[];
}

const INDICATOR_NAMES = [
  "desincorporação", "rigidez postural", "dessexualização", "uniformização facial",
  "heraldicização", "enquadramento arq.", "apagamento narrativo", "monocromatização",
  "serialidade", "inscrição estatal"
];

const INDICATOR_KEYS: (keyof Indicadores)[] = [
  "desincorporacao", "rigidez_postural", "dessexualizacao", "uniformizacao_facial",
  "heraldizacao", "enquadramento_arquitetonico", "apagamento_narrativo", "monocromatizacao",
  "serialidade", "inscricao_estatal"
];

const COUNTRY_FLAGS: Record<string, string> = {
  FR: "🇫🇷", US: "🇺🇸", DE: "🇩🇪", BR: "🇧🇷", UK: "🇬🇧", BE: "🇧🇪", NL: "🇳🇱", AR: "🇦🇷", PT: "🇵🇹", ES: "🇪🇸", MX: "🇲🇽", UY: "🇺🇾", IT: "🇮🇹", AT: "🇦🇹", CH: "🇨🇭"
};

const COUNTRY_LABELS: Record<string, string> = {
  FR: "França", US: "EUA", DE: "Alemanha", BR: "Brasil", UK: "Reino Unido", BE: "Bélgica", NL: "Países Baixos", AR: "Argentina", PT: "Portugal", ES: "Espanha", MX: "México", UY: "Uruguai", IT: "Itália", AT: "Áustria", CH: "Suíça"
};

const REGIME_LABELS: Record<string, string> = {
  FUNDACIONAL: "fundacional",
  NORMATIVO: "normativo",
  MILITAR: "militar",
  CONTRA_ALEGORIA: "contra-alegoria"
};

const REGIME_COLORS: Record<string, string> = {
  FUNDACIONAL: "#5B3FA0",
  NORMATIVO: "#2A7A5A",
  MILITAR: "#A02828",
  CONTRA_ALEGORIA: "#c84b31"
};

export function getImageUrl(id: string) {
  return `/api/corpus/image/${encodeURIComponent(id)}`;
}

export function ImageWithFallback({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const [src, setSrc] = useState(getImageUrl(id));
  const [errorCount, setErrorCount] = useState(0);

  const handleError = () => {
    if (errorCount === 0) {
      // Fallback to Cloudflare pages dev domain proxy
      setSrc(`https://iconocracia-companion.pages.dev/api/corpus/image/${encodeURIComponent(id)}`);
      setErrorCount(1);
    } else if (errorCount === 1) {
      // Fallback to absolute GitHub raw link if any
      setSrc(`https://anavvanzin.github.io/iconocracy-corpus/images/${encodeURIComponent(id)}.jpg`);
      setErrorCount(2);
    }
  };

  if (errorCount >= 3) {
    return (
      <div className={cn("flex items-center justify-center bg-[#fdf6e3] border border-[#d5c4a1] text-[#8b5a2b]", className)}>
        <span className="font-pixel text-[10px] uppercase text-center p-2">Sem imagem<br/><span className="text-[8px] opacity-70">{id}</span></span>
      </div>
    );
  }

  return (
    <img 
      src={src} 
      alt={alt} 
      className={className} 
      onError={handleError} 
      loading="lazy"
    />
  );
}

export function CorpusExplorer() {
  const { user } = useAuth();
  const corpus = corpusRaw as unknown as CorpusItem[];

  const [filter, setFilter] = useState({ country: 'all', regime: 'all', search: '' });
  const [selected, setSelected] = useState<CorpusItem | null>(null);
  const [page, setPage] = useState(0);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [sort, setSort] = useState<string>('default');
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  
  // Citation state for Gemini
  const [isGeneratingCitation, setIsGeneratingCitation] = useState(false);
  const [generatedCitation, setGeneratedCitation] = useState('');

  const PER_PAGE = 24;

  const countries = useMemo(() => {
    const codes = corpus.map(i => i.countryCode || (i.id ? i.id.slice(0, 2) : '')).filter(Boolean);
    return [...new Set(codes)].sort((a, b) => (COUNTRY_LABELS[a] || a).localeCompare(COUNTRY_LABELS[b] || b));
  }, [corpus]);

  const regimes = useMemo(() => {
    const keys = corpus.map(i => i.regime).filter(Boolean);
    return [...new Set(keys)].sort();
  }, [corpus]);

  const filtered = useMemo(() => {
    let items = corpus.filter(i => {
      const code = i.countryCode || (i.id ? i.id.slice(0, 2) : '');
      if (filter.country !== 'all' && code !== filter.country) return false;
      if (filter.regime !== 'all' && i.regime !== filter.regime) return false;
      if (filter.search) {
        const s = filter.search.toLowerCase();
        return (
          (i.title || '').toLowerCase().includes(s) ||
          (i.id || '').toLowerCase().includes(s) ||
          (i.description || '').toLowerCase().includes(s) ||
          (i.support || i.medium || '').toLowerCase().includes(s) ||
          (i.motif || []).some(m => m.toLowerCase().includes(s))
        );
      }
      return true;
    });

    if (sort === 'date-asc') items = [...items].sort((a, b) => (a.yearValue || 0) - (b.yearValue || 0));
    if (sort === 'date-desc') items = [...items].sort((a, b) => (b.yearValue || 0) - (a.yearValue || 0));
    if (sort === 'country') items = [...items].sort((a, b) => (a.country || '').localeCompare(b.country || ''));
    if (sort === 'score') items = [...items].sort((a, b) => (b.endurecimento_score || 0) - (a.endurecimento_score || 0));

    return items;
  }, [corpus, filter, sort]);

  const paged = filtered.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
  const totalPages = Math.ceil(filtered.length / PER_PAGE);

  const selIdx = selected ? filtered.findIndex(i => i.id === selected.id) : -1;
  const goPrev = () => { if (selIdx > 0) { setSelected(filtered[selIdx - 1]); setGeneratedCitation(''); } };
  const goNext = () => { if (selIdx < filtered.length - 1) { setSelected(filtered[selIdx + 1]); setGeneratedCitation(''); } };

  const handleGenerateCitation = async (item: CorpusItem) => {
    setIsGeneratingCitation(true);
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("GEMINI_API_KEY is not set");

      const ai = new GoogleGenAI({ apiKey });
      const prompt = `
Encontre os metadados e gere uma citação acadêmica completa (formato ABNT e Chicago) para a seguinte imagem ou fonte iconográfica do corpus da tese:
ID: "${item.id}"
Título original: "${item.title}"
País: "${item.country || ''}"
Suporte/Suporte físico: "${item.support || ''}"
URL original: "${item.url || ''}"
Descrição: "${item.description || ''}"

Retorne EXATAMENTE no seguinte formato de texto Markdown:
**ABNT:** [Citação acadêmica completa em formato ABNT NBR 6023:2025]
**Chicago:** [Citação acadêmica completa em estilo Chicago]
**Metadados:** [Autor, Título, Data, Instituição, Link]
`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
        config: {
          systemInstruction: "Você é um bibliotecário acadêmico especialista em iconografia jurídica. Sua tarefa é gerar citações precisas e metadados de gravuras históricas."
        }
      });

      setGeneratedCitation(response.text || 'Não foi possível gerar a citação.');
    } catch (error) {
      console.error("Error generating citation:", error);
      alert("Erro ao gerar citação. Verifique sua chave de API.");
    } finally {
      setIsGeneratingCitation(false);
    }
  };

  const handleSaveNote = async (item: CorpusItem) => {
    if (!user) return;
    setIsSaving(true);
    try {
      const docId = `corpus_${item.id}_${Date.now()}`;
      const citationText = generatedCitation || item.citation_abnt || `Citação para ${item.title}`;
      const noteContent = `### Análise do Item do Corpus: ${item.id}\n\n**Título:** ${item.title}\n**País:** ${item.country}\n**Suporte:** ${item.support || 'Não informado'}\n**Regime Iconocrático:** ${item.regime ? REGIME_LABELS[item.regime] : 'Nenhum'}\n**Score de Endurecimento:** ${item.endurecimento_score || 0}\n\n#### Descrição:\n${item.description || 'Sem descrição cadastrada.'}\n\n#### Citação Bibliográfica:\n${citationText}\n\n#### Indicadores de Purificação:\n${INDICATOR_KEYS.map((k, i) => `- **${INDICATOR_NAMES[i]}:** ${item.indicadores?.[k] ?? 0}/3`).join('\n')}\n\n#### Reflexão de Campo:\n`;
      
      await setDoc(doc(db, 'users', user.uid, 'documents', docId), {
        userId: user.uid,
        title: `[Corpus] Ficha de ${item.id}`,
        content: noteContent,
        createdAt: serverTimestamp()
      });

      setToastMessage('Ficha salva na Base de Conhecimento! 📚');
      setTimeout(() => setToastMessage(null), 3000);
    } catch (error) {
      console.error("Erro ao salvar nota:", error);
      setToastMessage('Erro ao salvar nota.');
      setTimeout(() => setToastMessage(null), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const panelClass = "bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-4 sm:p-6 shadow-[4px_4px_0px_0px_rgba(139,90,43,0.3)]";
  const btnClass = "font-pixel uppercase text-xs px-3 py-1.5 border-2 border-[#8b5a2b] rounded-lg active:translate-y-[2px] active:shadow-none transition-all";

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 min-h-screen relative">
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-[#4a7c59] text-white px-6 py-3 rounded-lg shadow-lg font-pixel z-50 animate-bounce">
          {toastMessage}
        </div>
      )}

      <header className="mb-8 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl sm:text-4xl font-pixel text-[#5c3a21] drop-shadow-sm flex items-center gap-3">
            <BookMarked className="w-8 h-8 text-[#c84b31]" />
            Explorador de Corpus
          </h2>
          <p className="text-[#8b5a2b] font-medium mt-1">
            {filtered.length} de {corpus.length} itens cadastrados na tese
          </p>
        </div>
        <div className="flex gap-2">
          <a 
            href="https://anavvanzin.github.io/iconocracy-corpus/" 
            target="_blank" 
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-xs font-pixel uppercase px-4 py-2 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-lg shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)] text-[#8b5a2b] hover:text-[#c84b31] transition-all active:translate-y-[2px]"
          >
            Abrir Web Corpus <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      {/* Control Panel */}
      <div className={cn(panelClass, "mb-6 space-y-4")}>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Search */}
          <div className="md:col-span-2 flex flex-col gap-1">
            <label className="font-pixel text-[10px] uppercase text-[#8b5a2b]">Busca Geral</label>
            <div className="relative">
              <input 
                type="text" 
                placeholder="ID, título, suporte ou motivo..."
                value={filter.search}
                onChange={e => { setFilter({ ...filter, search: e.target.value }); setPage(0); }}
                className="w-full pl-8 pr-3 py-2 bg-white border-2 border-[#8b5a2b] rounded-lg font-pixel text-xs text-[#5c3a21] focus:outline-none"
              />
              <Search className="w-4 h-4 text-[#8b5a2b] absolute left-2.5 top-2.5" />
            </div>
          </div>

          {/* Sorting */}
          <div className="flex flex-col gap-1">
            <label className="font-pixel text-[10px] uppercase text-[#8b5a2b]">Ordenação</label>
            <div className="relative">
              <select 
                value={sort}
                onChange={e => { setSort(e.target.value); setPage(0); }}
                className="w-full px-3 py-2 bg-white border-2 border-[#8b5a2b] rounded-lg font-pixel text-xs text-[#5c3a21] focus:outline-none appearance-none"
              >
                <option value="default">Padrão</option>
                <option value="date-asc">Ano (Crescente)</option>
                <option value="date-desc">Ano (Decrescente)</option>
                <option value="country">País</option>
                <option value="score">Score Purificação</option>
              </select>
              <ArrowUpDown className="w-4 h-4 text-[#8b5a2b] absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* View mode toggle */}
          <div className="flex flex-col gap-1">
            <label className="font-pixel text-[10px] uppercase text-[#8b5a2b] text-center">Exibição</label>
            <div className="flex gap-2 justify-center mt-1">
              <button 
                onClick={() => setView('grid')}
                className={cn(btnClass, view === 'grid' ? "bg-[#8b5a2b] text-white" : "bg-white text-[#8b5a2b]")}
              >
                <Grid className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setView('list')}
                className={cn(btnClass, view === 'list' ? "bg-[#8b5a2b] text-white" : "bg-white text-[#8b5a2b]")}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Country Filter Chips */}
        <div className="flex flex-col gap-1">
          <label className="font-pixel text-[10px] uppercase text-[#8b5a2b]">Filtro por País</label>
          <div className="flex flex-wrap gap-2">
            <button 
              onClick={() => { setFilter({ ...filter, country: 'all' }); setPage(0); }}
              className={cn("px-2.5 py-1 text-[10px] font-pixel uppercase rounded border-2 transition-all active:translate-y-[1px]", 
                filter.country === 'all' ? "bg-[#8c5a2b] text-white border-[#5c3a21]" : "bg-white text-[#8b5a2b] border-[#d5c4a1] hover:border-[#8b5a2b]")}
            >
              todos
            </button>
            {countries.map(c => (
              <button 
                key={c}
                onClick={() => { setFilter({ ...filter, country: c }); setPage(0); }}
                className={cn("px-2.5 py-1 text-[10px] font-pixel uppercase rounded border-2 transition-all active:translate-y-[1px] flex items-center gap-1", 
                  filter.country === c ? "bg-[#8b5a2b] text-white border-[#5c3a21]" : "bg-white text-[#8b5a2b] border-[#d5c4a1] hover:border-[#8b5a2b]")}
              >
                <span>{COUNTRY_FLAGS[c] || ""}</span>
                <span>{COUNTRY_LABELS[c] || c}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Regime Filter Chips */}
        <div className="flex flex-col gap-1">
          <label className="font-pixel text-[10px] uppercase text-[#8b5a2b]">Filtro por Regime Iconocrático</label>
          <div className="flex flex-wrap gap-2">
            <button 
              onClick={() => { setFilter({ ...filter, regime: 'all' }); setPage(0); }}
              className={cn("px-2.5 py-1 text-[10px] font-pixel uppercase rounded border-2 transition-all active:translate-y-[1px]", 
                filter.regime === 'all' ? "bg-[#8b5a2b] text-white border-[#5c3a21]" : "bg-white text-[#8b5a2b] border-[#d5c4a1] hover:border-[#8b5a2b]")}
            >
              todos
            </button>
            {regimes.map(r => (
              <button 
                key={r}
                onClick={() => { setFilter({ ...filter, regime: r }); setPage(0); }}
                className={cn("px-2.5 py-1 text-[10px] font-pixel uppercase rounded border-2 transition-all active:translate-y-[1px] flex items-center gap-1", 
                  filter.regime === r ? "text-white" : "bg-white text-[#8b5a2b] border-[#d5c4a1] hover:border-[#8b5a2b]")}
                style={filter.regime === r ? { backgroundColor: REGIME_COLORS[r] || "#8b5a2b", borderColor: "#5c3a21" } : {}}
              >
                {REGIME_LABELS[r] || r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid or List Display */}
      {view === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {paged.map((item, idx) => (
            <div 
              key={item.id} 
              onClick={() => { setSelected(item); setGeneratedCitation(''); }}
              className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl overflow-hidden cursor-pointer hover:translate-y-[-4px] hover:shadow-[4px_4px_0px_0px_rgba(139,90,43,0.3)] active:translate-y-[1px] transition-all flex flex-col h-[280px]"
            >
              <div className="flex-1 overflow-hidden relative bg-[#e9dcc9] border-b-2 border-[#8b5a2b]">
                <ImageWithFallback id={item.id} alt={item.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-3 flex flex-col justify-between h-[100px] bg-[#fdf6e3]">
                <div className="text-xs font-bold text-[#5c3a21] line-clamp-2 leading-tight">{item.title}</div>
                <div className="flex items-center justify-between mt-2 text-[10px] font-pixel text-[#8b5a2b]">
                  <span className="flex items-center gap-1">
                    {COUNTRY_FLAGS[item.countryCode || (item.id ? item.id.slice(0, 2) : '')] || ""}
                    {item.country || ""}
                  </span>
                  <span>{item.date || item.year || item.yearValue || "s/d"}</span>
                </div>
                {item.endurecimento_score !== undefined && (
                  <div className="text-[9px] font-pixel text-[#c84b31] mt-1">E-Score: {item.endurecimento_score}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {paged.map((item) => (
            <div 
              key={item.id}
              onClick={() => { setSelected(item); setGeneratedCitation(''); }}
              className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-3 flex gap-4 cursor-pointer hover:bg-[#f5ebd4] transition-all"
            >
              <div className="w-16 h-20 bg-[#e9dcc9] border-2 border-[#8b5a2b] rounded overflow-hidden shrink-0">
                <ImageWithFallback id={item.id} alt={item.title} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between">
                  <h4 className="text-sm font-bold text-[#5c3a21] truncate">{item.title}</h4>
                  <span className="font-pixel text-[10px] text-[#8b5a2b] bg-[#e9dcc9] px-2 py-0.5 border border-[#8b5a2b] rounded shrink-0">{item.id}</span>
                </div>
                <p className="text-xs text-[#8b5a2b] line-clamp-2 mt-1">{item.description || "Sem descrição"}</p>
                <div className="flex items-center gap-4 mt-2 text-[10px] font-pixel text-[#8b5a2b]">
                  <span>País: {COUNTRY_FLAGS[item.countryCode || (item.id ? item.id.slice(0, 2) : '')]} {item.country}</span>
                  <span>Ano: {item.date || item.year || item.yearValue}</span>
                  {item.regime && (
                    <span className="flex items-center gap-1">
                      Regime: 
                      <span className="px-1.5 py-0.5 rounded text-[8px] text-white" style={{ backgroundColor: REGIME_COLORS[item.regime] }}>
                        {REGIME_LABELS[item.regime]}
                      </span>
                    </span>
                  )}
                  {item.endurecimento_score !== undefined && <span>Endurecimento Score: {item.endurecimento_score}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {filtered.length === 0 && (
        <div className="text-center py-16 text-[#8b5a2b] font-pixel uppercase border-4 border-dashed border-[#8b5a2b] rounded-xl bg-[#fdf6e3]/50">
          Nenhum item do corpus corresponde aos filtros atuais.
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-3 mt-8">
          <button 
            onClick={() => setPage(p => Math.max(0, p - 1))} 
            disabled={page === 0}
            className={cn(btnClass, "px-2 disabled:opacity-50")}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {Array.from({ length: totalPages }).map((_, idx) => (
            <button
              key={idx}
              onClick={() => setPage(idx)}
              className={cn("w-8 h-8 font-pixel text-xs border-2 rounded-lg flex items-center justify-center transition-all", 
                page === idx ? "bg-[#8b5a2b] text-white border-[#5c3a21]" : "bg-white text-[#8b5a2b] border-[#d5c4a1]")}
            >
              {idx + 1}
            </button>
          ))}
          <button 
            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} 
            disabled={page === totalPages - 1}
            className={cn(btnClass, "px-2 disabled:opacity-50")}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-[8px_8px_0px_0px_rgba(139,90,43,0.3)] animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="bg-[#e9dcc9] border-b-4 border-[#8b5a2b] p-4 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="font-pixel text-xs bg-[#8b5a2b] text-[#fdf6e3] px-3 py-1 rounded border border-[#5c3a21] shadow-[2px_2px_0px_0px_#5c3a21]">{selected.id}</span>
                <h3 className="font-pixel text-lg sm:text-xl text-[#5c3a21] truncate max-w-[50vw]">{selected.title}</h3>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={goPrev} disabled={selIdx <= 0} className={cn(btnClass, "disabled:opacity-40")}>‹ Ant</button>
                <button onClick={goNext} disabled={selIdx >= filtered.length - 1} className={cn(btnClass, "disabled:opacity-40")}>Prox ›</button>
                <button 
                  onClick={() => { setSelected(null); setGeneratedCitation(''); }}
                  className="p-1.5 bg-red-100 text-red-700 border-2 border-red-700 rounded-lg hover:bg-red-200 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                {/* Visual Area */}
                <div className="md:col-span-5 space-y-4">
                  <div className="bg-[#e9dcc9] border-4 border-[#8b5a2b] rounded-xl overflow-hidden aspect-[3/4] shadow-md flex items-center justify-center">
                    <ImageWithFallback id={selected.id} alt={selected.title} className="max-w-full max-h-full object-contain" />
                  </div>
                  {selected.url && (
                    <a 
                      href={selected.url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-white border-2 border-[#8b5a2b] rounded-lg shadow-sm text-xs font-pixel text-[#8b5a2b] hover:text-[#c84b31] transition-all"
                    >
                      Acessar Acervo Externo <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>

                {/* Metadata & Indicators Area */}
                <div className="md:col-span-7 space-y-6">
                  {/* General details */}
                  <div className="bg-[#e9dcc9]/40 p-4 border-2 border-[#8b5a2b] rounded-xl space-y-2">
                    <h4 className="font-pixel text-xs text-[#5c3a21] uppercase border-b border-[#8b5a2b]/20 pb-1">Ficha Técnica</h4>
                    <div className="grid grid-cols-2 gap-2 text-xs text-[#5c3a21]">
                      <div><strong>País:</strong> {COUNTRY_FLAGS[selected.countryCode || (selected.id ? selected.id.slice(0, 2) : '')]} {selected.country}</div>
                      <div><strong>Ano:</strong> {selected.date || selected.year || selected.yearValue || 's/d'}</div>
                      <div><strong>Suporte:</strong> {selected.support || selected.medium || 'Não cadastrado'}</div>
                      {selected.regime && (
                        <div><strong>Regime:</strong> <span className="px-1.5 py-0.5 text-[10px] text-white rounded font-bold uppercase" style={{ backgroundColor: REGIME_COLORS[selected.regime] }}>{REGIME_LABELS[selected.regime]}</span></div>
                      )}
                    </div>
                    {selected.description && (
                      <p className="text-xs text-[#8b5a2b] mt-3 leading-relaxed border-t border-[#8b5a2b]/20 pt-2">{selected.description}</p>
                    )}
                  </div>

                  {/* Indicators */}
                  {selected.indicadores && (
                    <div className="space-y-2">
                      <h4 className="font-pixel text-xs text-[#5c3a21] uppercase flex items-center justify-between">
                        <span>Indicadores de Purificação</span>
                        {selected.endurecimento_score !== undefined && (
                          <span className="text-[#c84b31]">Score Total: {selected.endurecimento_score}</span>
                        )}
                      </h4>
                      <div className="grid grid-cols-2 gap-3">
                        {INDICATOR_KEYS.map((k, idx) => {
                          const val = selected.indicadores?.[k] ?? 0;
                          return (
                            <div key={k} className="bg-white p-2 border-2 border-[#d5c4a1] rounded-lg">
                              <div className="flex justify-between items-center text-[10px] font-bold text-[#5c3a21] mb-1">
                                <span className="truncate">{INDICATOR_NAMES[idx]}</span>
                                <span className="font-mono">{val}/3</span>
                              </div>
                              <div className="h-2 bg-[#e9dcc9] rounded-full overflow-hidden border border-[#8b5a2b]/20">
                                <div 
                                  className="h-full transition-all duration-300"
                                  style={{ 
                                    width: `${(val / 3) * 100}%`,
                                    backgroundColor: val === 3 ? '#A02828' : val === 2 ? '#d79b00' : val === 1 ? '#82b366' : '#d5c4a1'
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Motifs & Flags */}
                  <div className="flex flex-wrap gap-2">
                    {selected.motif && selected.motif.map(m => (
                      <span key={m} className="px-2 py-0.5 text-[9px] font-pixel text-[#8c5a2b] bg-[#ffe6cc] border border-[#d79b00] rounded-full">#{m}</span>
                    ))}
                    {selected.audit_flags && selected.audit_flags.map(f => (
                      <span key={f} className="px-2 py-0.5 text-[9px] font-pixel text-red-700 bg-red-100 border border-red-300 rounded-full">{f}</span>
                    ))}
                  </div>

                  {/* Citation / AI Tools Area */}
                  <div className="bg-[#fff9e6] border-2 border-[#d79b00] rounded-xl p-4 space-y-3 shadow-sm">
                    <h4 className="font-pixel text-xs text-[#b05c00] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      Ferramentas Acadêmicas
                    </h4>
                    
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button 
                        onClick={() => handleGenerateCitation(selected)}
                        disabled={isGeneratingCitation}
                        className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-[#d79b00] text-white border-2 border-[#b05c00] rounded-lg shadow-[2px_2px_0px_0px_#b05c00] hover:translate-y-[1px] disabled:opacity-50 font-pixel text-xs uppercase"
                      >
                        {isGeneratingCitation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Quote className="w-3.5 h-3.5" />}
                        Gerar Citação por IA
                      </button>
                      
                      <button 
                        onClick={() => handleSaveNote(selected)}
                        disabled={isSaving}
                        className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-[#4a7c59] text-white border-2 border-[#2d4a35] rounded-lg shadow-[2px_2px_0px_0px_#2d4a35] hover:translate-y-[1px] disabled:opacity-50 font-pixel text-xs uppercase"
                      >
                        {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Salvar Nota na Base
                      </button>
                    </div>

                    {/* Deployed citations inside JSON */}
                    {!generatedCitation && selected.citation_abnt && (
                      <div className="bg-white p-3 border border-[#d79b00]/30 rounded-lg text-[10px] text-[#5c3a21] space-y-1">
                        <div><strong>Referência (ABNT):</strong> {selected.citation_abnt}</div>
                      </div>
                    )}

                    {/* AI Generated Citation Display */}
                    {generatedCitation && (
                      <div className="bg-white p-3 border-2 border-[#d79b00] rounded-lg text-[10px] text-[#5c3a21] space-y-2 relative group animate-in fade-in duration-300">
                        <div className="whitespace-pre-wrap font-mono leading-tight">{generatedCitation}</div>
                        <button 
                          onClick={() => {
                            navigator.clipboard.writeText(generatedCitation);
                            alert("Copiado para o clipboard! 📋");
                          }}
                          className="absolute top-1.5 right-1.5 p-1 bg-gray-100 hover:bg-gray-200 rounded text-gray-700 text-[9px] font-pixel border border-gray-300"
                        >
                          Copiar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-[#e9dcc9] border-t-4 border-[#8b5a2b] px-6 py-3 flex justify-between text-[10px] font-pixel text-[#8b5a2b] uppercase">
              <span>Zwischenraum — O intervalo revela o argumento</span>
              <span>IURIS VISIO • 2026</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
