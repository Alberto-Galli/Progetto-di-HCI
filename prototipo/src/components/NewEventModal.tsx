import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Check,
  Sparkles,
  Paperclip,
  FileText,
  Upload,
  Trash2,
  MapPin,
  Bell,
  Clock,
  Calendar as CalendarIcon,
  FolderOpen,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  CALENDAR_COLOR_PALETTE,
  getTodayIso,
  minutesToTime,
  REMINDER_OPTIONS,
  TIME_SLOTS_AMPM,
  timeToMinutes,
} from '../agent/calendarUtils';
import type { CalendarAttachment } from '../types/app';

export const NewEventModal: React.FC = () => {
  const {
    isEventModalOpen,
    editingEventId,
    eventModalPrefill,
    events,
    documents,
    selectedCalendarDay,
    closeEventModal,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
  } = useAppState();

  const editingEvent = editingEventId
    ? events.find((e) => e.id === editingEventId) ?? null
    : null;
  const isEditMode = Boolean(editingEvent);

  const [title, setTitle] = useState('');
  const [color, setColor] = useState<string>(CALENDAR_COLOR_PALETTE[0].hex);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [attachments, setAttachments] = useState<CalendarAttachment[]>([]);
  const [archivePickerOpen, setArchivePickerOpen] = useState(false);
  const [location, setLocation] = useState('');
  const [reminder, setReminder] = useState<string>('1 giorno prima');
  const [savedFlash, setSavedFlash] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Remembers the user's last manual time pair when toggling "Tutto il giorno"
  const savedTimePairRef = useRef<{ start: string; end: string }>({
    start: '09:00',
    end: '10:00',
  });
  // Tracks whether user manually changed non-title fields for discard confirmation
  const initialSnapshotRef = useRef<{
    date: string;
    isAllDay: boolean;
    startTime: string;
    endTime: string;
    color: string;
    reminder: string;
  }>({
    date: getTodayIso(),
    isAllDay: false,
    startTime: '09:00',
    endTime: '10:00',
    color: CALENDAR_COLOR_PALETTE[0].hex,
    reminder: '1 giorno prima',
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelDiscardBtnRef = useRef<HTMLButtonElement | null>(null);
  const cancelDeleteBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isEventModalOpen) {
      setSavedFlash(false);
      setShowDiscardConfirm(false);
      setShowDeleteConfirm(false);
      setColorPickerOpen(false);
      setArchivePickerOpen(false);
      return;
    }

    if (editingEvent) {
      const st = editingEvent.startTime || '09:00';
      const et = editingEvent.endTime || '10:00';
      setTitle(editingEvent.title);
      setColor(editingEvent.color || CALENDAR_COLOR_PALETTE[0].hex);
      setDescription(editingEvent.description || '');
      setDate(editingEvent.date);
      setIsAllDay(editingEvent.isAllDay);
      setStartTime(st);
      setEndTime(et);
      savedTimePairRef.current = { start: st, end: et };
      setAttachments(editingEvent.attachments ?? []);
      setLocation(editingEvent.location || '');
      setReminder(editingEvent.reminder || 'Nessuno');
      initialSnapshotRef.current = {
        date: editingEvent.date,
        isAllDay: editingEvent.isAllDay,
        startTime: st,
        endTime: et,
        color: editingEvent.color || CALENDAR_COLOR_PALETTE[0].hex,
        reminder: editingEvent.reminder || 'Nessuno',
      };
    } else {
      const preDate = eventModalPrefill?.date || selectedCalendarDay || getTodayIso();
      const preAllDay = eventModalPrefill?.isAllDay ?? false;
      const preStart = eventModalPrefill?.startTime || '09:00';
      const preEnd = eventModalPrefill?.endTime || '10:00';
      const defaultColor = CALENDAR_COLOR_PALETTE[0].hex;
      const defaultReminder = '1 giorno prima';

      setTitle('');
      setColor(defaultColor);
      setDescription('');
      setDate(preDate);
      setIsAllDay(preAllDay);
      setStartTime(preStart);
      setEndTime(preEnd);
      savedTimePairRef.current = { start: preStart, end: preEnd };
      setAttachments([]);
      setLocation('');
      setReminder(defaultReminder);
      initialSnapshotRef.current = {
        date: preDate,
        isAllDay: preAllDay,
        startTime: preStart,
        endTime: preEnd,
        color: defaultColor,
        reminder: defaultReminder,
      };
    }
  }, [isEventModalOpen, editingEvent, eventModalPrefill, selectedCalendarDay]);

  useEffect(() => {
    if (showDiscardConfirm) {
      window.setTimeout(() => cancelDiscardBtnRef.current?.focus(), 20);
    }
  }, [showDiscardConfirm]);

  useEffect(() => {
    if (showDeleteConfirm) {
      window.setTimeout(() => cancelDeleteBtnRef.current?.focus(), 20);
    }
  }, [showDeleteConfirm]);

  // Keyboard shortcut: Canc (Delete) triggers Delete Event (with confirmation) in Edit mode,
  // or Cancel (with discard confirmation if dirty) in Create mode.
  useEffect(() => {
    if (!isEventModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDeleteConfirm) {
          e.preventDefault();
          setShowDeleteConfirm(false);
          return;
        }
        if (showDiscardConfirm) {
          e.preventDefault();
          setShowDiscardConfirm(false);
          return;
        }
        return;
      }

      if (e.key !== 'Delete' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (showDiscardConfirm || showDeleteConfirm) return;

      const active = document.activeElement;
      if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
        const isTextual =
          active instanceof HTMLTextAreaElement ||
          ['text', 'search', 'email', 'url', 'tel', 'password'].includes(active.type);
        if (isTextual) {
          const selStart = active.selectionStart ?? active.value.length;
          const selEnd = active.selectionEnd ?? active.value.length;
          const hasSelection = selStart !== selEnd;
          const hasCharAfterCaret = selEnd < active.value.length;
          // Allow normal forward-delete when user is editing text mid-string or has a selection
          if (hasSelection || hasCharAfterCaret) return;
        }
      }

      e.preventDefault();
      if (isEditMode && editingEvent) {
        setShowDeleteConfirm(true);
      } else {
        const hasTitle = title.trim().length > 0;
        const snap = initialSnapshotRef.current;
        const hasOtherField =
          description.trim().length > 0 ||
          location.trim().length > 0 ||
          attachments.length > 0 ||
          reminder !== snap.reminder ||
          color !== snap.color ||
          date !== snap.date ||
          isAllDay !== snap.isAllDay ||
          (!isAllDay && (startTime !== snap.startTime || endTime !== snap.endTime));

        if (hasTitle && hasOtherField) {
          setShowDiscardConfirm(true);
        } else {
          closeEventModal();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isEventModalOpen,
    isEditMode,
    editingEvent,
    showDiscardConfirm,
    showDeleteConfirm,
    title,
    description,
    location,
    attachments.length,
    reminder,
    color,
    date,
    isAllDay,
    startTime,
    endTime,
    closeEventModal,
  ]);

  if (!isEventModalOpen) return null;

  const handleToggleAllDay = () => {
    if (!isAllDay) {
      // Save current manual pair before enabling All Day
      savedTimePairRef.current = { start: startTime, end: endTime };
      setIsAllDay(true);
    } else {
      // Restore exact previous manual pair
      setStartTime(savedTimePairRef.current.start);
      setEndTime(savedTimePairRef.current.end);
      setIsAllDay(false);
    }
  };

  const handleStartTimeChange = (newStart: string) => {
    setStartTime(newStart);
    const startMin = timeToMinutes(newStart);
    const endMin = timeToMinutes(endTime);
    let nextEnd = endTime;
    if (endMin <= startMin) {
      nextEnd = minutesToTime(startMin + 60);
      setEndTime(nextEnd);
    }
    savedTimePairRef.current = { start: newStart, end: nextEnd };
  };

  const handleEndTimeChange = (newEnd: string) => {
    setEndTime(newEnd);
    savedTimePairRef.current = { start: startTime, end: newEnd };
  };

  const handlePcFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const newAtts: CalendarAttachment[] = files.map((file) => ({
      id: `pc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      size:
        file.size >= 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.max(1, Math.round(file.size / 1024))} KB`,
    }));
    setAttachments((prev) => [...prev, ...newAtts]);
    e.target.value = '';
  };

  const handleToggleArchiveDoc = (docId: string, name: string, size: string) => {
    setAttachments((prev) => {
      const exists = prev.some((a) => a.documentId === docId);
      if (exists) return prev.filter((a) => a.documentId !== docId);
      return [...prev, { id: `arch-${docId}`, name, documentId: docId, size }];
    });
  };

  const hasUnsavedCreationData = (): boolean => {
    if (isEditMode) return false;
    const hasTitle = title.trim().length > 0;
    if (!hasTitle) return false;
    const snap = initialSnapshotRef.current;
    const hasOtherField =
      description.trim().length > 0 ||
      location.trim().length > 0 ||
      attachments.length > 0 ||
      reminder !== snap.reminder ||
      color !== snap.color ||
      date !== snap.date ||
      isAllDay !== snap.isAllDay ||
      (!isAllDay && (startTime !== snap.startTime || endTime !== snap.endTime));
    return hasOtherField;
  };

  const handleBackdropClick = () => {
    if (hasUnsavedCreationData()) {
      setShowDiscardConfirm(true);
    } else {
      closeEventModal();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date || savedFlash) return;
    setSavedFlash(true);

    const payload = {
      title: title.trim().slice(0, 40),
      description: description.trim() || undefined,
      date,
      isAllDay,
      startTime: isAllDay ? undefined : startTime,
      endTime: isAllDay ? undefined : endTime,
      color,
      attachments,
      location: location.trim() || undefined,
      reminder,
      type: (isAllDay ? 'scadenza' : 'appuntamento') as 'appuntamento' | 'scadenza',
    };

    window.setTimeout(() => {
      if (editingEvent) {
        updateCalendarEvent(editingEvent.id, payload);
      } else {
        addCalendarEvent(payload);
      }
    }, 240);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={handleBackdropClick}
    >
      <div
        className="relative w-full max-w-[660px] max-h-[90vh] bg-white border border-[#e6e6e6] rounded-[32px] shadow-[0_20px_72px_rgba(0,0,0,0.18)] animate-modal-in flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-8 pt-7 pb-4 border-b border-[#f0f0f0] shrink-0">
          <div>
            <h2 className="text-[26px] font-semibold text-[#141414] leading-tight">
              {isEditMode ? 'Modifica evento' : 'Nuovo evento'}
            </h2>
            <p className="text-[14.5px] text-[#616161] mt-0.5">
              Aggiungi un impegno al tuo calendario
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Predisposed "Compila con AI" button (intentionally no-op for now) */}
            <button
              type="button"
              onClick={() => {
                // Predisposto per futura analisi AI di evento e allegati (no-op)
              }}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#def0e5]/80 hover:bg-[#def0e5] border border-[#28b28d]/35 text-[#0f6b52] text-[13.5px] font-semibold transition-colors cursor-pointer"
              title="Compila con AI"
            >
              <Sparkles className="w-4 h-4 text-[#0f6b52]" />
              Compila con AI
            </button>

            <button
              type="button"
              onClick={handleBackdropClick}
              className="w-9 h-9 rounded-full hover:bg-[#f5f5f5] flex items-center justify-center text-[#1a1a1a] cursor-pointer transition-colors"
              aria-label="Chiudi scheda evento"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-8 py-5 space-y-4">
          {/* 1. Titolo (max 40 caratteri con contatore interno) + Selettore Colore affiancati */}
          <div>
            <label className="block text-[13.5px] font-semibold text-[#141414] mb-1.5">
              Titolo e colore
            </label>
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  value={title}
                  maxLength={40}
                  onChange={(e) => setTitle(e.target.value.slice(0, 40))}
                  placeholder="Es. Controllo caldaia o Scadenza affitto"
                  required
                  autoFocus
                  className="w-full h-11 bg-[#f7f7f7] rounded-[12px] pl-4 pr-14 text-[15px] text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
                />
                <span
                  className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11.5px] font-semibold tabular-nums ${
                    title.length >= 40
                      ? 'text-red-600'
                      : title.length >= 34
                        ? 'text-amber-600'
                        : 'text-[#8a8a8a]'
                  }`}
                >
                  {title.length}/40
                </span>
              </div>

              {/* Curated Color Selector right next to Title */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setColorPickerOpen((v) => !v)}
                  className="h-11 px-3 rounded-[12px] bg-[#f7f7f7] hover:bg-[#efefef] border border-[#e5e5e5] flex items-center gap-2 cursor-pointer"
                  title="Scegli colore evento"
                  aria-label="Scegli colore evento"
                >
                  <span
                    className="w-5 h-5 rounded-full shadow-2xs ring-2 ring-white"
                    style={{ backgroundColor: color }}
                  />
                  <span className="text-[12.5px] font-medium text-[#444] hidden sm:inline">
                    Colore
                  </span>
                </button>

                {colorPickerOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setColorPickerOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 z-30 bg-white rounded-[16px] border border-[#e5e5e5] shadow-[0_14px_36px_rgba(0,0,0,0.16)] p-3 w-[204px] animate-modal-in">
                      <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#888] mb-2">
                        Colore evento
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {CALENDAR_COLOR_PALETTE.map((swatch) => {
                          const selected = color === swatch.hex;
                          return (
                            <button
                              key={swatch.hex}
                              type="button"
                              onClick={() => {
                                setColor(swatch.hex);
                                setColorPickerOpen(false);
                              }}
                              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-105 ${
                                selected ? 'ring-2 ring-offset-2 ring-[#141414]' : ''
                              }`}
                              style={{ backgroundColor: swatch.hex }}
                              title={swatch.label}
                              aria-label={swatch.label}
                            >
                              {selected && <Check className="w-4 h-4 text-white drop-shadow-xs" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 2. Descrizione */}
          <div>
            <label className="block text-[13.5px] font-semibold text-[#141414] mb-1.5">
              Descrizione
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Note, dettagli o riferimenti utili..."
              className="w-full bg-[#f7f7f7] rounded-[12px] px-4 py-2.5 text-[14.5px] text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 resize-none"
            />
          </div>

          {/* 3. Data */}
          <div>
            <label className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414] mb-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-[#0f6b52]" />
              Data
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-4 text-[14.5px] text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
            />
          </div>

          {/* 4. Orario: Inizio + Fine (AM-PM) + Toggle "Tutto il giorno" con memoria */}
          <div>
            <label className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414] mb-1.5">
              <Clock className="w-3.5 h-3.5 text-[#0f6b52]" />
              Orario
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5 items-center">
              <div className={isAllDay ? 'opacity-45 pointer-events-none' : ''}>
                <select
                  value={startTime}
                  disabled={isAllDay}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  aria-label="Orario di inizio"
                  className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-3.5 text-[14px] font-medium text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 cursor-pointer"
                >
                  {TIME_SLOTS_AMPM.map((slot) => (
                    <option key={`start-${slot.value}`} value={slot.value}>
                      Inizio: {slot.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={isAllDay ? 'opacity-45 pointer-events-none' : ''}>
                <select
                  value={endTime}
                  disabled={isAllDay}
                  onChange={(e) => handleEndTimeChange(e.target.value)}
                  aria-label="Orario di fine"
                  className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-3.5 text-[14px] font-medium text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 cursor-pointer"
                >
                  {TIME_SLOTS_AMPM.map((slot) => (
                    <option key={`end-${slot.value}`} value={slot.value}>
                      Fine: {slot.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleToggleAllDay}
                aria-pressed={isAllDay}
                className={`h-11 px-4 rounded-full text-[13.5px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  isAllDay
                    ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                    : 'bg-white border-[#dcdcdc] text-[#141414] hover:bg-[#f5f5f5]'
                }`}
              >
                Tutto il giorno
              </button>
            </div>
          </div>

          {/* 5. File allegati (PC o Archivio) */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414]">
              <Paperclip className="w-3.5 h-3.5 text-[#0f6b52]" />
              File allegati
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handlePcFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] text-[13px] font-semibold text-[#141414] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#0f6b52]" />
                Carica dal PC
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setArchivePickerOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white border border-[#dcdcdc] hover:bg-[#f7f7f7] text-[13px] font-semibold text-[#141414] cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#0f6b52]" />
                  Collega dall’Archivio
                </button>

                {archivePickerOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setArchivePickerOpen(false)}
                    />
                    <div className="absolute left-0 mt-1.5 z-30 w-[290px] max-h-[200px] overflow-y-auto bg-white rounded-[16px] border border-[#e5e5e5] shadow-[0_12px_32px_rgba(0,0,0,0.14)] p-1.5 space-y-0.5 animate-modal-in">
                      {documents.map((doc) => {
                        const attached = attachments.some((a) => a.documentId === doc.id);
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => handleToggleArchiveDoc(doc.id, doc.name, doc.size)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[10px] text-left text-[12.5px] cursor-pointer ${
                              attached
                                ? 'bg-[#def0e5] text-[#0f6b52] font-semibold'
                                : 'hover:bg-[#f5f5f5] text-[#141414]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{doc.name}</span>
                            </span>
                            {attached && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>

            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {attachments.map((att) => (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5f5f5] border border-[#e5e5e5] text-[12px] text-[#141414]"
                  >
                    <FileText className="w-3 h-3 text-[#0f6b52] shrink-0" />
                    <span className="truncate max-w-[180px]">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                      }
                      className="text-[#616161] hover:text-red-600 cursor-pointer"
                      aria-label={`Rimuovi ${att.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 6. Luogo + 7. Promemoria */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414] mb-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#0f6b52]" />
                Luogo
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Es. Via Verdi 14, Milano"
                className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-4 text-[14.5px] text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414] mb-1.5">
                <Bell className="w-3.5 h-3.5 text-[#0f6b52]" />
                Promemoria
              </label>
              <select
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-3.5 text-[14.5px] text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 cursor-pointer"
              >
                {REMINDER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#f0f0f0]">
            <div>
              {isEditMode && editingEvent && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[14px] font-semibold transition-colors cursor-pointer"
                  title="Elimina evento (Canc)"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Elimina evento</span>
                  <kbd className="hidden sm:inline-block ml-1 px-1.5 py-0.5 text-[10.5px] font-semibold rounded bg-red-100/80 text-red-700/85 border border-red-200/80">
                    Canc
                  </kbd>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackdropClick}
                className="inline-flex items-center gap-1.5 h-11 px-6 rounded-full border border-[#e0e0e0] bg-white text-[14.5px] font-semibold text-[#1a1a1a] hover:bg-[#f7f7f7] transition-colors cursor-pointer"
                title={isEditMode ? 'Annulla modifiche' : 'Annulla creazione (Canc)'}
              >
                <span>Annulla</span>
                {!isEditMode && (
                  <kbd className="hidden sm:inline-block ml-0.5 px-1.5 py-0.5 text-[10.5px] font-semibold rounded bg-[#f3f4f4] text-[#616161] border border-[#e0e0e0]">
                    Canc
                  </kbd>
                )}
              </button>
              <button
                type="submit"
                disabled={savedFlash}
                className="inline-flex items-center justify-center gap-2 h-11 px-7 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-[14.5px] font-semibold text-white transition-colors cursor-pointer"
              >
                {savedFlash ? (
                  <>
                    <Check className="w-4 h-4" />
                    Salvato!
                  </>
                ) : isEditMode ? (
                  'Salva modifiche'
                ) : (
                  'Salva evento'
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Delete Event Confirmation Dialog (Edit Mode) */}
        {showDeleteConfirm && editingEvent && (
          <div
            className="absolute inset-0 z-40 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-5 animate-backdrop-in"
            onClick={() => setShowDeleteConfirm(false)}
          >
            <div
              className="w-full max-w-[400px] bg-white rounded-[24px] border border-[#e6e6e6] shadow-[0_18px_56px_rgba(0,0,0,0.22)] p-6 space-y-4 animate-modal-in"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-[18px] font-semibold text-[#141414] leading-snug">
                Vuoi eliminare definitivamente «{editingEvent.title}»?
              </h3>
              <p className="text-[13.5px] text-[#616161]">
                L’evento verrà rimosso dal tuo calendario.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    deleteCalendarEvent(editingEvent.id);
                  }}
                  className="h-10 px-4 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[13.5px] font-semibold cursor-pointer"
                >
                  Sì, elimina
                </button>
                <button
                  ref={cancelDeleteBtnRef}
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="h-10 px-6 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[13.5px] font-semibold ring-2 ring-offset-2 ring-[#0f6b52]/40 cursor-pointer"
                >
                  No
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Unsaved Creation Discard Confirmation Dialog */}
        {showDiscardConfirm && (
          <div
            className="absolute inset-0 z-40 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-5 animate-backdrop-in"
            onClick={() => setShowDiscardConfirm(false)}
          >
            <div
              className="w-full max-w-[400px] bg-white rounded-[24px] border border-[#e6e6e6] shadow-[0_18px_56px_rgba(0,0,0,0.22)] p-6 space-y-4 animate-modal-in"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-[18px] font-semibold text-[#141414] leading-snug">
                Vuoi scartare le modifiche ed eliminare la creazione dell’evento?
              </h3>
              <p className="text-[13.5px] text-[#616161]">
                I dati inseriti finora non verranno salvati nel calendario.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={closeEventModal}
                  className="h-10 px-4 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[13.5px] font-semibold cursor-pointer"
                >
                  Sì, elimina
                </button>
                <button
                  ref={cancelDiscardBtnRef}
                  type="button"
                  onClick={() => setShowDiscardConfirm(false)}
                  className="h-10 px-6 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[13.5px] font-semibold ring-2 ring-offset-2 ring-[#0f6b52]/40 cursor-pointer"
                >
                  No
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
