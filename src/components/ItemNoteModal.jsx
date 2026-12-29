import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  HiOutlineDocumentText,
  HiXMark,
  HiCheck,
  HiOutlinePencil,
  HiOutlineTrash,
} from 'react-icons/hi2';

export const QUICK_ITEM_NOTE_PRESETS = [
  'Less Sugar',
  'No Sugar',
  'No Ice',
  'Less Ice',
  'Extra Spicy',
  'Less Spicy',
  'No Onion',
  'No Garlic',
  'Extra Crispy',
  'Pack Separately',
];

export function normalizeItemNote(raw) {
  if (raw == null) return null;
  const trimmed = String(raw).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function ItemNoteChip({ note, onClick = null, compact = false }) {
  const cleanNote = normalizeItemNote(note);
  if (!cleanNote) return null;

  const isClickable = typeof onClick === 'function';
  return (
    <button
      type="button"
      onClick={isClickable ? onClick : undefined}
      title={isClickable ? `View note: ${cleanNote}` : `Note: ${cleanNote}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        marginTop: compact ? '3px' : '4px',
        padding: compact ? '2px 6px' : '2px 8px',
        background: '#fffbeb',
        border: '1px solid #fcd34d',
        borderRadius: '6px',
        color: '#92400e',
        fontSize: compact ? '10.5px' : '11.5px',
        fontWeight: 600,
        lineHeight: 1.3,
        maxWidth: '100%',
        textAlign: 'left',
        cursor: isClickable ? 'pointer' : 'default',
      }}
    >
      <HiOutlineDocumentText size={compact ? 12 : 13} color="#d97706" style={{ flexShrink: 0 }} />
      <span
        style={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: compact ? 'nowrap' : 'normal',
          wordBreak: 'break-word',
        }}
      >
        Note: {cleanNote}
      </span>
    </button>
  );
}

export function ItemNoteIconButton({ note, onClick }) {
  const cleanNote = normalizeItemNote(note);
  if (!cleanNote) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      title={`View note: ${cleanNote}`}
      aria-label="View item note"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '3px',
        background: '#fef3c7',
        border: '1px solid #fcd34d',
        borderRadius: '6px',
        color: '#d97706',
        cursor: 'pointer',
        flexShrink: 0,
      }}
    >
      <HiOutlineDocumentText size={13} />
    </button>
  );
}

export function ItemNoteEditorModal({ isOpen, productName, initialNote = '', onCancel, onDone }) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (isOpen) {
      setText(normalizeItemNote(initialNote) || '');
    }
  }, [isOpen, initialNote]);

  if (!isOpen) return null;

  const currentParts = () =>
    text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const isSelected = (preset) =>
    currentParts().some((p) => p.toLowerCase() === preset.toLowerCase());

  const togglePreset = (preset) => {
    const parts = currentParts();
    const idx = parts.findIndex((p) => p.toLowerCase() === preset.toLowerCase());
    if (idx >= 0) {
      parts.splice(idx, 1);
    } else {
      parts.push(preset);
    }
    setText(parts.join(', '));
  };

  const hasExisting = Boolean(normalizeItemNote(initialNote));

  const modalContent = (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          background: '#ffffff',
          borderRadius: '20px',
          padding: '20px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.18)',
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: '#fef3c7',
              border: '1px solid #fcd34d',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#d97706',
              flexShrink: 0,
            }}
          >
            <HiOutlineDocumentText size={20} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>Item Note</div>
            <div
              style={{
                fontSize: '12.5px',
                fontWeight: 600,
                color: '#64748b',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {productName}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            style={{
              border: 'none',
              background: 'transparent',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
            }}
          >
            <HiXMark size={20} />
          </button>
        </div>

        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
          <label
            style={{
              display: 'block',
              fontSize: '12.5px',
              fontWeight: 700,
              color: '#0f172a',
              marginBottom: '6px',
            }}
          >
            Kitchen / Modification Note
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 250))}
            rows={3}
            maxLength={250}
            autoFocus
            placeholder="e.g. Less sugar, no ice, extra spicy..."
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '12px',
              borderRadius: '12px',
              border: '1.5px solid #fcd34d',
              background: '#fffbeb',
              fontSize: '14px',
              fontWeight: 600,
              color: '#0f172a',
              resize: 'vertical',
              outline: 'none',
              fontFamily: 'inherit',
            }}
          />
          <div style={{ textAlign: 'right', fontSize: '11px', color: '#94a3b8', marginTop: '3px' }}>
            {text.length}/250
          </div>

          <div
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#64748b',
              marginTop: '10px',
              marginBottom: '8px',
            }}
          >
            Quick Notes
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
            {QUICK_ITEM_NOTE_PRESETS.map((preset) => {
              const active = isSelected(preset);
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => togglePreset(preset)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 11px',
                    borderRadius: '999px',
                    border: active ? '1.3px solid #d97706' : '1px solid #e2e8f0',
                    background: active ? '#fef3c7' : '#f8fafc',
                    color: active ? '#92400e' : '#0f172a',
                    fontSize: '12px',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer',
                  }}
                >
                  {active && <HiCheck size={13} color="#b45309" />}
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginTop: '18px',
          }}
        >
          {hasExisting ? (
            <button
              type="button"
              onClick={() => onDone('')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                border: 'none',
                background: 'transparent',
                color: '#ef4444',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
                padding: '6px 4px',
              }}
            >
              <HiOutlineTrash size={15} />
              Remove
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={onCancel}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#64748b',
                fontWeight: 600,
                fontSize: '13.5px',
                padding: '9px 14px',
                borderRadius: '10px',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onDone(text.trim())}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                border: 'none',
                background: '#16a34a',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '13.5px',
                padding: '9px 18px',
                borderRadius: '10px',
                cursor: 'pointer',
              }}
            >
              <HiCheck size={16} />
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

export function ItemNoteViewModal({ isOpen, productName, note, onClose, onEdit }) {
  const cleanNote = normalizeItemNote(note);
  if (!isOpen || !cleanNote) return null;

  const modalContent = (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '400px',
          background: '#ffffff',
          borderRadius: '18px',
          padding: '20px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.18)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: '#fef3c7',
              border: '1px solid #fcd34d',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#d97706',
              flexShrink: 0,
            }}
          >
            <HiOutlineDocumentText size={19} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>Item Note</div>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#64748b',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {productName}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              border: 'none',
              background: 'transparent',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
            }}
          >
            <HiXMark size={19} />
          </button>
        </div>

        <div
          style={{
            padding: '12px 14px',
            borderRadius: '12px',
            background: '#fffbeb',
            border: '1px solid #fde68a',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            color: '#92400e',
            fontSize: '14px',
            fontWeight: 600,
            lineHeight: 1.4,
            wordBreak: 'break-word',
          }}
        >
          <HiOutlineDocumentText size={16} color="#b45309" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{cleanNote}</span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
          <button
            type="button"
            onClick={onEdit}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              border: 'none',
              background: 'transparent',
              color: '#d97706',
              fontWeight: 700,
              fontSize: '13.5px',
              padding: '9px 12px',
              borderRadius: '10px',
              cursor: 'pointer',
            }}
          >
            <HiOutlinePencil size={15} />
            Edit Note
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              background: '#16a34a',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '13.5px',
              padding: '9px 18px',
              borderRadius: '10px',
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
