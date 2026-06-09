import React, { useState, useEffect } from 'react';
import { useAuth } from '../lib/AuthContext';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp, orderBy } from 'firebase/firestore';
import { PenTool, Plus, Trash2, Copy, Sparkles, Loader2, Save, FileText, CheckSquare, Calendar, Tag, Layers, FileEdit } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { GoogleGenAI } from '@google/genai';
import Markdown from 'react-markdown';

type DiaryNote = {
  id: string;
  userId: string;
  title: string;
  content: string;
  type: 'campo' | 'conceitual' | 'leitura' | 'metodologia' | 'outros';
  panel: string;
  concepts: string[];
  action: string;
  tags: string[];
  createdAt: any;
};

const NOTE_TYPES = [
  { id: 'campo', label: 'Nota de Campo', color: 'bg-[#4a7c59] text-[#fdf6e3]' },
  { id: 'conceitual', label: 'Nota Conceitual', color: 'bg-[#b85450] text-[#fdf6e3]' },
  { id: 'leitura', label: 'Fichamento', color: 'bg-[#8b5a2b] text-[#fdf6e3]' },
  { id: 'metodologia', label: 'Metodologia / NLP', color: 'bg-[#2e5b88] text-[#fdf6e3]' },
  { id: 'outros', label: 'Outros', color: 'bg-[#6b7280] text-[#fdf6e3]' },
] as const;

const THESIS_CONCEPTS = [
  'Contrato Sexual Visual',
  'Feminilidade de Estado',
  'Contrato Racial Visual',
  'Purificação Clássica',
  'Regime Fundacional',
  'Regime Normativo',
  'Regime Militar',
  'Pathosformel Jurídico',
  'Colonialidade do Ver',
  'Letramento Jurídico Visual',
];

const ATLAS_PANELS = [
  { id: 'none', label: 'Nenhum' },
  { id: '1', label: 'Painel I: Gênese' },
  { id: '2', label: 'Painel II: Justitia' },
  { id: '3', label: 'Painel III: Domesticação' },
  { id: '4', label: 'Painel IV: Endurecimento' },
  { id: '5', label: 'Painel V: Pedra e Bronze' },
  { id: '6', label: 'Painel VI: Balança e Império' },
  { id: '7', label: 'Painel VII: Branquitude' },
  { id: '8', label: 'Painel VIII: Fissuras' },
];

