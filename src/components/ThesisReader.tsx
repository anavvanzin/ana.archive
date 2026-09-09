import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, Search, Sparkles, Loader2, ArrowLeft, ArrowRight, Bookmark, Tag, History, CheckCircle, ExternalLink, HelpCircle, FileText } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import MiniSearch from 'minisearch';
import Markdown from 'react-markdown';
import { generateWithGemini } from '@/src/lib/gemini';
import { useAuth } from '../lib/AuthContext';
import { createGoogleDoc } from '../lib/googleDocs';

type DocMetadata = {
  id: string;
  slug: string;
  kind: string;
  title: string;
  section: 'chapters' | 'articles' | 'ideas' | 'readings' | 'methodology';
  sectionLabel: string;
  status: string;
  summary: string;
  tags: string[];
  headings: string[];
  excerpt: string;
  updatedAt: string;
  relations: {
    panels: number[];
    regimes: string[];
    countries: string[];
    corpusIds: string[];
    docs: string[];
  };
};

type DocContent = {
  meta: DocMetadata & { wordCount: number; readingMinutes: number };
  toc: { id: string; level: number; text: string }[];
  html: string;
  plainText: string;
  backlinks: { slug: string; title: string; section: string; sectionLabel: string }[];
};

type IndexData = {
  generatedAt: string;
  sections: Record<string, { label: string; description: string; count: number }>;
  docs: DocMetadata[];
};

