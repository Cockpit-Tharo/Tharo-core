'use client';

import React from 'react';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';

interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  confirmVariant?: 'danger' | 'warning' | 'primary' | 'success';
  icon?: React.ReactNode;
  isLoading?: boolean;
  anchorEl?: HTMLElement | null;
  anchorRect?: DOMRect | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  confirmVariant = 'danger',
  isLoading = false,
  anchorEl = null,
  anchorRect = null,
  onClose,
  onConfirm,
}) => (
  <TahoeConfirmPopover
    open={isOpen}
    title={title}
    description={description}
    confirmLabel={confirmLabel}
    tone={confirmVariant}
    accentTheme="emerald"
    isBusy={isLoading}
    anchorEl={anchorEl}
    anchorRect={anchorRect}
    onCancel={onClose}
    onConfirm={onConfirm}
  />
);
