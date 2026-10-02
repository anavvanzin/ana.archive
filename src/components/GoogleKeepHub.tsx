import React, { useState, useEffect } from 'react';
import { useAuth } from '../lib/AuthContext';
import { db } from '../lib/firebase';
import { 
  collection, 
  query, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp, 
  Timestamp 
} from 'firebase/firestore';
import { createGoogleDoc } from '../lib/googleDocs';
import { 
  StickyNote, 
  Plus, 
  Pin, 
  PinOff, 
  Trash2, 
  CheckSquare, 
  Square, 
  Tag, 
  Search, 
  ExternalLink, 
  FileText, 
  Copy, 
  Check, 
  BookOpen, 
  Info, 
  Palette, 
  Loader2, 
  X,
  CheckCircle2,
  AlertCircle,
  LayoutGrid,
  List,
  Edit3
} from 'lucide-react';
import { cn } from '@/src/lib/utils';

export interface KeepChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface KeepNote {
  id: string;
  userId: string;
  title: string;
  content: string;
  color: string;
  pinned: boolean;
  checklist: KeepChecklistItem[];
  labels: string[];
  createdAt: any;
}

const KEEP_COLORS: { id: string; name: string; bg: string; border: string; text: string }[] = [
  { id: 'default', name: 'Padrão', bg: '#fdf6e3', border: '#8b5a2b', text: '#5c3a21' },
  { id: 'yellow', name: 'Âmbar Keep', bg: '#fef3c7', border: '#d97706', text: '#78350f' },
  { id: 'coral', name: 'Coral', bg: '#fee2e2', border: '#dc2626', text: '#7f1d1d' },
  { id: 'peach', name: 'Pêssego', bg: '#ffedd5', border: '#ea580c', text: '#7c2d12' },
  { id: 'mint', name: 'Menta', bg: '#ccfbf1', border: '#0d9488', text: '#134e4a' },
  { id: 'sage', name: 'Sálvia', bg: '#dcfce7', border: '#16a34a', text: '#14532d' },
  { id: 'blue', name: 'Ardósia', bg: '#e0e7ff', border: '#4f46e5', text: '#312e81' },
  { id: 'purple', name: 'Lavanda', bg: '#f3e8ff', border: '#9333ea', text: '#581c87' },
];

const PRESET_LABELS = [
  'Tese',
  'Iconografia',
  'Contrato Sexual',
  'Atlas Mnemosyne',
  'Banca',
  'Leituras',
  'Urgente'
];

