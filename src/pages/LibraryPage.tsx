import React from 'react';
import { ArrowLeft, Search, Upload, FileText, Star, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ChatInputBar } from '../components/ChatInputBar';
import type { DocumentItem, FolderItem } from '../types/app';

function FolderCard({
  folder,
  active,
  onClick,
}: {
  folder: FolderItem;
  active: boolean;
  onClick: () => void;
}) {
  const palette =
    folder.color === 'yellow'
      ? { tab: '#f4d000', body: '#ffe100', label: '#665400' }
      : folder.color === 'green'
        ? { tab: '#0ea300', body: '#12be00', label: '#ffffff' }
        : { tab: '#0077e6', body: '#0088ff', label: '#ffffff' };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative h-[220px] rounded-[24px] p-4 flex flex-col items-center justify-center transition-transform hover:-translate-y-1 cursor-pointer ${
        active ? 'ring-2 ring-[#0f6b52] bg-[#f7f7f7]' : ''
      }`}
    >
      <div className="relative w-full max-w-[240px] h-[165px]">
        {/* Folder back tab */}
        <div
          className="absolute top-0 left-0 w-[44%] h-[32px] rounded-t-[14px]"
          style={{ backgroundColor: palette.tab }}
        />
        {/* Paper sheet hint */}
        <div className="absolute top-[18px] left-[10px] right-[10px] h-[24px] bg-white rounded-t-[10px] shadow-xs" />
        {/* Folder body */}
        <div
          className="absolute inset-x-0 bottom-0 top-[24px] rounded-[20px] shadow-sm flex flex-col justify-end p-4 text-left"
          style={{ backgroundColor: palette.body }}
        >
          <p className="text-[15px] font-semibold truncate" style={{ color: palette.label }}>
            {folder.name}
          </p>
          <p className="text-[12px] opacity-80" style={{ color: palette.label }}>
            {folder.itemCount} documenti
          </p>
        </div>
      </div>
    </button>
  );
}

function DocumentPreviewCard({
  doc,
  onOpen,
  onToggleFavorite,
}: {
  doc: DocumentItem;
  onOpen: () => void;
  onToggleFavorite: () => void;
}) {
  return (
    <div
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onOpen();
      }}
      className="group relative h-[220px] rounded-[24px] bg-[#f7f7f7] border-2 border-[#f2f2f2] hover:border-[#28b28d]/40 overflow-hidden cursor-pointer transition-all hover:shadow-md flex flex-col justify-between p-4"
    >
      {/* Simulated miniature PDF text lines */}
      <div className="space-y-1.5 opacity-75 pointer-events-none select-none overflow-hidden">
        <div className="h-2.5 w-3/4 rounded bg-[#d9e7f5]" />
        <p className="text-[9px] leading-[1.35] text-[#4a4a4a] line-clamp-2 font-semibold">
          {doc.excerptTitle}
        </p>
        <p className="text-[8.5px] leading-[1.4] text-[#6f6f6f] line-clamp-6">
          {doc.excerptBody}
        </p>
      </div>

      {/* Favorite star */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
          doc.isFavorite
            ? 'bg-[#fff2c9] text-[#b47b00]'
            : 'bg-white/80 text-[#949494] opacity-0 group-hover:opacity-100'
        }`}
        title={doc.isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
      >
        <Star className={`w-3.5 h-3.5 ${doc.isFavorite ? 'fill-current' : ''}`} />
      </button>

      {/* Bottom blurred filename pill matching Figma */}
      <div className="relative z-10 flex items-center gap-2 bg-[#f7f7f7]/90 backdrop-blur-xs rounded-[14px] px-2 py-1.5 border border-white/60">
        <span className="w-6 h-6 rounded-full bg-[#e3e3e3] flex items-center justify-center shrink-0">
          <FileText className="w-3.5 h-3.5 text-[#d13b3b]" />
        </span>
        <span className="text-[12px] font-medium text-black truncate">{doc.name}</span>
      </div>
    </div>
  );
}