export function ThesisReader() {
  const [indexData, setIndexData] = useState<IndexData | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string>('introducao');
  const [activeDoc, setActiveDoc] = useState<DocContent | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [miniSearchInstance, setMiniSearchInstance] = useState<MiniSearch | null>(null);
  const [isModelWarmed, setIsModelWarmed] = useState(false);
  const [activeTab, setActiveTab] = useState<'chapters' | 'articles' | 'ideas' | 'methodology'>('chapters');
  
  // IA Simulation / Critique State
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiCritique, setAiCritique] = useState<string | null>(null);

  // Google Docs Export State
  const { accessToken, requestWorkspaceAccess } = useAuth();
  const [isExportingGDoc, setIsExportingGDoc] = useState(false);
  const [gDocExportSuccess, setGDocExportSuccess] = useState<string | null>(null);

  const handleExportToGoogleDoc = async () => {
    if (!activeDoc) return;
    setIsExportingGDoc(true);
    setGDocExportSuccess(null);
    try {
      let token = accessToken;
      if (!token) {
        token = await requestWorkspaceAccess();
      }
      if (!token) throw new Error('Não foi possível obter acesso ao Google Docs.');

      const title = `[Tese] ${activeDoc.meta.title}`;
      const headerInfo = `# ${activeDoc.meta.title}\n\n**Seção:** ${activeDoc.meta.sectionLabel}\n**Status:** ${activeDoc.meta.status}\n**Resumo:** ${activeDoc.meta.summary}\n\n---\n\n`;
      const fullText = headerInfo + (activeDoc.plainText || '');

      const created = await createGoogleDoc(token, title, fullText);
      setGDocExportSuccess(created.webViewLink);
    } catch (err: any) {
      console.error('Error exporting chapter to Google Docs:', err);
      alert(err.message || 'Erro ao exportar para o Google Docs.');
    } finally {
      setIsExportingGDoc(false);
    }
  };
  
  const contentRef = useRef<HTMLDivElement>(null);

  // 1. Carrega o index.json
  useEffect(() => {
    fetch('/generated/texts/index.json')
      .then(res => res.json())
      .then((data: IndexData) => {
        setIndexData(data);
      })
      .catch(err => console.error("Erro ao carregar índice da tese:", err));
  }, []);

  // 2. Aquece o modelo de busca editorial (se disponível) e carrega search.json para o MiniSearch
  useEffect(() => {
    // Tenta aquecer o modelo semântico global
    if (typeof (window as any).IconocraciaEditorialSearch !== 'undefined') {
      try {
        (window as any).IconocraciaEditorialSearch.warmEditorialSearchModel()
          .then(() => setIsModelWarmed(true))
          .catch((err: any) => console.error("Erro ao aquecer modelo semântico:", err));
      } catch (e) {
        console.error("Erro ao tentar aquecer modelo:", e);
      }
    }

    // Carrega search.json para fazer busca lexical rápida local com MiniSearch
    fetch('/generated/texts/search.json')
      .then(res => res.json())
      .then((data) => {
        const miniSearch = new MiniSearch({
          fields: ['title', 'summary', 'plainText', 'headings'],
          storeFields: ['title', 'slug', 'sectionLabel', 'summary'],
          searchOptions: {
            prefix: true,
            fuzzy: 0.2
          }
        });
        miniSearch.addAll(data.documents);
        setMiniSearchInstance(miniSearch);
      })
      .catch(err => console.error("Erro ao carregar dados de busca MiniSearch:", err));
  }, []);

  // 3. Carrega o documento selecionado
  useEffect(() => {
    if (!selectedSlug) return;
    setIsLoadingDoc(true);
    setAiCritique(null);
    
    fetch(`/generated/texts/docs/${selectedSlug}.json`)
      .then(res => res.json())
      .then((data: DocContent) => {
        setActiveDoc(data);
        setIsLoadingDoc(false);
        if (contentRef.current) {
          contentRef.current.scrollTop = 0;
        }
      })
      .catch(err => {
        console.error(`Erro ao carregar documento ${selectedSlug}:`, err);
        setIsLoadingDoc(false);
      });
  }, [selectedSlug]);

  // 4. Executa a busca Híbrida (Lexical + Rerank Semântico)
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);

    try {
      let results: any[] = [];

      // A. Busca Lexical Local com MiniSearch
      if (miniSearchInstance) {
        const lexicalResults = miniSearchInstance.search(searchQuery);
        results = lexicalResults.map(r => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          summary: r.summary,
          sectionLabel: r.sectionLabel,
          score: r.score
        }));
      }

      // B. Rerank Semântico utilizando ONNX/Transformers do Companion (se disponível)
      if (typeof (window as any).IconocraciaEditorialSearch !== 'undefined' && results.length > 0) {
        try {
          // Prepara os resultados para o formato que o reranker espera
          const itemsToRerank = results.map(r => ({
            id: r.slug, // O reranker usa o slug/id
            text: `${r.title} ${r.summary}`
          }));
          
          const semanticResults = await (window as any).IconocraciaEditorialSearch.rerankEditorialResults(
            searchQuery,
            itemsToRerank
          );

          // Reordena nossos resultados com base nos scores semânticos
          const semanticMap = new Map<string, number>(semanticResults.map((s: any) => [s.id, Number(s.score) || 0]));
          results = results.map(r => {
            const semScore = semanticMap.get(r.slug) || 0;
            return {
              ...r,
              semanticScore: semScore,
              score: semScore * 0.7 + r.score * 0.3 // Combinação híbrida
            };
          }).sort((a, b) => b.score - a.score);

        } catch (err) {
          console.error("Erro no Rerank semântico, utilizando apenas busca lexical:", err);
        }
      }

      setSearchResults(results.slice(0, 10));
    } catch (err) {
      console.error("Erro ao realizar busca:", err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleAiCritique = async () => {
    if (!activeDoc) return;
    setIsAiLoading(true);
    setAiCritique(null);

    try {
      const prompt = `Você é um avaliador de banca de doutorado extremamente inteligente, perspicaz e construtivo.
O capítulo ou texto da tese que você irá ler se chama: "${activeDoc.meta.title}" (${activeDoc.meta.sectionLabel}).
Resumo do capítulo: "${activeDoc.meta.summary}"

Conteúdo textual puro do capítulo:
"${activeDoc.plainText.slice(0, 10000)}"

Analise o conteúdo deste capítulo sob a perspectiva de uma banca de doutorado em Direito / História da Cultura Jurídica. Produza uma análise estruturada que contenha:
1. **Pontos Fortes (2-3 itens)**: Argumentações sólidas, articulações de conceitos ou refinamento metodológico presentes no texto.
2. **Fragilidades ou Lacunas (2-3 itens)**: Questões que a banca certamente levantará (ex: falta de aprofundamento em determinado autor, salto lógico nas conexões, ou ausência de uma contextualização histórica importante).
3. **Perguntas Difíceis da Banca (3 perguntas)**: Perguntas diretas e desafiadoras que a banca de qualificação ou defesa faria baseando-se especificamente neste texto.
4. **Respostas Estratégicas sugeridas**: Como a candidata pode responder estrategicamente a essas 3 perguntas de forma robusta e elegante.

Forneça a resposta formatada em Markdown legível e com estilo Stardew Valley/envelhecido (acadêmico e preciso), em Português.`;

      const response = await generateWithGemini({
        model: 'gemini-3.5-flash',
        contents: prompt,
      });

      setAiCritique(response.text);
    } catch (err: any) {
      console.error(err);
      setAiCritique(`Erro ao gerar simulação de banca: ${err.message || err}`);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Agrupa os documentos por seção
  const groupedDocs = indexData?.docs.reduce((acc, doc) => {
    const sec = doc.section;
    if (!acc[sec]) acc[sec] = [];
    acc[sec].push(doc);
    return acc;
  }, {} as Record<string, DocMetadata[]>) || {};

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#e9dcc9] font-sans">
      {/* Sidebar - Tabela de Conteúdos e Busca */}
      <div className="w-80 border-r-4 border-[#8b5a2b] bg-[#fdf6e3] flex flex-col h-full shrink-0">
        
        {/* Barra de Busca Híbrida */}
        <div className="p-4 border-b-4 border-[#8b5a2b] bg-[#e9dcc9] flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[#5c3a21] mb-1">
            <BookOpen className="w-5 h-5" />
            <h2 className="font-pixel text-lg uppercase tracking-wider">Leitor da Tese</h2>
          </div>
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Busca lexical + semântica..."
                className="w-full bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded px-3 py-1.5 pl-8 text-xs text-[#5c3a21] placeholder-[#8b5a2b]/50 focus:outline-none focus:border-[#4a7c59]"
              />
              <Search className="w-4 h-4 text-[#8b5a2b]/70 absolute left-2 top-2" />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 bg-[#4a7c59] text-white border-2 border-[#2d4a35] rounded shadow-[1px_1px_0px_0px_#2d4a35] hover:bg-[#5b966d] font-pixel text-xs uppercase"
            >
              Ir
            </button>
          </form>
          {searchQuery && (
            <button
              onClick={handleClearSearch}
              className="text-[10px] text-red-700 hover:underline text-left mt-0.5"
            >
              Limpar busca
            </button>
          )}
          {isModelWarmed && (
            <div className="text-[9px] text-[#4a7c59] font-pixel flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4a7c59] animate-pulse"></span>
              Modelo semântico pronto (ONNX)
            </div>
          )}
        </div>

        {/* Resultados de Busca ou Lista de Documentos */}
        <div className="flex-1 overflow-y-auto p-3">
          {searchResults.length > 0 ? (
            <div className="space-y-3">
              <h3 className="font-pixel text-xs text-[#8b5a2b] uppercase border-b border-[#8b5a2b]/30 pb-1">
                Resultados da Busca ({searchResults.length})
              </h3>
              {searchResults.map((res) => (
                <div
                  key={res.slug}
                  onClick={() => {
                    setSelectedSlug(res.slug);
                    handleClearSearch();
                  }}
                  className="p-2.5 rounded bg-[#e9dcc9]/40 hover:bg-[#e9dcc9] border border-[#d5c4a1] hover:border-[#8b5a2b] cursor-pointer transition-all"
                >
                  <div className="text-xs font-bold text-[#5c3a21] truncate">{res.title}</div>
                  <div className="text-[10px] text-[#8b5a2b] font-pixel uppercase mt-0.5">{res.sectionLabel}</div>
                  {res.summary && (
                    <div className="text-[11px] text-black/60 italic line-clamp-2 mt-1 leading-normal">
                      {res.summary}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            /* Menu de Abas por Seção */
            <div className="flex flex-col h-full">
              <div className="flex border-b-2 border-[#8b5a2b]/30 mb-3 text-center">
                {(['chapters', 'articles', 'ideas', 'methodology'] as const).map((tab) => {
                  const isActive = activeTab === tab;
                  const labelMap = {
                    chapters: 'Capítulos',
                    articles: 'Artigos',
                    ideas: 'Ideias',
                    methodology: 'Método'
                  };
                  return (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={cn(
                        "flex-1 py-1.5 text-[10px] font-pixel uppercase border-t-2 border-x-2 border-transparent transition-all",
                        isActive
                          ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21] rounded-t-sm"
                          : "text-[#8b5a2b] hover:bg-[#e9dcc9]"
                      )}
                    >
                      {labelMap[tab]}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                {groupedDocs[activeTab]?.map((doc) => {
                  const isSelected = selectedSlug === doc.slug;
                  return (
                    <div
                      key={doc.slug}
                      onClick={() => setSelectedSlug(doc.slug)}
                      className={cn(
                        "p-3 rounded border-2 cursor-pointer transition-all flex flex-col gap-1 relative",
                        isSelected
                          ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21] shadow-[2px_2px_0px_0px_#5c3a21] translate-y-[-1px]"
                          : "bg-[#e9dcc9]/25 hover:bg-[#e9dcc9]/70 text-[#5c3a21] border-[#d5c4a1] hover:border-[#8b5a2b]"
                      )}
                    >
                      <div className="text-xs font-bold leading-normal truncate">{doc.title}</div>
                      <div className="flex items-center justify-between text-[9px] mt-1 opacity-80">
                        <span className="font-mono">Atualizado: {doc.updatedAt}</span>
                        <span className={cn(
                          "px-1.5 py-0.5 rounded border text-[8px] font-pixel uppercase",
                          doc.status === 'revisao' ? 'bg-[#4a7c59] text-white border-[#2d4a35]' :
                          doc.status === 'rascunho' ? 'bg-[#a06f3e] text-white border-[#5c3a21]' :
                          'bg-gray-200 text-gray-700 border-gray-300'
                        )}>
                          {doc.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Leitor Principal */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#e9dcc9] p-4 sm:p-6">
        {isLoadingDoc ? (
          <div className="flex-1 flex flex-col items-center justify-center text-[#8b5a2b] font-pixel gap-3">
            <Loader2 className="w-10 h-10 animate-spin text-[#8b5a2b]" />
            <span>Desvelando pergaminho...</span>
          </div>
        ) : activeDoc ? (
          <div className="flex-1 flex flex-col md:flex-row gap-6 h-full overflow-hidden max-w-6xl mx-auto w-full">
            
            {/* Texto Principal */}
            <div 
              ref={contentRef}
              className="flex-1 overflow-y-auto bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-6 sm:p-8 shadow-[8px_8px_0px_0px_rgba(139,90,43,0.3)] flex flex-col gap-6"
            >
              {/* Cabeçalho do Documento */}
              <div className="border-b-2 border-[#8b5a2b]/20 pb-4">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="font-pixel text-[9px] px-2 py-0.5 bg-[#8b5a2b]/10 border border-[#8b5a2b]/20 text-[#8b5a2b] uppercase rounded-sm">
                    {activeDoc.meta.sectionLabel}
                  </span>
                  <span className={cn(
                    "font-pixel text-[9px] px-2 py-0.5 rounded-sm border uppercase",
                    activeDoc.meta.status === 'revisao' ? 'bg-[#e1f0e5] text-[#2d4a35] border-[#2d4a35]/30' : 'bg-[#fff9e6] text-[#b85450] border-[#b85450]/30'
                  )}>
                    {activeDoc.meta.status}
                  </span>
                  <span className="text-[10px] text-[#8b5a2b] font-mono ml-auto">
                    Leitura: ~{activeDoc.meta.readingMinutes} min ({activeDoc.meta.wordCount} pal.)
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#5c3a21] leading-tight font-serif">
                  {activeDoc.meta.title}
                </h1>

                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <button
                    onClick={handleExportToGoogleDoc}
                    disabled={isExportingGDoc}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#4285f4] text-white rounded-lg text-xs font-pixel shadow-[2px_2px_0px_0px_#1f5acc] hover:bg-[#3367d6] active:translate-y-[1px] disabled:opacity-50 transition-all"
                    title="Exportar este capítulo para um novo documento no Google Docs"
                  >
                    {isExportingGDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                    <span>{isExportingGDoc ? 'Exportando...' : 'Exportar para Google Docs'}</span>
                  </button>
                  {gDocExportSuccess && (
                    <a
                      href={gDocExportSuccess}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#4a7c59] text-white rounded-lg text-xs font-bold hover:bg-[#5b966d] shadow-[2px_2px_0px_0px_#2d4a35] transition-all"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Abrir no Google Docs</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* Tabela de Conteúdos Interna (ToC) */}
              {activeDoc.toc && activeDoc.toc.length > 1 && (
                <div className="bg-[#e9dcc9]/30 border border-[#8b5a2b]/20 p-4 rounded-lg">
                  <h4 className="text-xs font-pixel text-[#8b5a2b] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5" /> Sumário de Tópicos
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {activeDoc.toc.map((t) => (
                      <a
                        key={t.id}
                        href={`#${t.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          const el = document.getElementById(t.id);
                          if (el) el.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className={cn(
                          "text-[#8b5a2b] hover:text-[#5c3a21] hover:underline font-medium truncate",
                          t.level === 2 ? "pl-3 text-[11px] italic" : "font-semibold"
                        )}
                      >
                        {t.text}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Renderização do HTML compilado da tese */}
              <div 
                className="prose prose-stone max-w-none text-[#5c3a21] leading-relaxed font-serif text-base sm:text-lg border-b border-[#8b5a2b]/10 pb-6
                  prose-headings:font-sans prose-headings:text-[#5c3a21] prose-headings:font-bold
                  prose-h1:text-xl prose-h1:font-pixel prose-h1:uppercase prose-h1:border-b-2 prose-h1:border-[#8b5a2b]/20 prose-h1:pb-2
                  prose-h2:text-lg prose-h2:font-pixel prose-h2:uppercase
                  prose-blockquote:border-l-4 prose-blockquote:border-[#8b5a2b] prose-blockquote:bg-[#e9dcc9]/20 prose-blockquote:py-2 prose-blockquote:px-4 prose-blockquote:rounded-r prose-blockquote:italic
                  prose-code:bg-[#e9dcc9]/40 prose-code:px-1 prose-code:rounded prose-code:font-mono prose-code:text-xs prose-code:text-[#b85450]
                "
                dangerouslySetInnerHTML={{ __html: activeDoc.html }}
              />

              {/* Backlinks e Relações */}
              {activeDoc.backlinks && activeDoc.backlinks.length > 0 && (
                <div className="pt-4 border-t border-[#8b5a2b]/10">
                  <h4 className="text-xs font-pixel text-[#8b5a2b] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" /> Backlinks / Conexões Teóricas
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {activeDoc.backlinks.map((link) => (
                      <button
                        key={link.slug}
                        onClick={() => setSelectedSlug(link.slug)}
                        className="flex items-center gap-1 px-2.5 py-1.5 bg-[#e9dcc9]/40 hover:bg-[#e9dcc9] border border-[#8b5a2b]/20 text-[#5c3a21] text-xs font-bold rounded-lg transition-all"
                      >
                        <span>{link.title}</span>
                        <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Painel Lateral - IA Simulação Banca / Crítica */}
            <div className="w-full md:w-80 flex flex-col gap-4 shrink-0">
              
              {/* Caixa Metadados e Defesa */}
              <div className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-4 shadow-[4px_4px_0px_0px_rgba(139,90,43,0.2)] flex flex-col gap-4">
                <h3 className="font-pixel text-xs text-[#8b5a2b] uppercase border-b border-[#8b5a2b]/20 pb-1.5 flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4" /> Preparação da Defesa
                </h3>
                <p className="text-xs text-[#5c3a21] leading-normal font-medium">
                  Use o assistente com base no Gemini para avaliar o teor deste capítulo sob a perspectiva crítica de um membro da banca de avaliação do seu doutorado.
                </p>
                <button
                  onClick={handleAiCritique}
                  disabled={isAiLoading}
                  className="w-full py-2.5 bg-[#4a7c59] text-white border-2 border-[#2d4a35] rounded font-pixel uppercase shadow-[2px_2px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[2px] active:shadow-none transition-all flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                >
                  {isAiLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Avaliando...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-[#ffd700]" /> Simular Arguição
                    </>
                  )}
                </button>
              </div>

              {/* Resultado da Arguição / Feedback da IA */}
              {aiCritique && (
                <div className="flex-1 bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-4 shadow-[4px_4px_0px_0px_rgba(139,90,43,0.2)] overflow-y-auto animate-fadeIn max-h-[400px] md:max-h-none">
                  <div className="flex items-center gap-1.5 border-b border-[#8b5a2b]/20 pb-1.5 mb-3">
                    <Sparkles className="w-4 h-4 text-[#8b5a2b]" />
                    <h3 className="font-pixel text-xs uppercase text-[#5c3a21]">Parecer e Perguntas Críticas</h3>
                  </div>
                  <div className="prose prose-stone text-xs leading-relaxed text-[#5c3a21] max-w-none">
                    <Markdown>{aiCritique}</Markdown>
                  </div>
                </div>
              )}
            </div>

          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-[#8b5a2b] font-pixel text-center py-20 max-w-md mx-auto">
            <BookOpen className="w-16 h-16 opacity-30 mb-4 animate-pulse" />
            <h3 className="text-lg uppercase">Nenhum Capítulo Selecionado</h3>
            <p className="text-xs font-sans text-[#5c3a21] mt-2 leading-relaxed">
              Escolha um dos capítulos ou rascunhos teóricos na árvore de navegação lateral para iniciar a leitura.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
