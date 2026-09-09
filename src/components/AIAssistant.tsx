import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Loader2, Search, BrainCircuit, BookOpen, Sparkles, Clock, Cpu, ExternalLink, Globe } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/src/lib/utils';
import Markdown from 'react-markdown';
import { generateWithGemini, GroundingSource } from '@/src/lib/gemini';

type Message = {
  role: 'user' | 'model';
  content: string;
  sources?: GroundingSource[];
  isThinking?: boolean;
};

export function AIAssistant() {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'model', content: 'Olá! Sou o assistente de IA do projeto IURIS VISIO. Como posso ajudar com o roadmap, análise iconográfica ou pesquisa jurídica hoje? Se você salvou documentos na Base de Conhecimento, eu também posso analisá-los para você!' }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [mode, setMode] = useState<'pro' | 'flash'>('flash');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, elapsedSeconds]);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isLoading) {
      setElapsedSeconds(0);
      interval = setInterval(() => {
        setElapsedSeconds(prev => prev + 1);
      }, 1000);
    } else {
      setElapsedSeconds(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isLoading]);

  const getStageInfo = () => {
    if (mode === 'pro') {
      if (elapsedSeconds < 3) {
        return {
          label: 'Acessando base de conhecimento...',
          icon: BookOpen,
          detail: 'Carregando teses, fichamentos e documentos jurídicos locais salvos',
          step: 1,
          totalSteps: 4,
        };
      }
      if (elapsedSeconds < 8) {
        return {
          label: 'Raciocínio profundo (Deep Thinking)...',
          icon: BrainCircuit,
          detail: 'Avaliando hipóteses conceituais, iconocracia e epistemologia jurídica',
          step: 2,
          totalSteps: 4,
        };
      }
      if (elapsedSeconds < 14) {
        return {
          label: 'Cruzando referências conceituais...',
          icon: Search,
          detail: 'Validando fontes, citações doutrinárias e estrutura argumentativa',
          step: 3,
          totalSteps: 4,
        };
      }
      return {
        label: 'Sintetizando resposta jurídica...',
        icon: Sparkles,
        detail: 'Estruturando argumentação com formatação Markdown e notas',
        step: 4,
        totalSteps: 4,
      };
    } else {
      if (elapsedSeconds < 2) {
        return {
          label: 'Processando prompt e carregando contexto...',
          icon: Cpu,
          detail: 'Inicializando Gemini 3.5 Flash com Search Grounding',
          step: 1,
          totalSteps: 3,
        };
      }
      if (elapsedSeconds < 6) {
        return {
          label: 'Executando busca dinâmica na web...',
          icon: Search,
          detail: 'Consultando fontes em tempo real via Google Search Grounding',
          step: 2,
          totalSteps: 3,
        };
      }
      return {
        label: 'Formatando síntese fundamentada...',
        icon: Sparkles,
        detail: 'Compilando resposta analítica e fontes verificadas',
        step: 3,
        totalSteps: 3,
      };
    }
  };

  const stageInfo = getStageInfo();
  const StageIcon = stageInfo.icon;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      // Get Knowledge Base documents
      const savedDocs = localStorage.getItem('thesis_kb_docs');
      const docs = savedDocs ? JSON.parse(savedDocs) : [];
      let docsContext = '';
      if (docs.length > 0) {
        docsContext = '\n\n--- CONTEXTO DA BASE DE CONHECIMENTO DO USUÁRIO ---\n' + 
          docs.map((d: any) => `Documento: ${d.title}\nConteúdo:\n${d.content}`).join('\n\n---\n\n');
      }

      const fullPrompt = userMessage + docsContext;

      if (mode === 'pro') {
        const result = await generateWithGemini({
          model: 'gemini-3.8-flash',
          contents: fullPrompt,
          thinkingLevel: 'HIGH',
          systemInstruction: "Você é um assistente especializado no projeto IURIS VISIO (análise iconográfica do direito). Você tem acesso aos documentos da Base de Conhecimento do usuário. Use raciocínio profundo e estruturado para analisar questões conceituais, filosóficas e jurídicas."
        });

        setMessages(prev => [
          ...prev,
          {
            role: 'model',
            content: result.text || 'Desculpe, não consegui gerar uma resposta.',
            sources: result.sources,
          }
        ]);
      } else {
        // Web Search Grounding mode using gemini-3.5-flash with googleSearch tool
        const result = await generateWithGemini({
          model: 'gemini-3.5-flash',
          contents: fullPrompt,
          useSearchGrounding: true,
          systemInstruction: "Você é um assistente especializado no projeto IURIS VISIO. Use o Google Search para obter informações atualizadas, doutrinas, jurisprudência e referências contemporâneas. Você também tem acesso aos documentos da Base de Conhecimento do usuário."
        });

        setMessages(prev => [
          ...prev,
          {
            role: 'model',
            content: result.text || 'Desculpe, não consegui gerar uma resposta.',
            sources: result.sources,
          }
        ]);
      }
    } catch (error: any) {
      console.error("Error calling Gemini API:", error);
      setMessages(prev => [
        ...prev,
        {
          role: 'model',
          content: `Ocorreu um erro ao processar sua solicitação: ${error.message || 'Falha de comunicação com o servidor'}. Tente novamente.`
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full">
      <div className="px-4 sm:px-6 py-4 border-b-4 border-[#8b5a2b] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#e9dcc9] shadow-sm z-10">
        <div>
          <h2 className="font-pixel text-xl sm:text-2xl text-[#5c3a21] flex items-center gap-2 uppercase tracking-wide">
            <Bot className="w-6 h-6 text-[#c84b31]" />
            IURIS VISIO Assistant
          </h2>
          <p className="text-sm text-[#8b5a2b] mt-1 font-medium flex items-center gap-1">
            <BookOpen className="w-4 h-4" /> Conectado à sua Base de Conhecimento
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {isLoading && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#fdf6e3] border-2 border-[#c84b31] rounded-lg shadow-[2px_2px_0px_0px_rgba(200,75,49,0.3)] animate-pulse">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#c84b31] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#c84b31]"></span>
              </span>
              <span className="text-xs font-pixel uppercase tracking-wide text-[#c84b31] flex items-center gap-1">
                Processando ({elapsedSeconds}s)
              </span>
            </div>
          )}

          <div className="flex items-center bg-[#d5c4a1] p-1 rounded-lg border-2 border-[#8b5a2b] shadow-[2px_2px_0px_0px_rgba(139,90,43,0.2)] flex-1 sm:flex-none">
            <button
              onClick={() => setMode('pro')}
              disabled={isLoading}
              className={cn(
                "flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 py-1.5 text-sm font-pixel uppercase tracking-wide rounded-md transition-all disabled:opacity-60",
                mode === 'pro' ? "bg-[#fdf6e3] text-[#c84b31] border-2 border-[#8b5a2b] shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)]" : "text-[#5c3a21] hover:text-[#c84b31] border-2 border-transparent"
              )}
            >
              <BrainCircuit className="w-4 h-4" />
              Deep Thinking
            </button>
            <button
              onClick={() => setMode('flash')}
              disabled={isLoading}
              className={cn(
                "flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 py-1.5 text-sm font-pixel uppercase tracking-wide rounded-md transition-all disabled:opacity-60",
                mode === 'flash' ? "bg-[#fdf6e3] text-[#c84b31] border-2 border-[#8b5a2b] shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)]" : "text-[#5c3a21] hover:text-[#c84b31] border-2 border-transparent"
              )}
            >
              <Search className="w-4 h-4" />
              Web Search
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {messages.map((msg, idx) => (
          <div key={idx} className={cn("flex gap-3 sm:gap-4 max-w-4xl mx-auto", msg.role === 'user' ? "flex-row-reverse" : "")}>
            <div className={cn(
              "w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border-2 shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)]",
              msg.role === 'user' ? "bg-[#4a7c59] text-[#fdf6e3] border-[#2d4a35]" : "bg-[#c84b31] text-[#fdf6e3] border-[#8a3322]"
            )}>
              {msg.role === 'user' ? <User className="w-5 h-5 sm:w-6 sm:h-6" /> : <Bot className="w-5 h-5 sm:w-6 sm:h-6" />}
            </div>
            <div className={cn(
              "px-4 py-3 sm:px-5 sm:py-4 rounded-xl max-w-[85%] sm:max-w-[80%] border-4 shadow-[4px_4px_0px_0px_rgba(139,90,43,0.3)]",
              msg.role === 'user' 
                ? "bg-[#fdf6e3] text-[#5c3a21] border-[#4a7c59] rounded-tr-none" 
                : "bg-[#fdf6e3] text-[#5c3a21] border-[#8b5a2b] rounded-tl-none"
            )}>
              <div className="prose prose-sm max-w-none prose-headings:font-pixel prose-headings:text-[#5c3a21] prose-a:text-[#c84b31] prose-strong:text-[#8b5a2b]">
                <Markdown>{msg.content}</Markdown>
              </div>

              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-4 pt-3 border-t-2 border-[#8b5a2b]/20">
                  <div className="flex items-center gap-1.5 text-xs font-pixel uppercase tracking-wider text-[#8b5a2b] mb-2">
                    <Globe className="w-3.5 h-3.5 text-[#c84b31]" />
                    Fontes Consultadas (Google Search Grounding)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {msg.sources.map((src, sIdx) => (
                      <a
                        key={sIdx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-[#e9dcc9] hover:bg-[#d5c4a1] text-[#5c3a21] border border-[#8b5a2b]/40 rounded-lg transition-colors group"
                      >
                        <span className="truncate max-w-[200px]">{src.title || src.uri}</span>
                        <ExternalLink className="w-3 h-3 text-[#c84b31] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
        
        <AnimatePresence>
          {isLoading && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              className="flex gap-3 sm:gap-4 max-w-4xl mx-auto"
            >
              <div className="relative shrink-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#c84b31] text-[#fdf6e3] border-2 border-[#8a3322] shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)] flex items-center justify-center">
                  <Bot className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
                </div>
                <div className="absolute -inset-1 border-2 border-dashed border-[#c84b31]/40 rounded-xl animate-spin" style={{ animationDuration: '8s' }} />
              </div>

              <div className="flex-1 max-w-[88%] sm:max-w-[82%] bg-[#fdf6e3] text-[#5c3a21] border-4 border-[#8b5a2b] shadow-[4px_4px_0px_0px_rgba(139,90,43,0.3)] rounded-xl rounded-tl-none p-4 sm:p-5 space-y-4">
                {/* Header info badge bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#8b5a2b]/20 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-pixel uppercase tracking-wider bg-[#c84b31]/10 text-[#c84b31] border border-[#c84b31]/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#c84b31] animate-ping" />
                      {mode === 'pro' ? 'Deep Thinking Mode' : 'Web Grounding Mode'}
                    </span>
                    <span className="text-xs font-mono text-[#8b5a2b] bg-[#d5c4a1]/50 px-2 py-0.5 rounded border border-[#8b5a2b]/20 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {elapsedSeconds}s
                    </span>
                  </div>
                  <span className="text-xs font-pixel text-[#8b5a2b] uppercase tracking-wide">
                    Etapa {stageInfo.step} de {stageInfo.totalSteps}
                  </span>
                </div>

                {/* Active Stage Callout */}
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-[#e9dcc9] border-2 border-[#8b5a2b] rounded-lg text-[#c84b31] shadow-[2px_2px_0px_0px_rgba(139,90,43,0.2)] shrink-0">
                    <StageIcon className="w-5 h-5 animate-pulse text-[#c84b31]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="font-pixel text-sm sm:text-base text-[#5c3a21] uppercase tracking-wide">
                        {stageInfo.label}
                      </h4>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c84b31] shrink-0" />
                    </div>
                    <p className="text-xs font-sans text-[#8b5a2b] mt-1 leading-relaxed">
                      {stageInfo.detail}
                    </p>
                  </div>
                </div>

                {/* Stepped Progress Bar */}
                <div className="space-y-1.5">
                  <div className="h-2.5 w-full bg-[#d5c4a1] rounded-full overflow-hidden border border-[#8b5a2b]/40 relative">
                    <motion.div
                      className="h-full bg-gradient-to-r from-[#c84b31] via-[#d97706] to-[#4a7c59]"
                      initial={{ width: '15%' }}
                      animate={{ 
                        width: `${Math.min(18 + (stageInfo.step / stageInfo.totalSteps) * 72 + (elapsedSeconds % 4) * 2, 95)}%` 
                      }}
                      transition={{ ease: 'easeInOut', duration: 0.4 }}
                    />
                  </div>
                  
                  {/* Step labels */}
                  <div className="flex justify-between items-center pt-1 text-[10px] font-mono text-[#8b5a2b]">
                    <span className={cn(stageInfo.step >= 1 ? "text-[#4a7c59] font-bold" : "text-[#8b5a2b]/60")}>
                      {stageInfo.step > 1 ? '✓ ' : '1. '}Contexto
                    </span>
                    <span className={cn(stageInfo.step >= 2 ? "text-[#4a7c59] font-bold" : "text-[#8b5a2b]/60")}>
                      {stageInfo.step > 2 ? '✓ ' : '2. '}{mode === 'pro' ? 'Raciocínio' : 'Busca Web'}
                    </span>
                    <span className={cn(stageInfo.step >= 3 ? "text-[#4a7c59] font-bold" : "text-[#8b5a2b]/60")}>
                      {stageInfo.step > 3 ? '✓ ' : '3. '}{mode === 'pro' ? 'Grounding' : 'Síntese'}
                    </span>
                    {mode === 'pro' && (
                      <span className={cn(stageInfo.step >= 4 ? "text-[#4a7c59] font-bold" : "text-[#8b5a2b]/60")}>
                        4. Síntese
                      </span>
                    )}
                  </div>
                </div>

                {/* Footer status notes and animated bouncing pixel dots */}
                <div className="flex items-center justify-between pt-2 border-t border-[#8b5a2b]/15 text-xs text-[#8b5a2b]">
                  <span className="italic font-sans text-[11px] text-[#8b5a2b]/85 flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-[#c84b31]" />
                    {mode === 'pro' 
                      ? 'Nível de raciocínio profundo ajustado para tese jurídica.' 
                      : 'Grounding via Google Search habilitado.'}
                  </span>
                  <div className="flex items-center gap-1.5 pl-2 shrink-0">
                    <motion.div
                      animate={{ y: [0, -5, 0] }}
                      transition={{ repeat: Infinity, duration: 0.6, delay: 0 }}
                      className="w-2 h-2 bg-[#c84b31] border border-[#8a3322]"
                    />
                    <motion.div
                      animate={{ y: [0, -5, 0] }}
                      transition={{ repeat: Infinity, duration: 0.6, delay: 0.15 }}
                      className="w-2 h-2 bg-[#8b5a2b] border border-[#5c3a21]"
                    />
                    <motion.div
                      animate={{ y: [0, -5, 0] }}
                      transition={{ repeat: Infinity, duration: 0.6, delay: 0.3 }}
                      className="w-2 h-2 bg-[#4a7c59] border border-[#2d4a35]"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 bg-[#e9dcc9] border-t-4 border-[#8b5a2b] z-10">
        <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-2">
          {isLoading && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="px-3 py-1.5 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-lg shadow-[2px_2px_0px_0px_rgba(139,90,43,0.2)] flex items-center justify-between text-xs"
            >
              <div className="flex items-center gap-2 text-[#5c3a21] font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c84b31]" />
                <span>Aguardando resposta do modelo...</span>
              </div>
              <span className="font-mono text-[#8b5a2b] bg-[#d5c4a1]/50 px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {elapsedSeconds}s
              </span>
            </motion.div>
          )}

          <div className="relative">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isLoading 
                  ? `Processando solicitação (${elapsedSeconds}s)...` 
                  : mode === 'pro' 
                    ? "Faça uma pergunta complexa sobre a tese ou iconografia..." 
                    : "Pesquise informações recentes..."
              }
              className="w-full pl-4 pr-14 py-4 bg-[#fdf6e3] border-4 border-[#8b5a2b] text-[#5c3a21] font-medium focus:outline-none focus:border-[#c84b31] rounded-xl shadow-[4px_4px_0px_0px_rgba(139,90,43,0.3)] transition-all placeholder:text-[#d5c4a1] disabled:bg-[#f5ebd7] disabled:text-[#8b5a2b]"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="absolute right-3 top-3 p-2 bg-[#c84b31] text-[#fdf6e3] border-2 border-[#8a3322] rounded-lg shadow-[2px_2px_0px_0px_#8a3322] hover:translate-y-[2px] hover:shadow-none disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-[2px_2px_0px_0px_#8a3322] transition-all"
            >
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