export const LibraryPage: React.FC = () => {
  const {
    documents,
    folders,
    librarySearchQuery,
    activeFolderId,
    setLibrarySearchQuery,
    setActiveFolderId,
    openDocumentModal,
    toggleFavoriteDocument,
    navigateTo,
    resetUploadFlow,
    sendChatMessage,
  } = useAppState();

  const normalizedQuery = librarySearchQuery.trim().toLowerCase();

  const filteredDocs = documents.filter((doc) => {
    const matchesFolder = !activeFolderId || doc.folderId === activeFolderId;
    const matchesQuery =
      !normalizedQuery ||
      doc.name.toLowerCase().includes(normalizedQuery) ||
      doc.property.toLowerCase().includes(normalizedQuery) ||
      doc.excerptTitle.toLowerCase().includes(normalizedQuery) ||
      doc.tags.some((t) => t.toLowerCase().includes(normalizedQuery));
    return matchesFolder && matchesQuery;
  });

  const recentDocs = filteredDocs.filter((d) => d.isRecent);
  const favoriteDocs = filteredDocs.filter((d) => d.isFavorite);
  const activeFolder = folders.find((f) => f.id === activeFolderId);

  const handleChatSubmit = (text: string) => {
    navigateTo('/chat/trovare-informazione', 'Trovare un’informazione', 'chat');
    sendChatMessage('trovare-informazione', text);
  };

  return (
    <div className="flex-1 flex flex-col justify-between relative overflow-hidden">
      {/* Top Bar inside Library */}
      <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-4 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('/', 'Home', 'home')}
          className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
          title="Torna alla Home"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {/* Upload + Search centered controls */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              resetUploadFlow();
              navigateTo('/carica', 'Caricare documenti', 'upload');
            }}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-white border border-[#dcdcdc] hover:bg-[#f7f7f7] text-[14px] font-medium text-[#141414] shadow-2xs transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload
          </button>

          <div className="flex items-center gap-2 h-9 w-[240px] sm:w-[270px] rounded-full bg-[#eaeaea] px-3.5">
            <Search className="w-4 h-4 text-[#616161] shrink-0" />
            <input
              type="text"
              value={librarySearchQuery}
              onChange={(e) => setLibrarySearchQuery(e.target.value)}
              placeholder="Search"
              className="flex-1 bg-transparent outline-none text-[14px] text-[#191919] placeholder:text-[#191919]/50 min-w-0"
            />
            {librarySearchQuery && (
              <button
                type="button"
                onClick={() => setLibrarySearchQuery('')}
                className="text-[#616161] hover:text-black cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="w-8" />
      </div>

      {/* Scrollable Library Grid */}
      <div className="flex-1 overflow-y-auto px-6 sm:px-12 lg:px-16 pb-28 pt-4 space-y-10">
        {activeFolder && (
          <div className="flex items-center gap-3 bg-[#f7f7f7] px-4 py-2.5 rounded-full w-fit">
            <span className="text-[14px] font-medium text-[#141414]">
              Cartella: <strong>{activeFolder.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => setActiveFolderId(null)}
              className="text-[13px] font-semibold text-[#0f6b52] hover:underline cursor-pointer"
            >
              Mostra tutti
            </button>
          </div>
        )}

        {/* Recents */}
        <section className="space-y-3">
          <h2 className="text-[22px] font-normal text-[#949494]">Recents</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-6">
            {!activeFolderId &&
              !normalizedQuery &&
              folders
                .filter((f) => f.section === 'recents')
                .map((folder) => (
                  <FolderCard
                    key={folder.id}
                    folder={folder}
                    active={activeFolderId === folder.id}
                    onClick={() => setActiveFolderId(folder.id)}
                  />
                ))}

            {(activeFolderId || normalizedQuery ? filteredDocs : recentDocs).map((doc) => (
              <DocumentPreviewCard
                key={doc.id}
                doc={doc}
                onOpen={() => openDocumentModal(doc.id)}
                onToggleFavorite={() => toggleFavoriteDocument(doc.id)}
              />
            ))}
          </div>
          {filteredDocs.length === 0 && (
            <p className="text-[15px] text-[#616161] py-6">
              Nessun documento trovato per “{librarySearchQuery}”.
            </p>
          )}
        </section>

        {/* Favorite */}
        {!activeFolderId && !normalizedQuery && (
          <section className="space-y-3">
            <h2 className="text-[22px] font-normal text-[#949494]">Favorite</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-6">
              {favoriteDocs.slice(0, 1).map((doc) => (
                <DocumentPreviewCard
                  key={`fav-first-${doc.id}`}
                  doc={doc}
                  onOpen={() => openDocumentModal(doc.id)}
                  onToggleFavorite={() => toggleFavoriteDocument(doc.id)}
                />
              ))}

              {folders
                .filter((f) => f.section === 'favorite')
                .map((folder) => (
                  <FolderCard
                    key={folder.id}
                    folder={folder}
                    active={activeFolderId === folder.id}
                    onClick={() => setActiveFolderId(folder.id)}
                  />
                ))}

              {favoriteDocs.slice(1).map((doc) => (
                <DocumentPreviewCard
                  key={`fav-rest-${doc.id}`}
                  doc={doc}
                  onOpen={() => openDocumentModal(doc.id)}
                  onToggleFavorite={() => toggleFavoriteDocument(doc.id)}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Soft bottom gradient + floating chat bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white via-white/90 to-transparent" />
      <div className="absolute inset-x-0 bottom-5 px-6">
        <ChatInputBar onSubmit={handleChatSubmit} />
      </div>
    </div>
  );
};