export function DiaryPage() {
  const { user } = useAuth();
  const [notes, setNotes] = useState<DiaryNote[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  
  // Form State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [type, setType] = useState<DiaryNote['type']>('campo');
  const [panel, setPanel] = useState('none');
  const [selectedConcepts, setSelectedConcepts] = useState<string[]>([]);
  const [action, setAction] = useState('');
  const [rawTags, setRawTags] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'users', user.uid, 'diary'),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(q, (snapshot) => {
      setNotes(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as DiaryNote)));
    }, (err) => {
      console.error("Erro ao carregar diário:", err);
    });
    return unsub;
  }, [user]);

  const activeNote = notes.find(n => n.id === activeNoteId);

  const handleNewNote = () => {
    setIsEditing(true);
    setActiveNoteId(null);
    setTitle('');
    setContent('');
    setType('campo');
    setPanel('none');
    setSelectedConcepts([]);
    setAction('');
    setRawTags('');
    setAiSuggestions(null);
  };

  const handleEditNote = (note: DiaryNote) => {
    setIsEditing(true);
    setActiveNoteId(note.id);
    setTitle(note.title);
    setContent(note.content);
    setType(note.type);
    setPanel(note.panel || 'none');
    setSelectedConcepts(note.concepts || []);
    setAction(note.action || '');
    setRawTags(note.tags ? note.tags.join(', ') : '');
    setAiSuggestions(null);
  };

  const handleSelectNote = (noteId: string) => {
    setActiveNoteId(noteId);
    setIsEditing(false);
    setAiSuggestions(null);
  };

  const handleConceptToggle = (concept: string) => {
    setSelectedConcepts(prev => 
      prev.includes(concept) 
        ? prev.filter(c => c !== concept) 
        : [...prev, concept]
    );
  };

  const handleSaveNote = async () => {
    if (!title.trim() || !content.trim() || !user) return;

    const noteId = activeNoteId || `diary_${Date.now()}`;
    const tagsArray = rawTags
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0);

    const noteData: Omit<DiaryNote, 'id'> = {
      userId: user.uid,
      title: title.trim(),
      content: content.trim(),
      type,
      panel,
      concepts: selectedConcepts,
      action: action.trim(),
      tags: tagsArray,
      createdAt: activeNote?.createdAt || serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'users', user.uid, 'diary', noteId), noteData, { merge: true });
      setActiveNoteId(noteId);
      setIsEditing(false);
    } catch (err) {
      console.error("Erro ao salvar nota no diário:", err);
    }
  };

  const handleDeleteNote = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'diary', id));
      if (activeNoteId === id) {
        setActiveNoteId(null);
        setIsEditing(false);
      }
    } catch (err) {
      console.error("Erro ao deletar nota:", err);
    }
  };

  const generateMarkdown = (note: DiaryNote) => {
    const formattedDate = note.createdAt?.toDate 
      ? note.createdAt.toDate().toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];

    return `---
title: "${note.title}"
date: ${formattedDate}
type: ${note.type}
concepts: [${note.concepts.map(c => `"${c}"`).join(', ')}]
panel: ${note.panel}
action: "${note.action}"
tags: [${note.tags.map(t => `"${t}"`).join(', ')}]
---

# ${note.title}

${note.content}

${note.action ? `\n## Ação / Próximo Passo\n${note.action}` : ''}
`;
  };

  const handleCopyToClipboard = (note: DiaryNote) => {
    const md = generateMarkdown(note);
    navigator.clipboard.writeText(md).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleAiConsult = async () => {
    const noteText = content.trim();
    if (!noteText || !user) return;

    setIsAiLoading(true);
    setAiSuggestions(null);

    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not set");
      }

      const ai = new GoogleGenAI({ apiKey });
      const prompt = `Você é o co-orientador e assistente editorial da tese "ICONOCRACIA - Feminilidade de Estado e Contrato Sexual Visual".
Analise a seguinte nota de diário de pesquisa de campo/teórica produzida pela doutoranda:

Título: "${title}"
Tipo: ${type}
Conceitos marcados pelo usuário: ${selectedConcepts.join(', ') || 'Nenhum'}
Painel do Atlas marcado: ${panel}
Ações registradas: ${action || 'Nenhuma'}

Conteúdo da Nota:
"${noteText}"

Com base nos quatro conceitos centrais da tese (Contrato Sexual Visual, Feminilidade de Estado, Contrato Racial Visual, Purificação Clássica) e na organização metodológica e empírica da tese, ofereça:
1. Uma breve crítica reflexiva (2-3 parágrafos) sobre como esta nota de diário contribui para a tese e quais conexões teóricas ocultas podem estar presentes.
2. Sugestões de conceitos da tese adicionais que poderiam ser aplicados a esta nota.
3. Se aplicável, recomende correspondências com candidatos do corpus ou painéis do Atlas Iconocrático (Painéis I a VIII).
4. Uma sugestão de próxima ação/desdobramento científico prático.