export function GoogleKeepHub() {
  const { user, accessToken, requestWorkspaceAccess } = useAuth();

  const [notes, setNotes] = useState<KeepNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilterLabel, setSelectedFilterLabel] = useState<string | null>(null);
  const [showInfoBanner, setShowInfoBanner] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Quick Creator State
  const [isExpandedCreator, setIsExpandedCreator] = useState(false);
  const [isChecklistMode, setIsChecklistMode] = useState(false);
  const [creatorTitle, setCreatorTitle] = useState('');
  const [creatorContent, setCreatorContent] = useState('');
  const [creatorColor, setCreatorColor] = useState('yellow');
  const [creatorPinned, setCreatorPinned] = useState(false);
  const [creatorChecklist, setCreatorChecklist] = useState<KeepChecklistItem[]>([]);
  const [newChecklistText, setNewChecklistText] = useState('');
  const [creatorLabels, setCreatorLabels] = useState<string[]>(['Tese']);

  // Editing Modal State
  const [editingNote, setEditingNote] = useState<KeepNote | null>(null);
  const [noteToDelete, setDocToDelete] = useState<KeepNote | null>(null);
  const [isExportingDocId, setIsExportingDocId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'masonry' | 'list'>('masonry');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleUpdateNote = async (updatedNote: KeepNote) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'keep_notes', updatedNote.id), {
        title: updatedNote.title,
        content: updatedNote.content,
        color: updatedNote.color,
        pinned: updatedNote.pinned,
        checklist: updatedNote.checklist,
        labels: updatedNote.labels,
      });
      setEditingNote(null);
      showToast('Nota atualizada com sucesso!');
    } catch (err) {
      console.error('Error updating note:', err);
      showToast('Erro ao atualizar nota.');
    }
  };

  // Real-time listener for Firestore Keep Notes
  useEffect(() => {
    if (!user) {
      setNotes([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'users', user.uid, 'keep_notes'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: KeepNote[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        fetched.push({
          id: d.id,
          userId: data.userId || user.uid,
          title: data.title || '',
          content: data.content || '',
          color: data.color || 'default',
          pinned: Boolean(data.pinned),
          checklist: Array.isArray(data.checklist) ? data.checklist : [],
          labels: Array.isArray(data.labels) ? data.labels : [],
          createdAt: data.createdAt,
        });
      });
      setNotes(fetched);
      setLoading(false);
    }, (err) => {
      console.error('Error fetching keep notes:', err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // Handle Note Creation
  const handleCreateNote = async () => {
    if (!user) return;
    if (!creatorTitle.trim() && !creatorContent.trim() && creatorChecklist.length === 0) {
      setIsExpandedCreator(false);
      return;
    }

    try {
      await addDoc(collection(db, 'users', user.uid, 'keep_notes'), {
        userId: user.uid,
        title: creatorTitle.trim() || 'Sem Título',
        content: creatorContent.trim(),
        color: creatorColor,
        pinned: creatorPinned,
        checklist: creatorChecklist,
        labels: creatorLabels,
        createdAt: serverTimestamp(),
      });

      // Reset Creator
      setCreatorTitle('');
      setCreatorContent('');
      setCreatorColor('yellow');
      setCreatorPinned(false);
      setCreatorChecklist([]);
      setCreatorLabels(['Tese']);
      setIsExpandedCreator(false);
      setIsChecklistMode(false);
      showToast('Nota adicionada ao painel Keep!');
    } catch (err) {
      console.error('Error adding keep note:', err);
      showToast('Erro ao salvar nota.');
    }
  };

  // Add checklist item in creator
  const handleAddCreatorChecklistItem = () => {
    if (!newChecklistText.trim()) return;
    setCreatorChecklist([
      ...creatorChecklist,
      { id: Date.now().toString(), text: newChecklistText.trim(), completed: false },
    ]);
    setNewChecklistText('');
  };

  // Toggle Pinned
  const handleTogglePin = async (note: KeepNote) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'keep_notes', note.id), {
        pinned: !note.pinned,
      });
    } catch (err) {
      console.error('Error toggling pin:', err);
    }
  };

  // Toggle checklist item within existing note
  const handleToggleChecklistItem = async (note: KeepNote, itemId: string) => {
    if (!user) return;
    const updatedChecklist = note.checklist.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    try {
      await updateDoc(doc(db, 'users', user.uid, 'keep_notes', note.id), {
        checklist: updatedChecklist,
      });
    } catch (err) {
      console.error('Error updating checklist:', err);
    }
  };

  // Delete note confirmation
  const handleConfirmDelete = async () => {
    if (!user || !noteToDelete) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'keep_notes', noteToDelete.id));
      showToast('Nota excluída.');
      setDocToDelete(null);
    } catch (err) {
      console.error('Error deleting note:', err);
      showToast('Erro ao excluir nota.');
    }
  };

  // Copy note to clipboard and prepare for Google Keep
  const handleCopyToKeep = (note: KeepNote) => {
    let text = `${note.title}\n\n`;
    if (note.content) text += `${note.content}\n\n`;
    if (note.checklist?.length > 0) {
      text += 'Checklist:\n' + note.checklist.map(i => `${i.completed ? '☑' : '☐'} ${i.text}`).join('\n') + '\n\n';
    }
    if (note.labels?.length > 0) {
      text += note.labels.map(l => `#${l}`).join(' ');
    }

    navigator.clipboard.writeText(text.trim());
    showToast('Nota copiada! Abrindo o Google Keep...');
    window.open('https://keep.google.com/', '_blank');
  };

  // Export note to Google Docs using OAuth token
  const handleExportToGoogleDoc = async (note: KeepNote) => {
    setIsExportingDocId(note.id);
    try {
      let token = accessToken;
      if (!token) {
        token = await requestWorkspaceAccess();
      }
      if (!token) throw new Error('Não foi possível obter token do Google Docs.');

      const title = `[Keep] ${note.title || 'Nota da Pesquisa'}`;
      let bodyText = `# ${note.title || 'Nota da Pesquisa'}\n\n`;
      if (note.labels?.length > 0) {
        bodyText += `**Tags:** ${note.labels.map(l => `#${l}`).join(', ')}\n\n`;
      }
      if (note.content) {
        bodyText += `${note.content}\n\n`;
      }
      if (note.checklist?.length > 0) {
        bodyText += `### Itens da Lista\n\n` + note.checklist.map(c => `* [${c.completed ? 'x' : ' '}] ${c.text}`).join('\n') + '\n\n';
      }
      bodyText += `---\n*Exportado do Google Keep Hub no IURIS VISIO*`;

      const created = await createGoogleDoc(token, title, bodyText);
      showToast('Nota exportada para o Google Docs com sucesso!');
      window.open(created.webViewLink, '_blank');
    } catch (err: any) {
      console.error('Error exporting keep note to Google Doc:', err);
      showToast(err.message || 'Erro ao exportar para o Google Docs.');
    } finally {
      setIsExportingDocId(null);
    }
  };

  // Filter notes
  const filteredNotes = notes.filter((n) => {
    const matchesSearch = 
      searchQuery === '' ||
      n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.checklist.some(c => c.text.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesLabel = 
      !selectedFilterLabel || 
      n.labels.includes(selectedFilterLabel);

    return matchesSearch && matchesLabel;
  });

  const pinnedNotes = filteredNotes.filter((n) => n.pinned);
  const otherNotes = filteredNotes.filter((n) => !n.pinned);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#e9dcc9] p-4 sm:p-6 overflow-hidden">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-[#d97706] text-[#fff] px-5 py-3 rounded-xl border-2 border-[#b45309] shadow-[4px_4px_0px_0px_#78350f] font-pixel text-sm flex items-center gap-3 animate-bounce">
          <CheckCircle2 className="w-5 h-5 text-[#fff]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b-4 border-[#8b5a2b] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#fbbc04] text-[#5c3a21] border-2 border-[#d97706] flex items-center justify-center shadow-[2px_2px_0px_0px_rgba(0,0,0,0.15)] font-black">
            <StickyNote className="w-6 h-6 text-[#78350f]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-pixel text-[#5c3a21] uppercase tracking-wide">
                GOOGLE KEEP HUB
              </h1>
              <span className="bg-[#fbbc04]/30 border border-[#d97706] text-[#78350f] text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                Keep Companion
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#8b5a2b] font-medium">
              Captura ágil de fichamentos, post-its teóricos e listas sincronizadas com Google Keep & Docs
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowInfoBanner(!showInfoBanner)}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl text-xs font-bold text-[#5c3a21] hover:bg-[#ebdcc7] shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)] transition-all"
            title="Informações sobre a integração do Google Keep"
          >
            <Info className="w-4 h-4 text-[#d97706]" />
            <span>Como Funciona</span>
          </button>

          <a
            href="https://keep.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 bg-[#fbbc04] text-[#78350f] border-2 border-[#d97706] rounded-xl px-4 py-2 text-sm font-pixel shadow-[3px_3px_0px_0px_#b45309] hover:bg-[#fcd34d] active:translate-y-[2px] active:shadow-none transition-all font-bold"
          >
            <ExternalLink className="w-4 h-4" />
            <span>ABRIR KEEP.GOOGLE.COM</span>
          </a>
        </div>
      </div>

      {/* Info / Policy Educational Banner */}
      {showInfoBanner && (
        <div className="mt-4 p-4 bg-[#fef3c7] border-2 border-[#d97706] rounded-xl text-xs text-[#78350f] relative animate-fadeIn shadow-sm">
          <button 
            onClick={() => setShowInfoBanner(false)}
            className="absolute top-3 right-3 text-[#b45309] hover:text-[#78350f]"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 shrink-0 text-[#d97706] mt-0.5" />
            <div className="space-y-1 pr-6 leading-relaxed">
              <p className="font-bold">
                Arquitetura de Integração Google Keep + Google Workspace
              </p>
              <p>
                A API direta do Google Keep (<code className="font-mono bg-white/70 px-1 py-0.5 rounded">keep.googleapis.com</code>) é restrita pela Google a administradores corporativos de domínios Google Workspace Enterprise com delegação de domínio. Para contas pessoais e educacionais padrão, a Google bloqueia consentimento OAuth direto com <span className="font-semibold">INVALID_ARGUMENT</span>.
              </p>
              <p>
                Por isso, o <strong>Google Keep Hub</strong> do IURIS VISIO oferece a melhor experiência possível: armazena seus post-its e checklists com persistência total em nuvem no Firestore, exporta diretamente para o <strong>Google Docs & Drive</strong> conectado via OAuth e transfere com 1 clique para o <a href="https://keep.google.com/" target="_blank" rel="noopener noreferrer" className="underline font-bold">keep.google.com</a>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quick Filter & Search Bar + View Switcher */}
      <div className="mt-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#8b5a2b] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Pesquisar notas, checklists ou tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl pl-9 pr-3 py-2 text-xs font-bold text-[#5c3a21] placeholder-[#8b5a2b]/60 focus:outline-none focus:border-[#d97706]"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b5a2b] hover:text-[#5c3a21]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* View Mode Switcher (Responsive Masonry Grid vs Single Column List) */}
          <div className="flex items-center bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl p-1 shadow-[2px_2px_0px_0px_rgba(139,90,43,0.2)] shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('masonry')}
              className={cn(
                "px-2.5 py-1 rounded-lg text-xs font-pixel flex items-center gap-1.5 transition-all",
                viewMode === 'masonry'
                  ? "bg-[#d97706] text-white shadow-sm font-bold"
                  : "text-[#8b5a2b] hover:text-[#5c3a21] hover:bg-black/5"
              )}
              title="Visualização em Grade Masonry (Mosaico dinâmico por altura)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mosaico</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={cn(
                "px-2.5 py-1 rounded-lg text-xs font-pixel flex items-center gap-1.5 transition-all",
                viewMode === 'list'
                  ? "bg-[#d97706] text-white shadow-sm font-bold"
                  : "text-[#8b5a2b] hover:text-[#5c3a21] hover:bg-black/5"
              )}
              title="Visualização em Lista Única centralizada"
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lista</span>
            </button>
          </div>
        </div>

        {/* Labels Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            onClick={() => setSelectedFilterLabel(null)}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 border",
              !selectedFilterLabel
                ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21]"
                : "bg-[#fdf6e3] text-[#8b5a2b] border-[#d5c4a1] hover:border-[#8b5a2b]"
            )}
          >
            Todas ({notes.length})
          </button>
          {PRESET_LABELS.map((lbl) => {
            const count = notes.filter(n => n.labels.includes(lbl)).length;
            return (
              <button
                key={lbl}
                onClick={() => setSelectedFilterLabel(selectedFilterLabel === lbl ? null : lbl)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 border flex items-center gap-1",
                  selectedFilterLabel === lbl
                    ? "bg-[#d97706] text-[#fff] border-[#b45309]"
                    : "bg-[#fdf6e3] text-[#5c3a21] border-[#d5c4a1] hover:border-[#d97706]"
                )}
              >
                <span>#{lbl}</span>
                {count > 0 && <span className="opacity-75 text-[10px]">({count})</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area: Creator + Masonry Grid */}
      <div className="flex-1 overflow-y-auto mt-4 pr-1 space-y-6">
        {/* EXPANDABLE QUICK NOTE CREATOR (Just like Google Keep) */}
        <div className="max-w-2xl mx-auto">
          {!isExpandedCreator ? (
            <div
              onClick={() => setIsExpandedCreator(true)}
              className="bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-2xl p-3.5 shadow-[4px_4px_0px_0px_rgba(139,90,43,0.2)] flex items-center justify-between cursor-pointer hover:shadow-[5px_5px_0px_0px_rgba(139,90,43,0.3)] transition-all"
            >
              <span className="text-sm font-bold text-[#8b5a2b]/70">
                Criar uma nota ou fichamento rápido...
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsChecklistMode(true);
                    setIsExpandedCreator(true);
                  }}
                  className="p-1.5 rounded-lg text-[#8b5a2b] hover:bg-[#ebdcc7] hover:text-[#5c3a21]"
                  title="Criar nova lista de verificação"
                >
                  <CheckSquare className="w-5 h-5" />
                </button>
                <div className="w-8 h-8 rounded-xl bg-[#fbbc04] text-[#78350f] border border-[#d97706] flex items-center justify-center font-bold">
                  <Plus className="w-5 h-5" />
                </div>
              </div>
            </div>
          ) : (
            /* Expanded Creator */
            <div 
              className="bg-[#fdf6e3] border-3 border-[#8b5a2b] rounded-2xl p-4 shadow-[6px_6px_0px_0px_rgba(139,90,43,0.25)] space-y-3 transition-all animate-fadeIn"
              style={{
                backgroundColor: KEEP_COLORS.find(c => c.id === creatorColor)?.bg || '#fdf6e3',
                borderColor: KEEP_COLORS.find(c => c.id === creatorColor)?.border || '#8b5a2b',
              }}
            >
              {/* Title & Pin */}
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  placeholder="Título da nota"
                  value={creatorTitle}
                  onChange={(e) => setCreatorTitle(e.target.value)}
                  className="w-full bg-transparent border-none text-sm sm:text-base font-bold text-[#5c3a21] placeholder-[#8b5a2b]/60 focus:outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setCreatorPinned(!creatorPinned)}
                  className={cn(
                    "p-1.5 rounded-lg transition-all",
                    creatorPinned ? "text-[#d97706] bg-black/5" : "text-[#8b5a2b] hover:bg-black/5"
                  )}
                  title={creatorPinned ? "Desafixar" : "Fixar no topo"}
                >
                  {creatorPinned ? <Pin className="w-4 h-4 fill-[#d97706]" /> : <Pin className="w-4 h-4" />}
                </button>
              </div>

              {/* Textarea OR Checklist items */}
              {!isChecklistMode ? (
                <textarea
                  rows={3}
                  placeholder="Escreva sua anotação ou insight teórico..."
                  value={creatorContent}
                  onChange={(e) => setCreatorContent(e.target.value)}
                  className="w-full bg-transparent border-none text-xs sm:text-sm font-medium text-[#5c3a21] placeholder-[#8b5a2b]/60 focus:outline-none resize-none leading-relaxed"
                />
              ) : (
                <div className="space-y-2">
                  {creatorChecklist.map((item) => (
                    <div key={item.id} className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setCreatorChecklist(creatorChecklist.map(ci => 
                            ci.id === item.id ? { ...ci, completed: !ci.completed } : ci
                          ));
                        }}
                      >
                        {item.completed ? (
                          <CheckSquare className="w-4 h-4 text-[#16a34a]" />
                        ) : (
                          <Square className="w-4 h-4 text-[#8b5a2b]" />
                        )}
                      </button>
                      <span className={cn("flex-1", item.completed && "line-through opacity-60")}>
                        {item.text}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCreatorChecklist(creatorChecklist.filter(ci => ci.id !== item.id));
                        }}
                        className="text-[#8b5a2b] hover:text-[#dc2626]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <div className="flex items-center gap-2 pt-1">
                    <Plus className="w-4 h-4 text-[#8b5a2b]" />
                    <input
                      type="text"
                      placeholder="Item da lista..."
                      value={newChecklistText}
                      onChange={(e) => setNewChecklistText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCreatorChecklistItem();
                        }
                      }}
                      className="w-full bg-transparent border-b border-[#8b5a2b]/40 text-xs font-medium text-[#5c3a21] placeholder-[#8b5a2b]/60 focus:outline-none pb-0.5"
                    />
                    <button
                      type="button"
                      onClick={handleAddCreatorChecklistItem}
                      className="px-2 py-0.5 bg-[#8b5a2b] text-[#fdf6e3] rounded text-[10px] font-bold"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>
              )}

              {/* Labels Picker */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <Tag className="w-3 h-3 text-[#8b5a2b] shrink-0" />
                {PRESET_LABELS.map((lbl) => {
                  const isSelected = creatorLabels.includes(lbl);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          setCreatorLabels(creatorLabels.filter(l => l !== lbl));
                        } else {
                          setCreatorLabels([...creatorLabels, lbl]);
                        }
                      }}
                      className={cn(
                        "text-[10px] px-2 py-0.5 rounded-full font-bold transition-all border",
                        isSelected
                          ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21]"
                          : "bg-black/5 text-[#5c3a21] border-transparent hover:border-[#8b5a2b]"
                      )}
                    >
                      #{lbl}
                    </button>
                  );
                })}
              </div>

              {/* Footer Toolbars: Colors & Action */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/10">
                <div className="flex items-center gap-1">
                  {/* Color Swatches */}
                  {KEEP_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCreatorColor(c.id)}
                      title={c.name}
                      style={{ backgroundColor: c.bg }}
                      className={cn(
                        "w-5 h-5 rounded-full border transition-all",
                        creatorColor === c.id ? "ring-2 ring-[#5c3a21] scale-110" : "border-black/20 hover:scale-105"
                      )}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => setIsChecklistMode(!isChecklistMode)}
                    className={cn(
                      "p-1.5 rounded-lg text-xs ml-2 font-bold flex items-center gap-1 transition-all",
                      isChecklistMode ? "bg-[#d97706] text-white" : "text-[#8b5a2b] hover:bg-black/5"
                    )}
                    title="Alternar entre texto e lista de tarefas"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span className="text-[10px]">{isChecklistMode ? 'Checklist' : 'Texto'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsExpandedCreator(false);
                      setIsChecklistMode(false);
                    }}
                    className="px-3 py-1.5 text-xs font-bold text-[#8b5a2b] hover:text-[#5c3a21]"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateNote}
                    className="px-4 py-1.5 bg-[#4a7c59] text-white rounded-xl text-xs font-pixel shadow-[2px_2px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[1px] active:shadow-none"
                  >
                    CONCLUÍDO
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-[#8b5a2b]">
            <Loader2 className="w-8 h-8 animate-spin mb-3 text-[#d97706]" />
            <span className="text-xs font-pixel">SINCRONIZANDO NOTAS GOOGLE KEEP...</span>
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="text-center py-16 px-4 text-[#8b5a2b]">
            <StickyNote className="w-12 h-12 mx-auto mb-3 opacity-40 text-[#d97706]" />
            <p className="font-pixel text-base text-[#5c3a21] mb-1">Nenhuma nota encontrada</p>
            <p className="text-xs max-w-sm mx-auto mb-4">
              {searchQuery || selectedFilterLabel
                ? 'Nenhuma anotação corresponde aos filtros aplicados.'
                : 'Crie seu primeiro post-it acima para registrar ideias, fontes iconográficas ou listas da tese.'}
            </p>
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedFilterLabel(null);
                }}
                className="text-xs font-bold text-[#d97706] underline"
              >
                Limpar filtros de busca
              </button>
            )}
          </div>
        ) : (
          /* Cards Grid / Masonry Layout */
          <div className="space-y-6">
            {/* PINNED NOTES SECTION */}
            {pinnedNotes.length > 0 && (
              <div>
                <h2 className="text-xs font-pixel text-[#8b5a2b] uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5 fill-[#d97706] text-[#d97706]" />
                  <span>Fixadas ({pinnedNotes.length})</span>
                </h2>
                <div
                  className={
                    viewMode === 'masonry'
                      ? "columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 [column-fill:_balance]"
                      : "max-w-2xl mx-auto space-y-4"
                  }
                >
                  {pinnedNotes.map((note) => (
                    <div
                      key={note.id}
                      className={viewMode === 'masonry' ? "break-inside-avoid inline-block w-full mb-4" : ""}
                    >
                      <NoteCard
                        note={note}
                        onClick={() => setEditingNote(note)}
                        onTogglePin={() => handleTogglePin(note)}
                        onToggleChecklist={(itemId) => handleToggleChecklistItem(note, itemId)}
                        onDelete={() => setDocToDelete(note)}
                        onCopyToKeep={() => handleCopyToKeep(note)}
                        onExportDoc={() => handleExportToGoogleDoc(note)}
                        isExporting={isExportingDocId === note.id}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* OTHER NOTES SECTION */}
            {otherNotes.length > 0 && (
              <div>
                {pinnedNotes.length > 0 && (
                  <h2 className="text-xs font-pixel text-[#8b5a2b] uppercase tracking-wider mb-3">
                    Outras Notas ({otherNotes.length})
                  </h2>
                )}
                <div
                  className={
                    viewMode === 'masonry'
                      ? "columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 [column-fill:_balance]"
                      : "max-w-2xl mx-auto space-y-4"
                  }
                >
                  {otherNotes.map((note) => (
                    <div
                      key={note.id}
                      className={viewMode === 'masonry' ? "break-inside-avoid inline-block w-full mb-4" : ""}
                    >
                      <NoteCard
                        note={note}
                        onClick={() => setEditingNote(note)}
                        onTogglePin={() => handleTogglePin(note)}
                        onToggleChecklist={(itemId) => handleToggleChecklistItem(note, itemId)}
                        onDelete={() => setDocToDelete(note)}
                        onCopyToKeep={() => handleCopyToKeep(note)}
                        onExportDoc={() => handleExportToGoogleDoc(note)}
                        isExporting={isExportingDocId === note.id}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* EDITING NOTE MODAL */}
      {editingNote && (
        <EditNoteModal
          note={editingNote}
          onClose={() => setEditingNote(null)}
          onSave={handleUpdateNote}
          onDelete={() => {
            const toDel = editingNote;
            setEditingNote(null);
            setDocToDelete(toDel);
          }}
          onCopyToKeep={() => handleCopyToKeep(editingNote)}
          onExportDoc={() => handleExportToGoogleDoc(editingNote)}
          isExporting={isExportingDocId === editingNote.id}
        />
      )}

      {/* CONFIRMATION MODAL FOR DELETING NOTE */}
      {noteToDelete && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-[#fdf6e3] border-4 border-[#c84b31] rounded-2xl max-w-sm w-full p-5 shadow-[8px_8px_0px_0px_rgba(200,75,49,0.3)]">
            <h3 className="text-base font-pixel text-[#c84b31] uppercase mb-2">Excluir Nota?</h3>
            <p className="text-xs text-[#8b5a2b] mb-4">
              Você tem certeza que deseja excluir a nota <strong>"{noteToDelete.title || 'Sem título'}"</strong>? Esta ação não pode ser desfeita.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDocToDelete(null)}
                className="px-3 py-1.5 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl text-xs font-bold text-[#5c3a21] hover:bg-[#ebdcc7]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 bg-[#c84b31] text-white border-2 border-[#8a3322] rounded-xl text-xs font-pixel shadow-[2px_2px_0px_0px_#8a3322] hover:bg-[#b03a22]"
              >
                EXCLUIR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// NOTE CARD COMPONENT
interface NoteCardProps {
  note: KeepNote;
  onClick: () => void;
  onTogglePin: () => void;
  onToggleChecklist: (itemId: string) => void;
  onDelete: () => void;
  onCopyToKeep: () => void;
  onExportDoc: () => void;
  isExporting: boolean;
}

function NoteCard({
  note,
  onClick,
  onTogglePin,
  onToggleChecklist,
  onDelete,
  onCopyToKeep,
  onExportDoc,
  isExporting,
}: NoteCardProps) {
  const colorConfig = KEEP_COLORS.find(c => c.id === note.color) || KEEP_COLORS[0];

  return (
    <div
      onClick={onClick}
      className="w-full rounded-2xl p-4 border-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,0.1)] flex flex-col justify-between transition-all hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,0.18)] hover:-translate-y-0.5 group cursor-pointer"
      style={{
        backgroundColor: colorConfig.bg,
        borderColor: colorConfig.border,
      }}
    >
      <div>
        {/* Top Bar: Title & Pin */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 
            className="text-xs sm:text-sm font-bold leading-snug break-words tracking-tight"
            style={{ color: colorConfig.text }}
          >
            {note.title || 'Sem título'}
          </h3>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin();
            }}
            className={cn(
              "p-1 rounded-lg transition-all shrink-0",
              note.pinned ? "text-[#d97706] opacity-100" : "text-[#8b5a2b] opacity-0 group-hover:opacity-100 hover:bg-black/5"
            )}
            title={note.pinned ? "Desafixar" : "Fixar"}
          >
            <Pin className={cn("w-3.5 h-3.5", note.pinned && "fill-[#d97706]")} />
          </button>
        </div>

        {/* Content (auto-sizes height for masonry) */}
        {note.content && (
          <p className="text-xs text-[#5c3a21] leading-relaxed whitespace-pre-line mb-3 font-medium break-words">
            {note.content}
          </p>
        )}

        {/* Checklist */}
        {note.checklist?.length > 0 && (
          <div className="space-y-1.5 mb-3">
            {note.checklist.map((item) => (
              <div
                key={item.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleChecklist(item.id);
                }}
                className="flex items-start gap-2 text-xs cursor-pointer select-none group/item"
              >
                <div className="mt-0.5 shrink-0">
                  {item.completed ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[#16a34a]" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[#8b5a2b]" />
                  )}
                </div>
                <span className={cn("leading-tight break-words text-[#5c3a21]", item.completed && "line-through opacity-50")}>
                  {item.text}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Labels / Tags */}
        {note.labels?.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap mb-3">
            {note.labels.map((lbl) => (
              <span
                key={lbl}
                className="text-[9px] px-1.5 py-0.5 rounded-md font-bold bg-black/5 text-[#5c3a21]"
              >
                #{lbl}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Card Action Bar */}
      <div className="flex items-center justify-between pt-2 mt-2 border-t border-black/10 text-[10px] text-[#8b5a2b]">
        <span>
          {note.createdAt?.toDate ? note.createdAt.toDate().toLocaleDateString('pt-BR') : 'Hoje'}
        </span>

        <div className="flex items-center gap-1">
          {/* Export to Google Docs */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExportDoc();
            }}
            disabled={isExporting}
            className="p-1.5 rounded-lg text-[#5c3a21] hover:bg-black/5 transition-all"
            title="Exportar esta nota para o Google Docs"
          >
            {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
          </button>

          {/* Send to Google Keep */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCopyToKeep();
            }}
            className="p-1.5 rounded-lg text-[#d97706] hover:bg-black/5 transition-all"
            title="Copiar e abrir no Google Keep Oficial"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          {/* Delete */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1.5 rounded-lg text-[#c84b31] hover:bg-black/5 transition-all"
            title="Excluir nota"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// EDIT NOTE MODAL COMPONENT (Google Keep style in-place expansion/modal)
interface EditNoteModalProps {
  note: KeepNote;
  onClose: () => void;
  onSave: (updatedNote: KeepNote) => void;
  onDelete: () => void;
  onCopyToKeep: () => void;
  onExportDoc: () => void;
  isExporting: boolean;
}

function EditNoteModal({
  note,
  onClose,
  onSave,
  onDelete,
  onCopyToKeep,
  onExportDoc,
  isExporting,
}: EditNoteModalProps) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [color, setColor] = useState(note.color);
  const [pinned, setPinned] = useState(note.pinned);
  const [checklist, setChecklist] = useState<KeepChecklistItem[]>(note.checklist || []);
  const [labels, setLabels] = useState<string[]>(note.labels || []);
  const [newChecklistText, setNewChecklistText] = useState('');
  const [isChecklistMode, setIsChecklistMode] = useState(checklist.length > 0);

  const colorConfig = KEEP_COLORS.find(c => c.id === color) || KEEP_COLORS[0];

  const handleAddChecklistItem = () => {
    if (!newChecklistText.trim()) return;
    setChecklist([
      ...checklist,
      { id: Date.now().toString(), text: newChecklistText.trim(), completed: false }
    ]);
    setNewChecklistText('');
  };

  const handleSave = () => {
    onSave({
      ...note,
      title: title.trim(),
      content: content.trim(),
      color,
      pinned,
      checklist,
      labels,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-fadeIn">
      <div 
        className="w-full max-w-xl rounded-2xl p-5 border-3 shadow-[8px_8px_0px_0px_rgba(0,0,0,0.25)] space-y-4 max-h-[90vh] flex flex-col"
        style={{
          backgroundColor: colorConfig.bg,
          borderColor: colorConfig.border,
        }}
      >
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <input
            type="text"
            placeholder="Título da nota"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-transparent border-none text-base sm:text-lg font-bold text-[#5c3a21] placeholder-[#8b5a2b]/60 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setPinned(!pinned)}
            className={cn(
              "p-2 rounded-lg transition-all shrink-0",
              pinned ? "text-[#d97706] bg-black/5" : "text-[#8b5a2b] hover:bg-black/5"
            )}
            title={pinned ? "Desafixar" : "Fixar"}
          >
            <Pin className={cn("w-4 h-4", pinned && "fill-[#d97706]")} />
          </button>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-3">
          {/* Text Area */}
          <textarea
            rows={5}
            placeholder="Escreva sua anotação ou insight..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full bg-transparent border-none text-xs sm:text-sm font-medium text-[#5c3a21] placeholder-[#8b5a2b]/60 focus:outline-none resize-none leading-relaxed"
          />

          {/* Checklist Items */}
          {isChecklistMode && (
            <div className="space-y-2 pt-2 border-t border-black/10">
              <p className="text-[11px] font-bold text-[#8b5a2b] uppercase tracking-wider">Itens da Lista:</p>
              {checklist.map((item) => (
                <div key={item.id} className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setChecklist(checklist.map(ci => 
                        ci.id === item.id ? { ...ci, completed: !ci.completed } : ci
                      ));
                    }}
                  >
                    {item.completed ? (
                      <CheckSquare className="w-4 h-4 text-[#16a34a]" />
                    ) : (
                      <Square className="w-4 h-4 text-[#8b5a2b]" />
                    )}
                  </button>
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => {
                      const newText = e.target.value;
                      setChecklist(checklist.map(ci => 
                        ci.id === item.id ? { ...ci, text: newText } : ci
                      ));
                    }}
                    className={cn(
                      "flex-1 bg-transparent border-none focus:outline-none text-xs text-[#5c3a21]",
                      item.completed && "line-through opacity-60"
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setChecklist(checklist.filter(ci => ci.id !== item.id));
                    }}
                    className="text-[#8b5a2b] hover:text-[#dc2626]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <div className="flex items-center gap-2 pt-1">
                <Plus className="w-4 h-4 text-[#8b5a2b]" />
                <input
                  type="text"
                  placeholder="Adicionar item..."
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddChecklistItem();
                    }
                  }}
                  className="w-full bg-transparent border-b border-[#8b5a2b]/40 text-xs font-medium text-[#5c3a21] placeholder-[#8b5a2b]/60 focus:outline-none pb-0.5"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="px-2.5 py-1 bg-[#8b5a2b] text-[#fdf6e3] rounded text-[11px] font-bold"
                >
                  Adicionar
                </button>
              </div>
            </div>
          )}

          {/* Tag Selector */}
          <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-black/10">
            <Tag className="w-3.5 h-3.5 text-[#8b5a2b] shrink-0" />
            {PRESET_LABELS.map((lbl) => {
              const isSelected = labels.includes(lbl);
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      setLabels(labels.filter(l => l !== lbl));
                    } else {
                      setLabels([...labels, lbl]);
                    }
                  }}
                  className={cn(
                    "text-[10px] px-2 py-0.5 rounded-full font-bold transition-all border",
                    isSelected
                      ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21]"
                      : "bg-black/5 text-[#5c3a21] border-transparent hover:border-[#8b5a2b]"
                  )}
                >
                  #{lbl}
                </button>
              );
            })}
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-black/10 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Color swatches */}
            {KEEP_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColor(c.id)}
                title={c.name}
                style={{ backgroundColor: c.bg }}
                className={cn(
                  "w-5 h-5 rounded-full border transition-all",
                  color === c.id ? "ring-2 ring-[#5c3a21] scale-110" : "border-black/20 hover:scale-105"
                )}
              />
            ))}

            <button
              type="button"
              onClick={() => setIsChecklistMode(!isChecklistMode)}
              className={cn(
                "p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ml-1 transition-all",
                isChecklistMode ? "bg-[#d97706] text-white" : "text-[#8b5a2b] hover:bg-black/5"
              )}
              title="Alternar lista de tarefas"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span className="text-[10px]">Lista</span>
            </button>

            {/* Google Keep & Docs shortcuts */}
            <button
              type="button"
              onClick={onExportDoc}
              disabled={isExporting}
              className="p-1.5 rounded-lg text-[#5c3a21] hover:bg-black/5 transition-all ml-1"
              title="Exportar para Google Docs"
            >
              {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onCopyToKeep}
              className="p-1.5 rounded-lg text-[#d97706] hover:bg-black/5 transition-all"
              title="Copiar para o Google Keep Oficial"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 rounded-lg text-[#c84b31] hover:bg-black/5 transition-all"
              title="Excluir nota"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-bold text-[#8b5a2b] hover:text-[#5c3a21]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 bg-[#4a7c59] text-white rounded-xl text-xs font-pixel shadow-[2px_2px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[1px] active:shadow-none font-bold"
            >
              SALVAR
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

