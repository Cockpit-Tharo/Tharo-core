'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { WeddingChatsView } from '@/components/weds/chats/WeddingChatsView';
import {
  WEDDING_COMPANION_INNER_WIDTH_CLASS,
  getWeddingCompanionDrawerMotion,
  useWeddingDesktopViewport,
} from '@/components/weds/planner/WeddingSplitInspector';
import styles from '@/components/layout/TahoeShell.module.css';

export interface WeddingWhatsAppSideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** True while top-bar full Chats tab is active — guarantees only one live WeddingChatsView instance runs */
  isFullChatsActive: boolean;
  activeWeddingSlug?: string | null;
  isDarkMode?: boolean;
  isReadOnly?: boolean;
  initialSearchQuery?: string;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onNavigateTab: (tab: string) => void;
}

/**
 * Isolated Wedding OS right-docked WhatsApp Split Drawer.
 * Shares exact geometry and 220ms Framer Motion slide animation with Pipo AI and standalone Issues.
 * Flush top layout (no redundant top header bar) with priority Escape dismissal.
 */
export const WeddingWhatsAppSideDrawer: React.FC<WeddingWhatsAppSideDrawerProps> = ({
  isOpen,
  onClose,
  isFullChatsActive,
  activeWeddingSlug,
  isDarkMode = false,
  isReadOnly = false,
  initialSearchQuery,
  onNavigateWeddingSubTab,
  onNavigateTab,
}) => {
  const effectiveOpen = isOpen && !isFullChatsActive;
  const isDesktop = useWeddingDesktopViewport();
  const drawerMotion = getWeddingCompanionDrawerMotion(isDesktop);
  const consumeEscapeRef = useRef<(() => boolean) | null>(null);

  useEffect(() => {
    if (!effectiveOpen) return;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo-wedding-side-whatsapp-open'));
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (consumeEscapeRef.current?.()) {
        e.preventDefault();
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveOpen, onClose]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence initial={false}>
        {effectiveOpen && (
          <motion.aside
            key="wedding-whatsapp-side-drawer"
            id="wedding-whatsapp-side-drawer"
            aria-label="Wedding WhatsApp Chats"
            data-testid="wedding-whatsapp-side-drawer"
            data-tahoe-tooltip-scope="true"
            data-open="true"
            initial={drawerMotion.initial}
            animate={drawerMotion.animate}
            exit={drawerMotion.exit}
            transition={drawerMotion.transition}
            className={`${drawerMotion.asideClass} ${
              isDarkMode ? styles.pipoDrawerDark : styles.pipoDrawerLight
            }`}
          >
            <div className={`${WEDDING_COMPANION_INNER_WIDTH_CLASS} h-full flex flex-col shrink-0 overflow-hidden relative`}>
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
                <WeddingChatsView
                  isDarkMode={isDarkMode}
                  isReadOnly={isReadOnly}
                  controlledWeddingSlug={activeWeddingSlug}
                  onNavigateWeddingSubTab={onNavigateWeddingSubTab}
                  onNavigateTab={onNavigateTab}
                  compactDrawerMode={true}
                  initialSearchQuery={initialSearchQuery}
                  consumeEscapeRef={consumeEscapeRef}
                />
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