Retorne em Markdown limpo e em Português, no mesmo estilo de diálogo sofisticado, sem rodeios ou excesso de formalismo robótico.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
      });

      setAiSuggestions(response.text);
    } catch (err: any) {
      console.error(err);
      setAiSuggestions(`Erro ao consultar o assistente de IA: ${err.message || err}`);
    } finally {
      setIsAiLoading(false);
    }
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#e9dcc9] font-sans">
      {/* Sidebar - Lista de Notas */}
      <div className="w-80 border-r-4 border-[#8b5a2b] bg-[#fdf6e3] flex flex-col h-full shrink-0">
        <div className="p-4 border-b-4 border-[#8b5a2b] bg-[#e9dcc9] flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#5c3a21]">
            <PenTool className="w-5 h-5" />
            <h2 className="font-pixel text-lg uppercase tracking-wider">Diário de Campo</h2>
          </div>
          <button
            onClick={handleNewNote}
            className="p-2 bg-[#4a7c59] text-white border-2 border-[#2d4a35] rounded shadow-[2px_2px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[2px] active:shadow-none transition-all flex items-center gap-1 text-xs uppercase font-pixel"
          >
            <Plus className="w-4 h-4" /> Novo
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {notes.length === 0 ? (
            <div className="text-center py-8 text-[#8b5a2b] italic text-sm">
              Nenhuma entrada registrada. Escreva sua primeira reflexão ou nota de campo!
            </div>
          ) : (
            notes.map((note) => {
              const isActive = activeNoteId === note.id;
              const noteTypeInfo = NOTE_TYPES.find(t => t.id === note.type);
              const dateStr = note.createdAt?.toDate 
                ? note.createdAt.toDate().toLocaleDateString('pt-BR')
                : new Date().toLocaleDateString('pt-BR');
              
              return (
                <div
                  key={note.id}
                  onClick={() => handleSelectNote(note.id)}
                  className={cn(
                    "p-3 rounded border-2 cursor-pointer transition-all flex flex-col gap-1.5 relative group",
                    isActive
                      ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21] shadow-[2px_2px_0px_0px_#5c3a21]"
                      : "bg-[#e9dcc9]/50 hover:bg-[#e9dcc9] text-[#5c3a21] border-[#d5c4a1] hover:border-[#8b5a2b]"
                  )}
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-pixel text-xs truncate max-w-[140px] mt-0.5">{note.title || 'Sem título'}</span>
                    <button
                      onClick={(e) => handleDeleteNote(note.id, e)}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-red-700 hover:text-red-900 transition-opacity absolute right-2 top-2"
                      title="Deletar nota"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  
                  <div className="flex flex-wrap gap-1 items-center">
                    <span className={cn("text-[9px] font-pixel px-1.5 py-0.5 rounded border border-black/10 uppercase", noteTypeInfo?.color)}>
                      {noteTypeInfo?.label}
                    </span>
                    <span className="text-[10px] text-black/50 font-mono ml-auto">{dateStr}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Área Principal - Visualização / Edição */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#e9dcc9] p-4 sm:p-6 overflow-y-auto">
        {isEditing ? (
          /* MODO FORMULÁRIO DE EDIÇÃO */
          <div className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-6 shadow-[8px_8px_0px_0px_rgba(139,90,43,0.3)] max-w-4xl mx-auto w-full flex flex-col gap-6">
            <div className="flex items-center justify-between border-b-2 border-[#8b5a2b]/30 pb-3">
              <h3 className="text-xl font-pixel text-[#5c3a21] uppercase flex items-center gap-2">
                <FileEdit className="w-5 h-5 text-[#8b5a2b]" />
                {activeNoteId ? 'Editar Entrada' : 'Nova Entrada de Diário'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 bg-[#fdf6e3] border-2 border-[#8b5a2b] text-[#8b5a2b] font-pixel text-xs uppercase rounded hover:bg-[#e9dcc9] transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveNote}
                  className="px-4 py-2 bg-[#4a7c59] text-white border-2 border-[#2d4a35] font-pixel text-xs uppercase rounded hover:bg-[#5b966d] shadow-[2px_2px_0px_0px_#2d4a35] active:translate-y-[2px] active:shadow-none transition-all flex items-center gap-1"
                >
                  <Save className="w-4 h-4" /> Salvar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Coluna Campos de Metadados */}
              <div className="md:col-span-1 flex flex-col gap-5 bg-[#e9dcc9]/30 p-4 rounded-lg border border-[#8b5a2b]/20">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-pixel text-[#8b5a2b] uppercase flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" /> Tipo de Entrada
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as DiaryNote['type'])}
                    className="w-full bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded p-2 text-sm text-[#5c3a21] font-pixel focus:outline-none focus:border-[#4a7c59]"
                  >
                    {NOTE_TYPES.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-pixel text-[#8b5a2b] uppercase flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" /> Painel do Atlas Associado
                  </label>
                  <select
                    value={panel}
                    onChange={(e) => setPanel(e.target.value)}
                    className="w-full bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded p-2 text-sm text-[#5c3a21] font-pixel focus:outline-none focus:border-[#4a7c59]"
                  >
                    {ATLAS_PANELS.map(p => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-pixel text-[#8b5a2b] uppercase flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5" /> Tags do Obsidian
                  </label>
                  <input
                    type="text"
                    value={rawTags}
                    onChange={(e) => setRawTags(e.target.value)}
                    placeholder="ex: marianne, selos, brasil"
                    className="w-full bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded p-2 text-sm text-[#5c3a21] focus:outline-none focus:border-[#4a7c59]"
                  />
                  <p className="text-[10px] text-[#8b5a2b] italic">Separadas por vírgula</p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-pixel text-[#8b5a2b] uppercase flex items-center gap-1">
                    <CheckSquare className="w-3.5 h-3.5" /> Conceitos da Tese
                  </label>
                  <div className="flex flex-col gap-1 max-h-48 overflow-y-auto bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded p-2">
                    {THESIS_CONCEPTS.map((concept) => {
                      const isChecked = selectedConcepts.includes(concept);
                      return (
                        <label
                          key={concept}
                          className="flex items-center gap-2 text-xs font-medium text-[#5c3a21] cursor-pointer hover:bg-[#e9dcc9]/40 p-1 rounded transition-colors"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleConceptToggle(concept)}
                            className="rounded text-[#4a7c59] border-[#8b5a2b] focus:ring-[#4a7c59] h-3.5 w-3.5"
                          />
                          {concept}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Coluna Editor Textual */}
              <div className="md:col-span-2 flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-pixel text-[#8b5a2b] uppercase">Título da Nota</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Título descritivo da nota de campo..."
                    className="w-full bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded p-3 text-[#5c3a21] font-bold focus:outline-none focus:border-[#4a7c59]"
                  />
                </div>

                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="text-xs font-pixel text-[#8b5a2b] uppercase">Conteúdo da Nota (Markdown)</label>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Escreva suas reflexões teóricas, descobertas no arquivo, fichamentos de leituras ou análises iconográficas..."
                    rows={12}
                    className="w-full bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded p-3 text-sm text-[#5c3a21] focus:outline-none focus:border-[#4a7c59] font-mono leading-relaxed"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-pixel text-[#8b5a2b] uppercase">Próxima Ação / Desdobramento</label>
                  <input
                    type="text"
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                    placeholder="ex: Pesquisar o selo da Marianne de 1944 no arquivo nacional..."
                    className="w-full bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded p-2.5 text-sm text-[#5c3a21] focus:outline-none focus:border-[#4a7c59]"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : activeNote ? (
          /* MODO VISUALIZAÇÃO DE NOTA SELECIONADA */
          <div className="max-w-4xl mx-auto w-full flex flex-col gap-6">
            <div className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-xl p-6 shadow-[8px_8px_0px_0px_rgba(139,90,43,0.3)] flex flex-col gap-5">
              <div className="flex items-center justify-between border-b-2 border-[#8b5a2b]/20 pb-3 flex-wrap gap-2">
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="font-pixel text-[10px] px-2 py-0.5 rounded border border-[#8b5a2b]/30 bg-[#e9dcc9] text-[#8b5a2b] uppercase">
                      {NOTE_TYPES.find(t => t.id === activeNote.type)?.label}
                    </span>
                    {activeNote.panel && activeNote.panel !== 'none' && (
                      <span className="font-pixel text-[10px] px-2 py-0.5 rounded border border-[#4a7c59]/30 bg-[#e1f0e5] text-[#4a7c59] uppercase">
                        {ATLAS_PANELS.find(p => p.id === activeNote.panel)?.label}
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl font-bold text-[#5c3a21] mt-2">{activeNote.title}</h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopyToClipboard(activeNote)}
                    className="p-2 bg-[#fdf6e3] border-2 border-[#8b5a2b] text-[#8b5a2b] rounded shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)] hover:bg-[#e9dcc9] active:translate-y-[2px] active:shadow-none transition-all flex items-center gap-1.5 text-xs font-pixel uppercase"
                    title="Copiar formatado para Obsidian"
                  >
                    <Copy className="w-4 h-4" /> {copied ? 'Copiado!' : 'Obsidian'}
                  </button>
                  <button
                    onClick={() => handleEditNote(activeNote)}
                    className="p-2 bg-[#8b5a2b] text-[#fdf6e3] border-2 border-[#5c3a21] rounded shadow-[2px_2px_0px_0px_#5c3a21] hover:bg-[#a06f3e] active:translate-y-[2px] active:shadow-none transition-all flex items-center gap-1.5 text-xs font-pixel uppercase"
                  >
                    <FileEdit className="w-4 h-4" /> Editar
                  </button>
                </div>
              </div>

              {/* Informações Auxiliares */}
              <div className="flex flex-wrap gap-4 text-xs bg-[#e9dcc9]/20 p-3 rounded border border-[#8b5a2b]/10">
                <div className="flex items-center gap-1.5 text-[#5c3a21]">
                  <Calendar className="w-4 h-4 text-[#8b5a2b]" />
                  <span className="font-bold">Criado em:</span>
                  <span className="font-mono">
                    {activeNote.createdAt?.toDate 
                      ? activeNote.createdAt.toDate().toLocaleString('pt-BR')
                      : new Date().toLocaleString('pt-BR')}
                  </span>
                </div>

                {activeNote.concepts && activeNote.concepts.length > 0 && (
                  <div className="flex items-center gap-1.5 text-[#5c3a21] w-full mt-1">
                    <span className="font-bold shrink-0">Conceitos:</span>
                    <div className="flex flex-wrap gap-1">
                      {activeNote.concepts.map(c => (
                        <span key={c} className="bg-[#8b5a2b]/10 border border-[#8b5a2b]/20 text-[#5c3a21] px-1.5 py-0.5 rounded text-[10px] font-medium">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {activeNote.tags && activeNote.tags.length > 0 && (
                  <div className="flex items-center gap-1.5 text-[#5c3a21] w-full">
                    <span className="font-bold shrink-0">Tags:</span>
                    <div className="flex flex-wrap gap-1">
                      {activeNote.tags.map(t => (
                        <span key={t} className="bg-black/5 border border-black/10 text-[#5c3a21] px-1.5 py-0.5 rounded text-[10px] font-mono">
                          #{t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Conteúdo Renderizado Markdown */}
              <div className="prose prose-stone max-w-none text-[#5c3a21] leading-relaxed border-b border-[#8b5a2b]/10 pb-5">
                <Markdown>{activeNote.content}</Markdown>
              </div>

              {/* Ação Próxima */}
              {activeNote.action && (
                <div className="bg-[#fdf6e3] border-l-4 border-[#4a7c59] p-4 rounded-r-lg bg-gradient-to-r from-[#e1f0e5] to-transparent">
                  <h4 className="text-xs font-pixel text-[#4a7c59] uppercase tracking-wider mb-1">Próxima Ação Planejada</h4>
                  <p className="text-sm font-medium text-[#2d4a35] italic">"{activeNote.action}"</p>
                </div>
              )}

              {/* Botão para consultar Gemini */}
              <div className="flex justify-center pt-2">
                <button
                  onClick={handleAiConsult}
                  disabled={isAiLoading}
                  className="px-6 py-3 bg-[#4a7c59] text-[#fdf6e3] border-4 border-[#2d4a35] rounded-xl font-pixel uppercase shadow-[4px_4px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[2px] active:shadow-none transition-all flex items-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isAiLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Analisando Nota...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5 text-[#ffd700]" /> Consultar Assistente Editorial (Gemini)
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Sugestões do Gemini */}
            {aiSuggestions && (
              <div className="bg-[#fdf6e3] border-4 border-[#4a7c59] rounded-xl p-6 shadow-[8px_8px_0px_0px_rgba(74,124,89,0.3)] animate-fadeIn">
                <div className="flex items-center gap-2 border-b-2 border-[#4a7c59]/20 pb-3 mb-4">
                  <Sparkles className="w-5 h-5 text-[#4a7c59]" />
                  <h3 className="font-pixel text-base uppercase text-[#2d4a35]">Diretrizes e Conexões Editoriais Sugeridas</h3>
                </div>
                <div className="prose prose-stone max-w-none text-[#2d4a35] leading-relaxed text-sm">
                  <Markdown>{aiSuggestions}</Markdown>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center text-[#8b5a2b] font-pixel max-w-md mx-auto">
            <PenTool className="w-16 h-16 opacity-30 mb-4 animate-bounce" />
            <h3 className="text-lg uppercase mb-2">Sem Nota Selecionada</h3>
            <p className="text-xs font-sans font-medium text-[#5c3a21] leading-relaxed">
              Selecione uma nota de diário na lista lateral para visualizar e editá-la, ou crie uma nova entrada para registrar novos achados e reflexões da sua tese.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
