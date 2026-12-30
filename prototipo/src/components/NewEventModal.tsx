import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  Repeat,
  Pencil,
  AlertCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  CALENDAR_COLOR_PALETTE,
  formatItalianLongDate,
  formatRecurrenceLabel,
  formatTimeRange24,
  getDefaultEndTime,
  getTodayIso,
  REMINDER_OPTIONS,
  TIME_SLOTS_24H,
  timeToMinutes,
} from '../agent/calendarUtils';
import type {
  CalendarAttachment,
  CalendarRecurrenceFrequency,
  CalendarRecurrenceRule,
} from '../types/app';

type RecurrenceEndMode = 'default' | 'until' | 'count';

const RECURRENCE_OPTIONS: Array<{ value: CalendarRecurrenceFrequency; label: string }> = [
  { value: 'none', label: 'Mai' },
  { value: 'weekly', label: 'Ogni settimana' },
  { value: 'monthly', label: 'Ogni mese' },
  { value: 'yearly', label: 'Ogni anno' },
];

export const NewEventModal: React.FC = () => {
  const {
    isEventModalOpen,
    eventModalMode,
    editingEventId,
    eventModalPrefill,
    events,
    documents,
    selectedCalendarDay,
    closeEventModal,
    setEventModalMode,
    addCalendarEvent,
    updateCalendarEvent,
    confirmCalendarProposal,
    deleteCalendarEvent,
    openDocumentModal,
  } = useAppState();

  const editingEvent = editingEventId
    ? events.find((e) => e.id === editingEventId) ?? null
    : null;

  const effectiveMode: 'view' | 'edit' | 'create' = !editingEvent
    ? 'create'
    : eventModalMode === 'edit'
      ? 'edit'
      : 'view';
  const isViewMode = effectiveMode === 'view';
  const isEditMode = effectiveMode === 'edit';

  const [title, setTitle] = useState('');
  const [color, setColor] = useState<string>(CALENDAR_COLOR_PALETTE[0].hex);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [isAllDay, setIsAllDay] = useState(false);
  const [eventType, setEventType] = useState<'appuntamento' | 'scadenza'>('appuntamento');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [recurrenceFrequency, setRecurrenceFrequency] =
    useState<CalendarRecurrenceFrequency>('none');
  const [recurrenceEndMode, setRecurrenceEndMode] = useState<RecurrenceEndMode>('default');
  const [recurrenceUntil, setRecurrenceUntil] = useState('');
  const [recurrenceCount, setRecurrenceCount] = useState<number>(6);
  const [attachments, setAttachments] = useState<CalendarAttachment[]>([]);
  const [archivePickerOpen, setArchivePickerOpen] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [location, setLocation] = useState('');
  const [reminder, setReminder] = useState<string>('1 giorno prima');
  const [savedFlash, setSavedFlash] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Custom inline validation errors (no native browser tooltips)
  const [titleError, setTitleError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [recurrenceUntilError, setRecurrenceUntilError] = useState<string | null>(null);

  // Remembers the user's last manual time pair when toggling "Tutto il giorno"
  const savedTimePairRef = useRef<{ start: string; end: string }>({
    start: '09:00',
    end: '10:00',
  });
  // Tracks full initial form snapshot for dirty-check in both create & edit modes
  const initialSnapshotRef = useRef<{
    title: string;
    description: string;
    location: string;
    eventType: 'appuntamento' | 'scadenza';
    attachmentsSig: string;
    date: string;
    isAllDay: boolean;
    startTime: string;
    endTime: string;
    color: string;
    reminder: string;
    recurrenceFrequency: CalendarRecurrenceFrequency;
    recurrenceEndMode: RecurrenceEndMode;
    recurrenceUntil: string;
    recurrenceCount: number;
  }>({
    title: '',
    description: '',
    location: '',
    eventType: 'appuntamento',
    attachmentsSig: '',
    date: getTodayIso(),
    isAllDay: false,
    startTime: '09:00',
    endTime: '10:00',
    color: CALENDAR_COLOR_PALETTE[0].hex,
    reminder: '1 giorno prima',
    recurrenceFrequency: 'none',
    recurrenceEndMode: 'default',
    recurrenceUntil: '',
    recurrenceCount: 6,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const recurrenceUntilInputRef = useRef<HTMLInputElement | null>(null);
  const cancelDiscardBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isEventModalOpen) {
      setSavedFlash(false);
      setShowDiscardConfirm(false);
      setColorPickerOpen(false);
      setArchivePickerOpen(false);
      setTitleError(null);
      setDateError(null);
      setRecurrenceUntilError(null);
      return;
    }

    setTitleError(null);
    setDateError(null);
    setRecurrenceUntilError(null);
    setSavedFlash(false);

    if (editingEvent) {
      const st = editingEvent.startTime || '09:00';
      const et = editingEvent.endTime || getDefaultEndTime(st);
      const recFreq: CalendarRecurrenceFrequency = editingEvent.recurrence?.frequency ?? 'none';
      const recEndMode: RecurrenceEndMode = editingEvent.recurrence?.until
        ? 'until'
        : editingEvent.recurrence?.count
          ? 'count'
          : 'default';
      const recUntil = editingEvent.recurrence?.until ?? '';
      const recCount = editingEvent.recurrence?.count ?? 6;

      setTitle(editingEvent.title);
      setColor(editingEvent.color || CALENDAR_COLOR_PALETTE[0].hex);
      setDescription(editingEvent.description || '');
      setDate(editingEvent.date);
      setIsAllDay(editingEvent.isAllDay);
      setEventType(editingEvent.type);
      setStartTime(st);
      setEndTime(et);
      setRecurrenceFrequency(recFreq);
      setRecurrenceEndMode(recEndMode);
      setRecurrenceUntil(recUntil);
      setRecurrenceCount(recCount);
      savedTimePairRef.current = { start: st, end: et };
      const initAtts = editingEvent.attachments ?? [];
      setAttachments(initAtts);
      setArchiveSearch('');
      setLocation(editingEvent.location || '');
      setReminder(editingEvent.reminder || 'Nessuno');
      initialSnapshotRef.current = {
        title: editingEvent.title,
        description: editingEvent.description || '',
        location: editingEvent.location || '',
        eventType: editingEvent.type,
        attachmentsSig: initAtts.map((a) => a.id).sort().join(','),
        date: editingEvent.date,
        isAllDay: editingEvent.isAllDay,
        startTime: st,
        endTime: et,
        color: editingEvent.color || CALENDAR_COLOR_PALETTE[0].hex,
        reminder: editingEvent.reminder || 'Nessuno',
        recurrenceFrequency: recFreq,
        recurrenceEndMode: recEndMode,
        recurrenceUntil: recUntil,
        recurrenceCount: recCount,
      };
    } else {
      const preDate = eventModalPrefill?.date || selectedCalendarDay || getTodayIso();
      const preAllDay = eventModalPrefill?.isAllDay ?? false;
      const preType: 'appuntamento' | 'scadenza' =
        eventModalPrefill?.type ?? (preAllDay ? 'scadenza' : 'appuntamento');
      const preStart = eventModalPrefill?.startTime || '09:00';
      const preEnd = eventModalPrefill?.endTime || getDefaultEndTime(preStart);
      const preTitle = eventModalPrefill?.title ?? '';
      const preDesc = eventModalPrefill?.description ?? '';
      const preLocation = eventModalPrefill?.location ?? '';
      const preColor = eventModalPrefill?.color || CALENDAR_COLOR_PALETTE[0].hex;
      const preReminder = eventModalPrefill?.reminder || '1 giorno prima';
      const preRecFreq: CalendarRecurrenceFrequency =
        eventModalPrefill?.recurrence?.frequency ?? 'none';
      const preRecEndMode: RecurrenceEndMode = eventModalPrefill?.recurrence?.until
        ? 'until'
        : eventModalPrefill?.recurrence?.count
          ? 'count'
          : 'default';
      const preRecUntil = eventModalPrefill?.recurrence?.until ?? '';
      const preRecCount = eventModalPrefill?.recurrence?.count ?? 6;
      const preAttachments = eventModalPrefill?.attachments ?? [];

      setTitle(preTitle);
      setColor(preColor);
      setDescription(preDesc);
      setDate(preDate);
      setIsAllDay(preAllDay);
      setEventType(preType);
      setStartTime(preStart);
      setEndTime(preEnd);
      setRecurrenceFrequency(preRecFreq);
      setRecurrenceEndMode(preRecEndMode);
      setRecurrenceUntil(preRecUntil);
      setRecurrenceCount(preRecCount);
      savedTimePairRef.current = { start: preStart, end: preEnd };
      setAttachments(preAttachments);
      setArchiveSearch('');
      setLocation(preLocation);
      setReminder(preReminder);
      initialSnapshotRef.current = {
        title: preTitle,
        description: preDesc,
        location: preLocation,
        eventType: preType,
        attachmentsSig: preAttachments.map((a) => a.id).sort().join(','),
        date: preDate,
        isAllDay: preAllDay,
        startTime: preStart,
        endTime: preEnd,
        color: preColor,
        reminder: preReminder,
        recurrenceFrequency: preRecFreq,
        recurrenceEndMode: preRecEndMode,
        recurrenceUntil: preRecUntil,
        recurrenceCount: preRecCount,
      };
    }
  }, [isEventModalOpen, editingEvent, eventModalPrefill, selectedCalendarDay]);

  useEffect(() => {
    if (showDiscardConfirm) {
      window.setTimeout(() => cancelDiscardBtnRef.current?.focus(), 20);
    }
  }, [showDiscardConfirm]);

  // Autofocus title when entering create or edit mode
  useEffect(() => {
    if (isEventModalOpen && !isViewMode) {
      const id = window.setTimeout(() => titleInputRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
  }, [isEventModalOpen, isViewMode]);

  const hasUnsavedChanges = useCallback((): boolean => {
    if (isViewMode) return false;
    const snap = initialSnapshotRef.current;
    const currentAttSig = attachments.map((a) => a.id).sort().join(',');
    return (
      title !== snap.title ||
      description !== snap.description ||
      location !== snap.location ||
      eventType !== snap.eventType ||
      currentAttSig !== snap.attachmentsSig ||
      reminder !== snap.reminder ||
      color !== snap.color ||
      date !== snap.date ||
      isAllDay !== snap.isAllDay ||
      recurrenceFrequency !== snap.recurrenceFrequency ||
      recurrenceEndMode !== snap.recurrenceEndMode ||
      recurrenceUntil !== snap.recurrenceUntil ||
      recurrenceCount !== snap.recurrenceCount ||
      (!isAllDay && (startTime !== snap.startTime || endTime !== snap.endTime))
    );
  }, [
    isViewMode,
    title,
    description,
    location,
    eventType,
    attachments,
    reminder,
    color,
    date,
    isAllDay,
    recurrenceFrequency,
    recurrenceEndMode,
    recurrenceUntil,
    recurrenceCount,
    startTime,
    endTime,
  ]);

  const handleCloseRequest = useCallback(() => {
    if (hasUnsavedChanges()) {
      setShowDiscardConfirm(true);
    } else {
      closeEventModal();
    }
  }, [hasUnsavedChanges, closeEventModal]);

  // Keyboard shortcut: Escape closes popovers / discard dialog / modal.
  useEffect(() => {
    if (!isEventModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();

      if (showDiscardConfirm) {
        setShowDiscardConfirm(false);
        return;
      }
      if (colorPickerOpen) {
        setColorPickerOpen(false);
        return;
      }
      if (archivePickerOpen) {
        setArchivePickerOpen(false);
        return;
      }
      if (isViewMode) {
        closeEventModal();
        return;
      }
      handleCloseRequest();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isEventModalOpen,
    showDiscardConfirm,
    colorPickerOpen,
    archivePickerOpen,
    isViewMode,
    closeEventModal,
    handleCloseRequest,
  ]);

  if (!isEventModalOpen) return null;

  const isTimeRangeInvalid = !isAllDay && timeToMinutes(endTime) <= timeToMinutes(startTime);

  const handleToggleAllDay = () => {
    if (!isAllDay) {
      savedTimePairRef.current = { start: startTime, end: endTime };
      setIsAllDay(true);
    } else {
      setStartTime(savedTimePairRef.current.start);
      setEndTime(savedTimePairRef.current.end);
      setIsAllDay(false);
    }
  };

  const handleStartTimeChange = (newStart: string) => {
    const prevDefaultEnd = getDefaultEndTime(startTime);
    setStartTime(newStart);
    const startMin = timeToMinutes(newStart);
    const endMin = timeToMinutes(endTime);
    let nextEnd = endTime;
    if (endMin <= startMin || (!editingEvent && endTime === prevDefaultEnd)) {
      nextEnd = getDefaultEndTime(newStart);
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

  const handleDeleteImmediate = () => {
    if (!editingEvent) return;
    deleteCalendarEvent(editingEvent.id);
    closeEventModal();
  };

  const buildRecurrenceRule = (): CalendarRecurrenceRule | undefined => {
    if (recurrenceFrequency === 'none') {
      return isEditMode ? { frequency: 'none' } : undefined;
    }
    if (recurrenceEndMode === 'until' && recurrenceUntil) {
      return { frequency: recurrenceFrequency, until: recurrenceUntil };
    }
    if (recurrenceEndMode === 'count') {
      const clampedCount = Math.min(36, Math.max(2, Math.round(recurrenceCount || 2)));
      return { frequency: recurrenceFrequency, count: clampedCount };
    }
    return { frequency: recurrenceFrequency };
  };

  const previewRecurrenceRule: CalendarRecurrenceRule | undefined =
    recurrenceFrequency === 'none'
      ? undefined
      : recurrenceEndMode === 'until' && recurrenceUntil
        ? { frequency: recurrenceFrequency, until: recurrenceUntil }
        : recurrenceEndMode === 'count'
          ? {
              frequency: recurrenceFrequency,
              count: Math.min(36, Math.max(2, Math.round(recurrenceCount || 2))),
            }
          : { frequency: recurrenceFrequency };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (savedFlash) return;

    const trimmedTitle = title.trim();
    const isDateValid = Boolean(date) && /^\d{4}-\d{2}-\d{2}$/.test(date);

    let nextTitleError: string | null = null;
    let nextDateError: string | null = null;
    let nextRecUntilError: string | null = null;

    if (!trimmedTitle) {
      nextTitleError = "Inserisci un titolo per l'evento";
    }
    if (!isDateValid) {
      nextDateError = 'Seleziona una data valida';
    }
    if (recurrenceFrequency !== 'none' && recurrenceEndMode === 'until') {
      if (!recurrenceUntil || !/^\d{4}-\d{2}-\d{2}$/.test(recurrenceUntil)) {
        nextRecUntilError = 'Seleziona la data di fine della ricorrenza';
      } else if (isDateValid && recurrenceUntil < date) {
        nextRecUntilError =
          "La data di fine deve essere uguale o successiva alla data dell'evento";
      }
    }

    setTitleError(nextTitleError);
    setDateError(nextDateError);
    setRecurrenceUntilError(nextRecUntilError);

    if (nextTitleError) {
      titleInputRef.current?.focus();
      return;
    }
    if (nextDateError) {
      dateInputRef.current?.focus();
      return;
    }
    if (isTimeRangeInvalid) {
      return;
    }
    if (nextRecUntilError) {
      recurrenceUntilInputRef.current?.focus();
      return;
    }

    setSavedFlash(true);

    const payload = {
      title: trimmedTitle.slice(0, 80),
      description: description.trim() || undefined,
      date,
      isAllDay,
      startTime: isAllDay ? undefined : startTime,
      endTime: isAllDay ? undefined : endTime,
      color,
      attachments,
      location: location.trim() || undefined,
      reminder,
      type: eventType,
      recurrence: buildRecurrenceRule(),
    };

    const sourceProposal = eventModalPrefill?.sourceProposal;
    window.setTimeout(() => {
      if (editingEvent) {
        updateCalendarEvent(editingEvent.id, payload);
      } else if (sourceProposal) {
        const res = confirmCalendarProposal(
          sourceProposal.messageId,
          sourceProposal.proposalId,
          { flowId: sourceProposal.flowId, docId: sourceProposal.docId },
          payload
        );
        if (!res) {
          addCalendarEvent(payload);
        }
      } else {
        addCalendarEvent(payload);
      }
    }, 240);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={isViewMode ? closeEventModal : handleCloseRequest}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          isViewMode
            ? 'Dettagli evento'
            : isEditMode
              ? 'Modifica evento'
              : 'Nuovo evento'
        }
        className="relative w-full max-w-[660px] max-h-[90vh] bg-white border border-[#e6e6e6] rounded-[32px] shadow-[0_20px_72px_rgba(0,0,0,0.18)] animate-modal-in flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-8 pt-7 pb-4 border-b border-[#f0f0f0] shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[26px] font-semibold text-[#141414] leading-tight">
                {isViewMode
                  ? 'Dettagli evento'
                  : isEditMode
                    ? 'Modifica evento'
                    : 'Nuovo evento'}
              </h2>
              {editingEvent?.isAutoGenerated && (
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#edf5f1] border border-[#cde3d8] text-[#0f6b52] text-[12px] font-semibold"
                  title="Evento creato automaticamente dalla scadenza del documento caricato"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Creato automaticamente</span>
                </span>
              )}
            </div>
            <p className="text-[14.5px] text-[#616161] mt-0.5">
              {isViewMode
                ? 'Riepilogo completo dell’impegno salvato'
                : isEditMode
                  ? 'Aggiorna i dettagli dell’evento nel calendario'
                  : 'Aggiungi un impegno al tuo calendario'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={isViewMode ? closeEventModal : handleCloseRequest}
              className="w-9 h-9 rounded-full hover:bg-[#f5f5f5] flex items-center justify-center text-[#1a1a1a] cursor-pointer transition-colors"
              aria-label="Chiudi scheda evento"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* VIEW MODE: Clean, spacious read-only summary card */}
        {isViewMode && editingEvent ? (
          <div className="flex-1 overflow-y-auto px-8 py-6 flex flex-col gap-5">
            <div className="rounded-[24px] bg-[#f8faf9] border border-[#e7ece9] p-6 space-y-5">
              {/* Title + Color Dot + Type Badge */}
              <div className="space-y-2.5">
                <div className="flex items-start gap-3">
                  <span
                    className="w-4 h-4 rounded-full mt-2 shrink-0 ring-2 ring-white shadow-xs"
                    style={{ backgroundColor: editingEvent.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[22px] font-semibold text-[#141414] leading-snug break-words">
                      {editingEvent.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${
                          editingEvent.type === 'scadenza'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-[#edf5f1] text-[#0f6b52] border-[#cde3d8]'
                        }`}
                      >
                        {editingEvent.type === 'scadenza' ? 'Scadenza' : 'Appuntamento'}
                      </span>
                      {editingEvent.recurrence &&
                        editingEvent.recurrence.frequency !== 'none' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-[#0f6b52] border border-[#dce4e0] text-[12px] font-semibold">
                            <Repeat className="w-3 h-3" />
                            <span>Ricorrente</span>
                          </span>
                        )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#e7ece9]">
                <div className="flex items-start gap-2.5">
                  <CalendarIcon className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#6b7570]">
                      Data
                    </p>
                    <p className="text-[14.5px] font-medium text-[#141414] mt-0.5">
                      {formatItalianLongDate(editingEvent.date)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#6b7570]">
                      Orario
                    </p>
                    <p className="text-[14.5px] font-medium text-[#141414] mt-0.5 tabular-nums">
                      {formatTimeRange24(
                        editingEvent.startTime,
                        editingEvent.endTime,
                        editingEvent.isAllDay
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Repeat className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#6b7570]">
                      Ricorrenza
                    </p>
                    <p className="text-[14.5px] font-medium text-[#141414] mt-0.5">
                      {formatRecurrenceLabel(editingEvent.recurrence)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Bell className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#6b7570]">
                      Promemoria
                    </p>
                    <p className="text-[14.5px] font-medium text-[#141414] mt-0.5">
                      {editingEvent.reminder || 'Nessuno'}
                    </p>
                  </div>
                </div>

                {editingEvent.location && (
                  <div className="flex items-start gap-2.5 sm:col-span-2">
                    <MapPin className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#6b7570]">
                        Luogo
                      </p>
                      <p className="text-[14.5px] font-medium text-[#141414] mt-0.5">
                        {editingEvent.location}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Description */}
              {editingEvent.description && (
                <div className="pt-3 border-t border-[#e7ece9]">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#6b7570] mb-1">
                    Descrizione
                  </p>
                  <p className="text-[14.5px] text-[#2a2a2a] leading-relaxed whitespace-pre-wrap">
                    {editingEvent.description}
                  </p>
                </div>
              )}

              {/* Clickable Attachments */}
              {editingEvent.attachments && editingEvent.attachments.length > 0 && (
                <div className="pt-3 border-t border-[#e7ece9]">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-[#6b7570] mb-2">
                    <Paperclip className="w-3.5 h-3.5 text-[#0f6b52]" />
                    <span>Allegati ({editingEvent.attachments.length})</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {editingEvent.attachments.map((att) => {
                      const linkedDoc = att.documentId
                        ? documents.find((d) => d.id === att.documentId)
                        : undefined;
                      if (linkedDoc) {
                        return (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => {
                              closeEventModal();
                              openDocumentModal(linkedDoc.id);
                            }}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white hover:bg-[#edf5f1] border border-[#dce4e0] text-[13px] font-medium text-[#0f6b52] transition-colors cursor-pointer"
                            title={`Apri documento ${att.name}`}
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-[220px]">{att.name}</span>
                            {att.size && (
                              <span className="text-[11.5px] text-[#6b7570]">{att.size}</span>
                            )}
                          </button>
                        );
                      }
                      return (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#e5e5e5] text-[13px] text-[#141414]"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />
                          <span className="truncate max-w-[220px]">{att.name}</span>
                          {att.size && (
                            <span className="text-[11.5px] text-[#757575]">{att.size}</span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions (View Mode) */}
            <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#f0f0f0] mt-auto">
              <button
                type="button"
                onClick={handleDeleteImmediate}
                className="inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[14px] font-semibold transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Elimina</span>
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={closeEventModal}
                  className="inline-flex items-center gap-1.5 h-11 px-6 rounded-full border border-[#e0e0e0] bg-white text-[14.5px] font-semibold text-[#1a1a1a] hover:bg-[#f7f7f7] transition-colors cursor-pointer"
                >
                  Chiudi
                </button>
                <button
                  type="button"
                  onClick={() => setEventModalMode('edit')}
                  className="inline-flex items-center justify-center gap-2 h-11 px-7 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-[14.5px] font-semibold text-white transition-colors cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  <span>Modifica</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* EDIT & CREATE MODE: Full validated form */
          <form
            noValidate
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto px-8 py-5 space-y-4"
          >
            {/* Required fields legend */}
            <p className="text-[12.5px] font-medium text-[#616161]">
              <span className="text-red-600 font-semibold mr-1" aria-hidden="true">
                *
              </span>
              Campi obbligatori
            </p>

            {/* 1. Titolo * (max 40 caratteri con contatore interno) + Selettore Colore affiancati */}
            <div>
              <label
                htmlFor="event-title-input"
                className="block text-[13.5px] font-semibold text-[#141414] mb-1.5"
              >
                Titolo{' '}
                <span className="text-red-600" aria-hidden="true">
                  *
                </span>
              </label>
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <input
                    id="event-title-input"
                    ref={titleInputRef}
                    type="text"
                    value={title}
                    maxLength={80}
                    aria-required="true"
                    aria-invalid={Boolean(titleError)}
                    aria-describedby={titleError ? 'event-title-error' : undefined}
                    onChange={(e) => {
                      const next = e.target.value.slice(0, 40);
                      setTitle(next);
                      if (titleError && next.trim().length > 0) {
                        setTitleError(null);
                      }
                    }}
                    placeholder="Es. Controllo caldaia o Scadenza affitto"
                    className={`w-full h-11 bg-[#f7f7f7] rounded-[12px] pl-4 pr-14 text-[15px] text-[#141414] outline-none transition-shadow ${
                      titleError
                        ? 'ring-2 ring-red-500/60 bg-red-50/40'
                        : 'focus:ring-2 focus:ring-[#0f6b52]/30'
                    }`}
                  />
                  <span
                    className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11.5px] font-semibold tabular-nums ${
                      title.length >= 80
                        ? 'text-red-600'
                        : title.length >= 70
                          ? 'text-amber-600'
                          : 'text-[#5e6663]'
                    }`}
                  >
                    {title.length}/80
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
                                {selected && (
                                  <Check className="w-4 h-4 text-white drop-shadow-xs" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
              {titleError && (
                <p
                  id="event-title-error"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-red-600"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{titleError}</span>
                </p>
              )}
            </div>

            {/* 1b. Tipo evento (indipendente da Tutto il giorno) */}
            <div className="flex items-center gap-2" role="group" aria-label="Tipo di evento">
              <button
                type="button"
                aria-pressed={eventType === 'appuntamento'}
                onClick={() => setEventType('appuntamento')}
                className={`flex-1 h-9 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer ${
                  eventType === 'appuntamento'
                    ? 'bg-[#edf5f1] border-[#0f6b52] text-[#0f6b52]'
                    : 'bg-[#f7f7f7] border-[#e5e5e5] text-[#4a524f] hover:bg-[#efefef]'
                }`}
              >
                Appuntamento
              </button>
              <button
                type="button"
                aria-pressed={eventType === 'scadenza'}
                onClick={() => setEventType('scadenza')}
                className={`flex-1 h-9 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer ${
                  eventType === 'scadenza'
                    ? 'bg-[#fff5d6] border-[#c28a00] text-[#7a5400]'
                    : 'bg-[#f7f7f7] border-[#e5e5e5] text-[#4a524f] hover:bg-[#efefef]'
                }`}
              >
                Scadenza
              </button>
            </div>

            {/* 2. Descrizione */}
            <div>
              <label
                htmlFor="event-description-input"
                className="block text-[13.5px] font-semibold text-[#141414] mb-1.5"
              >
                Descrizione
              </label>
              <textarea
                id="event-description-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Note, dettagli o riferimenti utili..."
                className="w-full bg-[#f7f7f7] rounded-[12px] px-4 py-2.5 text-[14.5px] text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 resize-none"
              />
            </div>

            {/* 3. Data * */}
            <div>
              <label
                htmlFor="event-date-input"
                className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414] mb-1.5"
              >
                <CalendarIcon className="w-3.5 h-3.5 text-[#0f6b52]" />
                <span>
                  Data{' '}
                  <span className="text-red-600" aria-hidden="true">
                    *
                  </span>
                </span>
              </label>
              <input
                id="event-date-input"
                ref={dateInputRef}
                type="date"
                value={date}
                aria-required="true"
                aria-invalid={Boolean(dateError)}
                aria-describedby={dateError ? 'event-date-error' : undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  setDate(next);
                  if (dateError && /^\d{4}-\d{2}-\d{2}$/.test(next)) {
                    setDateError(null);
                  }
                  if (recurrenceUntilError && recurrenceUntil && next && recurrenceUntil >= next) {
                    setRecurrenceUntilError(null);
                  }
                }}
                className={`w-full h-11 bg-[#f7f7f7] rounded-[12px] px-4 text-[14.5px] text-[#141414] outline-none transition-shadow ${
                  dateError
                    ? 'ring-2 ring-red-500/60 bg-red-50/40'
                    : 'focus:ring-2 focus:ring-[#0f6b52]/30'
                }`}
              />
              {dateError && (
                <p
                  id="event-date-error"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-red-600"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{dateError}</span>
                </p>
              )}
            </div>

            {/* 4. Tutto il giorno (Switch accessibile) + Orario 24h con validazione */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[#f7f7f7] border border-[#ebebeb] px-4 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#141414]">Tutto il giorno</p>
                  <p className="text-[12px] text-[#616161] mt-0.5">
                    {isAllDay
                      ? 'Attivo — disattiva per scegliere gli orari'
                      : 'Disattivo — orari personalizzati'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isAllDay}
                  aria-label="Tutto il giorno"
                  onClick={handleToggleAllDay}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0f6b52]/35 focus:ring-offset-1 ${
                    isAllDay ? 'bg-[#0f6b52]' : 'bg-[#cfd5d2]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                      isAllDay ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414] mb-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#0f6b52]" />
                  Orario
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className={isAllDay ? 'opacity-45 pointer-events-none' : ''}>
                    <select
                      value={startTime}
                      disabled={isAllDay}
                      onChange={(e) => handleStartTimeChange(e.target.value)}
                      aria-label="Orario di inizio"
                      className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-3.5 text-[14px] font-medium text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 cursor-pointer tabular-nums"
                    >
                      {TIME_SLOTS_24H.map((slot) => (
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
                      aria-invalid={isTimeRangeInvalid}
                      onChange={(e) => handleEndTimeChange(e.target.value)}
                      aria-label="Orario di fine"
                      className={`w-full h-11 rounded-[12px] px-3.5 text-[14px] font-medium text-[#141414] outline-none cursor-pointer tabular-nums transition-shadow ${
                        isTimeRangeInvalid
                          ? 'bg-red-50/50 ring-2 ring-red-500/60'
                          : 'bg-[#f7f7f7] focus:ring-2 focus:ring-[#0f6b52]/30'
                      }`}
                    >
                      {TIME_SLOTS_24H.map((slot) => (
                        <option key={`end-${slot.value}`} value={slot.value}>
                          Fine: {slot.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {isTimeRangeInvalid && (
                  <p
                    role="alert"
                    className="mt-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-red-600"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>L'orario di fine deve essere successivo all'orario di inizio</span>
                  </p>
                )}
              </div>
            </div>

            {/* 5. Ripeti (Ricorrenza) */}
            <div className="space-y-2.5">
              <label
                htmlFor="event-recurrence-select"
                className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414]"
              >
                <Repeat className="w-3.5 h-3.5 text-[#0f6b52]" />
                <span>Ripeti</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  id="event-recurrence-select"
                  value={recurrenceFrequency}
                  onChange={(e) => {
                    const next = e.target.value as CalendarRecurrenceFrequency;
                    setRecurrenceFrequency(next);
                    if (next === 'none') {
                      setRecurrenceUntilError(null);
                    }
                  }}
                  className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-3.5 text-[14px] font-medium text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 cursor-pointer"
                >
                  {RECURRENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {recurrenceFrequency !== 'none' && (
                  <select
                    value={recurrenceEndMode}
                    onChange={(e) => {
                      const next = e.target.value as RecurrenceEndMode;
                      setRecurrenceEndMode(next);
                      setRecurrenceUntilError(null);
                    }}
                    aria-label="Fine ricorrenza"
                    className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-3.5 text-[14px] font-medium text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 cursor-pointer"
                  >
                    <option value="default">Predefinito</option>
                    <option value="until">Fino alla data</option>
                    <option value="count">Numero occorrenze</option>
                  </select>
                )}
              </div>

              {recurrenceFrequency !== 'none' && recurrenceEndMode === 'until' && (
                <div>
                  <input
                    ref={recurrenceUntilInputRef}
                    type="date"
                    value={recurrenceUntil}
                    min={date || undefined}
                    aria-label="Data di fine ricorrenza"
                    aria-invalid={Boolean(recurrenceUntilError)}
                    onChange={(e) => {
                      const next = e.target.value;
                      setRecurrenceUntil(next);
                      if (recurrenceUntilError && next && (!date || next >= date)) {
                        setRecurrenceUntilError(null);
                      }
                    }}
                    className={`w-full h-11 bg-[#f7f7f7] rounded-[12px] px-4 text-[14.5px] text-[#141414] outline-none transition-shadow ${
                      recurrenceUntilError
                        ? 'ring-2 ring-red-500/60 bg-red-50/40'
                        : 'focus:ring-2 focus:ring-[#0f6b52]/30'
                    }`}
                  />
                  {recurrenceUntilError && (
                    <p
                      role="alert"
                      className="mt-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-red-600"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{recurrenceUntilError}</span>
                    </p>
                  )}
                </div>
              )}

              {recurrenceFrequency !== 'none' && recurrenceEndMode === 'count' && (
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={2}
                    max={36}
                    value={recurrenceCount}
                    aria-label="Numero di occorrenze"
                    onChange={(e) => {
                      const parsed = parseInt(e.target.value, 10);
                      if (Number.isNaN(parsed)) {
                        setRecurrenceCount(2);
                      } else {
                        setRecurrenceCount(Math.min(36, Math.max(2, parsed)));
                      }
                    }}
                    className="w-28 h-11 bg-[#f7f7f7] rounded-[12px] px-4 text-[14.5px] font-medium text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30 tabular-nums"
                  />
                  <span className="text-[13.5px] text-[#616161]">
                    occorrenze (tra 2 e 36)
                  </span>
                </div>
              )}

              {recurrenceFrequency !== 'none' && (
                <p className="text-[12px] text-[#0f6b52] font-medium">
                  Riepilogo: {formatRecurrenceLabel(previewRecurrenceRule)}
                </p>
              )}
            </div>

            {/* 6. File allegati (PC o Archivio) */}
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
                      <div className="absolute left-0 mt-1.5 z-30 w-[290px] max-w-[calc(100vw-2rem)] max-h-[240px] flex flex-col bg-white rounded-[16px] border border-[#e5e5e5] shadow-[0_12px_32px_rgba(0,0,0,0.14)] p-2 space-y-1.5 animate-modal-in">
                        <input
                          type="search"
                          value={archiveSearch}
                          onChange={(e) => setArchiveSearch(e.target.value)}
                          placeholder="Cerca documento..."
                          aria-label="Cerca documento nell'archivio"
                          className="w-full h-8 px-2.5 rounded-[10px] bg-[#f5f7f6] border border-[#dce3e0] text-[12.5px] text-[#141414] placeholder:text-[#6e7773] shrink-0"
                        />
                        <div className="overflow-y-auto space-y-0.5 flex-1 min-h-0">
                          {(() => {
                            const q = archiveSearch.trim().toLowerCase();
                            const filtered = q
                              ? documents.filter(
                                  (d) =>
                                    d.name.toLowerCase().includes(q) ||
                                    (d.property || '').toLowerCase().includes(q)
                                )
                              : documents;
                            if (filtered.length === 0) {
                              return (
                                <p className="px-2.5 py-3 text-[12.5px] text-[#5e6663] text-center">
                                  Nessun documento disponibile
                                </p>
                              );
                            }
                            return filtered.map((doc) => {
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
                            });
                          })()}
                        </div>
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

            {/* 7. Luogo + 8. Promemoria */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="event-location-input"
                  className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414] mb-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#0f6b52]" />
                  Luogo
                </label>
                <input
                  id="event-location-input"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Es. Via Verdi 14, Milano"
                  className="w-full h-11 bg-[#f7f7f7] rounded-[12px] px-4 text-[14.5px] text-[#141414] outline-none focus:ring-2 focus:ring-[#0f6b52]/30"
                />
              </div>

              <div>
                <label
                  htmlFor="event-reminder-select"
                  className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#141414] mb-1.5"
                >
                  <Bell className="w-3.5 h-3.5 text-[#0f6b52]" />
                  Promemoria
                </label>
                <select
                  id="event-reminder-select"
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
                    onClick={handleDeleteImmediate}
                    className="inline-flex items-center gap-1.5 h-11 px-4 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[14px] font-semibold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Elimina</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseRequest}
                  className="inline-flex items-center gap-1.5 h-11 px-6 rounded-full border border-[#e0e0e0] bg-white text-[14.5px] font-semibold text-[#1a1a1a] hover:bg-[#f7f7f7] transition-colors cursor-pointer"
                >
                  <span>Annulla</span>
                </button>
                <button
                  type="submit"
                  disabled={savedFlash || isTimeRangeInvalid}
                  className={`inline-flex items-center justify-center gap-2 h-11 px-7 rounded-full text-[14.5px] font-semibold text-white transition-colors ${
                    isTimeRangeInvalid
                      ? 'bg-[#0f6b52]/40 cursor-not-allowed'
                      : 'bg-[#0f6b52] hover:bg-[#0c5944] cursor-pointer'
                  }`}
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
                  Sì, scarta
                </button>
                <button
                  ref={cancelDiscardBtnRef}
                  type="button"
                  onClick={() => setShowDiscardConfirm(false)}
                  className="h-10 px-6 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[13.5px] font-semibold ring-2 ring-offset-2 ring-[#0f6b52]/40 cursor-pointer"
                >
                  Continua
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
