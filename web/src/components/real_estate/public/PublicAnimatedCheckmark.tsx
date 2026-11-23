'use client';

import React from 'react';
import { motion } from 'framer-motion';

export const PublicAnimatedCheckmark: React.FC = () => (
  <svg
    viewBox="0 0 28 28"
    className="w-8 h-8 mx-auto text-[#15803D] dark:text-[#4ADE80]"
    fill="none"
    aria-hidden="true"
  >
    <motion.circle
      cx="14"
      cy="14"
      r="12"
      stroke="currentColor"
      strokeWidth="1.75"
      initial={{ pathLength: 0, opacity: 0.4 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    />
    <motion.path
      d="M9 14.5l3.2 3.2 6.8-6.8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.28, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
    />
  </svg>
);
