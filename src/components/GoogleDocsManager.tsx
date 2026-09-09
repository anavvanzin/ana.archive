import React, { useState, useEffect } from 'react';
import { useAuth } from '../lib/AuthContext';
import { 
  listGoogleDocs, 
  getGoogleDoc, 
  createGoogleDoc, 
  appendContentToGoogleDoc, 
  deleteGoogleDoc, 
  GoogleDocSummary, 
  GoogleDocDetail 
} from '../lib/googleDocs';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { 
  FileText, 
  Plus, 
  ExternalLink, 
  Search, 
  RefreshCw, 
  Trash2, 
  Download, 
  Upload, 
  Loader2, 
  CheckCircle2, 
  AlertCircle, 
  BookOpen, 
  FilePlus, 
  Copy, 
  Check, 
  Edit3, 
  ShieldAlert,
  ArrowRight
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import Markdown from 'react-markdown';

export function GoogleDocsManager() {
  const { user, accessToken, hasWorkspaceAccess, isSigningIn, requestWorkspaceAccess } = useAuth();
  
  const [docs, setDocs] = useState<GoogleDocSummary[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Selected Doc for Reading
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedDocDetail, setSelectedDocDetail] = useState<GoogleDocDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<'blank' | 'chapter' | 'iconography' | 'field_note'>('chapter');
  const [isCreating, setIsCreating] = useState(false);

  // Append Modal (Mutating operation)
  const [isAppendOpen, setIsAppendOpen] = useState(false);
  const [appendContent, setAppendContent] = useState('');
  const [isAppending, setIsAppending] = useState(false);

  // Delete Confirmation Modal (Destructive operation)
  const [docToDelete, setDocToDelete] = useState<GoogleDocSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Import to Knowledge Base state
  const [isImporting, setIsImporting] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadDocuments = async (token = accessToken, query = searchQuery) => {
    if (!token) return;
    setIsLoadingList(true);
    setErrorMessage(null);
    try {
      const list = await listGoogleDocs(token, query);
      setDocs(list);
    } catch (err: any) {
      console.error('Error loading Google Docs:', err);
      setErrorMessage(err.message || 'Falha ao buscar documentos do Google Drive.');
    } finally {
      setIsLoadingList(false);
    }
  };

  useEffect(() => {
    if (accessToken) {
      loadDocuments(accessToken);
    }
  }, [accessToken]);

  const handleConnect = async () => {
    try {
      setErrorMessage(null);
      const token = await requestWorkspaceAccess();
      if (token) {
        showToast('Conectado ao Google Docs com sucesso!');
        loadDocuments(token);
      }
    } catch (err: any) {
      console.error('Connection error:', err);
      setErrorMessage(err?.message || 'Não foi possível conectar ao Google Workspace.');
    }
  };

  const handleSelectDoc = async (docId: string) => {
    if (!accessToken) return;
    setSelectedDocId(docId);
    setIsLoadingDetail(true);
    setErrorMessage(null);
    try {
      const detail = await getGoogleDoc(accessToken, docId);
      setSelectedDocDetail(detail);
    } catch (err: any) {
      console.error('Error reading Google Doc:', err);
      setErrorMessage(err.message || 'Erro ao carregar conteúdo do documento.');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !newTitle.trim()) return;

    setIsCreating(true);
    try {
      let initialText = '';
      if (selectedTemplate === 'chapter') {
        initialText = `# ${newTitle.trim()}\n\n## 1. Introdução Teórica\nContextualização do problema e problematização do contrato sexual visual.\n\n## 2. Metodologia Iconográfica\nAnálise baseada nos painéis do Atlas Mnemosyne e nos regimes de visibilidade jurídica.\n\n## 3. Análise das Fontes e Gravuras\nExame documental e iconológico das representações femininas de Estado.\n\n## 4. Considerações Finais\nSíntese dos achados de pesquisa e desdobramentos críticos.\n`;
      } else if (selectedTemplate === 'iconography') {
        initialText = `# Ficha Iconográfica: ${newTitle.trim()}\n\n**Data da Análise:** ${new Date().toLocaleDateString('pt-BR')}\n**Corpus ID:** \n**Painel Mnemosyne:** \n**Regime:** \n\n### Descrição Pré-iconográfica\nElementos visuais primários, cores, linhas e figuras identificáveis.\n\n### Análise Iconográfica\nTemas convencionais, alegorias da Justiça e símbolos do Estado.\n\n### Interpretação Iconológica\nSentido intrínseco, ideologias de gênero e pactos fundacionais representados.\n`;
      } else if (selectedTemplate === 'field_note') {
        initialText = `# Nota Teórica & Campo: ${newTitle.trim()}\n\n**Data:** ${new Date().toLocaleDateString('pt-BR')}\n**Pesquisador:** ${user?.displayName || 'Doutorando'}\n\n### Observação Central\n\n\n### Conceitos Articulados\n* Feminilidade de Estado\n* Contrato Sexual Visual\n\n### Próximos Passos na Escrita\n`;
      }

      const created = await createGoogleDoc(accessToken, newTitle.trim(), initialText);
      setIsCreateOpen(false);
      setNewTitle('');
      showToast(`Documento "${created.title}" criado no Google Docs!`);
      await loadDocuments(accessToken);
      handleSelectDoc(created.documentId);
    } catch (err: any) {
      console.error('Error creating Google Doc:', err);
      setErrorMessage(err.message || 'Erro ao criar documento.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmAppend = async () => {
    if (!accessToken || !selectedDocId || !appendContent.trim()) return;

    setIsAppending(true);
    try {
      await appendContentToGoogleDoc(accessToken, selectedDocId, appendContent.trim());
      setIsAppendOpen(false);
      setAppendContent('');
      showToast('Conteúdo adicionado ao Google Doc com sucesso!');
      // Reload detail
      handleSelectDoc(selectedDocId);
    } catch (err: any) {
      console.error('Error appending to Google Doc:', err);
      setErrorMessage(err.message || 'Erro ao anexar conteúdo.');
    } finally {
      setIsAppending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!accessToken || !docToDelete) return;

    setIsDeleting(true);
    try {
      await deleteGoogleDoc(accessToken, docToDelete.id);
      showToast(`Documento "${docToDelete.name}" excluído com sucesso.`);
      if (selectedDocId === docToDelete.id) {
        setSelectedDocId(null);
        setSelectedDocDetail(null);
      }
      setDocToDelete(null);
      await loadDocuments(accessToken);
    } catch (err: any) {
      console.error('Error deleting Google Doc:', err);
      setErrorMessage(err.message || 'Erro ao excluir o documento.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleImportToKnowledgeBase = async () => {
    if (!user || !selectedDocDetail) return;
    setIsImporting(true);
    try {
      const docRef = collection(db, 'users', user.uid, 'documents');
      await addDoc(docRef, {
        title: `[GDocs] ${selectedDocDetail.title}`,
        content: selectedDocDetail.plainText,
        source: 'Google Docs',
        sourceId: selectedDocDetail.documentId,
        createdAt: serverTimestamp(),
      });
      showToast('Documento importado para sua Base de Conhecimento!');
    } catch (err: any) {
      console.error('Error importing to Knowledge Base:', err);
      setErrorMessage('Falha ao importar documento para a Base de Conhecimento.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleCopyText = () => {
    if (!selectedDocDetail?.plainText) return;
    navigator.clipboard.writeText(selectedDocDetail.plainText);
    setIsCopied(true);
    showToast('Texto copiado para a área de transferência!');
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#e9dcc9] p-4 sm:p-6 overflow-hidden">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-[#4a7c59] text-[#fdf6e3] px-5 py-3 rounded-xl border-2 border-[#2d4a35] shadow-[4px_4px_0px_0px_#2d4a35] font-pixel text-sm flex items-center gap-3 animate-bounce">
          <CheckCircle2 className="w-5 h-5 text-[#fdf6e3]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b-4 border-[#8b5a2b] shrink-0">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#4285f4] text-white border-2 border-[#2a56c6] flex items-center justify-center shadow-[2px_2px_0px_0px_rgba(0,0,0,0.15)]">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-pixel text-[#5c3a21] uppercase tracking-wide">
                GOOGLE DOCS INTEGRATION
              </h1>
              <p className="text-xs sm:text-sm text-[#8b5a2b] font-medium">
                Redação acadêmica sincronizada, leitura e exportação de capítulos e notas
              </p>
            </div>
          </div>
        </div>

        {/* Auth / Action Button */}
        <div className="flex items-center gap-2 flex-wrap">
          {hasWorkspaceAccess ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-2 bg-[#fdf6e3] border-2 border-[#4a7c59] rounded-xl text-xs font-bold text-[#4a7c59] shadow-[2px_2px_0px_0px_rgba(74,124,89,0.3)]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#4a7c59] animate-pulse"></span>
                <span>Conectado ao Google Drive & Docs</span>
              </div>
              <button
                onClick={() => loadDocuments()}
                disabled={isLoadingList}
                title="Recarregar documentos do Google Drive"
                className="p-2.5 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl text-[#5c3a21] hover:bg-[#ebdcc7] shadow-[2px_2px_0px_0px_rgba(139,90,43,0.3)] active:translate-y-[2px] active:shadow-none transition-all disabled:opacity-50"
              >
                <RefreshCw className={cn("w-4 h-4", isLoadingList && "animate-spin")} />
              </button>
              <button
                onClick={() => setIsCreateOpen(true)}
                className="flex items-center gap-2 bg-[#4a7c59] text-[#fdf6e3] border-2 border-[#2d4a35] rounded-xl px-4 py-2 text-sm font-pixel shadow-[3px_3px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[2px] active:shadow-none transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>NOVO DOCUMENTO</span>
              </button>
            </div>
          ) : (
            <button
              onClick={handleConnect}
              disabled={isSigningIn}
              className="flex items-center gap-3 bg-[#fdf6e3] text-[#5c3a21] border-2 border-[#8b5a2b] rounded-xl px-4 py-2.5 text-sm font-bold shadow-[3px_3px_0px_0px_rgba(139,90,43,0.3)] hover:bg-[#fff] active:translate-y-[2px] active:shadow-none transition-all disabled:opacity-50"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#4285f4]" />
                  <span>Autorizando Workspace...</span>
                </>
              ) : (
                <>
                  <svg className="w-5 h-5" viewBox="0 0 48 48">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  <span>Conectar ao Google Docs & Drive</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Error Notice */}
      {errorMessage && (
        <div className="mt-4 p-3 bg-[#c84b31]/10 border-2 border-[#c84b31] rounded-xl text-[#c84b31] text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-[#c84b31] hover:underline">
            Fechar
          </button>
        </div>
      )}

      {/* Main Workspace Layout */}
      {!hasWorkspaceAccess ? (
        /* Not Connected Landing State */
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-2xl p-8 shadow-[8px_8px_0px_0px_rgba(139,90,43,0.3)] text-center">
            <div className="w-16 h-16 bg-[#4285f4]/15 rounded-2xl border-2 border-[#4285f4] flex items-center justify-center mx-auto mb-5 text-[#4285f4]">
              <FileText className="w-9 h-9" />
            </div>
            <h2 className="text-2xl font-pixel text-[#5c3a21] uppercase mb-3">
              INTEGRE SUA TESE AO GOOGLE DOCS
            </h2>
            <p className="text-sm text-[#8b5a2b] leading-relaxed mb-6">
              Acesse e edite seus capítulos, fichamentos e notas de pesquisa diretamente no Google Docs. Sincronize com a Base de Conhecimento e o Atlas Mnemosyne com permissão direta da sua conta Google.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 text-left">
              <div className="bg-[#ebdcc7] p-3 rounded-xl border-2 border-[#d5c4a1]">
                <p className="text-xs font-bold text-[#5c3a21] flex items-center gap-1.5 mb-1">
                  <Check className="w-3.5 h-3.5 text-[#4a7c59]" /> Criação & Modelos ABNT
                </p>
                <p className="text-[11px] text-[#8b5a2b]">Gere capítulos com estrutura formal e notas com um clique.</p>
              </div>
              <div className="bg-[#ebdcc7] p-3 rounded-xl border-2 border-[#d5c4a1]">
                <p className="text-xs font-bold text-[#5c3a21] flex items-center gap-1.5 mb-1">
                  <Check className="w-3.5 h-3.5 text-[#4a7c59]" /> Importação & Síntese
                </p>
                <p className="text-[11px] text-[#8b5a2b]">Traga rascunhos para alimentar a IA e o simulador de banca.</p>
              </div>
            </div>

            <button
              onClick={handleConnect}
              disabled={isSigningIn}
              className="w-full flex items-center justify-center gap-3 bg-[#4285f4] text-white border-2 border-[#1f5acc] rounded-xl px-6 py-3.5 font-pixel text-base shadow-[4px_4px_0px_0px_#1f5acc] hover:bg-[#3367d6] active:translate-y-[2px] active:shadow-none transition-all disabled:opacity-50"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>AUTORIZANDO...</span>
                </>
              ) : (
                <>
                  <FileText className="w-5 h-5" />
                  <span>CONECTAR COM GOOGLE DOCS</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Connected Two-Column Explorer */
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5 overflow-hidden">
          {/* Left Column: Documents List */}
          <div className="lg:col-span-5 flex flex-col bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-2xl shadow-[6px_6px_0px_0px_rgba(139,90,43,0.2)] overflow-hidden">
            <div className="p-4 border-b-2 border-[#8b5a2b] bg-[#f7eed6]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8b5a2b] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Pesquisar documentos no Google Drive..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadDocuments(accessToken, searchQuery)}
                  className="w-full bg-[#fff] border-2 border-[#8b5a2b] rounded-xl pl-9 pr-3 py-2 text-xs font-bold text-[#5c3a21] placeholder-[#8b5a2b]/60 focus:outline-none focus:border-[#4a7c59]"
                />
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {isLoadingList ? (
                <div className="flex flex-col items-center justify-center py-16 text-[#8b5a2b]">
                  <Loader2 className="w-8 h-8 animate-spin mb-2" />
                  <span className="text-xs font-pixel">CARREGANDO SEUS DOCUMENTOS...</span>
                </div>
              ) : docs.length === 0 ? (
                <div className="text-center py-12 px-4 text-[#8b5a2b]">
                  <FileText className="w-10 h-10 mx-auto mb-2 opacity-40" />
                  <p className="font-pixel text-sm mb-1">Nenhum documento encontrado</p>
                  <p className="text-xs text-[#8b5a2b]/80 mb-4">Crie um novo documento no botão acima para começar.</p>
                  <button
                    onClick={() => setIsCreateOpen(true)}
                    className="inline-flex items-center gap-2 bg-[#4a7c59] text-white px-4 py-2 rounded-xl text-xs font-pixel border-2 border-[#2d4a35]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Criar Primeiro Documento
                  </button>
                </div>
              ) : (
                docs.map((item) => {
                  const isSelected = selectedDocId === item.id;
                  const formattedDate = item.modifiedTime
                    ? new Date(item.modifiedTime).toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Recente';

                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectDoc(item.id)}
                      className={cn(
                        "p-3.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col gap-2",
                        isSelected
                          ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21] shadow-[3px_3px_0px_0px_#5c3a21]"
                          : "bg-[#fff] text-[#5c3a21] border-[#d5c4a1] hover:border-[#8b5a2b] hover:shadow-[2px_2px_0px_0px_rgba(139,90,43,0.2)]"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileText className={cn("w-4 h-4 shrink-0 mt-0.5", isSelected ? "text-[#fdf6e3]" : "text-[#4285f4]")} />
                          <div className="min-w-0">
                            <h3 className="text-xs font-bold truncate tracking-tight">{item.name}</h3>
                            <p className={cn("text-[10px] mt-0.5 font-medium", isSelected ? "text-[#fdf6e3]/80" : "text-[#8b5a2b]")}>
                              Modificado: {formattedDate}
                            </p>
                          </div>
                        </div>

                        {/* Direct Drive link and Delete icon */}
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <a
                            href={item.webViewLink || `https://docs.google.com/document/d/${item.id}/edit`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Abrir no Google Docs"
                            className={cn(
                              "p-1.5 rounded-lg border transition-all",
                              isSelected
                                ? "bg-[#5c3a21] text-[#fdf6e3] border-[#3a2515] hover:bg-[#4a2e1b]"
                                : "bg-[#fdf6e3] text-[#5c3a21] border-[#8b5a2b] hover:bg-[#ebdcc7]"
                            )}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            onClick={() => setDocToDelete(item)}
                            title="Excluir documento do Drive"
                            className={cn(
                              "p-1.5 rounded-lg border transition-all",
                              isSelected
                                ? "bg-[#c84b31] text-[#fdf6e3] border-[#8a3322] hover:bg-[#b03a22]"
                                : "bg-[#fdf6e3] text-[#c84b31] border-[#c84b31] hover:bg-[#c84b31]/10"
                            )}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Document Reader & In-App Workspace */}
          <div className="lg:col-span-7 flex flex-col bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-2xl shadow-[6px_6px_0px_0px_rgba(139,90,43,0.2)] overflow-hidden">
            {isLoadingDetail ? (
              <div className="flex-1 flex flex-col items-center justify-center text-[#8b5a2b]">
                <Loader2 className="w-10 h-10 animate-spin mb-3 text-[#4285f4]" />
                <p className="font-pixel text-sm">LENDO E FORMATANDO GOOGLE DOC...</p>
              </div>
            ) : selectedDocDetail ? (
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Document Action Top Header */}
                <div className="p-4 border-b-2 border-[#8b5a2b] bg-[#f7eed6] flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#5c3a21] truncate flex items-center gap-2">
                      <FileText className="w-5 h-5 text-[#4285f4] shrink-0" />
                      {selectedDocDetail.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={handleCopyText}
                      className="flex items-center gap-1.5 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl px-3 py-1.5 text-xs font-bold text-[#5c3a21] hover:bg-[#fff] active:translate-y-[1px]"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5 text-[#4a7c59]" /> : <Copy className="w-3.5 h-3.5 text-[#8b5a2b]" />}
                      <span>{isCopied ? 'Copiado!' : 'Copiar'}</span>
                    </button>

                    <button
                      onClick={handleImportToKnowledgeBase}
                      disabled={isImporting}
                      className="flex items-center gap-1.5 bg-[#ebdcc7] border-2 border-[#8b5a2b] rounded-xl px-3 py-1.5 text-xs font-bold text-[#5c3a21] hover:bg-[#dfcdb5] active:translate-y-[1px] disabled:opacity-50"
                      title="Salvar cópia na Base de Conhecimento interna"
                    >
                      {isImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5 text-[#8b5a2b]" />}
                      <span>Importar para Base</span>
                    </button>

                    <button
                      onClick={() => setIsAppendOpen(true)}
                      className="flex items-center gap-1.5 bg-[#4a7c59] text-[#fdf6e3] border-2 border-[#2d4a35] rounded-xl px-3 py-1.5 text-xs font-pixel shadow-[2px_2px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[1px] active:shadow-none"
                      title="Adicionar anotação ao final deste Google Doc"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Anexar Nota</span>
                    </button>

                    <a
                      href={selectedDocDetail.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 bg-[#4285f4] text-white border-2 border-[#1f5acc] rounded-xl px-3 py-1.5 text-xs font-pixel shadow-[2px_2px_0px_0px_#1f5acc] hover:bg-[#3367d6] active:translate-y-[1px] active:shadow-none"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Abrir no GDocs</span>
                    </a>
                  </div>
                </div>

                {/* Document Body Reader */}
                <div className="flex-1 p-6 overflow-y-auto bg-[#fff] text-[#2c1810]">
                  {selectedDocDetail.plainText ? (
                    <article className="prose max-w-none text-sm leading-relaxed">
                      <Markdown>{selectedDocDetail.plainText}</Markdown>
                    </article>
                  ) : (
                    <div className="text-center py-12 text-[#8b5a2b]">
                      <p className="italic text-xs">Este documento está vazio ou contém apenas imagens não textuais.</p>
                      <button
                        onClick={() => setIsAppendOpen(true)}
                        className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-[#4a7c59] underline"
                      >
                        Escrever ou anexar anotação agora
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* No Doc Selected State */
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#8b5a2b]">
                <div className="w-16 h-16 bg-[#ebdcc7] rounded-2xl border-2 border-[#d5c4a1] flex items-center justify-center mb-4 text-[#8b5a2b]">
                  <BookOpen className="w-8 h-8" />
                </div>
                <h3 className="font-pixel text-lg text-[#5c3a21] mb-2">SELECIONE UM DOCUMENTO</h3>
                <p className="text-xs text-[#8b5a2b] max-w-sm mb-6">
                  Escolha um arquivo do Google Docs na lista à esquerda para visualizar seu conteúdo, importar para a tese ou enriquecer com novas anotações.
                </p>
                <button
                  onClick={() => setIsCreateOpen(true)}
                  className="inline-flex items-center gap-2 bg-[#4a7c59] text-[#fdf6e3] border-2 border-[#2d4a35] rounded-xl px-4 py-2.5 font-pixel text-xs shadow-[3px_3px_0px_0px_#2d4a35] hover:bg-[#5b966d]"
                >
                  <Plus className="w-4 h-4" />
                  CRIAR NOVO DOCUMENTO ACADÊMICO
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE DOCUMENT MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-2xl max-w-lg w-full p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)]">
            <h3 className="text-xl font-pixel text-[#5c3a21] uppercase mb-4 flex items-center gap-2">
              <FilePlus className="w-6 h-6 text-[#4a7c59]" />
              Novo Documento no Google Docs
            </h3>

            <form onSubmit={handleCreateDocument} className="space-y-4">
              <div>
                <label className="block text-xs font-pixel text-[#5c3a21] mb-1">TÍTULO DO DOCUMENTO</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Capítulo 2 - A Purificação Clássica da Imagem Jurídica"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full bg-[#fff] border-2 border-[#8b5a2b] rounded-xl px-3 py-2 text-sm font-bold text-[#5c3a21] focus:outline-none focus:border-[#4a7c59]"
                />
              </div>

              <div>
                <label className="block text-xs font-pixel text-[#5c3a21] mb-2">MODELO DE ESTRUTURA</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTemplate('chapter')}
                    className={cn(
                      "p-3 rounded-xl border-2 text-left transition-all text-xs",
                      selectedTemplate === 'chapter'
                        ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21]"
                        : "bg-[#fff] text-[#5c3a21] border-[#d5c4a1] hover:border-[#8b5a2b]"
                    )}
                  >
                    <p className="font-bold mb-1">Capítulo de Tese (ABNT)</p>
                    <p className="text-[10px] opacity-80">Estrutura com Introdução, Metodologia, Análise e Conclusão.</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedTemplate('iconography')}
                    className={cn(
                      "p-3 rounded-xl border-2 text-left transition-all text-xs",
                      selectedTemplate === 'iconography'
                        ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21]"
                        : "bg-[#fff] text-[#5c3a21] border-[#d5c4a1] hover:border-[#8b5a2b]"
                    )}
                  >
                    <p className="font-bold mb-1">Ficha Iconográfica</p>
                    <p className="text-[10px] opacity-80">Panofsky: níveis pré-iconográfico, iconográfico e iconológico.</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedTemplate('field_note')}
                    className={cn(
                      "p-3 rounded-xl border-2 text-left transition-all text-xs",
                      selectedTemplate === 'field_note'
                        ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21]"
                        : "bg-[#fff] text-[#5c3a21] border-[#d5c4a1] hover:border-[#8b5a2b]"
                    )}
                  >
                    <p className="font-bold mb-1">Diário Teórico & Campo</p>
                    <p className="text-[10px] opacity-80">Registro reflexivo de hipóteses conceituais e fontes.</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedTemplate('blank')}
                    className={cn(
                      "p-3 rounded-xl border-2 text-left transition-all text-xs",
                      selectedTemplate === 'blank'
                        ? "bg-[#8b5a2b] text-[#fdf6e3] border-[#5c3a21]"
                        : "bg-[#fff] text-[#5c3a21] border-[#d5c4a1] hover:border-[#8b5a2b]"
                    )}
                  >
                    <p className="font-bold mb-1">Em Branco</p>
                    <p className="text-[10px] opacity-80">Documento sem formatação prévia.</p>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t-2 border-[#8b5a2b]">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl text-xs font-bold text-[#5c3a21] hover:bg-[#ebdcc7]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !newTitle.trim()}
                  className="flex items-center gap-2 px-5 py-2 bg-[#4a7c59] text-white border-2 border-[#2d4a35] rounded-xl text-xs font-pixel shadow-[3px_3px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
                >
                  {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  <span>CRIAR DOCUMENTO</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL FOR APPENDING CONTENT (MANDATORY CONFIRMATION DIALOG) */}
      {isAppendOpen && selectedDocDetail && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#fdf6e3] border-4 border-[#8b5a2b] rounded-2xl max-w-lg w-full p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)]">
            <h3 className="text-lg font-pixel text-[#5c3a21] uppercase mb-2 flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-[#4a7c59]" />
              Confirmação de Atualização no Google Doc
            </h3>
            <p className="text-xs text-[#8b5a2b] mb-4">
              Você está prestes a inserir o texto abaixo ao final do documento <strong>"{selectedDocDetail.title}"</strong> no Google Docs.
            </p>

            <textarea
              rows={6}
              placeholder="Digite as anotações, sínteses ou trechos a serem anexados ao documento..."
              value={appendContent}
              onChange={(e) => setAppendContent(e.target.value)}
              className="w-full bg-[#fff] border-2 border-[#8b5a2b] rounded-xl p-3 text-xs font-medium text-[#5c3a21] focus:outline-none focus:border-[#4a7c59] mb-4"
            />

            <div className="flex items-center justify-end gap-3 pt-3 border-t-2 border-[#8b5a2b]">
              <button
                type="button"
                onClick={() => setIsAppendOpen(false)}
                className="px-4 py-2 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl text-xs font-bold text-[#5c3a21] hover:bg-[#ebdcc7]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAppend}
                disabled={isAppending || !appendContent.trim()}
                className="flex items-center gap-2 px-5 py-2 bg-[#4a7c59] text-white border-2 border-[#2d4a35] rounded-xl text-xs font-pixel shadow-[3px_3px_0px_0px_#2d4a35] hover:bg-[#5b966d] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
              >
                {isAppending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>CONFIRMAR INSERÇÃO</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL FOR DELETING DOCUMENT (MANDATORY CONFIRMATION DIALOG) */}
      {docToDelete && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#fdf6e3] border-4 border-[#c84b31] rounded-2xl max-w-md w-full p-6 shadow-[8px_8px_0px_0px_rgba(200,75,49,0.3)]">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-[#c84b31]/15 border-2 border-[#c84b31] flex items-center justify-center text-[#c84b31] shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-pixel text-[#c84b31] uppercase">Excluir do Google Drive?</h3>
                <p className="text-[11px] text-[#8b5a2b]">Esta ação moverá o documento para a lixeira do Drive.</p>
              </div>
            </div>

            <div className="bg-[#fff] p-3 rounded-xl border-2 border-[#d5c4a1] text-xs font-bold text-[#5c3a21] mb-6">
              Arquivo: "{docToDelete.name}"
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDocToDelete(null)}
                className="px-4 py-2 bg-[#fdf6e3] border-2 border-[#8b5a2b] rounded-xl text-xs font-bold text-[#5c3a21] hover:bg-[#ebdcc7]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex items-center gap-2 px-5 py-2 bg-[#c84b31] text-white border-2 border-[#8a3322] rounded-xl text-xs font-pixel shadow-[3px_3px_0px_0px_#8a3322] hover:bg-[#b03a22] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>CONFIRMAR EXCLUSÃO</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
