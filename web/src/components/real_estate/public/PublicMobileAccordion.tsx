'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import styles from './publicShowcase.module.css';

interface PublicMobileAccordionProps {
  id?: string;
  title: string;
  subtitle?: string;
  summary?: string;
  defaultOpenMobile?: boolean;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const PublicMobileAccordion: React.FC<PublicMobileAccordionProps> = ({
  id,
  title,
  subtitle,
  summary,
  defaultOpenMobile = false,
  headerAction,
  children,
  className = ''
}) => {
  const [isMobile, setIsMobile] = useState(false);
  const [isOpen, setIsOpen] = useState(defaultOpenMobile);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const showContent = !isMobile || isOpen;

  return (
    <section id={id} className={`scroll-mt-24 ${className}`}>
      {/* Mobile Collapsible Header (< 768px) */}
      <div className="md:hidden">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className={`${styles.tactileButton} w-full flex items-center justify-between gap-3 p-4 rounded-[18px] bg-[#F6F5F2] dark:bg-[#16161B] border border-black/[0.06] dark:border-white/[0.08] text-left cursor-pointer`}
        >
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold text-[#181715] dark:text-[#F5F4F2] truncate">
              {title}
            </h2>
            {(summary || subtitle) && (
              <p className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] truncate mt-0.5">
                {summary || subtitle}
              </p>
            )}
          </div>
          <motion.span
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="w-8 h-8 rounded-xl bg-white/85 dark:bg-[#23242C] flex items-center justify-center shrink-0 text-[#4A4642] dark:text-[#B5B0AA]"
          >
            <ChevronDown className="w-4 h-4" />
          </motion.span>
        </button>
      </div>

      {/* Desktop Header (>= 768px) */}
      <div className="hidden md:flex md:items-end justify-between gap-4 mb-5">
        <div>
          <h2 className="text-[20px] sm:text-[22px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[14px] text-[#4A4642] dark:text-[#B5B0AA] mt-1">
              {subtitle}
            </p>
          )}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {/* Collapsible Content on Mobile / Always Open on Desktop */}
      <AnimatePresence initial={false}>
        {showContent && (
          <motion.div
            key="accordion-body"
            initial={isMobile ? { height: 0, opacity: 0 } : false}
            animate={{ height: 'auto', opacity: 1 }}
            exit={isMobile ? { height: 0, opacity: 0 } : undefined}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={isMobile ? 'overflow-hidden pt-3' : undefined}
          >
            {isMobile && headerAction && (
              <div className="mb-3 flex justify-end">{headerAction}</div>
            )}
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
