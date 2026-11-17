'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, LayoutGroup, MotionConfig, useDragControls } from 'framer-motion';

const INSPECTOR_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;
import {
  Package,
  Search,
  Plus,
  RefreshCw,
  Download,
  AlertTriangle,
  CheckCircle2,
  Check,
  X,
  Edit2,
  Trash2,
  TrendingUp,
  Boxes,
  ShieldAlert,
  Archive,
  ShoppingBag,
  FlaskConical,
  PlusCircle,
  MinusCircle,
  RotateCcw,
  LayoutGrid,
  Table as TableIcon,
  Bell,
  History,
  Receipt,
  ArrowUpRight,
  SlidersHorizontal,
  MoreHorizontal,
  MoreVertical,
  Zap,
  Calendar,
  Type,
  Volume2,
  VolumeX,
  Tag,
  Settings2,
  Edit3,
  ChevronDown,
  Upload,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { Tenant } from '@/types';
import { SalonProduct, SalonStockMovement, SalonInventorySettings } from '@/types/salon';
import { apiClient } from '@/lib/api';

export type SalonInventoryFont = string;

export interface SalonFontItem {
  id: string;
  name: string;
  tag: string;
  className?: string;
  family: string;
  desc: string;
  isCustom?: boolean;
  isUploaded?: boolean;
  dataUrl?: string;
}

export const CORE_FONT_OPTIONS: SalonFontItem[] = [
  {
    id: 'jakarta',
    name: 'Plus Jakarta Sans',
    tag: 'Recommended • Luxury',
    className: 'font-salon-jakarta',
    family: "'Plus Jakarta Sans'",
    desc: 'Editorial elegance, balanced weights & luxury salon aesthetic'
  },
  {
    id: 'outfit',
    name: 'Outfit',
    tag: 'Boutique & Fashion',
    className: 'font-salon-outfit',
    family: "'Outfit'",
    desc: 'Geometric sophistication, clean curves & high-end salon brand feel'
  },
  {
    id: 'inter',
    name: 'Inter',
    tag: 'Crisp Tech',
    className: 'font-salon-inter',
    family: "'Inter'",
    desc: 'Maximum legibility, dense tabular numbers & ultra-sharp alignment'
  },
  {
    id: 'geist',
    name: 'Geist Sans',
    tag: 'Minimalist Clean',
    className: 'font-salon-geist',
    family: "var(--font-geist-sans)",
    desc: 'Precision typography engineered for modern Apple/Vercel cockpits'
  }
];

export const FONT_OPTIONS = CORE_FONT_OPTIONS;

export const loadGoogleFont = (fontName: string) => {
  if (typeof document === 'undefined') return;
  const clean = fontName.trim();
  if (!clean) return;
  const id = `google-font-${clean.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  if (document.getElementById(id)) return;

  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  const encodedName = clean.replace(/\s+/g, '+');
  link.href = `https://fonts.googleapis.com/css2?family=${encodedName}:wght@300;400;500;600;700;800&display=swap`;
  document.head.appendChild(link);
};

// ── UPLOADED / DOWNLOADED FONT STORAGE & DYNAMIC @font-face INJECTOR (IndexedDB) ──
const FONT_IDB_NAME = 'tharo_salon_fonts_db';
const FONT_IDB_STORE = 'uploaded_fonts';

const openFontDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported'));
    }
    const request = window.indexedDB.open(FONT_IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FONT_IDB_STORE)) {
        db.createObjectStore(FONT_IDB_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const saveUploadedFontToDB = async (font: {
  id: string;
  name: string;
  dataUrl: string;
  fileName: string;
}) => {
  try {
    const db = await openFontDB();
    const tx = db.transaction(FONT_IDB_STORE, 'readwrite');
    tx.objectStore(FONT_IDB_STORE).put(font);
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = rej;
    });
  } catch (err) {
    console.error('[SalonInventory] Failed to save font to IndexedDB', err);
  }
};

export const loadUploadedFontsFromDB = async (): Promise<
  Array<{ id: string; name: string; dataUrl: string; fileName: string }>
> => {
  try {
    const db = await openFontDB();
    const tx = db.transaction(FONT_IDB_STORE, 'readonly');
    const store = tx.objectStore(FONT_IDB_STORE);
    const req = store.getAll();
    return new Promise((resolve) => {
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
};

export const deleteUploadedFontFromDB = async (fontId: string) => {
  try {
    const db = await openFontDB();
    const tx = db.transaction(FONT_IDB_STORE, 'readwrite');
    tx.objectStore(FONT_IDB_STORE).delete(fontId);
  } catch {}
};

export const injectFontFaceCSS = (fontName: string, dataUrl: string, id: string) => {
  if (typeof document === 'undefined') return;
  const styleId = `uploaded-font-style-${id}`;
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
    @font-face {
      font-family: '${fontName}';
      src: url('${dataUrl}');
      font-weight: 100 900;
      font-style: normal;
      font-display: swap;
    }
  `;
};

// ── BESPOKE SALON INVENTORY SENSORY AUDIO SYNTHESIZER (Web Audio API - Zero Asset Downloads) ──
export const playInventorySound = (
  type: 'tick' | 'open' | 'close' | 'success' | 'toggle',
  enabled: boolean
) => {
  if (!enabled || typeof window === 'undefined') return;

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'tick') {
      // Crisp 25ms mechanical tick for quantity steppers
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.025);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
      osc.start(now);
      osc.stop(now + 0.025);
    } else if (type === 'open') {
      // Warm 40ms acoustic pop for sheet/modal opening
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(587.33, now + 0.04);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (type === 'close') {
      // Soft 35ms tuck for sheet/modal dismissal
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.035);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      osc.start(now);
      osc.stop(now + 0.035);
    } else if (type === 'success') {
      // Ascending dual harmonic chime (C5 -> E5 -> G5, 180ms) for saved limits & restocks
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.05);
      osc.frequency.setValueAtTime(783.99, now + 0.10);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === 'toggle') {
      // Subtle 20ms tactile blip for filter chips
      osc.type = 'sine';
      osc.frequency.setValueAtTime(700, now);
      osc.frequency.exponentialRampToValueAtTime(500, now + 0.02);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
      osc.start(now);
      osc.stop(now + 0.02);
    }
  } catch {}
};

interface SalonInventoryViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: (product?: SalonProduct) => void;
  onNavigateToExpenses?: () => void;
  onBack?: () => void;
}

interface InventoryStats {
  totalProducts: number;
  retailCount: number;
  supplyCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalRetailValue: number;
  totalCostValue: number;
  potentialMargin: number;
}

type InventorySortMode = 'name' | 'stock_asc' | 'value_desc';

const MOVEMENT_BADGE_MAP: Record<SalonStockMovement['type'], { label: string; cls: string }> = {
  restock: {
    label: 'Restock',
    cls: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-slate-900 dark:border-slate-100'
  },
  pos_sale: {
    label: 'POS Sale',
    cls: 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
  },
  deduct: {
    label: 'Deduction',
    cls: 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
  },
  audit: {
    label: 'Audit Set',
    cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
  }
};

/** Maps stock level against threshold: amber for low stock, rose for out of stock, teal for in-stock. */
const getStockVisualState = (stockLevel: number, lowStockThreshold: number) => {
  if (stockLevel <= 0) {
    return {
      tier: 'out' as const,
      label: 'Out of stock',
      shortLabel: 'Out',
      textCls: 'text-rose-600 dark:text-rose-400',
      badgeCls:
        'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60 font-semibold',
      barCls: 'bg-rose-500'
    };
  }
  if (stockLevel <= lowStockThreshold) {
    return {
      tier: 'low' as const,
      label: 'Low stock',
      shortLabel: 'Low',
      textCls: 'text-amber-600 dark:text-amber-400',
      badgeCls:
        'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60 font-semibold',
      barCls: 'bg-amber-500'
    };
  }
  return {
    tier: 'healthy' as const,
    label: 'In stock',
    shortLabel: 'Healthy',
    textCls: 'text-teal-700 dark:text-teal-300',
    badgeCls:
      'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60 font-semibold',
    barCls: 'bg-teal-600 dark:bg-teal-500'
  };
};

interface InventoryPanelContainerProps {
  isOpen: boolean;
  panelKey: string | null;
  isDesktopLg: boolean;
  isMounted: boolean;
  fontClass: string;
  fontFamily: string;
  onClose: () => void;
  children: React.ReactNode;
}

const InventoryPanelContainer: React.FC<InventoryPanelContainerProps> = ({
  isOpen,
  panelKey,
  isDesktopLg,
  isMounted,
  fontClass,
  fontFamily,
  onClose,
  children,
}) => {
  const dragControls = useDragControls();

  if (isDesktopLg) {
    return (
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.aside
            key="salon-inventory-right-inspector"
            aria-label="Inventory Inspector Panel"
            initial={{ width: 0, opacity: 0, marginLeft: 0 }}
            animate={{ width: 'auto', opacity: 1, marginLeft: 12 }}
            exit={{ width: 0, opacity: 0, marginLeft: 0 }}
            transition={INSPECTOR_SPRING}
            className="hidden lg:block shrink-0 overflow-hidden sticky top-0 z-30"
          >
            <motion.div
              initial={{ x: 28, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 28, opacity: 0 }}
              transition={INSPECTOR_SPRING}
              className="w-[356px] xl:w-[404px] max-h-[calc(100dvh-14.25rem)] flex flex-col rounded-2xl bg-white/92 dark:bg-[#14151a]/92 backdrop-blur-xl border border-slate-200/90 dark:border-white/15 shadow-[0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.42)] overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={panelKey || 'empty'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="flex flex-col flex-1 min-h-0 max-h-[calc(100dvh-14.25rem)] overflow-hidden"
                >
                  {children}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  if (!isMounted || typeof document === 'undefined') return null;
  const portalTarget = document.getElementById('tharo-bento-viewport') || document.body;

  return createPortal(
    <div
      className={`contents ${fontClass}`}
      style={{ '--salon-custom-font': fontFamily, fontFamily } as React.CSSProperties}
    >
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="salon-inventory-mobile-sheet"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-[100] lg:hidden bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-0"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={INSPECTOR_SPRING}
              drag="y"
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 500) {
                  onClose();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[86dvh] flex flex-col rounded-t-[24px] rounded-b-none bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
            >
              {/* Apple HIG Sheet Grabber */}
              <div
                onPointerDown={(e) => dragControls.start(e)}
                className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                aria-hidden="true"
              >
                <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
              </div>
              <div className="flex flex-col flex-1 min-h-0 max-h-[calc(86dvh-1.75rem)] overflow-hidden">
                {children}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    portalTarget
  );
};

export const SalonInventoryView: React.FC<SalonInventoryViewProps> = ({
  tenant,
  onNavigateToPOS,
  onNavigateToExpenses
}) => {
  // Data States
  const [products, setProducts] = useState<SalonProduct[]>([]);
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters, Sort & View States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'Retail' | 'Professional_Supply'>('all');
  const [selectedStockFilter, setSelectedStockFilter] = useState<
    'all' | 'critical' | 'low_stock' | 'out_of_stock' | 'in_stock'
  >('all');
  const [selectedAutoFilter, setSelectedAutoFilter] = useState<'all' | 'auto' | 'without_auto'>('all');
  const [selectedBrand, setSelectedBrand] = useState<string>('all');
  const [sortBy, setSortBy] = useState<InventorySortMode>('name');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [isFilterBarOpen, setIsFilterBarOpen] = useState<boolean>(false);
  const [isLeftRailOpen, setIsLeftRailOpen] = useState<boolean>(true);
  const [isWide2xl, setIsWide2xl] = useState<boolean>(false);
  const [adjustSearchQuery, setAdjustSearchQuery] = useState<string>('');

  // Channel & Department Category Customization (Option C)
  const DEFAULT_CATEGORIES = useMemo(
    () => [
      'Hair Care',
      'Color & Developer',
      'Skin & Facial',
      'Wax & Depilatory',
      'Nails & Lashes',
      'Sanitization & Tools',
      "Men's Grooming"
    ],
    []
  );
  const [channelSettings, setChannelSettings] = useState<{
    retailLabel: string;
    backbarLabel: string;
    customCategories: string[];
  }>({
    retailLabel: 'Retail',
    backbarLabel: 'Backbar',
    customCategories: [
      'Hair Care',
      'Color & Developer',
      'Skin & Facial',
      'Wax & Depilatory',
      'Nails & Lashes',
      'Sanitization & Tools',
      "Men's Grooming"
    ]
  });
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('all');
  const [isCategorySettingsModalOpen, setIsCategorySettingsModalOpen] = useState<boolean>(false);
  const [channelForm, setChannelForm] = useState({
    retailLabel: 'Retail',
    backbarLabel: 'Backbar',
    customCategories: [
      'Hair Care',
      'Color & Developer',
      'Skin & Facial',
      'Wax & Depilatory',
      'Nails & Lashes',
      'Sanitization & Tools',
      "Men's Grooming"
    ]
  });
  const [newCategoryInput, setNewCategoryInput] = useState<string>('');

  // Smart Add Category & Product Assignment Modal state
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState<boolean>(false);
  const [newCategoryModalName, setNewCategoryModalName] = useState<string>('');
  const [categoryModalSelectedProductIds, setCategoryModalSelectedProductIds] = useState<string[]>([]);
  const [categoryModalSearch, setCategoryModalSearch] = useState<string>('');
  const [categoryModalFilterTab, setCategoryModalFilterTab] = useState<'all' | 'matched' | 'selected'>('all');
  const [isCreatingCategory, setIsCreatingCategory] = useState<boolean>(false);
  const [userModifiedSelection, setUserModifiedSelection] = useState<boolean>(false);

  const SUGGESTED_CATEGORY_PRESETS = useMemo(
    () => [
      'Skin & Facial',
      'Hair Care',
      'Color & Developer',
      'Wax & Depilatory',
      'Nails & Lashes',
      "Men's Grooming",
      'Sanitization & Tools',
      'Spa & Body',
      'Shampoo & Wash'
    ],
    []
  );

  // Smart Keyword Auto-Detection Engine for Salon Products
  const getMatchedProductIds = useCallback((catName: string, productList: SalonProduct[]) => {
    const trimmed = catName.trim().toLowerCase();
    if (!trimmed || trimmed.length < 2) return [];

    const domainKeywords: Record<string, string[]> = {
      hair: ['hair', 'shampoo', 'conditioner', 'blowout', 'serum', 'keratin', 'botox', 'scalp', 'straightening', 'smoothening', 'spray', 'mousse', 'mask', 'acai', 'oil'],
      skin: ['skin', 'facial', 'face', 'o3+', 'cream', 'lotion', 'scrub', 'pack', 'cleanser', 'toner', 'moisturizer', 'serum', 'derma', 'peel', 'sheet', 'seaweed'],
      facial: ['facial', 'face', 'o3+', 'scrub', 'pack', 'cleanser', 'toner', 'cream', 'mask', 'seaweed'],
      color: ['color', 'colour', 'developer', 'oxydant', 'majirel', 'tint', 'bleach', 'blond', 'highlight', 'dye', 'streak', 'vol', 'volume'],
      developer: ['developer', 'oxydant', 'majirel', 'color', 'colour', 'vol', 'volume', 'peroxide'],
      wax: ['wax', 'rica', 'cartridge', 'strip', 'honey', 'roll-on', 'depilatory', 'liposoluble', 'heater'],
      depilatory: ['wax', 'strip', 'cartridge', 'depilatory'],
      nail: ['nail', 'polish', 'gel', 'acrylic', 'lacquer', 'remover', 'cuticle', 'manicure', 'pedicure', 'file'],
      beard: ['beard', 'shave', 'aftershave', 'razor', 'trimmer', 'moustache', 'balm'],
      men: ['beard', 'shave', 'men', 'grooming', 'razor', 'cologne'],
      grooming: ['beard', 'shave', 'hair', 'grooming', 'razor', 'wax'],
      tools: ['tool', 'sanitizer', 'sterilizer', 'towel', 'cape', 'comb', 'brush', 'scissors', 'dryer', 'iron', 'foil', 'clipper', 'blade'],
      sanitization: ['sanitizer', 'sterilizer', 'disinfectant', 'hygiene', 'towel', 'cape']
    };

    const matchedKeywords = new Set<string>();
    const words = trimmed.split(/[\s,&/+\-_]+/).filter((w) => w.length >= 2);
    words.forEach((w) => {
      matchedKeywords.add(w);
      Object.entries(domainKeywords).forEach(([key, list]) => {
        if (w.includes(key) || key.includes(w)) {
          list.forEach((kw) => matchedKeywords.add(kw));
        }
      });
    });

    return productList
      .filter((p) => {
        const searchCorpus = `${p.name} ${p.brand || ''} ${p.sku || ''} ${p.description || ''} ${p.subCategory || ''}`.toLowerCase();
        for (const kw of matchedKeywords) {
          if (searchCorpus.includes(kw)) {
            return true;
          }
        }
        return false;
      })
      .map((p) => p._id);
  }, []);

  const matchedProductIds = useMemo(() => {
    return getMatchedProductIds(newCategoryModalName, products);
  }, [newCategoryModalName, products, getMatchedProductIds]);

  const modalFilteredProducts = useMemo(() => {
    let list = products;
    if (categoryModalFilterTab === 'matched') {
      const matchedSet = new Set(matchedProductIds);
      list = list.filter((p) => matchedSet.has(p._id));
    } else if (categoryModalFilterTab === 'selected') {
      const selectedSet = new Set(categoryModalSelectedProductIds);
      list = list.filter((p) => selectedSet.has(p._id));
    }
    if (categoryModalSearch.trim()) {
      const q = categoryModalSearch.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.brand && p.brand.toLowerCase().includes(q)) ||
          (p.sku && p.sku.toLowerCase().includes(q)) ||
          (p.subCategory && p.subCategory.toLowerCase().includes(q))
      );
    }
    return list;
  }, [products, categoryModalFilterTab, matchedProductIds, categoryModalSelectedProductIds, categoryModalSearch]);

  const handleOpenAddCategoryModal = (initialName: string = '') => {
    setNewCategoryModalName(initialName);
    setCategoryModalSearch('');
    setCategoryModalFilterTab('all');
    setUserModifiedSelection(false);
    const matched = initialName ? getMatchedProductIds(initialName, products) : [];
    setCategoryModalSelectedProductIds(matched);
    setIsAddCategoryModalOpen(true);
    playInventorySound('open', isSoundEnabled);
  };

  const handleCategoryNameChange = (val: string) => {
    setNewCategoryModalName(val);
    if (!userModifiedSelection) {
      const matched = getMatchedProductIds(val, products);
      setCategoryModalSelectedProductIds(matched);
    }
  };

  const handleApplyPresetCategory = (name: string) => {
    setNewCategoryModalName(name);
    const matched = getMatchedProductIds(name, products);
    setCategoryModalSelectedProductIds(matched);
    setUserModifiedSelection(false);
    playInventorySound('toggle', isSoundEnabled);
  };

  const handleSelectAllMatched = () => {
    setCategoryModalSelectedProductIds(matchedProductIds);
    setUserModifiedSelection(true);
    playInventorySound('toggle', isSoundEnabled);
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = modalFilteredProducts.map((p) => p._id);
    setCategoryModalSelectedProductIds((prev) => {
      const set = new Set([...prev, ...filteredIds]);
      return Array.from(set);
    });
    setUserModifiedSelection(true);
    playInventorySound('toggle', isSoundEnabled);
  };

  const handleDeselectAll = () => {
    setCategoryModalSelectedProductIds([]);
    setUserModifiedSelection(true);
    playInventorySound('toggle', isSoundEnabled);
  };

  const handleToggleProductSelection = (productId: string) => {
    setUserModifiedSelection(true);
    setCategoryModalSelectedProductIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      } else {
        return [...prev, productId];
      }
    });
    playInventorySound('toggle', isSoundEnabled);
  };

  const handleCreateCategoryWithProducts = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedName = newCategoryModalName.trim();
    if (!trimmedName) {
      setStatusMessage({ type: 'error', text: 'Please enter a category name.' });
      return;
    }

    setIsCreatingCategory(true);
    try {
      // 1. Update channelSettings with the new category if not already present
      let currentCats = channelSettings.customCategories || [...DEFAULT_CATEGORIES];
      const exists = currentCats.some((c) => c.toLowerCase() === trimmedName.toLowerCase());
      if (!exists) {
        currentCats = [...currentCats, trimmedName];
        const newSettings = {
          ...channelSettings,
          customCategories: currentCats
        };
        setChannelSettings(newSettings);
        localStorage.setItem(`tharo_salon_channel_settings_${tenantId}`, JSON.stringify(newSettings));
        try {
          await apiClient(`/api/salon/inventory/settings?tenantId=${tenantId}`, {
            method: 'PUT',
            body: JSON.stringify(newSettings)
          });
        } catch (err) {
          console.warn('[SalonInventoryView] Could not persist category settings remotely:', err);
        }
      }

      // 2. Assign selected products to this category
      if (categoryModalSelectedProductIds.length > 0) {
        const selectedSet = new Set(categoryModalSelectedProductIds);
        // Instant optimistic update in local state
        setProducts((prev) =>
          prev.map((p) =>
            selectedSet.has(p._id) ? { ...p, subCategory: trimmedName } : p
          )
        );

        // Persist to backend
        try {
          await Promise.all(
            categoryModalSelectedProductIds.map((id) =>
              apiClient(`/api/salon/products/${id}?tenantId=${tenantId}`, {
                method: 'PUT',
                body: JSON.stringify({ subCategory: trimmedName })
              })
            )
          );
        } catch (err) {
          console.warn('[SalonInventoryView] Failed to persist some product subCategory updates:', err);
        }
      }

      // 3. Switch active category to this category
      setSelectedSubCategory(trimmedName);
      setIsAddCategoryModalOpen(false);
      playInventorySound('success', isSoundEnabled);
      broadcastInventoryChange();

      setStatusMessage({
        type: 'success',
        text: `Category "${trimmedName}" created with ${categoryModalSelectedProductIds.length} product(s) assigned.`
      });
    } catch (err: any) {
      console.error('[SalonInventoryView] Error creating category:', err);
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to create category.' });
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const availableSubCategories = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();

    const configured = channelSettings.customCategories || DEFAULT_CATEGORIES;
    configured.forEach((cat) => {
      const trimmed = cat.trim();
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        seen.add(trimmed.toLowerCase());
        list.push(trimmed);
      }
    });

    products.forEach((p) => {
      if (p.subCategory && p.subCategory.trim()) {
        const trimmed = p.subCategory.trim();
        if (!seen.has(trimmed.toLowerCase())) {
          seen.add(trimmed.toLowerCase());
          list.push(trimmed);
        }
      }
    });

    return list;
  }, [channelSettings.customCategories, DEFAULT_CATEGORIES, products]);

  const subCategoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    products.forEach((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return;
      const cat = p.subCategory?.trim() || 'Hair Care';
      map[cat] = (map[cat] || 0) + 1;
    });
    return map;
  }, [products, selectedCategory]);

  // Popover Menus (Toolbar More, Alerts, Row Action Menu)
  const [isAlertsOpen, setIsAlertsOpen] = useState<boolean>(false);
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState<boolean>(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [rowMenuPos, setRowMenuPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const alertPopoverRef = useRef<HTMLDivElement>(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  // Typography / Bespoke Font State
  const [activeFont, setActiveFont] = useState<string>('jakarta');
  const [isFontMenuOpen, setIsFontMenuOpen] = useState<boolean>(false);
  const fontMenuRef = useRef<HTMLDivElement>(null);
  const fontHoverTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [customFonts, setCustomFonts] = useState<SalonFontItem[]>([]);
  const [isFontUploading, setIsFontUploading] = useState<boolean>(false);

  const handleFontMouseEnter = () => {
    if (fontHoverTimerRef.current) {
      clearTimeout(fontHoverTimerRef.current);
      fontHoverTimerRef.current = null;
    }
    setIsFontMenuOpen(true);
  };

  const handleFontMouseLeave = () => {
    fontHoverTimerRef.current = setTimeout(() => {
      setIsFontMenuOpen(false);
    }, 250);
  };

  useEffect(() => {
    // 1. Load Google custom fonts metadata from localStorage
    try {
      const savedCustom = localStorage.getItem('tharo_salon_custom_fonts');
      if (savedCustom) {
        const parsed = JSON.parse(savedCustom);
        if (Array.isArray(parsed)) {
          setCustomFonts(parsed);
          parsed.forEach((f) => {
            if (f.name && !f.isUploaded) loadGoogleFont(f.name);
          });
        }
      }
    } catch {}

    // 2. Load downloaded/uploaded fonts from IndexedDB & inject @font-face rules
    loadUploadedFontsFromDB().then((uploadedList) => {
      if (uploadedList && uploadedList.length > 0) {
        uploadedList.forEach((uf) => {
          injectFontFaceCSS(uf.name, uf.dataUrl, uf.id);
        });
        setCustomFonts((prev) => {
          const uploadedItems: SalonFontItem[] = uploadedList.map((uf) => ({
            id: uf.id,
            name: uf.name,
            tag: 'Downloaded Font',
            family: `'${uf.name}'`,
            desc: `Downloaded font file (${uf.fileName || uf.name})`,
            isCustom: true,
            isUploaded: true
          }));
          const existingIds = new Set(uploadedItems.map((u) => u.id));
          return [...uploadedItems, ...prev.filter((p) => !existingIds.has(p.id))];
        });
      }
    });

    // 3. Load active font
    try {
      const saved = localStorage.getItem('tharo_salon_inventory_font');
      if (saved) {
        setActiveFont(saved);
        if (!['jakarta', 'outfit', 'inter', 'geist'].includes(saved)) {
          loadGoogleFont(saved);
        }
      }
    } catch {}
  }, []);

  const allFontOptions = useMemo<SalonFontItem[]>(() => {
    return [...customFonts, ...CORE_FONT_OPTIONS];
  }, [customFonts]);

  const activeFontDisplayName = useMemo(() => {
    const found = allFontOptions.find(
      (f) => f.id === activeFont || f.name.toLowerCase() === activeFont.toLowerCase()
    );
    if (found) return found.name.replace(' Sans', '');
    return activeFont;
  }, [activeFont, allFontOptions]);

  const activeFontFamily = useMemo(() => {
    if (activeFont === 'jakarta') return "'Plus Jakarta Sans', system-ui, sans-serif";
    if (activeFont === 'outfit') return "'Outfit', system-ui, sans-serif";
    if (activeFont === 'inter') return "'Inter', system-ui, sans-serif";
    if (activeFont === 'geist') return "var(--font-geist-sans), system-ui, sans-serif";

    const custom = allFontOptions.find(
      (f) => f.id === activeFont || f.name.toLowerCase() === activeFont.toLowerCase()
    );
    if (custom) return `'${custom.name}', system-ui, sans-serif`;

    return `'${activeFont}', system-ui, sans-serif`;
  }, [activeFont, allFontOptions]);

  const activeFontClass = useMemo(() => {
    if (['jakarta', 'outfit', 'inter', 'geist'].includes(activeFont)) {
      return `font-salon-${activeFont}`;
    }
    return 'font-salon-custom';
  }, [activeFont]);

  const handleSelectFont = (fontKey: string) => {
    setActiveFont(fontKey);
    try {
      localStorage.setItem('tharo_salon_inventory_font', fontKey);
    } catch {}
    window.dispatchEvent(new CustomEvent('salon-inventory-font-changed', { detail: fontKey }));
    playInventorySound('toggle', isSoundEnabled);
  };

  const handleFontFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['ttf', 'otf', 'woff', 'woff2'].includes(ext || '')) {
      setStatusMessage({ type: 'error', text: 'Please upload a valid font file (.ttf, .otf, .woff, or .woff2)' });
      return;
    }

    setIsFontUploading(true);
    const rawName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ').trim();
    const fontName = rawName
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    const fontId = `upload-${rawName.toLowerCase().replace(/\s+/g, '-')}`;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = reader.result as string;
        if (!dataUrl) throw new Error('Could not read font file');

        injectFontFaceCSS(fontName, dataUrl, fontId);
        await saveUploadedFontToDB({ id: fontId, name: fontName, dataUrl, fileName: file.name });

        const newItem: SalonFontItem = {
          id: fontId,
          name: fontName,
          tag: 'Downloaded Font',
          family: `'${fontName}'`,
          desc: `Downloaded font file (${file.name})`,
          isCustom: true,
          isUploaded: true
        };

        const updated = [newItem, ...customFonts.filter((f) => f.id !== fontId)];
        setCustomFonts(updated);
        try {
          localStorage.setItem(
            'tharo_salon_custom_fonts',
            JSON.stringify(updated.filter((f) => !f.isUploaded))
          );
        } catch {}

        handleSelectFont(fontName);
        setStatusMessage({ type: 'success', text: `Downloaded font "${fontName}" added & applied successfully!` });
        playInventorySound('success', isSoundEnabled);
      } catch (err: any) {
        setStatusMessage({ type: 'error', text: err?.message || 'Failed to process font file' });
      } finally {
        setIsFontUploading(false);
      }
    };
    reader.onerror = () => {
      setStatusMessage({ type: 'error', text: 'Failed to read font file' });
      setIsFontUploading(false);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveCustomFont = async (fontId: string) => {
    const targetFont = customFonts.find((f) => f.id === fontId);
    const updated = customFonts.filter((f) => f.id !== fontId && f.name !== fontId);
    setCustomFonts(updated);
    try {
      localStorage.setItem('tharo_salon_custom_fonts', JSON.stringify(updated.filter((f) => !f.isUploaded)));
    } catch {}

    if (targetFont?.isUploaded || fontId.startsWith('upload-')) {
      await deleteUploadedFontFromDB(fontId);
      const styleEl = document.getElementById(`uploaded-font-style-${fontId}`);
      if (styleEl) styleEl.remove();
    }

    if (
      activeFont === fontId ||
      activeFont.toLowerCase() === fontId.toLowerCase() ||
      (targetFont && activeFont.toLowerCase() === targetFont.name.toLowerCase())
    ) {
      handleSelectFont('jakarta');
    }
    setStatusMessage({ type: 'success', text: 'Font removed.' });
  };

  // Audio & Tactile Feedback State
  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(true);
  const isSoundEnabledRef = useRef<boolean>(true);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    isSoundEnabledRef.current = isSoundEnabled;
  }, [isSoundEnabled]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('tharo_inventory_sound_enabled');
      if (saved !== null) {
        setIsSoundEnabled(saved === 'true');
        isSoundEnabledRef.current = saved === 'true';
      }
    } catch {}
  }, []);

  const handleToggleSound = () => {
    setIsSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tharo_inventory_sound_enabled', String(next));
      } catch {}
      if (next) playInventorySound('success', true);
      return next;
    });
  };

  // Unified Product Inspector / Detail Sheet (Replaces crowded per-row/card buttons)
  const [inspectProduct, setInspectProduct] = useState<SalonProduct | null>(null);
  const [inspectTab, setInspectTab] = useState<'overview' | 'history'>('overview');
  const [historyEntries, setHistoryEntries] = useState<SalonStockMovement[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState<boolean>(false);

  // Modals (Add/Edit Product + Stock Adjustment + Quick Batch Set)
  const [isProductModalOpen, setIsProductModalOpen] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<SalonProduct | null>(null);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState<boolean>(false);
  const [adjustTargetProduct, setAdjustTargetProduct] = useState<SalonProduct | null>(null);
  const [batchModalProduct, setBatchModalProduct] = useState<SalonProduct | null>(null);
  const [batchModalQty, setBatchModalQty] = useState<number>(5);
  const [batchModalThreshold, setBatchModalThreshold] = useState<number>(4);
  const [batchModalAuto, setBatchModalAuto] = useState<boolean>(false);
  const [batchModalDate, setBatchModalDate] = useState<string>('');
  const [batchModalInterval, setBatchModalInterval] = useState<'none' | 'weekly' | 'biweekly' | 'monthly'>('none');

  // Bulk Settings Modal & Multi-Select State
  const [isBulkThresholdModalOpen, setIsBulkThresholdModalOpen] = useState<boolean>(false);
  const [bulkModalTab, setBulkModalTab] = useState<'threshold' | 'batch'>('threshold');
  const [bulkThresholdScope, setBulkThresholdScope] = useState<'all' | 'retail' | 'backbar' | 'selected'>('all');
  const [bulkThresholdValue, setBulkThresholdValue] = useState<number>(4);
  const [bulkRestockBatchValue, setBulkRestockBatchValue] = useState<number>(10);
  const [bulkAutoRestockToggle, setBulkAutoRestockToggle] = useState<'keep' | 'enable' | 'disable'>('keep');
  const [bulkRestockDate, setBulkRestockDate] = useState<string>('');
  const [bulkRestockInterval, setBulkRestockInterval] = useState<'none' | 'weekly' | 'biweekly' | 'monthly'>('none');
  const [bulkDateAction, setBulkDateAction] = useState<'keep' | 'set' | 'clear'>('keep');
  const [isBatchMoreOpen, setIsBatchMoreOpen] = useState<boolean>(false);
  const batchMoreMenuRef = useRef<HTMLDivElement>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState<boolean>(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkSearchQuery, setBulkSearchQuery] = useState<string>('');

  // SSR-Safe Portal Mount, Responsive Breakpoint & Mobile Body Scroll Lock
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [isDesktopLg, setIsDesktopLg] = useState<boolean>(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const mq2xl = window.matchMedia('(min-width: 1536px)');
    const syncBreakpoint = () => {
      setIsDesktopLg(mq.matches);
      setIsWide2xl(mq2xl.matches);
    };
    const id = window.requestAnimationFrame(() => {
      setIsMounted(true);
      syncBreakpoint();
      try {
        const savedRail = localStorage.getItem('tharo_salon_inv_rail_open');
        if (savedRail === 'true') setIsLeftRailOpen(true);
        else if (savedRail === 'false') setIsLeftRailOpen(false);
        else setIsLeftRailOpen(window.innerWidth >= 1280);
      } catch {
        setIsLeftRailOpen(window.innerWidth >= 1280);
      }
    });
    mq.addEventListener('change', syncBreakpoint);
    mq2xl.addEventListener('change', syncBreakpoint);
    return () => {
      window.cancelAnimationFrame(id);
      mq.removeEventListener('change', syncBreakpoint);
      mq2xl.removeEventListener('change', syncBreakpoint);
    };
  }, []);

  const isAnyModalActive = Boolean(
    isAdjustModalOpen ||
    batchModalProduct ||
    isProductModalOpen ||
    isBulkThresholdModalOpen ||
    isBulkDeleteModalOpen ||
    inspectProduct ||
    isCategorySettingsModalOpen ||
    isAddCategoryModalOpen
  );

  const activeInspectorKey = isAddCategoryModalOpen
    ? 'add-category'
    : isCategorySettingsModalOpen
      ? 'category-settings'
      : isBulkDeleteModalOpen
        ? 'bulk-delete'
        : isBulkThresholdModalOpen
          ? 'bulk-threshold'
          : batchModalProduct
            ? `batch-${batchModalProduct._id}`
            : isAdjustModalOpen && adjustTargetProduct
              ? `adjust-${adjustTargetProduct._id}`
              : isProductModalOpen
                ? `product-${editingProduct?._id || 'new'}`
                : inspectProduct
                  ? `inspect-${inspectProduct._id}`
                  : null;

  const closeAllInventoryPanels = useCallback(() => {
    setInspectProduct(null);
    setIsProductModalOpen(false);
    setIsAdjustModalOpen(false);
    setBatchModalProduct(null);
    setIsBulkThresholdModalOpen(false);
    setIsBulkDeleteModalOpen(false);
    setIsCategorySettingsModalOpen(false);
    setIsAddCategoryModalOpen(false);
    setIsBatchMoreOpen(false);
  }, []);

  const isEffectiveLeftRailOpen = isDesktopLg && isLeftRailOpen && (!isAnyModalActive || isWide2xl);

  const handleToggleLeftRail = () => {
    if (isDesktopLg && isAnyModalActive && !isWide2xl && isLeftRailOpen) {
      closeAllInventoryPanels();
      playInventorySound('toggle', isSoundEnabled);
      return;
    }
    const next = !isLeftRailOpen;
    setIsLeftRailOpen(next);
    try {
      localStorage.setItem('tharo_salon_inv_rail_open', String(next));
    } catch {}
    if (next && isAnyModalActive && !isWide2xl) {
      closeAllInventoryPanels();
    }
    playInventorySound('toggle', isSoundEnabled);
  };

  useEffect(() => {
    if (!isMounted || typeof document === 'undefined') return;
    // Only lock page scroll on compact/mobile viewports where sheet overlays the screen
    if (isAnyModalActive && !isDesktopLg) {
      const bento = document.getElementById('tharo-bento-viewport');
      const hubScroll = bento?.querySelector('.overflow-y-auto') as HTMLElement | null;
      const originalBodyOverflow = document.body.style.overflow;
      const originalHubOverflow = hubScroll ? hubScroll.style.overflow : '';

      document.body.style.overflow = 'hidden';
      if (hubScroll) {
        hubScroll.style.overflow = 'hidden';
      }
      return () => {
        document.body.style.overflow = originalBodyOverflow;
        if (hubScroll) {
          hubScroll.style.overflow = originalHubOverflow;
        }
      };
    }
  }, [isAnyModalActive, isMounted, isDesktopLg]);

  const renderPortal = (children: React.ReactNode) => {
    if (!isMounted || typeof document === 'undefined') return null;
    const target =
      document.getElementById('tharo-bento-viewport') ||
      document.body;
    return createPortal(
      <div
        className={`contents ${activeFontClass}`}
        style={{ '--salon-custom-font': activeFontFamily, fontFamily: activeFontFamily } as React.CSSProperties}
      >
        {children}
      </div>,
      target
    );
  };

  // Form States - Product Add/Edit
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    category: 'Retail' as 'Retail' | 'Professional_Supply',
    subCategory: 'Hair Care',
    brand: 'Moroccanoil',
    volume: '250ml',
    supplierName: '',
    stockLevel: 20,
    lowStockThreshold: 5,
    price: 1500,
    costPrice: 900,
    commissionRate: 10,
    description: '',
    autoRestockEnabled: false,
    autoRestockQuantity: 5,
    autoRestockDate: '',
    autoRestockInterval: 'none' as 'none' | 'weekly' | 'biweekly' | 'monthly'
  });

  // Form States - Stock Adjust + Expense Link
  const [adjustMode, setAdjustMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [adjustQuantity, setAdjustQuantity] = useState<number>(5);
  const [adjustReason, setAdjustReason] = useState<string>('Shipment Received / PO Restock');
  const [adjustNotes, setAdjustNotes] = useState<string>('');
  const [recordPurchaseExpense, setRecordPurchaseExpense] = useState<boolean>(false);
  const [adjustUnitCost, setAdjustUnitCost] = useState<number>(0);
  const [adjustSupplier, setAdjustSupplier] = useState<string>('');
  const [adjustPaymentMethod, setAdjustPaymentMethod] = useState<'bank_transfer' | 'upi' | 'cash' | 'card'>('bank_transfer');

  const tenantId = tenant?.id || 'tharo-demo';

  const broadcastInventoryChange = () => {
    try {
      window.dispatchEvent(new CustomEvent('salon-inventory-updated'));
    } catch {
      // Ignore SSR edge
    }
  };

  // Fetch Inventory and Stats with auto-retry resilience
  const fetchInventory = async (silent = false, retries = 2) => {
    if (!silent) setIsLoading(true);
    try {
      const [prodsRes, statsRes] = await Promise.all([
        apiClient<{ success: boolean; products: SalonProduct[] }>(`/api/salon/products?tenantId=${tenantId}`),
        apiClient<{ success: boolean; stats: InventoryStats }>(`/api/salon/inventory/stats?tenantId=${tenantId}`)
      ]);

      if (prodsRes?.products) {
        setProducts(prodsRes.products);
        setInspectProduct((prev) =>
          prev ? prodsRes.products.find((item) => item._id === prev._id) || prev : null
        );
      }
      if (statsRes?.stats) {
        setStats(statsRes.stats);
      }
      setStatusMessage((prev) => (prev?.type === 'error' ? null : prev));
    } catch (err: any) {
      if (retries > 0) {
        // Backend service might be starting up; retry after brief delay
        await new Promise((resolve) => setTimeout(resolve, 1200));
        return fetchInventory(silent, retries - 1);
      }
      console.error('[SalonInventoryView] Fetch error:', err);
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Failed to load inventory. Please check server connection.'
      });
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchInventory();
    fetchChannelSettings();
    const onInventoryUpdated = () => fetchInventory(true);
    window.addEventListener('salon-inventory-updated', onInventoryUpdated);
    return () => {
      window.removeEventListener('salon-inventory-updated', onInventoryUpdated);
      if (fontHoverTimerRef.current) clearTimeout(fontHoverTimerRef.current);
    };
  }, [tenantId]);

  // Load Channel Names & Categories from LocalStorage + Server
  const fetchChannelSettings = async () => {
    try {
      const cached = localStorage.getItem(`tharo_salon_channel_settings_${tenantId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.retailLabel && parsed?.backbarLabel) {
          setChannelSettings({
            retailLabel: parsed.retailLabel,
            backbarLabel: parsed.backbarLabel,
            customCategories: Array.isArray(parsed.customCategories) && parsed.customCategories.length > 0
              ? parsed.customCategories
              : DEFAULT_CATEGORIES
          });
        }
      }

      const res = await apiClient<{ success: boolean; settings: SalonInventorySettings }>(
        `/api/salon/inventory/settings?tenantId=${tenantId}`
      );
      if (res?.success && res.settings) {
        const fresh = {
          retailLabel: res.settings.retailLabel || 'Retail',
          backbarLabel: res.settings.backbarLabel || 'Backbar',
          customCategories: Array.isArray(res.settings.customCategories) && res.settings.customCategories.length > 0
            ? res.settings.customCategories
            : DEFAULT_CATEGORIES
        };
        setChannelSettings(fresh);
        localStorage.setItem(`tharo_salon_channel_settings_${tenantId}`, JSON.stringify(fresh));
      }
    } catch {}
  };

  const handleSaveChannelSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalRetail = channelForm.retailLabel.trim() || 'Retail';
    const finalBackbar = channelForm.backbarLabel.trim() || 'Backbar';
    const finalCats = channelForm.customCategories.length > 0 ? channelForm.customCategories : DEFAULT_CATEGORIES;

    setActionLoading(true);
    try {
      const payload = {
        retailLabel: finalRetail,
        backbarLabel: finalBackbar,
        customCategories: finalCats
      };
      setChannelSettings(payload);
      localStorage.setItem(`tharo_salon_channel_settings_${tenantId}`, JSON.stringify(payload));

      const res = await apiClient<{ success: boolean; settings: SalonInventorySettings }>(
        `/api/salon/inventory/settings?tenantId=${tenantId}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload)
        }
      );
      if (res?.success) {
        setStatusMessage({
          type: 'success',
          text: `Channel names & categories saved ("${finalRetail}" & "${finalBackbar}").`
        });
        setIsCategorySettingsModalOpen(false);
        playInventorySound('success', isSoundEnabled);
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to update channel settings.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenCategorySettings = () => {
    setIsHeaderMenuOpen(false);
    if (isCategorySettingsModalOpen && !isAddCategoryModalOpen) {
      closeAllInventoryPanels();
      playInventorySound('close', isSoundEnabled);
      return;
    }
    closeAllInventoryPanels();
    setChannelForm({
      retailLabel: channelSettings.retailLabel || 'Retail',
      backbarLabel: channelSettings.backbarLabel || 'Backbar',
      customCategories: [...(channelSettings.customCategories || DEFAULT_CATEGORIES)]
    });
    setNewCategoryInput('');
    setIsCategorySettingsModalOpen(true);
    playInventorySound('open', isSoundEnabled);
  };

  const handleAddCategoryToForm = () => {
    const trimmed = newCategoryInput.trim();
    if (!trimmed) return;
    if (channelForm.customCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setStatusMessage({ type: 'error', text: `Category "${trimmed}" already exists.` });
      return;
    }
    setChannelForm((prev) => ({
      ...prev,
      customCategories: [...prev.customCategories, trimmed]
    }));
    setNewCategoryInput('');
    playInventorySound('success', isSoundEnabled);
  };

  const handleRemoveCategoryFromForm = (categoryToRemove: string) => {
    if (channelForm.customCategories.length <= 1) {
      setStatusMessage({ type: 'error', text: 'You must have at least one department category.' });
      return;
    }
    setChannelForm((prev) => ({
      ...prev,
      customCategories: prev.customCategories.filter((c) => c !== categoryToRemove)
    }));
    playInventorySound('close', isSoundEnabled);
  };

  const handleResetCategoriesToDefault = () => {
    setChannelForm((prev) => ({
      ...prev,
      customCategories: [...DEFAULT_CATEGORIES]
    }));
    playInventorySound('toggle', isSoundEnabled);
  };

  const handleAddCategoryQuick = async () => {
    const trimmed = newCategoryInput.trim();
    if (!trimmed) return;
    if (channelSettings.customCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedSubCategory(trimmed);
      setNewCategoryInput('');
      return;
    }
    const updated = [...channelSettings.customCategories, trimmed];
    const newSettings = {
      ...channelSettings,
      customCategories: updated
    };
    setChannelSettings(newSettings);
    setSelectedSubCategory(trimmed);
    setNewCategoryInput('');
    playInventorySound('success', isSoundEnabled);

    try {
      localStorage.setItem(`tharo_salon_channel_settings_${tenantId}`, JSON.stringify(newSettings));
      await apiClient(`/api/salon/inventory/settings?tenantId=${tenantId}`, {
        method: 'PUT',
        body: JSON.stringify(newSettings)
      });
      setStatusMessage({ type: 'success', text: `Category "${trimmed}" created.` });
    } catch {
      // Offline fallback already updated in state and localStorage
    }
  };

  useEffect(() => {
    if (!statusMessage) return;
    const timer = setTimeout(() => setStatusMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [statusMessage]);

  // Close popovers on outside click, Escape, or scroll
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const el = (target instanceof Element ? target : (target as Node).parentElement) as HTMLElement | null;
      if (!el) return;

      // Never close if interaction was inside trigger buttons or active sheets/drawers
      if (el.closest?.('[data-alerts-trigger]') || el.closest?.('[data-alerts-sheet]')) {
        return;
      }
      if (el.closest?.('[data-tools-trigger]') || el.closest?.('[data-tools-sheet]')) {
        return;
      }

      if (
        alertPopoverRef.current &&
        !alertPopoverRef.current.contains(el)
      ) {
        setIsAlertsOpen(false);
      }
      if (
        headerMenuRef.current &&
        !headerMenuRef.current.contains(el)
      ) {
        setIsHeaderMenuOpen(false);
      }
      if (
        fontMenuRef.current &&
        !fontMenuRef.current.contains(el)
      ) {
        setIsFontMenuOpen(false);
      }
      if (
        batchMoreMenuRef.current &&
        !batchMoreMenuRef.current.contains(el)
      ) {
        setIsBatchMoreOpen(false);
      }
      if (!el.closest?.('[data-row-menu]')) {
        setOpenRowMenuId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        playInventorySound('toggle', isSoundEnabledRef.current);
        return;
      }

      if (e.key === 'Escape') {
        setIsAlertsOpen(false);
        setIsHeaderMenuOpen(false);
        setIsFontMenuOpen(false);
        setIsBatchMoreOpen(false);
        setOpenRowMenuId(null);
        setIsAdjustModalOpen(false);
        setIsProductModalOpen(false);
        setIsBulkThresholdModalOpen(false);
        setIsBulkDeleteModalOpen(false);
        setIsCategorySettingsModalOpen(false);
        setIsAddCategoryModalOpen(false);
        setInspectProduct(null);
        setBatchModalProduct(null);
        playInventorySound('close', isSoundEnabledRef.current);
      }
    };
    const handleScroll = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('[data-row-menu]')) return;
      setOpenRowMenuId(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, []);

  const uniqueBrands = useMemo(() => {
    const brandsSet = new Set<string>();
    products.forEach((p) => {
      if (p.brand) brandsSet.add(p.brand.trim());
    });
    return Array.from(brandsSet).sort();
  }, [products]);

  const activeFilterCount =
    (selectedBrand !== 'all' ? 1 : 0) +
    (selectedStockFilter !== 'all' ? 1 : 0) +
    (selectedAutoFilter !== 'all' ? 1 : 0) +
    (selectedSubCategory !== 'all' ? 1 : 0) +
    (sortBy !== 'name' ? 1 : 0);

  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (selectedSubCategory !== 'all' && (p.subCategory || 'Hair Care') !== selectedSubCategory) return false;
      if (selectedStockFilter === 'critical' && p.stockLevel > p.lowStockThreshold) return false;
      if (selectedStockFilter === 'low_stock' && !(p.stockLevel <= p.lowStockThreshold && p.stockLevel > 0)) return false;
      if (selectedStockFilter === 'out_of_stock' && p.stockLevel !== 0) return false;
      if (selectedStockFilter === 'in_stock' && p.stockLevel <= p.lowStockThreshold) return false;
      if (selectedAutoFilter === 'auto' && !p.autoRestockEnabled) return false;
      if (selectedAutoFilter === 'without_auto' && p.autoRestockEnabled) return false;
      if (selectedBrand !== 'all' && p.brand !== selectedBrand) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q) ||
          (p.subCategory || '').toLowerCase().includes(q) ||
          (p.volume || '').toLowerCase().includes(q) ||
          (p.supplierName || '').toLowerCase().includes(q);
        if (!hit) return false;
      }

      return true;
    });

    if (sortBy === 'stock_asc') {
      return [...list].sort((a, b) => a.stockLevel - b.stockLevel);
    }
    if (sortBy === 'value_desc') {
      return [...list].sort(
        (a, b) =>
          (b.stockLevel || 0) * (b.category === 'Retail' ? b.price || 0 : b.costPrice || 0) -
          (a.stockLevel || 0) * (a.category === 'Retail' ? a.price || 0 : a.costPrice || 0)
      );
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [products, selectedCategory, selectedSubCategory, selectedStockFilter, selectedAutoFilter, selectedBrand, searchQuery, sortBy]);

  const filteredAdjustProducts = useMemo(() => {
    if (!adjustSearchQuery.trim()) return products;
    const q = adjustSearchQuery.toLowerCase().trim();
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.supplierName || '').toLowerCase().includes(q)
    );
  }, [products, adjustSearchQuery]);

  const criticalItems = useMemo(() => {
    return products
      .filter((p) => p.stockLevel <= p.lowStockThreshold)
      .sort((a, b) => a.stockLevel - b.stockLevel);
  }, [products]);

  const computedStats = useMemo<InventoryStats>(() => {
    if (stats) return stats;
    let retailCount = 0;
    let supplyCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let totalRetailValue = 0;
    let totalCostValue = 0;
    for (const p of products) {
      if (p.category === 'Retail') {
        retailCount++;
        totalRetailValue += (p.stockLevel || 0) * (p.price || 0);
      } else {
        supplyCount++;
      }
      totalCostValue += (p.stockLevel || 0) * (p.costPrice || 0);
      if (p.stockLevel === 0) outOfStockCount++;
      else if (p.stockLevel <= p.lowStockThreshold) lowStockCount++;
    }
    return {
      totalProducts: products.length,
      retailCount,
      supplyCount,
      lowStockCount,
      outOfStockCount,
      totalRetailValue,
      totalCostValue,
      potentialMargin: Math.max(0, totalRetailValue - totalCostValue)
    };
  }, [stats, products]);

  const retailLowCount = useMemo(() => {
    return products.filter((p) => p.category === 'Retail' && p.stockLevel <= p.lowStockThreshold).length;
  }, [products]);

  const supplyLowCount = useMemo(() => {
    return products.filter((p) => p.category === 'Professional_Supply' && p.stockLevel <= p.lowStockThreshold).length;
  }, [products]);

  // Quick In-Line Stock Adjust (+ / -) with deterministic target level
  const handleInlineStockAdjust = async (product: SalonProduct, delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const currentItem = products.find((p) => p._id === product._id) || product;
    const currentStock = currentItem.stockLevel ?? 0;
    const newStock = Math.max(0, currentStock + delta);
    if (newStock === currentStock) return;

    playInventorySound(delta > 1 ? 'success' : delta > 0 ? 'tick' : 'close', isSoundEnabled);

    setProducts((prev) =>
      prev.map((item) => (item._id === product._id ? { ...item, stockLevel: newStock } : item))
    );
    setInspectProduct((prev) => (prev?._id === product._id ? { ...prev, stockLevel: newStock } : prev));

    try {
      const res = await apiClient<{ success: boolean; product: SalonProduct }>(
        `/api/salon/products/${product._id}/stock?tenantId=${tenantId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            newStockLevel: newStock,
            reason: delta > 0 ? `Quick Restock (+${delta})` : `Quick Consumption (${delta})`
          })
        }
      );
      if (res?.success && res.product) {
        setProducts((prev) => prev.map((p) => (p._id === res.product._id ? res.product : p)));
        setInspectProduct((prev) => (prev?._id === res.product._id ? res.product : prev));
      }
      const statsRes = await apiClient<{ success: boolean; stats: InventoryStats }>(
        `/api/salon/inventory/stats?tenantId=${tenantId}`
      );
      if (statsRes?.stats) setStats(statsRes.stats);
      broadcastInventoryChange();
    } catch (err) {
      console.error('[SalonInventoryView] In-line adjust error:', err);
      fetchInventory(true);
      setStatusMessage({ type: 'error', text: 'Failed to update stock on server.' });
    }
  };

  // Load Stock Movement History for Inspector Drawer
  const loadProductHistory = async (product: SalonProduct) => {
    setHistoryEntries([]);
    setIsHistoryLoading(true);
    try {
      const res = await apiClient<{ success: boolean; history: SalonStockMovement[] }>(
        `/api/salon/products/${product._id}/history?tenantId=${tenantId}`
      );
      if (res?.success && Array.isArray(res.history)) {
        setHistoryEntries(res.history);
      }
    } catch {
      setHistoryEntries(Array.isArray(product.stockHistory) ? [...product.stockHistory].reverse() : []);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const handleOpenInspector = (product: SalonProduct, defaultTab: 'overview' | 'history' = 'overview') => {
    setOpenRowMenuId(null);
    if (inspectProduct?._id === product._id && activeInspectorKey === `inspect-${product._id}`) {
      closeAllInventoryPanels();
      playInventorySound('close', isSoundEnabled);
      return;
    }
    closeAllInventoryPanels();
    setInspectProduct(product);
    setInspectTab(defaultTab);
    playInventorySound('open', isSoundEnabled);
    if (defaultTab === 'history') {
      loadProductHistory(product);
    }
  };

  // Open Create Modal (toggle-to-close)
  const handleOpenCreateModal = () => {
    setIsHeaderMenuOpen(false);
    if (isProductModalOpen && !editingProduct) {
      closeAllInventoryPanels();
      playInventorySound('close', isSoundEnabled);
      return;
    }
    closeAllInventoryPanels();
    setEditingProduct(null);
    setProductForm({
      name: '',
      sku: `SKU-${Date.now().toString().slice(-6)}`,
      category: 'Retail',
      subCategory: channelSettings.customCategories[0] || 'Hair Care',
      brand: 'Moroccanoil',
      volume: '250ml',
      supplierName: '',
      stockLevel: 15,
      lowStockThreshold: 4,
      price: 1800,
      costPrice: 1100,
      commissionRate: 10,
      description: '',
      autoRestockEnabled: false,
      autoRestockQuantity: 5,
      autoRestockDate: '',
      autoRestockInterval: 'none'
    });
    setIsProductModalOpen(true);
    playInventorySound('open', isSoundEnabled);
  };

  // Open Edit Modal
  const handleOpenEditModal = (product: SalonProduct, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setOpenRowMenuId(null);
    closeAllInventoryPanels();
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      sku: product.sku,
      category: product.category,
      subCategory: product.subCategory || channelSettings.customCategories[0] || 'Hair Care',
      brand: product.brand || '',
      volume: product.volume || '',
      supplierName: product.supplierName || '',
      stockLevel: product.stockLevel,
      lowStockThreshold: product.lowStockThreshold,
      price: product.price,
      costPrice: product.costPrice || 0,
      commissionRate: product.commissionRate !== undefined ? product.commissionRate : 10,
      description: product.description || '',
      autoRestockEnabled: Boolean(product.autoRestockEnabled),
      autoRestockQuantity: product.autoRestockQuantity !== undefined ? product.autoRestockQuantity : 5,
      autoRestockDate: product.autoRestockDate ? product.autoRestockDate.split('T')[0] : '',
      autoRestockInterval: (product.autoRestockInterval || 'none') as 'none' | 'weekly' | 'biweekly' | 'monthly'
    });
    setIsProductModalOpen(true);
    playInventorySound('open', isSoundEnabled);
  };

  // Save Product (Create / Update)
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim() || !productForm.sku.trim()) {
      setStatusMessage({ type: 'error', text: 'Product name and SKU are required.' });
      return;
    }

    setActionLoading(true);
    try {
      const payload = {
        ...productForm,
        autoRestockDate: productForm.autoRestockDate ? new Date(productForm.autoRestockDate).toISOString() : null,
        autoRestockInterval: productForm.autoRestockDate ? productForm.autoRestockInterval : 'none'
      };

      if (editingProduct) {
        const res = await apiClient<{ success: boolean; product: SalonProduct }>(
          `/api/salon/products/${editingProduct._id}?tenantId=${tenantId}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (res?.success) {
          setStatusMessage({ type: 'success', text: `Product "${productForm.name}" updated.` });
        }
      } else {
        const res = await apiClient<{ success: boolean; product: SalonProduct }>(
          `/api/salon/products?tenantId=${tenantId}`,
          { method: 'POST', body: JSON.stringify(payload) }
        );
        if (res?.success) {
          setStatusMessage({ type: 'success', text: `Product "${productForm.name}" added.` });
        }
      }

      // Auto-register new custom category if not already saved
      const finalSubCategory = productForm.subCategory?.trim() || 'Hair Care';
      if (!channelSettings.customCategories.includes(finalSubCategory)) {
        const nextCats = [...channelSettings.customCategories, finalSubCategory];
        setChannelSettings((prev) => ({ ...prev, customCategories: nextCats }));
        try {
          localStorage.setItem(
            `tharo_salon_channel_settings_${tenantId}`,
            JSON.stringify({ ...channelSettings, customCategories: nextCats })
          );
          apiClient(`/api/salon/inventory/settings?tenantId=${tenantId}`, {
            method: 'PUT',
            body: JSON.stringify({ ...channelSettings, customCategories: nextCats })
          }).catch(() => {});
        } catch {}
      }

      setIsProductModalOpen(false);
      playInventorySound('success', isSoundEnabled);
      await fetchInventory(true);
      broadcastInventoryChange();
    } catch (err: any) {
      console.error('[SalonInventoryView] Save error:', err);
      setStatusMessage({ type: 'error', text: err.message || 'Failed to save product.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Bulk Apply Low Stock Threshold Handler
  const handleApplyBulkThreshold = async () => {
    let targetList: SalonProduct[] = [];
    if (bulkThresholdScope === 'all') {
      targetList = products;
    } else if (bulkThresholdScope === 'retail') {
      targetList = products.filter((p) => p.category === 'Retail');
    } else if (bulkThresholdScope === 'backbar') {
      targetList = products.filter((p) => p.category !== 'Retail');
    } else {
      targetList = products.filter((p) => selectedProductIds.includes(p._id));
    }

    if (targetList.length === 0) {
      setStatusMessage({ type: 'error', text: 'No products selected to apply low stock limit.' });
      return;
    }

    setActionLoading(true);
    try {
      await Promise.all(
        targetList.map((p) =>
          apiClient(`/api/salon/products/${p._id}?tenantId=${tenantId}`, {
            method: 'PUT',
            body: JSON.stringify({ lowStockThreshold: Math.max(0, bulkThresholdValue) })
          })
        )
      );
      setStatusMessage({
        type: 'success',
        text: `Low stock limit set to ${bulkThresholdValue} units across ${targetList.length} products.`
      });
      setIsBulkThresholdModalOpen(false);
      setIsBatchMoreOpen(false);
      setSelectedProductIds([]);
      playInventorySound('success', isSoundEnabled);
      await fetchInventory(true);
      broadcastInventoryChange();
    } catch (err: any) {
      console.error('[SalonInventoryView] Bulk threshold error:', err);
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to update low stock limit.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Bulk Apply Restock Batch Handler
  const handleApplyBulkRestockBatch = async () => {
    let targetList: SalonProduct[] = [];
    if (bulkThresholdScope === 'all') {
      targetList = products;
    } else if (bulkThresholdScope === 'retail') {
      targetList = products.filter((p) => p.category === 'Retail');
    } else if (bulkThresholdScope === 'backbar') {
      targetList = products.filter((p) => p.category !== 'Retail');
    } else {
      targetList = products.filter((p) => selectedProductIds.includes(p._id));
    }

    if (targetList.length === 0) {
      setStatusMessage({ type: 'error', text: 'No products selected to apply restock batch.' });
      return;
    }

    setActionLoading(true);
    try {
      await Promise.all(
        targetList.map((p) => {
          const bodyPayload: any = {
            autoRestockQuantity: Math.max(1, bulkRestockBatchValue)
          };
          if (bulkAutoRestockToggle === 'enable') {
            bodyPayload.autoRestockEnabled = true;
          } else if (bulkAutoRestockToggle === 'disable') {
            bodyPayload.autoRestockEnabled = false;
          }
          if (bulkDateAction === 'set' && bulkRestockDate) {
            bodyPayload.autoRestockDate = new Date(bulkRestockDate).toISOString();
            bodyPayload.autoRestockInterval = bulkRestockInterval;
          } else if (bulkDateAction === 'clear') {
            bodyPayload.autoRestockDate = null;
            bodyPayload.autoRestockInterval = 'none';
          }
          return apiClient(`/api/salon/products/${p._id}?tenantId=${tenantId}`, {
            method: 'PUT',
            body: JSON.stringify(bodyPayload)
          });
        })
      );
      const dateSummary =
        bulkDateAction === 'set' && bulkRestockDate
          ? ` • Auto-stock on ${new Date(bulkRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`
          : bulkDateAction === 'clear'
          ? ` • Schedule dates cleared`
          : '';
      setStatusMessage({
        type: 'success',
        text: `Restock batch set to +${bulkRestockBatchValue} units across ${targetList.length} products${dateSummary}.`
      });
      setIsBulkThresholdModalOpen(false);
      setIsBatchMoreOpen(false);
      setSelectedProductIds([]);
      playInventorySound('success', isSoundEnabled);
      await fetchInventory(true);
      broadcastInventoryChange();
    } catch (err: any) {
      console.error('[SalonInventoryView] Bulk restock batch error:', err);
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to update restock batch.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Bulk Delete Selected Products Handler
  const handleConfirmBulkDelete = async () => {
    if (selectedProductIds.length === 0) return;
    const count = selectedProductIds.length;
    setActionLoading(true);
    try {
      await Promise.all(
        selectedProductIds.map((id) =>
          apiClient(`/api/salon/products/${id}?tenantId=${tenantId}`, {
            method: 'DELETE'
          })
        )
      );
      setStatusMessage({
        type: 'success',
        text: `${count} ${count === 1 ? 'product' : 'products'} removed from inventory.`
      });
      setIsBulkDeleteModalOpen(false);
      setSelectedProductIds([]);
      playInventorySound('close', isSoundEnabled);
      await fetchInventory(true);
      broadcastInventoryChange();
    } catch (err: any) {
      console.error('[SalonInventoryView] Bulk delete error:', err);
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to remove selected products.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Toggle Auto-Restock for a product
  const handleToggleAutoRestock = async (product: SalonProduct, enable: boolean, customQty?: number) => {
    try {
      const qty = customQty !== undefined ? customQty : (product.autoRestockQuantity || 5);
      const res = await apiClient<{ success: boolean; product: SalonProduct }>(
        `/api/salon/products/${product._id}?tenantId=${tenantId}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            autoRestockEnabled: enable,
            autoRestockQuantity: qty
          })
        }
      );
      if (res?.success && res.product) {
        setProducts((prev) => prev.map((p) => (p._id === res.product._id ? res.product : p)));
        setInspectProduct(res.product);
        if (adjustTargetProduct?._id === res.product._id) {
          setAdjustTargetProduct(res.product);
        }
        setStatusMessage({
          type: 'success',
          text: enable
            ? `⚡ Auto Set enabled for "${product.name}" (+${qty} units when ≤ min threshold).`
            : `📦 Switched "${product.name}" to Without Auto (configured batch: +${qty}).`
        });
        broadcastInventoryChange();
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to update auto-restock setting.' });
    }
  };

  // Quick Restock Batch & Threshold Adjustment Modal Handlers
  const handleOpenBatchModal = (product: SalonProduct, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (batchModalProduct?._id === product._id) {
      closeAllInventoryPanels();
      playInventorySound('close', isSoundEnabled);
      return;
    }
    closeAllInventoryPanels();
    setBatchModalProduct(product);
    setBatchModalQty(product.autoRestockQuantity || 5);
    setBatchModalThreshold(product.lowStockThreshold ?? 4);
    setBatchModalAuto(Boolean(product.autoRestockEnabled));
    setBatchModalDate(product.autoRestockDate ? product.autoRestockDate.split('T')[0] : '');
    setBatchModalInterval(product.autoRestockInterval || 'none');
    playInventorySound('open', isSoundEnabled);
  };

  const handleSaveBatchModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchModalProduct) return;
    setActionLoading(true);
    try {
      const res = await apiClient<{ success: boolean; product: SalonProduct }>(
        `/api/salon/products/${batchModalProduct._id}?tenantId=${tenantId}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            autoRestockQuantity: Math.max(1, batchModalQty),
            lowStockThreshold: Math.max(0, batchModalThreshold),
            autoRestockEnabled: batchModalAuto,
            autoRestockDate: batchModalDate ? new Date(batchModalDate).toISOString() : null,
            autoRestockInterval: batchModalDate ? batchModalInterval : 'none'
          })
        }
      );
      if (res?.success && res.product) {
        setProducts((prev) => prev.map((p) => (p._id === res.product._id ? res.product : p)));
        setInspectProduct((prev) => (prev?._id === res.product._id ? res.product : prev));
        const dateNote = batchModalDate
          ? ` • Auto-stock on ${new Date(batchModalDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`
          : '';
        setStatusMessage({
          type: 'success',
          text: `Settings updated for "${batchModalProduct.name}" (Low stock limit: ${res.product.lowStockThreshold} units, Batch: +${res.product.autoRestockQuantity})${dateNote}.`
        });
        setBatchModalProduct(null);
        playInventorySound('success', isSoundEnabled);
        broadcastInventoryChange();
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to update settings.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Run 1-Click Auto-Restock check on all eligible products
  const handleRunAutoRestockCheck = async () => {
    setIsHeaderMenuOpen(false);
    setActionLoading(true);
    try {
      const res = await apiClient<{ success: boolean; count: number; message: string }>(
        `/api/salon/inventory/auto-restock?tenantId=${tenantId}`,
        { method: 'POST' }
      );
      if (res?.success) {
        setStatusMessage({
          type: 'success',
          text:
            res.count > 0
              ? `Auto-restock executed: ${res.count} product(s) replenished.`
              : 'Auto-restock check: all enabled products have healthy stock.'
        });
        playInventorySound('success', isSoundEnabled);
        await fetchInventory(true);
        broadcastInventoryChange();
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to run auto-restock check.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Restock all items currently in the Reorder Watchlist by their configured set limit
  const handleRestockAllWatchlist = async () => {
    if (criticalItems.length === 0) return;
    setActionLoading(true);
    try {
      let totalUnits = 0;
      for (const item of criticalItems) {
        const qty = item.autoRestockQuantity || 5;
        await apiClient(`/api/salon/products/${item._id}/stock?tenantId=${tenantId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            delta: qty,
            reason: 'Reorder Watchlist 1-Click Restock',
            notes: `Batch restock of +${qty} units`
          })
        });
        totalUnits += qty;
      }
      setStatusMessage({
        type: 'success',
        text: `Replenished all ${criticalItems.length} items (+${totalUnits} units total).`
      });
      setIsAlertsOpen(false);
      playInventorySound('success', isSoundEnabled);
      await fetchInventory(true);
      broadcastInventoryChange();
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to restock watchlist items.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Open Stock Adjust Modal
  const handleOpenAdjustModal = (product?: SalonProduct, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setOpenRowMenuId(null);
    setIsHeaderMenuOpen(false);
    const target = product || products[0] || null;
    if (isAdjustModalOpen && adjustTargetProduct?._id === target?._id) {
      closeAllInventoryPanels();
      playInventorySound('close', isSoundEnabled);
      return;
    }
    closeAllInventoryPanels();
    setAdjustSearchQuery('');
    setAdjustTargetProduct(target);
    setAdjustMode('add');
    const defaultBatch = target?.autoRestockQuantity || 5;
    setAdjustQuantity(defaultBatch);
    setAdjustReason('Shipment Received / PO Restock');
    setAdjustNotes('');
    setRecordPurchaseExpense(false);
    setAdjustUnitCost(target?.costPrice || 0);
    setAdjustSupplier(target?.supplierName || target?.brand || '');
    setAdjustPaymentMethod('bank_transfer');
    setIsAdjustModalOpen(true);
    playInventorySound('open', isSoundEnabled);
  };

  // Submit Stock Adjustment Modal
  const handleSubmitStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTargetProduct) return;

    setActionLoading(true);
    try {
      const payload: Record<string, any> = {
        reason: adjustReason,
        notes: adjustNotes,
        supplierName: adjustSupplier
      };

      if (adjustMode === 'set') {
        payload.newStockLevel = Math.max(0, adjustQuantity);
      } else if (adjustMode === 'add') {
        payload.delta = Math.abs(adjustQuantity);
        if (recordPurchaseExpense && adjustUnitCost > 0) {
          payload.recordExpense = true;
          payload.unitCost = adjustUnitCost;
          payload.paymentMethod = adjustPaymentMethod;
        }
      } else {
        payload.delta = -Math.abs(adjustQuantity);
      }

      const res = await apiClient<{ success: boolean; product: SalonProduct; expense?: { expenseId?: string } }>(
        `/api/salon/products/${adjustTargetProduct._id}/stock?tenantId=${tenantId}`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      );

      if (res?.success) {
        const expText = res.expense?.expenseId ? ` & logged ${res.expense.expenseId} in Expenses` : '';
        setStatusMessage({
          type: 'success',
          text: `Stock for "${adjustTargetProduct.name}" updated${expText}.`
        });
        setIsAdjustModalOpen(false);
        playInventorySound('success', isSoundEnabled);
        await fetchInventory(true);
        if (inspectProduct?._id === adjustTargetProduct._id && inspectTab === 'history') {
          loadProductHistory(adjustTargetProduct);
        }
        broadcastInventoryChange();
      }
    } catch (err: any) {
      console.error('[SalonInventoryView] Stock adjustment error:', err);
      setStatusMessage({ type: 'error', text: err.message || 'Failed to adjust stock.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Delete / Deactivate Product
  const handleDeleteProduct = async (product: SalonProduct, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setOpenRowMenuId(null);
    if (!confirm(`Remove "${product.name}" from active inventory?`)) {
      return;
    }

    setActionLoading(true);
    try {
      await apiClient(`/api/salon/products/${product._id}?tenantId=${tenantId}`, {
        method: 'DELETE'
      });
      setStatusMessage({ type: 'success', text: `Product "${product.name}" removed.` });
      if (inspectProduct?._id === product._id) {
        setInspectProduct(null);
      }
      playInventorySound('close', isSoundEnabled);
      await fetchInventory(true);
      broadcastInventoryChange();
    } catch (err) {
      console.error('[SalonInventoryView] Delete error:', err);
      setStatusMessage({ type: 'error', text: 'Failed to deactivate product.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Export Inventory CSV
  const handleExportCSV = () => {
    setIsHeaderMenuOpen(false);
    if (!products.length) return;

    const headers = [
      'SKU',
      'Product Name',
      'Brand',
      'Supplier',
      'Category',
      'Volume',
      'Current Stock',
      'Reorder Threshold',
      'Stock Status',
      'Unit Cost (INR)',
      'Retail Price (INR)',
      'Commission Rate (%)',
      'Total Cost Valuation (INR)',
      'Total Retail Valuation (INR)'
    ];

    const rows = products.map((p) => {
      let statusStr = 'Healthy';
      if (p.stockLevel === 0) statusStr = 'Out of Stock';
      else if (p.stockLevel <= p.lowStockThreshold) statusStr = 'Low Stock Alert';

      const totalCostVal = (p.stockLevel || 0) * (p.costPrice || 0);
      const totalRetailVal = p.category === 'Retail' ? (p.stockLevel || 0) * (p.price || 0) : 0;

      return [
        `"${p.sku}"`,
        `"${p.name.replace(/"/g, '""')}"`,
        `"${(p.brand || '').replace(/"/g, '""')}"`,
        `"${(p.supplierName || '').replace(/"/g, '""')}"`,
        `"${p.category}"`,
        `"${p.volume || ''}"`,
        p.stockLevel,
        p.lowStockThreshold,
        `"${statusStr}"`,
        p.costPrice || 0,
        p.price || 0,
        p.commissionRate || 0,
        totalCostVal,
        totalRetailVal
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const today = new Date().toISOString().split('T')[0];
    link.setAttribute('download', `tharo_salon_inventory_${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <MotionConfig reducedMotion="user">
    <div
      className={`space-y-3.5 sm:space-y-4 pb-24 md:pb-4 animate-in fade-in duration-200 max-w-full ${activeFontClass}`}
      style={{ '--salon-custom-font': activeFontFamily, fontFamily: activeFontFamily } as React.CSSProperties}
    >
      {/* Toast Notification */}
      {statusMessage && (
        <div
          className={`fixed top-5 right-4 left-4 sm:left-auto sm:right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-2 ${
            statusMessage.type === 'success'
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
              : 'bg-rose-700 text-white'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="p-0.5 hover:opacity-75 transition cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Split Layout Shell (Left Workspace + Right Desktop Inspector) */}
      <div className="flex items-start min-w-0">
      <div className="flex-1 min-w-0 space-y-3.5 sm:space-y-4">

      {/* ── KPI SUMMARY CARDS (Operational Row First on Mobile) ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3.5">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('all');
            setSelectedStockFilter('all');
            playInventorySound('toggle', isSoundEnabled);
          }}
          className={`text-left p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.98] transition space-y-0.5 sm:space-y-1 cursor-pointer ${
            selectedCategory === 'all' && selectedStockFilter === 'all' && selectedAutoFilter === 'all'
              ? 'ring-2 ring-slate-900/15 dark:ring-white/20'
              : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
              Active SKUs
            </span>
            <Boxes className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <p className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white font-mono">
            {computedStats.totalProducts}
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {computedStats.retailCount} {channelSettings.retailLabel || 'Retail'} • {computedStats.supplyCount} {channelSettings.backbarLabel || 'Backbar'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            playInventorySound('toggle', isSoundEnabled);
            if (selectedStockFilter === 'critical') {
              setSelectedStockFilter('all');
            } else if (computedStats.outOfStockCount > 0 || computedStats.lowStockCount > 0) {
              setSelectedStockFilter('critical');
              if (!isDesktopLg) setIsFilterBarOpen(true);
            } else {
              setSelectedStockFilter('in_stock');
              if (!isDesktopLg) setIsFilterBarOpen(true);
            }
          }}
          className={`text-left p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.98] transition space-y-0.5 sm:space-y-1 cursor-pointer md:order-4 ${
            selectedStockFilter === 'critical'
              ? 'ring-2 ring-slate-800/20 dark:ring-white/20 shadow-sm'
              : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
              Attention Needed
            </span>
            <ShieldAlert
              className={`w-3.5 h-3.5 shrink-0 ${
                computedStats.lowStockCount > 0 || computedStats.outOfStockCount > 0
                  ? 'text-amber-500 dark:text-amber-400'
                  : 'text-slate-400'
              }`}
            />
          </div>
          <div className="text-sm sm:text-xl font-extrabold text-slate-900 dark:text-white font-mono flex items-center flex-wrap gap-1.5 min-h-[24px] sm:min-h-[28px]">
            {computedStats.lowStockCount === 0 && computedStats.outOfStockCount === 0 ? (
              <span className="text-teal-700 dark:text-teal-300">All Healthy</span>
            ) : (
              <>
                {computedStats.lowStockCount > 0 && (
                  <span className="text-amber-600 dark:text-amber-400 font-extrabold">
                    {computedStats.lowStockCount} Low
                  </span>
                )}
                {computedStats.outOfStockCount > 0 && (
                  <span className="text-[10px] sm:text-[11px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/80 font-bold dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60">
                    {computedStats.outOfStockCount} Out
                  </span>
                )}
              </>
            )}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Tap to filter stock level
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedCategory(selectedCategory === 'Retail' ? 'all' : 'Retail');
            playInventorySound('toggle', isSoundEnabled);
          }}
          className={`text-left p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.98] transition space-y-0.5 sm:space-y-1 cursor-pointer md:order-2 ${
            selectedCategory === 'Retail' ? 'ring-2 ring-slate-900/15 dark:ring-white/20' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
              {channelSettings.retailLabel || 'Retail'} Value
            </span>
            <TrendingUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <p className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white font-mono truncate">
            ₹{computedStats.totalRetailValue.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Margin: ₹{computedStats.potentialMargin.toLocaleString('en-IN')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            playInventorySound('toggle', isSoundEnabled);
            if (onNavigateToExpenses) {
              onNavigateToExpenses();
            } else {
              setSelectedCategory(selectedCategory === 'Professional_Supply' ? 'all' : 'Professional_Supply');
            }
          }}
          className={`text-left p-2.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.98] transition space-y-0.5 sm:space-y-1 cursor-pointer md:order-3 ${
            selectedCategory === 'Professional_Supply' ? 'ring-2 ring-slate-900/15 dark:ring-white/20' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
              Stock Cost
            </span>
            <Archive className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <p className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white font-mono truncate">
            ₹{computedStats.totalCostValue.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {onNavigateToExpenses ? 'Open Expenses →' : 'Purchase capital'}
          </p>
        </button>
      </div>

      {/* ── MOBILE & TABLET COMPACT COMMAND BAR (< lg) ── */}
      <div className="lg:hidden bg-white dark:bg-[#0f172a] rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search product, SKU, brand..."
              className="w-full h-9 pl-8 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  playInventorySound('close', isSoundEnabled);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsFilterBarOpen(!isFilterBarOpen)}
            className={`relative h-9 w-9 shrink-0 rounded-xl border transition cursor-pointer flex items-center justify-center ${
              isFilterBarOpen || activeFilterCount > 0
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 shadow-xs'
                : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Filters & Sorting"
            aria-label="Filters & Sorting"
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center justify-center border border-slate-300 dark:border-slate-600">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-tools-trigger="true"
            onClick={(e) => {
              e.stopPropagation();
              setIsAlertsOpen(false);
              setIsHeaderMenuOpen((prev) => {
                playInventorySound(prev ? 'close' : 'open', isSoundEnabled);
                return !prev;
              });
            }}
            className={`h-9 w-9 shrink-0 rounded-xl border transition cursor-pointer flex items-center justify-center ${
              isHeaderMenuOpen
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 shadow-xs'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Inventory Tools"
            aria-label="Inventory Tools"
          >
            <MoreVertical className="w-4 h-4 pointer-events-none" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            data-alerts-trigger="true"
            onClick={(e) => {
              e.stopPropagation();
              setIsHeaderMenuOpen(false);
              setIsAlertsOpen((prev) => {
                playInventorySound(prev ? 'close' : 'open', isSoundEnabled);
                return !prev;
              });
            }}
            className={`h-9 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
              isAlertsOpen
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 shadow-xs'
                : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Reorder Watchlist"
          >
            <Bell className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 pointer-events-none" />
            <span>Alerts</span>
            {criticalItems.length > 0 && (
              <span
                className={`min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center pointer-events-none transition ${
                  isAlertsOpen
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600'
                    : 'bg-rose-500 text-white shadow-2xs'
                }`}
              >
                {criticalItems.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="h-9 px-3.5 rounded-xl border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
            title="Add New Product SKU"
          >
            <Plus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 pointer-events-none" />
            <span>Add Product</span>
          </button>
        </div>

        {/* Channel Segment Tabs */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <div className="flex-1 grid grid-cols-3 items-center rounded-xl bg-slate-100 dark:bg-slate-800/80 p-0.5 border border-slate-200/70 dark:border-slate-700/80">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  playInventorySound('toggle', isSoundEnabled);
                }}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap text-center transition cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                All ({computedStats.totalProducts})
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('Retail');
                  playInventorySound('toggle', isSoundEnabled);
                }}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap text-center transition cursor-pointer ${
                  selectedCategory === 'Retail'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {channelSettings.retailLabel || 'Retail'} ({computedStats.retailCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('Professional_Supply');
                  playInventorySound('toggle', isSoundEnabled);
                }}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap text-center transition cursor-pointer ${
                  selectedCategory === 'Professional_Supply'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {channelSettings.backbarLabel || 'Backbar'} ({computedStats.supplyCount})
              </button>
            </div>
            <button
              type="button"
              onClick={handleOpenCategorySettings}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
              title="Customize Channel Display Names & Product Categories"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
            {filteredProducts.length} SKU{filteredProducts.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Category Navigation Bar (< lg) */}
        <LayoutGroup id="salonInventoryMobileCategoryTabs">
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pt-2 pb-1 border-t border-slate-100 dark:border-slate-800/80 -mx-1 px-1">
            <button
              type="button"
              onClick={() => {
                setSelectedSubCategory('all');
                playInventorySound('toggle', isSoundEnabled);
              }}
              className={`relative whitespace-nowrap px-1 pt-1 pb-1.5 text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                selectedSubCategory === 'all'
                  ? 'text-[#008069] dark:text-emerald-400 font-bold'
                  : 'text-slate-600 dark:text-slate-400 font-medium hover:text-[#008069] dark:hover:text-emerald-400'
              }`}
            >
              <span>All Categories</span>
              <span className="text-[10px] opacity-75 font-mono">
                ({selectedCategory === 'all'
                  ? products.length
                  : selectedCategory === 'Retail'
                  ? computedStats.retailCount
                  : computedStats.supplyCount})
              </span>
              {selectedSubCategory === 'all' && (
                <motion.div
                  layoutId="mobileCategoryActiveDash"
                  className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#008069] dark:bg-emerald-400 rounded-full"
                  transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                />
              )}
            </button>

            {availableSubCategories.map((cat) => {
              const count = subCategoryCounts[cat] || 0;
              const isSelected = selectedSubCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedSubCategory(cat);
                    playInventorySound('toggle', isSoundEnabled);
                  }}
                  className={`relative whitespace-nowrap px-1 pt-1 pb-1.5 text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'text-[#008069] dark:text-emerald-400 font-bold'
                      : 'text-slate-600 dark:text-slate-400 font-medium hover:text-[#008069] dark:hover:text-emerald-400'
                  }`}
                >
                  <span>{cat}</span>
                  <span className="text-[10px] opacity-75 font-mono">({count})</span>
                  {isSelected && (
                    <motion.div
                      layoutId="mobileCategoryActiveDash"
                      className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#008069] dark:bg-emerald-400 rounded-full"
                      transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                    />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => handleOpenAddCategoryModal()}
              className="whitespace-nowrap px-2 py-1 text-xs font-bold text-[#008069] dark:text-emerald-400 hover:underline transition-colors cursor-pointer flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </LayoutGroup>

        {/* Collapsible Secondary Filters (< lg) */}
        {isFilterBarOpen && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 gap-2 animate-in fade-in duration-150">
            <select
              value={selectedStockFilter}
              onChange={(e) => setSelectedStockFilter(e.target.value as 'all' | 'critical' | 'low_stock' | 'out_of_stock' | 'in_stock')}
              className="px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-medium"
            >
              <option value="all">Stock: All</option>
              <option value="critical">Low &amp; Out ({computedStats.lowStockCount + computedStats.outOfStockCount})</option>
              <option value="low_stock">Low Only ({computedStats.lowStockCount})</option>
              <option value="out_of_stock">Out / 0 ({computedStats.outOfStockCount})</option>
              <option value="in_stock">Healthy Stock</option>
            </select>

            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-medium"
            >
              <option value="all">Brand: All ({uniqueBrands.length})</option>
              {uniqueBrands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              value={selectedAutoFilter}
              onChange={(e) => setSelectedAutoFilter(e.target.value as 'all' | 'auto' | 'without_auto')}
              className="px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-medium"
            >
              <option value="all">Automation: All</option>
              <option value="auto">Auto Set Only</option>
              <option value="without_auto">Without Auto (Manual)</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as InventorySortMode)}
              className="px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-medium"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="stock_asc">Sort: Lowest Stock First</option>
              <option value="value_desc">Sort: Highest Stock Value</option>
            </select>
          </div>
        )}
      </div>

      {/* ── DESKTOP 2-COLUMN WORKSPACE: Collapsible Left Rail + Main Catalog Column ── */}
      <div className="flex items-start lg:gap-3.5 min-w-0">
        {/* Column A: Collapsible Left Operation & Filter Panel (lg+) */}
        <AnimatePresence initial={false}>
          {isEffectiveLeftRailOpen && (
            <motion.aside
              key="salon-inventory-left-rail"
              aria-label="Inventory Filters and Operations"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 252, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={INSPECTOR_SPRING}
              className="hidden lg:block shrink-0 overflow-hidden sticky top-0 z-20"
            >
              <div className="w-[252px] max-h-[calc(100dvh-14.5rem)] flex flex-col rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
                {/* Top Pinned Rail Header, CTA & Search */}
                <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white tracking-tight">
                      Filters &amp; Operations
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(activeFilterCount > 0 || selectedCategory !== 'all' || searchQuery.trim() !== '') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedCategory('all');
                            setSelectedSubCategory('all');
                            setSelectedStockFilter('all');
                            setSelectedAutoFilter('all');
                            setSelectedBrand('all');
                            setSortBy('name');
                            playInventorySound('close', isSoundEnabled);
                          }}
                          className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleLeftRail}
                        title="Collapse Filters Panel"
                        aria-label="Collapse Filters Panel"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                      >
                        <PanelLeftClose className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Full-width Primary CTA */}
                  <button
                    type="button"
                    onClick={handleOpenCreateModal}
                    className={`w-full h-9 px-3 rounded-xl border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer active:scale-[0.99] ${
                      isProductModalOpen && !editingProduct ? 'ring-2 ring-teal-500/35' : ''
                    }`}
                    title={isProductModalOpen && !editingProduct ? 'Close Add Product' : 'Add New Product SKU'}
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                    <span>Add Product</span>
                  </button>

                  {/* Full-width Search Input */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search product, SKU, brand..."
                      className="w-full h-8 pl-8 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                      {searchQuery ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            playInventorySound('close', isSoundEnabled);
                          }}
                          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          title="Clear search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <kbd className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-mono text-slate-400 bg-slate-200/60 dark:bg-slate-800 border border-slate-300/80 dark:border-slate-700 pointer-events-none">
                          /
                        </kbd>
                      )}
                    </div>
                  </div>
                </div>

                {/* Scrollable Body */}
                <div className="p-3 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1 text-xs">
                  {/* 1. Channel Scope */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Channel
                      </span>
                      <button
                        type="button"
                        onClick={handleOpenCategorySettings}
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        title="Customize Channel Display Names & Product Categories"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-0.5 border border-slate-200/70 dark:border-slate-700/80">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('all');
                          playInventorySound('toggle', isSoundEnabled);
                        }}
                        className={`px-1.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap text-center transition cursor-pointer truncate ${
                          selectedCategory === 'all'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                        title={`All (${computedStats.totalProducts})`}
                      >
                        All ({computedStats.totalProducts})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('Retail');
                          playInventorySound('toggle', isSoundEnabled);
                        }}
                        className={`px-1.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap text-center transition cursor-pointer truncate ${
                          selectedCategory === 'Retail'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                        title={`${channelSettings.retailLabel || 'Retail'} (${computedStats.retailCount})`}
                      >
                        {channelSettings.retailLabel || 'Retail'} ({computedStats.retailCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('Professional_Supply');
                          playInventorySound('toggle', isSoundEnabled);
                        }}
                        className={`px-1.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap text-center transition cursor-pointer truncate ${
                          selectedCategory === 'Professional_Supply'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                        title={`${channelSettings.backbarLabel || 'Backbar'} (${computedStats.supplyCount})`}
                      >
                        {channelSettings.backbarLabel || 'Backbar'} ({computedStats.supplyCount})
                      </button>
                    </div>
                  </div>

                  {/* 2. Stock Status */}
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block px-1">
                      Stock Status
                    </span>
                    <div className="space-y-0.5">
                      {[
                        { id: 'all' as const, label: 'All Stock', count: computedStats.totalProducts },
                        { id: 'critical' as const, label: 'Low & Out', count: computedStats.lowStockCount + computedStats.outOfStockCount },
                        { id: 'low_stock' as const, label: 'Low Only', count: computedStats.lowStockCount },
                        { id: 'out_of_stock' as const, label: 'Out of Stock', count: computedStats.outOfStockCount },
                        { id: 'in_stock' as const, label: 'Healthy Stock', count: Math.max(0, computedStats.totalProducts - computedStats.lowStockCount - computedStats.outOfStockCount) },
                      ].map((opt) => {
                        const isActive = selectedStockFilter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setSelectedStockFilter(opt.id);
                              playInventorySound('toggle', isSoundEnabled);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left transition cursor-pointer ${
                              isActive
                                ? 'bg-teal-50/80 dark:bg-teal-950/50 text-[#008069] dark:text-emerald-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <span className="truncate">{opt.label}</span>
                            <span className="text-[11px] font-mono tabular-nums opacity-80 shrink-0">
                              {opt.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Categories */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Categories
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenAddCategoryModal()}
                        className="text-[11px] font-bold text-[#008069] dark:text-emerald-400 hover:underline transition-colors cursor-pointer flex items-center gap-0.5"
                        title="Add New Category and assign salon products"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    </div>
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubCategory('all');
                          playInventorySound('toggle', isSoundEnabled);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left transition cursor-pointer ${
                          selectedSubCategory === 'all'
                            ? 'bg-teal-50/80 dark:bg-teal-950/50 text-[#008069] dark:text-emerald-400 font-semibold'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="truncate">All Categories</span>
                        <span className="text-[11px] font-mono tabular-nums opacity-80 shrink-0">
                          {selectedCategory === 'all'
                            ? products.length
                            : selectedCategory === 'Retail'
                            ? computedStats.retailCount
                            : computedStats.supplyCount}
                        </span>
                      </button>

                      {availableSubCategories.map((cat) => {
                        const count = subCategoryCounts[cat] || 0;
                        const isSelected = selectedSubCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setSelectedSubCategory(cat);
                              playInventorySound('toggle', isSoundEnabled);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left transition cursor-pointer ${
                              isSelected
                                ? 'bg-teal-50/80 dark:bg-teal-950/50 text-[#008069] dark:text-emerald-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                            title={`Filter by ${cat} (${count} items)`}
                          >
                            <span className="truncate">{cat}</span>
                            <span className="text-[11px] font-mono tabular-nums opacity-80 shrink-0">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4. Brand, Automation & Sort */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block px-1">
                      Brand &amp; Sort
                    </span>
                    <select
                      aria-label="Filter by brand"
                      value={selectedBrand}
                      onChange={(e) => setSelectedBrand(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-medium focus:outline-none focus:ring-1 focus:ring-slate-400"
                    >
                      <option value="all">Brand: All ({uniqueBrands.length})</option>
                      {uniqueBrands.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter by automation"
                      value={selectedAutoFilter}
                      onChange={(e) => setSelectedAutoFilter(e.target.value as 'all' | 'auto' | 'without_auto')}
                      className="w-full px-2.5 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-medium focus:outline-none focus:ring-1 focus:ring-slate-400"
                    >
                      <option value="all">Automation: All</option>
                      <option value="auto">Auto Set Only</option>
                      <option value="without_auto">Without Auto (Manual)</option>
                    </select>

                    <select
                      aria-label="Sort products"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as InventorySortMode)}
                      className="w-full px-2.5 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer font-medium focus:outline-none focus:ring-1 focus:ring-slate-400"
                    >
                      <option value="name">Sort: Name (A–Z)</option>
                      <option value="stock_asc">Sort: Lowest Stock First</option>
                      <option value="value_desc">Sort: Highest Stock Value</option>
                    </select>
                  </div>

                  {/* 5. Quick Operations Footer Section */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block px-1 mb-1">
                      Quick Operations
                    </span>
                    <button
                      type="button"
                      disabled={products.length === 0}
                      onClick={() => handleOpenAdjustModal()}
                      className="w-full px-2.5 py-1.5 rounded-xl text-left font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 disabled:opacity-40 cursor-pointer transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">Adjust / Restock Stock</span>
                    </button>
                    <button
                      type="button"
                      disabled={products.length === 0}
                      onClick={() => {
                        closeAllInventoryPanels();
                        setBulkThresholdScope(selectedProductIds.length > 0 ? 'selected' : 'all');
                        setIsBulkThresholdModalOpen(true);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl text-left font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 disabled:opacity-40 cursor-pointer transition"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">Set Low Stock Limit</span>
                    </button>
                    <button
                      type="button"
                      disabled={products.length === 0 || actionLoading}
                      onClick={handleRunAutoRestockCheck}
                      className="w-full px-2.5 py-1.5 rounded-xl text-left font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 disabled:opacity-40 cursor-pointer transition"
                    >
                      <Zap className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span className="truncate">Run Auto-Restock Check</span>
                    </button>
                    <button
                      type="button"
                      disabled={products.length === 0}
                      onClick={handleExportCSV}
                      className="w-full px-2.5 py-1.5 rounded-xl text-left font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 disabled:opacity-40 cursor-pointer transition"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">Export Inventory CSV</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Column B: Main Catalog Column */}
        <div className="flex-1 min-w-0 space-y-3">
          {/* Slim 1-Line Desktop Table Header Bar */}
          <div className="hidden lg:flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
              <button
                type="button"
                onClick={handleToggleLeftRail}
                className={`h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isEffectiveLeftRailOpen || activeFilterCount > 0
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 shadow-2xs'
                    : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
                title={isEffectiveLeftRailOpen ? 'Collapse Filters Panel' : 'Open Filters & Operations Panel'}
              >
                {isEffectiveLeftRailOpen ? (
                  <PanelLeftClose className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                ) : (
                  <PanelLeftOpen className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                )}
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="text-[10px] font-mono font-bold text-teal-700 dark:text-teal-300">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Inline Search & Add Product when Left Rail is collapsed or tucked */}
              {!isEffectiveLeftRailOpen && (
                <>
                  <div className="relative w-44 xl:w-56 shrink-0">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search SKU, product..."
                      className="w-full h-8 pl-8 pr-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                      {searchQuery ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            playInventorySound('close', isSoundEnabled);
                          }}
                          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          title="Clear search"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      ) : (
                        <kbd className="inline-flex items-center px-1 py-0.2 rounded text-[9px] font-mono text-slate-400 bg-slate-200/60 dark:bg-slate-800 border border-slate-300/80 dark:border-slate-700 pointer-events-none">
                          /
                        </kbd>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenCreateModal}
                    className={`h-8 px-2.5 rounded-xl border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 text-xs font-bold flex items-center gap-1 shadow-2xs transition cursor-pointer shrink-0 ${
                      isProductModalOpen && !editingProduct ? 'ring-2 ring-teal-500/35' : ''
                    }`}
                    title={isProductModalOpen && !editingProduct ? 'Close Add Product' : 'Add New Product SKU'}
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                    <span className={isAnyModalActive ? 'hidden xl:inline' : 'inline'}>Add Product</span>
                  </button>
                </>
              )}

              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {filteredProducts.length} SKU{filteredProducts.length === 1 ? '' : 's'}
              </span>

              {(activeFilterCount > 0 || selectedCategory !== 'all' || searchQuery.trim() !== '') && (
                <div className="flex items-center gap-1.5 flex-wrap text-xs">
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        playInventorySound('close', isSoundEnabled);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition"
                      title="Clear search"
                    >
                      <span>&quot;{searchQuery}&quot;</span>
                      <X className="w-3 h-3 text-slate-400" />
                    </button>
                  )}
                  {selectedCategory !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('all');
                        playInventorySound('close', isSoundEnabled);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition"
                      title="Clear channel filter"
                    >
                      <span>{selectedCategory === 'Retail' ? (channelSettings.retailLabel || 'Retail') : (channelSettings.backbarLabel || 'Backbar')}</span>
                      <X className="w-3 h-3 text-slate-400" />
                    </button>
                  )}
                  {selectedSubCategory !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubCategory('all');
                        playInventorySound('close', isSoundEnabled);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition"
                      title="Clear category filter"
                    >
                      <span>{selectedSubCategory}</span>
                      <X className="w-3 h-3 text-slate-400" />
                    </button>
                  )}
                  {selectedStockFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStockFilter('all');
                        playInventorySound('close', isSoundEnabled);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition"
                      title="Clear stock filter"
                    >
                      <span>
                        {selectedStockFilter === 'critical'
                          ? 'Low & Out'
                          : selectedStockFilter === 'low_stock'
                          ? 'Low Stock'
                          : selectedStockFilter === 'out_of_stock'
                          ? 'Out of Stock'
                          : 'Healthy'}
                      </span>
                      <X className="w-3 h-3 text-slate-400" />
                    </button>
                  )}
                  {selectedAutoFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAutoFilter('all');
                        playInventorySound('close', isSoundEnabled);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition"
                      title="Clear automation filter"
                    >
                      <span>{selectedAutoFilter === 'auto' ? 'Auto Restock' : 'Manual Restock'}</span>
                      <X className="w-3 h-3 text-slate-400" />
                    </button>
                  )}
                  {selectedBrand !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBrand('all');
                        playInventorySound('close', isSoundEnabled);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition"
                      title="Clear brand filter"
                    >
                      <span>{selectedBrand}</span>
                      <X className="w-3 h-3 text-slate-400" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                      setSelectedSubCategory('all');
                      setSelectedStockFilter('all');
                      setSelectedAutoFilter('all');
                      setSelectedBrand('all');
                      setSortBy('name');
                      playInventorySound('close', isSoundEnabled);
                    }}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>

            {/* Right Controls: Alerts, Font, Refresh, Tools, Table | Grid Switcher */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Alerts Watchlist Popover */}
              <div className="relative" ref={alertPopoverRef}>
                <button
                  type="button"
                  onClick={() => {
                    setIsHeaderMenuOpen(false);
                    setIsFontMenuOpen(false);
                    setIsAlertsOpen((prev) => {
                      playInventorySound(prev ? 'close' : 'open', isSoundEnabled);
                      return !prev;
                    });
                  }}
                  className={`h-8 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                    isAlertsOpen
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 shadow-2xs'
                      : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                  title="Reorder Watchlist"
                >
                  <Bell className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                  <span>Alerts</span>
                  {criticalItems.length > 0 && (
                    <span
                      className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-bold flex items-center justify-center transition ${
                        isAlertsOpen
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600'
                          : 'bg-rose-500 text-white shadow-2xs'
                      }`}
                    >
                      {criticalItems.length}
                    </span>
                  )}
                </button>

                {isAlertsOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="hidden lg:block absolute right-0 top-full mt-2 z-50 w-[420px] rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
                  >
                    <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                          <Bell className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>Reorder Watchlist</span>
                            {criticalItems.length > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-mono font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600 flex items-center justify-center">
                                {criticalItems.length}
                              </span>
                            )}
                          </h4>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            {criticalItems.length > 0
                              ? `${criticalItems.length} items need replenishment`
                              : 'All stocks are currently healthy'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {criticalItems.length > 0 && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={handleRestockAllWatchlist}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 active:scale-95 transition flex items-center gap-1 shadow-2xs cursor-pointer disabled:opacity-50"
                            title="Restock all items by their configured batch"
                          >
                            {actionLoading && <RefreshCw className="w-3 h-3 animate-spin" />}
                            <span>Restock All</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsAlertsOpen(false);
                            playInventorySound('close', isSoundEnabled);
                          }}
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-80 overflow-y-auto overscroll-contain scrollbar-none divide-y divide-slate-100 dark:divide-slate-800/70 p-1.5 space-y-0.5">
                      {criticalItems.length === 0 ? (
                        <div className="py-8 text-center px-4">
                          <CheckCircle2 className="w-8 h-8 text-teal-600 dark:text-teal-400 mx-auto mb-2" />
                          <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                            All stocks healthy
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">No products require reordering.</p>
                        </div>
                      ) : (
                        criticalItems.map((item) => {
                          const itemStock = getStockVisualState(item.stockLevel, item.lowStockThreshold);
                          return (
                            <div
                              key={item._id}
                              onClick={() => {
                                setIsAlertsOpen(false);
                                handleOpenAdjustModal(item);
                              }}
                              title={`Click to open Stock Adjustment for ${item.name}`}
                              className="p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition flex items-center justify-between gap-3 cursor-pointer group"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <h5 className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-teal-600 dark:group-hover:text-teal-400 transition">
                                    {item.name}
                                  </h5>
                                  {item.autoRestockEnabled && (
                                    <span
                                      title="Auto-restock enabled"
                                      className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.2 rounded-full border border-teal-200/80 dark:border-teal-800/60 shrink-0"
                                    >
                                      <Zap className="w-2.5 h-2.5" />
                                      <span>Auto</span>
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 flex-wrap">
                                  <span className="font-mono text-slate-500">{item.sku}</span>
                                  <span>•</span>
                                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                    {itemStock.tier === 'out'
                                      ? 'Out of stock (0)'
                                      : `${item.stockLevel} left (Min ${item.lowStockThreshold})`}
                                  </span>
                                  {item.autoRestockDate && (
                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.2 rounded-full border border-indigo-200/80 dark:border-indigo-800/60 shrink-0">
                                      <Calendar className="w-2.5 h-2.5" />
                                      <span>{new Date(item.autoRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div
                                className="inline-flex items-center w-[84px] h-8 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xs hover:border-slate-400 dark:hover:border-slate-600 transition overflow-hidden shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => handleInlineStockAdjust(item, item.autoRestockQuantity || 5, e)}
                                  className="flex-1 h-full text-xs font-bold font-mono text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 active:scale-95 transition cursor-pointer flex items-center justify-center gap-1"
                                  title={`Click to add configured set batch (+${item.autoRestockQuantity || 5} units)`}
                                >
                                  <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                                  <span>{item.autoRestockQuantity || 5}</span>
                                </button>
                                <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    setIsAlertsOpen(false);
                                    handleOpenBatchModal(item, e);
                                  }}
                                  className="w-[28px] h-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition flex items-center justify-center shrink-0"
                                  title="Adjust set restock limit or schedule date"
                                  aria-label="Adjust restock batch limit"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {criticalItems.length > 0 && (
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStockFilter('critical');
                            if (!isDesktopLg) setIsFilterBarOpen(true);
                            setIsAlertsOpen(false);
                          }}
                          className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          Filter in list ({criticalItems.length}) →
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={handleRestockAllWatchlist}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 active:scale-95 shadow-2xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {actionLoading && <RefreshCw className="w-3 h-3 animate-spin" />}
                            <span>Restock All ({criticalItems.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsAlertsOpen(false);
                              handleOpenAdjustModal(criticalItems[0]);
                            }}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3 h-3 text-slate-500" />
                            <span>Stock Adjustment</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Typography & Dynamic Font Switcher */}
              <div
                className="relative"
                ref={fontMenuRef}
                onMouseEnter={handleFontMouseEnter}
                onMouseLeave={handleFontMouseLeave}
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsAlertsOpen(false);
                    setIsHeaderMenuOpen(false);
                    setIsFontMenuOpen((prev) => {
                      playInventorySound(prev ? 'close' : 'open', isSoundEnabled);
                      return !prev;
                    });
                  }}
                  className={`h-8 px-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                    isFontMenuOpen
                      ? 'bg-slate-100 dark:bg-slate-800 text-[#008069] dark:text-emerald-400 border-slate-300 dark:border-slate-600 shadow-2xs'
                      : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-[#008069]'
                  }`}
                  title="Hover or click to change typography or upload custom fonts"
                >
                  <Type className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                  <span className="hidden xl:inline font-semibold">{activeFontDisplayName}</span>
                  <ChevronDown
                    className={`w-3 h-3 text-slate-400 transition-transform duration-150 ${
                      isFontMenuOpen ? 'rotate-180 text-[#008069]' : ''
                    }`}
                  />
                </button>

                {isFontMenuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onMouseEnter={handleFontMouseEnter}
                    onMouseLeave={handleFontMouseLeave}
                    className="hidden lg:block absolute right-0 top-full mt-2 z-50 w-80 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-2.5 text-xs space-y-2 animate-in fade-in zoom-in-95 duration-150"
                  >
                    <div className="px-1 pb-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Typography &amp; Fonts
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                          Hover or click to switch font style
                        </p>
                      </div>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#008069] dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80">
                        {allFontOptions.length} Fonts
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border-2 border-dashed border-slate-300 dark:border-slate-700/80 hover:border-[#008069] dark:hover:border-emerald-500/80 transition text-center relative group">
                      <input
                        type="file"
                        accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                        onChange={handleFontFileUpload}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                        title="Click or drop a downloaded font file (.ttf, .otf, .woff, .woff2) from your computer"
                      />
                      <div className="flex items-center justify-center gap-2 text-slate-700 dark:text-slate-200 group-hover:text-[#008069] dark:group-hover:text-emerald-400 transition">
                        <Upload className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
                        <span className="text-xs font-bold">
                          {isFontUploading ? 'Installing Font...' : 'Upload Downloaded Font File'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Browse or drop <strong className="text-slate-600 dark:text-slate-300">.ttf, .otf, .woff, .woff2</strong>
                      </p>
                    </div>

                    <div className="max-h-56 overflow-y-auto overscroll-contain scrollbar-none space-y-1 pr-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 pt-0.5">
                        Available Fonts
                      </div>

                      {allFontOptions.map((f) => {
                        const isSelected =
                          activeFont === f.id ||
                          activeFont.toLowerCase() === f.name.toLowerCase() ||
                          activeFont.toLowerCase() === f.id.toLowerCase();
                        return (
                          <div
                            key={f.id}
                            className={`w-full p-2 rounded-xl transition flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 text-emerald-950 dark:text-emerald-100'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 border border-transparent'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectFont(f.id);
                                setIsFontMenuOpen(false);
                              }}
                              className="flex-1 text-left cursor-pointer min-w-0"
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-xs font-bold truncate ${f.className || ''}`}
                                  style={{ fontFamily: f.family || `'${f.name}', sans-serif` }}
                                >
                                  {f.name}
                                </span>
                                <span
                                  className={`text-[9px] font-semibold px-1.5 py-0.2 rounded-full shrink-0 ${
                                    f.isUploaded
                                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80'
                                      : f.isCustom
                                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {f.tag}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{f.desc}</p>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              {isSelected && <Check className="w-4 h-4 text-[#008069] dark:text-emerald-400" />}
                              {f.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCustomFont(f.id)}
                                  title={`Remove custom font "${f.name}"`}
                                  className="w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between px-1">
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectFont('jakarta');
                          setIsFontMenuOpen(false);
                        }}
                        className="text-[10.5px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                      >
                        Reset to Plus Jakarta
                      </button>
                      <span className="text-[10px] text-slate-400">
                        {allFontOptions.length} available
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Refresh Button */}
              <button
                type="button"
                onClick={() => {
                  fetchInventory();
                  playInventorySound('toggle', isSoundEnabled);
                }}
                className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center cursor-pointer transition shadow-2xs shrink-0"
                title="Refresh inventory data"
                aria-label="Refresh inventory data"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? 'animate-spin text-[#008069] dark:text-emerald-400' : ''}`}
                />
              </button>

              {/* Consolidated Tools Menu */}
              <div className="relative" ref={headerMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setIsAlertsOpen(false);
                    setIsFontMenuOpen(false);
                    setIsHeaderMenuOpen((prev) => {
                      playInventorySound(prev ? 'close' : 'open', isSoundEnabled);
                      return !prev;
                    });
                  }}
                  className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer transition"
                  title="Inventory Tools & Links"
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Tools</span>
                </button>

                {isHeaderMenuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="hidden lg:block absolute right-0 top-full mt-2 z-50 w-56 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-1.5 text-xs space-y-0.5 animate-in fade-in zoom-in-95 duration-150"
                  >
                    <button
                      type="button"
                      disabled={products.length === 0}
                      onClick={() => handleOpenAdjustModal()}
                      className="w-full px-3 py-2 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                      <span>Adjust / Restock Stock</span>
                    </button>

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                    <button
                      type="button"
                      disabled={products.length === 0}
                      onClick={() => {
                        setIsHeaderMenuOpen(false);
                        closeAllInventoryPanels();
                        setBulkThresholdScope(selectedProductIds.length > 0 ? 'selected' : 'all');
                        setIsBulkThresholdModalOpen(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 disabled:opacity-40 cursor-pointer"
                      title="Set low stock alert limits for all products, retail, or selected"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                      <span>Set Low Stock Limit</span>
                    </button>

                    <button
                      type="button"
                      disabled={products.length === 0 || actionLoading}
                      onClick={handleRunAutoRestockCheck}
                      className="w-full px-3 py-2 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 disabled:opacity-40 cursor-pointer"
                      title="Evaluate all auto-restock rules and replenish low items"
                    >
                      <Zap className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Run Auto-Restock Check</span>
                    </button>

                    <button
                      type="button"
                      disabled={products.length === 0}
                      onClick={handleExportCSV}
                      className="w-full px-3 py-2 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-500" />
                      <span>Export Inventory CSV</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenCategorySettings}
                      className="w-full px-3 py-2 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Tag className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Channels &amp; Categories</span>
                    </button>

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      onClick={handleToggleSound}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {isSoundEnabled ? (
                          <Volume2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>Sound Cues</span>
                      </span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                        isSoundEnabled
                          ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'
                      }`}>
                        {isSoundEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Table / Grid Switcher */}
              <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800/80 p-0.5 border border-slate-200/80 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Table View"
                >
                  <TableIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Grid View"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

      {/* ── INVENTORY CATALOG ── */}
      {isLoading ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col items-center justify-center text-center">
          <RefreshCw className="w-6 h-6 text-slate-500 animate-spin mb-2.5" />
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Loading inventory catalog...</p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col items-center justify-center text-center">
          <Package className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2.5" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {products.length === 0 ? 'No inventory records found' : 'No matching products'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
            {products.length === 0
              ? 'Connect to the backend service or create your first product SKU to get started.'
              : 'Adjust search or active filters, or add a new SKU to inventory.'}
          </p>
          <div className="flex items-center gap-2 mt-4 flex-wrap justify-center">
            {products.length === 0 ? (
              <button
                type="button"
                onClick={() => fetchInventory()}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Connection</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedStockFilter('all');
                  setSelectedAutoFilter('all');
                  setSelectedBrand('all');
                }}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 flex items-center gap-1.5 cursor-pointer shadow-2xs transition"
            >
              <Plus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
              <span>Add SKU</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* ── MOBILE CARDS (< md): Structured 2-zone cards (Identity+Price top, Colored Health Bar+Stepper bottom) ── */}
          <div className="md:hidden space-y-2.5">
            <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-slate-400">
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold py-1 px-1 -mx-1 select-none touch-manipulation">
                <input
                  type="checkbox"
                  checked={filteredProducts.length > 0 && selectedProductIds.length === filteredProducts.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedProductIds(filteredProducts.map((p) => p._id));
                    } else {
                      setSelectedProductIds([]);
                    }
                  }}
                  className="w-4 h-4 rounded text-slate-900 border-slate-300 dark:border-slate-600 focus:ring-0 cursor-pointer accent-slate-900 dark:accent-slate-100"
                />
                <span>
                  {selectedProductIds.length > 0
                    ? `${selectedProductIds.length} of ${filteredProducts.length} selected`
                    : `Select All (${filteredProducts.length})`}
                </span>
              </label>
              {selectedProductIds.length > 0 ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      closeAllInventoryPanels();
                      setBulkModalTab('threshold');
                      setBulkThresholdScope('selected');
                      setIsBulkThresholdModalOpen(true);
                    }}
                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white shadow-2xs cursor-pointer"
                  >
                    Limit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeAllInventoryPanels();
                      setBulkModalTab('batch');
                      setBulkThresholdScope('selected');
                      setIsBulkThresholdModalOpen(true);
                    }}
                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Restock
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds([])}
                    className="text-[10px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer font-medium ml-1"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                <span>Tap card to view</span>
              )}
            </div>

            {filteredProducts.map((p) => {
              const stockState = getStockVisualState(p.stockLevel, p.lowStockThreshold);
              const maxStockBar = Math.max(30, p.lowStockThreshold * 3);
              const stockPercentage =
                p.stockLevel === 0 ? 100 : Math.min(100, Math.round((p.stockLevel / maxStockBar) * 100));
              const isSelected = selectedProductIds.includes(p._id);

              return (
                <div
                  key={p._id}
                  onClick={() => handleOpenInspector(p, 'overview')}
                  className={`p-3.5 rounded-2xl transition cursor-pointer space-y-3 ${
                    isSelected
                      ? 'border border-slate-400 dark:border-slate-600 bg-slate-50/80 dark:bg-slate-850 shadow-xs'
                      : 'border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-2xs active:bg-slate-50 dark:active:bg-slate-800/50'
                  }`}
                >
                  {/* Top Zone: Product Identity (Left) + Price & Channel (Right) */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-1.5 min-w-0 flex-1">
                      <label
                        onClick={(e) => e.stopPropagation()}
                        className="w-10 h-10 -mt-2 -ml-2 -mb-2 rounded-xl flex items-center justify-center cursor-pointer active:bg-slate-100 dark:active:bg-slate-800 transition-colors shrink-0 touch-manipulation group/mobchk"
                        title={isSelected ? `Deselect "${p.name}"` : `Select "${p.name}"`}
                      >
                        <div className="w-5 h-5 rounded-md flex items-center justify-center transition-colors">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setSelectedProductIds((prev) =>
                                prev.includes(p._id) ? prev.filter((id) => id !== p._id) : [...prev, p._id]
                              );
                            }}
                            className="w-4 h-4 rounded text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 focus:ring-0 cursor-pointer accent-slate-900 dark:accent-slate-100"
                          />
                        </div>
                      </label>
                      <div className="min-w-0 flex-1 space-y-1 pl-1">
                        <h4 className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                          {p.name}
                        </h4>
                        <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate">{p.brand || 'Tharo Professional'}{p.subCategory ? ` • ${p.subCategory}` : ''}</span>
                          {p.volume && (
                            <>
                              <span>•</span>
                              <span>{p.volume}</span>
                            </>
                          )}
                          <span>•</span>
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">{p.sku}</span>
                          <span>•</span>
                          {p.autoRestockEnabled ? (
                            <button
                              type="button"
                              onClick={(e) => handleOpenBatchModal(p, e)}
                              title={`Auto-restock enabled: +${p.autoRestockQuantity || 5} units when stock ≤ ${p.lowStockThreshold}. Tap to adjust.`}
                              className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.5 rounded-full border border-teal-200/80 dark:border-teal-800/60 cursor-pointer hover:bg-teal-100 dark:hover:bg-teal-900/60"
                            >
                              <Zap className="w-2.5 h-2.5" />
                              <span>Auto +{p.autoRestockQuantity || 5}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => handleOpenBatchModal(p, e)}
                              title={`Without Auto: configured restock batch +${p.autoRestockQuantity || 5}. Tap to adjust.`}
                              className="inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              <span>Set +{p.autoRestockQuantity || 5}</span>
                            </button>
                          )}
                          {p.autoRestockDate && (
                            <button
                              type="button"
                              onClick={(e) => handleOpenBatchModal(p, e)}
                              title={`Scheduled Auto-Restock: +${p.autoRestockQuantity || 5} units on ${new Date(p.autoRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })} (${p.autoRestockInterval || 'one-time'}). Click to change.`}
                              className="inline-flex items-center gap-1 text-[9px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded-full border border-indigo-200/80 dark:border-indigo-800/60 cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
                            >
                              <Calendar className="w-2.5 h-2.5 text-indigo-600 dark:text-indigo-400" />
                              <span>
                                {new Date(p.autoRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                                {p.autoRestockInterval && p.autoRestockInterval !== 'none' ? ` (${p.autoRestockInterval.charAt(0).toUpperCase()})` : ''}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-sm font-extrabold font-mono text-slate-900 dark:text-white">
                        {p.category === 'Retail'
                          ? `₹${p.price.toLocaleString('en-IN')}`
                          : `₹${(p.costPrice || 0).toLocaleString('en-IN')}`}
                      </div>
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                        {p.category === 'Retail' ? (channelSettings.retailLabel || 'Retail') : `${channelSettings.backbarLabel || 'Backbar'} Cost`}
                      </span>
                    </div>
                  </div>

                  {/* Bottom Zone: Stock Health Meter (Left) + Unboxed Stepper & Quick Restock (Right) */}
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className={`font-extrabold ${stockState.textCls}`}>
                          {p.stockLevel} units
                          {stockState.tier !== 'healthy' ? ` • ${stockState.label}` : ''}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">Min {p.lowStockThreshold}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${stockState.barCls}`}
                          style={{ width: `${Math.max(6, stockPercentage)}%` }}
                        />
                      </div>
                    </div>

                    {/* Unboxed Minimal Stepper & Adjustable Restock Button (No Container / Box) */}
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={(e) => handleInlineStockAdjust(p, -1, e)}
                        disabled={p.stockLevel <= 0}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white active:scale-90 active:bg-slate-100 dark:active:bg-slate-800 disabled:opacity-25 cursor-pointer transition-transform duration-75"
                        aria-label="Decrease stock"
                      >
                        <MinusCircle className="w-5 h-5" />
                      </button>
                      <span className={`px-1 text-sm font-extrabold font-mono min-w-[24px] text-center ${stockState.textCls}`}>
                        {p.stockLevel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleInlineStockAdjust(p, 1, e)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white active:scale-90 active:bg-slate-100 dark:active:bg-slate-800 cursor-pointer transition-transform duration-75"
                        aria-label="Increase stock"
                      >
                        <PlusCircle className="w-5 h-5" />
                      </button>

                      {/* Neutral / Uncolored Container Button with Split Adjust - Fixed Uniform Width */}
                      <div className="inline-flex items-center w-[84px] h-8 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xs hover:border-slate-400 dark:hover:border-slate-600 transition overflow-hidden shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleInlineStockAdjust(p, p.autoRestockQuantity || 5, e)}
                          className="flex-1 h-full text-xs font-bold font-mono text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 active:scale-95 transition cursor-pointer flex items-center justify-center gap-1"
                          title={`Click to add +${p.autoRestockQuantity || 5} units`}
                        >
                          <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                          <span>{p.autoRestockQuantity || 5}</span>
                        </button>
                        <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />
                        <button
                          type="button"
                          onClick={(e) => handleOpenBatchModal(p, e)}
                          className="w-[28px] h-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition flex items-center justify-center shrink-0"
                          title="Adjust set restock limit or schedule date"
                          aria-label="Adjust restock batch limit"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── DESKTOP TABLE VIEW (md+): Calm layout with Red (0), Orange (Low), Olive Green (Healthy) ── */}
          {viewMode === 'table' ? (
            <div className="hidden md:block rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-visible">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      <th className="w-12 sm:w-14 p-0 text-center select-none">
                        <label
                          className="flex items-center justify-center w-full h-full min-h-[44px] py-2.5 px-3 cursor-pointer group/thchk"
                          title={
                            filteredProducts.length > 0 && selectedProductIds.length === filteredProducts.length
                              ? 'Deselect all products'
                              : 'Select all products'
                          }
                        >
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors group-hover/thchk:bg-slate-200/70 dark:group-hover/thchk:bg-slate-700/60">
                            <input
                              type="checkbox"
                              checked={filteredProducts.length > 0 && selectedProductIds.length === filteredProducts.length}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedProductIds(filteredProducts.map((p) => p._id));
                                } else {
                                  setSelectedProductIds([]);
                                }
                              }}
                              className="w-4 h-4 rounded text-slate-900 border-slate-300 dark:border-slate-600 focus:ring-0 cursor-pointer accent-slate-900 dark:accent-slate-100"
                            />
                          </div>
                        </label>
                      </th>
                      <th className="py-3 px-4">Product & Brand</th>
                      <th className="py-3 px-3">SKU / Unit</th>
                      <th className="py-3 px-3">Channel</th>
                      <th className="py-3 px-3">Stock Level</th>
                      <th className="py-3 px-3">Price / Cost</th>
                      <th className="py-3 px-3 text-center">Adjust</th>
                      <th className="py-3 px-4 text-right w-16" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {filteredProducts.map((p) => {
                      const stockState = getStockVisualState(p.stockLevel, p.lowStockThreshold);
                      const isOutOfStock = stockState.tier === 'out';
                      const maxStockBar = Math.max(30, p.lowStockThreshold * 3);
                      const stockPercentage = isOutOfStock
                        ? 100
                        : Math.min(100, Math.round((p.stockLevel / maxStockBar) * 100));
                      const isMenuOpen = openRowMenuId === p._id;

                      return (
                        <tr
                          key={p._id}
                          onClick={() => handleOpenInspector(p, 'overview')}
                          className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition cursor-pointer ${
                            selectedProductIds.includes(p._id) ? 'bg-slate-50/70 dark:bg-slate-800/40' : ''
                          }`}
                        >
                          <td
                            className="w-12 sm:w-14 p-0 text-center select-none"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <label
                              className="flex items-center justify-center w-full h-full min-h-[52px] py-3 px-3 cursor-pointer group/chk"
                              title={selectedProductIds.includes(p._id) ? `Deselect "${p.name}"` : `Select "${p.name}"`}
                            >
                              <div className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors group-hover/chk:bg-slate-200/70 dark:group-hover/chk:bg-slate-700/60">
                                <input
                                  type="checkbox"
                                  checked={selectedProductIds.includes(p._id)}
                                  onChange={() => {
                                    setSelectedProductIds((prev) =>
                                      prev.includes(p._id) ? prev.filter((id) => id !== p._id) : [...prev, p._id]
                                    );
                                  }}
                                  className="w-4 h-4 rounded text-slate-900 border-slate-300 dark:border-slate-600 focus:ring-0 cursor-pointer accent-slate-900 dark:accent-slate-100"
                                />
                              </div>
                            </label>
                          </td>
                          <td className="py-3 px-4 max-w-[270px]">
                            <div className="font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {p.brand || 'Tharo Professional'}
                              {p.subCategory ? ` • ${p.subCategory}` : ''}
                              {p.supplierName ? ` • ${p.supplierName}` : ''}
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                {p.sku}
                              </span>
                              {p.autoRestockEnabled ? (
                                <span
                                  title={`Auto-replenish active: +${p.autoRestockQuantity || 5} units when stock ≤ ${p.lowStockThreshold}`}
                                  className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.5 rounded-full border border-teal-200/80 dark:border-teal-800/60"
                                >
                                  <Zap className="w-2.5 h-2.5" />
                                  <span>Auto +{p.autoRestockQuantity || 5}</span>
                                </span>
                              ) : (
                                <span
                                  title={`Without Auto: configured restock batch +${p.autoRestockQuantity || 5}`}
                                  className="inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700"
                                >
                                  <span>Set +{p.autoRestockQuantity || 5}</span>
                                </span>
                              )}
                              {p.autoRestockDate && (
                                <span
                                  title={`Scheduled Auto-Restock: +${p.autoRestockQuantity || 5} units on ${new Date(p.autoRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })} (${p.autoRestockInterval || 'one-time'})`}
                                  className="inline-flex items-center gap-0.5 text-[9px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded-full border border-indigo-200/80 dark:border-indigo-800/60"
                                >
                                  <Calendar className="w-2.5 h-2.5" />
                                  <span>
                                    {new Date(p.autoRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                                    {p.autoRestockInterval && p.autoRestockInterval !== 'none' ? ` (${p.autoRestockInterval.charAt(0).toUpperCase()})` : ''}
                                  </span>
                                </span>
                              )}
                            </div>
                            {p.volume && (
                              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                {p.volume}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {p.category === 'Retail' ? (
                                <>
                                  <ShoppingBag className="w-3 h-3 text-slate-500" />
                                  {channelSettings.retailLabel || 'Retail'}
                                </>
                              ) : (
                                <>
                                  <FlaskConical className="w-3 h-3 text-slate-500" />
                                  {channelSettings.backbarLabel || 'Backbar'}
                                </>
                              )}
                            </span>
                          </td>

                          <td className="py-3 px-3 min-w-[155px]">
                            <div className="flex items-center justify-between text-xs mb-1 gap-2">
                              <span className={`font-extrabold ${stockState.textCls}`}>
                                {p.stockLevel} units
                              </span>
                              <span className="text-[10px] text-slate-400">Min {p.lowStockThreshold}</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${stockState.barCls}`}
                                style={{ width: `${Math.max(5, stockPercentage)}%` }}
                              />
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            {p.category === 'Retail' ? (
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white font-mono">
                                  ₹{p.price.toLocaleString('en-IN')}
                                </span>
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                  Cost ₹{(p.costPrice || 0).toLocaleString('en-IN')}
                                  {p.price > (p.costPrice || 0) && (
                                    <span className="font-semibold text-slate-700 dark:text-slate-300 ml-1">
                                      (+₹{(p.price - (p.costPrice || 0)).toLocaleString('en-IN')})
                                    </span>
                                  )}
                                </span>
                              </div>
                            ) : (
                              <div>
                                <span className="text-slate-700 dark:text-slate-300 font-semibold font-mono">
                                  Cost ₹{(p.costPrice || 0).toLocaleString('en-IN')}
                                </span>
                                <span className="block text-[10px] text-slate-400">In-Salon Supply</span>
                              </div>
                            )}
                          </td>

                          <td
                            className="py-3 px-3 text-center whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => handleInlineStockAdjust(p, -1, e)}
                                disabled={p.stockLevel <= 0}
                                className="p-1 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white disabled:opacity-25 cursor-pointer active:scale-90 transition-transform duration-75"
                                title="Deduct 1 unit"
                              >
                                <MinusCircle className="w-4 h-4" />
                              </button>
                              <span className={`px-1 text-xs font-extrabold font-mono min-w-[20px] text-center ${stockState.textCls}`}>
                                {p.stockLevel}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => handleInlineStockAdjust(p, 1, e)}
                                className="p-1 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer active:scale-90 transition-transform duration-75"
                                title="Add 1 unit"
                              >
                                <PlusCircle className="w-4 h-4" />
                              </button>
                            </div>
                          </td>

                          {/* Single Action Menu Trigger per Row */}
                          <td
                            className="py-3 px-4 text-right whitespace-nowrap relative"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end" data-row-menu="true">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isMenuOpen) {
                                    setOpenRowMenuId(null);
                                    return;
                                  }
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const spaceBelow = window.innerHeight - rect.bottom;
                                  const openUp = spaceBelow < 260 && rect.top > 260;
                                  setRowMenuPos({
                                    right: Math.max(12, window.innerWidth - rect.right),
                                    ...(openUp
                                      ? { bottom: window.innerHeight - rect.top + 6 }
                                      : { top: rect.bottom + 6 })
                                  });
                                  setOpenRowMenuId(p._id);
                                }}
                                aria-expanded={isMenuOpen}
                                aria-haspopup="menu"
                                className={`p-1.5 rounded-lg transition cursor-pointer ${
                                  isMenuOpen
                                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white ring-1 ring-teal-600/40'
                                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                                title="Product Actions"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {isMenuOpen && rowMenuPos && (
                                <div
                                  role="menu"
                                  style={{
                                    position: 'fixed',
                                    right: `${rowMenuPos.right}px`,
                                    ...(rowMenuPos.top !== undefined
                                      ? { top: `${rowMenuPos.top}px` }
                                      : { bottom: `${rowMenuPos.bottom}px` })
                                  }}
                                  className="w-52 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl z-50 p-1.5 text-left text-xs space-y-0.5 animate-in fade-in zoom-in-95 duration-100"
                                >
                                  {/* Quick 1-Tap Restock Set Batch + Adjust Trigger */}
                                  <div className="flex items-center gap-1 mb-1">
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenRowMenuId(null);
                                        handleInlineStockAdjust(p, p.autoRestockQuantity || 5, e);
                                      }}
                                      className="flex-1 px-3 py-2 rounded-xl font-bold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 flex items-center gap-2 cursor-pointer transition shadow-2xs"
                                    >
                                      <PlusCircle className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                                      <span>Restock (+{p.autoRestockQuantity || 5})</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenRowMenuId(null);
                                        handleOpenBatchModal(p, e);
                                      }}
                                      className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition shrink-0 shadow-2xs"
                                      title="Adjust set restock limit"
                                    >
                                      <SlidersHorizontal className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenInspector(p, 'overview');
                                    }}
                                    className="w-full px-3 py-2 rounded-xl font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Package className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Product Workspace</span>
                                  </button>
                                  {onNavigateToPOS && p.category === 'Retail' && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={isOutOfStock}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenRowMenuId(null);
                                        onNavigateToPOS(p);
                                      }}
                                      className="w-full px-3 py-2 rounded-xl font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between disabled:opacity-40 cursor-pointer"
                                    >
                                      <span className="flex items-center gap-2">
                                        <ShoppingBag className="w-3.5 h-3.5 text-slate-500" />
                                        <span>Sell in POS</span>
                                      </span>
                                      <ArrowUpRight className="w-3 h-3 text-slate-400" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => handleOpenAdjustModal(p, e)}
                                    className="w-full px-3 py-2 rounded-xl font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Restock / Adjust</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenInspector(p, 'history');
                                    }}
                                    className="w-full px-3 py-2 rounded-xl font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <History className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Stock History</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => handleOpenEditModal(p, e)}
                                    className="w-full px-3 py-2 rounded-xl font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Edit Details</span>
                                  </button>
                                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                      <button
                        type="button"
                        disabled={products.length === 0}
                        onClick={() => {
                          setIsHeaderMenuOpen(false);
                          closeAllInventoryPanels();
                          setBulkThresholdScope(selectedProductIds.length > 0 ? 'selected' : 'all');
                          setIsBulkThresholdModalOpen(true);
                        }}
                        className="w-full px-3 py-3 sm:py-2 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 disabled:opacity-40 cursor-pointer"
                        title="Set low stock alert limits for all products, retail, or selected"
                      >
                        <SlidersHorizontal className="w-4 sm:w-3.5 h-4 sm:h-3.5 text-slate-500" />
                        <span>Set Low Stock Limit</span>
                      </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => handleDeleteProduct(p, e)}
                                    className="w-full px-3 py-2 rounded-xl font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Remove Product</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ── DESKTOP GRID CARDS VIEW (md+) ── */
            <div className={`hidden md:grid gap-3.5 ${
              isAnyModalActive && isEffectiveLeftRailOpen
                ? 'md:grid-cols-2'
                : isAnyModalActive || isEffectiveLeftRailOpen
                ? 'md:grid-cols-2 xl:grid-cols-3'
                : 'md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
            }`}>
              {filteredProducts.map((p) => {
                const stockState = getStockVisualState(p.stockLevel, p.lowStockThreshold);
                const maxStockBar = Math.max(30, p.lowStockThreshold * 3);
                const stockPercentage =
                  p.stockLevel === 0 ? 100 : Math.min(100, Math.round((p.stockLevel / maxStockBar) * 100));
                const isInspectorMatch = inspectProduct?._id === p._id && isAnyModalActive;

                return (
                  <div
                    key={p._id}
                    onClick={() => handleOpenInspector(p, 'overview')}
                    className={`p-4 rounded-2xl bg-white dark:bg-[#0f172a] border shadow-2xs transition flex flex-col justify-between cursor-pointer space-y-3 ${
                      isInspectorMatch
                        ? 'border-teal-600/80 ring-1 ring-teal-600/20'
                        : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-400/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            {p.sku}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {p.category === 'Retail' ? (channelSettings.retailLabel || 'Retail') : (channelSettings.backbarLabel || 'Backbar')}
                          </span>
                        </div>
                        {p.autoRestockEnabled ? (
                          <button
                            type="button"
                            onClick={(e) => handleOpenBatchModal(p, e)}
                            title={`Auto-restock: +${p.autoRestockQuantity || 5} when stock ≤ ${p.lowStockThreshold}. Click to adjust.`}
                            className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.5 rounded-full border border-teal-200/80 dark:border-teal-800/60 cursor-pointer hover:bg-teal-100"
                          >
                            <Zap className="w-2.5 h-2.5" />
                            <span>Auto +{p.autoRestockQuantity || 5}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => handleOpenBatchModal(p, e)}
                            title={`Without Auto: 1-click batch +${p.autoRestockQuantity || 5}. Click to adjust.`}
                            className="inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-200"
                          >
                            <span>Set +{p.autoRestockQuantity || 5}</span>
                          </button>
                        )}
                      </div>

                      <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {p.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                        {p.brand}{p.subCategory ? ` • ${p.subCategory}` : ''}
                        {p.volume ? ` • ${p.volume}` : ''}
                      </p>

                      <div className="mt-2.5">
                        <span className="text-base font-extrabold font-mono text-slate-900 dark:text-white">
                          {p.category === 'Retail'
                            ? `₹${p.price.toLocaleString('en-IN')}`
                            : `Cost ₹${(p.costPrice || 0).toLocaleString('en-IN')}`}
                        </span>
                        {p.category === 'Retail' && (
                          <span className="block text-[10px] text-slate-400 mt-0.5">
                            Cost ₹{(p.costPrice || 0).toLocaleString('en-IN')} (+₹{Math.max(0, p.price - (p.costPrice || 0)).toLocaleString('en-IN')})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={`font-extrabold ${stockState.textCls}`}>
                          {p.stockLevel} units
                        </span>
                        <span className="text-[10px] text-slate-400">Min {p.lowStockThreshold}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${stockState.barCls}`}
                          style={{ width: `${Math.max(6, stockPercentage)}%` }}
                        />
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pt-1 flex items-center justify-between gap-1.5"
                      >
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => handleInlineStockAdjust(p, -1, e)}
                            disabled={p.stockLevel <= 0}
                            className="p-1 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white disabled:opacity-25 cursor-pointer active:scale-90 transition-transform duration-75"
                            aria-label="Decrease stock"
                          >
                            <MinusCircle className="w-4 h-4" />
                          </button>
                          <span className={`px-1 text-xs font-extrabold font-mono min-w-[20px] text-center ${stockState.textCls}`}>
                            {p.stockLevel}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleInlineStockAdjust(p, 1, e)}
                            className="p-1 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer active:scale-90 transition-transform duration-75"
                            aria-label="Increase stock"
                          >
                            <PlusCircle className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <div className="inline-flex items-center w-[72px] h-7 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xs hover:border-slate-400 dark:hover:border-slate-600 transition overflow-hidden shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleInlineStockAdjust(p, p.autoRestockQuantity || 5, e)}
                              className="flex-1 h-full text-[11px] font-bold font-mono text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 active:scale-95 transition cursor-pointer flex items-center justify-center gap-0.5"
                              title={`Click to add +${p.autoRestockQuantity || 5} units`}
                            >
                              <Plus className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span>{p.autoRestockQuantity || 5}</span>
                            </button>
                            <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />
                            <button
                              type="button"
                              onClick={(e) => handleOpenBatchModal(p, e)}
                              className="w-[22px] h-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition flex items-center justify-center shrink-0"
                              title="Adjust set restock limit"
                            >
                              <SlidersHorizontal className="w-2.5 h-2.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleOpenAdjustModal(p, e)}
                            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                            title="Custom Adjustment"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Close Main Catalog Column (Column B) & 2-Column Workspace */}
      </div>
      </div>

      {/* ── MOBILE / TABLET BOTTOM SHEET: Reorder Watchlist (Alerts) ── */}
      {isAlertsOpen && renderPortal(
        <div
          data-alerts-sheet="true"
          onClick={() => {
            setIsAlertsOpen(false);
            playInventorySound('close', isSoundEnabled);
          }}
          className="lg:hidden fixed inset-0 z-[100] bg-black/25 backdrop-blur-[2px] flex items-end animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85vh] rounded-t-[24px] rounded-b-none bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-t border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom duration-200 pb-[env(safe-area-inset-bottom)]"
          >
            <div className="flex justify-center pt-2.5 pb-1 bg-slate-50 dark:bg-slate-900">
              <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                  <Bell className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    Reorder Watchlist
                    {criticalItems.length > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-mono font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600 flex items-center justify-center">
                        {criticalItems.length}
                      </span>
                    )}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {criticalItems.length > 0
                      ? `${criticalItems.length} items need replenishment`
                      : 'All stocks are healthy'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {criticalItems.length > 0 && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleRestockAllWatchlist}
                    className="px-2.5 py-1 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 active:scale-95 transition flex items-center gap-1 shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    {actionLoading && <RefreshCw className="w-3 h-3 animate-spin" />}
                    <span>Restock All</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsAlertsOpen(false);
                    playInventorySound('close', isSoundEnabled);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 p-2 space-y-1">
              {criticalItems.length === 0 ? (
                <div className="py-10 text-center px-4">
                  <CheckCircle2 className="w-8 h-8 text-teal-600 dark:text-teal-400 mx-auto mb-2" />
                  <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                    All stocks healthy! No low items.
                  </p>
                </div>
              ) : (
                criticalItems.map((item) => {
                  const itemStock = getStockVisualState(item.stockLevel, item.lowStockThreshold);
                  return (
                    <div
                      key={item._id}
                      onClick={() => {
                        setIsAlertsOpen(false);
                        handleOpenAdjustModal(item);
                      }}
                      title={`Click to open Stock Adjustment for ${item.name}`}
                      className="p-3 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <h5 className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-teal-600 dark:group-hover:text-teal-400 transition">
                            {item.name}
                          </h5>
                          {item.autoRestockEnabled && (
                            <span
                              title="Auto-restock enabled"
                              className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.2 rounded-full border border-teal-200/80 dark:border-teal-800/60 shrink-0"
                            >
                              <Zap className="w-2.5 h-2.5" />
                              <span>Auto</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 flex-wrap">
                          <span className="font-mono text-slate-500">{item.sku}</span>
                          <span>•</span>
                          {itemStock.tier === 'out' ? (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              Out of stock (0)
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {item.stockLevel} left (Min {item.lowStockThreshold})
                            </span>
                          )}
                          {item.autoRestockDate && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.2 rounded-full border border-indigo-200/80 dark:border-indigo-800/60 shrink-0">
                              <Calendar className="w-2.5 h-2.5" />
                              <span>{new Date(item.autoRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Clean Segmented Uncolored Button Container - Fixed Uniform Width for Perfect Vertical Alignment */}
                      <div
                        className="inline-flex items-center w-[84px] h-8 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xs hover:border-slate-400 dark:hover:border-slate-600 transition overflow-hidden shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => handleInlineStockAdjust(item, item.autoRestockQuantity || 5, e)}
                          className="flex-1 h-full text-xs font-bold font-mono text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 active:scale-95 transition cursor-pointer flex items-center justify-center gap-1"
                          title={`Click to add configured set batch (+${item.autoRestockQuantity || 5} units)`}
                        >
                          <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                          <span>{item.autoRestockQuantity || 5}</span>
                        </button>
                        <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />
                        <button
                          type="button"
                          onClick={(e) => {
                            setIsAlertsOpen(false);
                            handleOpenBatchModal(item, e);
                          }}
                          className="w-[28px] h-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition flex items-center justify-center shrink-0"
                          title="Adjust set restock limit or schedule date"
                          aria-label="Adjust restock batch limit"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {criticalItems.length > 0 && (
              <div className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStockFilter('critical');
                    setIsFilterBarOpen(true);
                    setIsAlertsOpen(false);
                  }}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Filter list ({criticalItems.length}) →
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleRestockAllWatchlist}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 active:scale-95 shadow-2xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {actionLoading && <RefreshCw className="w-3 h-3 animate-spin" />}
                    <span>Restock All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAlertsOpen(false);
                      handleOpenAdjustModal(criticalItems[0]);
                    }}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3 h-3 text-slate-500" />
                    <span>Stock Adjustment</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MOBILE / TABLET BOTTOM SHEET: Inventory Tools & Links (3-Dots Menu) ── */}
      {isHeaderMenuOpen && renderPortal(
        <div
          data-tools-sheet="true"
          onClick={() => {
            setIsHeaderMenuOpen(false);
            playInventorySound('close', isSoundEnabled);
          }}
          className="lg:hidden fixed inset-0 z-[100] bg-black/25 backdrop-blur-[2px] flex items-end animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[24px] rounded-b-none bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-t border-slate-200/90 dark:border-white/15 shadow-2xl p-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-xs space-y-1 animate-in slide-in-from-bottom duration-200"
          >
            <div className="flex justify-center pt-1 pb-3">
              <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <button
              type="button"
              disabled={products.length === 0}
              onClick={() => {
                setIsHeaderMenuOpen(false);
                handleOpenAdjustModal();
              }}
              className="w-full px-3 py-3 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-slate-500" />
              <span>Adjust / Restock Stock</span>
            </button>

            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

            <button
              type="button"
              disabled={products.length === 0}
              onClick={() => {
                setIsHeaderMenuOpen(false);
                closeAllInventoryPanels();
                setBulkThresholdScope(selectedProductIds.length > 0 ? 'selected' : 'all');
                setIsBulkThresholdModalOpen(true);
              }}
              className="w-full px-3 py-3 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 disabled:opacity-40 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-500" />
              <span>Set Low Stock Limit</span>
            </button>

            <button
              type="button"
              disabled={products.length === 0 || actionLoading}
              onClick={() => {
                setIsHeaderMenuOpen(false);
                handleRunAutoRestockCheck();
              }}
              className="w-full px-3 py-3 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 disabled:opacity-40 cursor-pointer"
            >
              <Zap className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Run Auto-Restock Check</span>
            </button>

            <button
              type="button"
              disabled={products.length === 0}
              onClick={() => {
                setIsHeaderMenuOpen(false);
                handleExportCSV();
              }}
              className="w-full px-3 py-3 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>Export Inventory CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsHeaderMenuOpen(false);
                handleOpenCategorySettings();
              }}
              className="w-full px-3 py-3 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 cursor-pointer"
            >
              <Tag className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Channels &amp; Categories</span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              className="w-full px-3 py-3 rounded-xl text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-3">
                {isSoundEnabled ? (
                  <Volume2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                <span>Sound Feedback</span>
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isSoundEnabled
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
              }`}>
                {isSoundEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Close Left Main Workspace Container */}
      </div>

      {/* ── RIGHT DESKTOP SPLIT INSPECTOR (lg+) / APPLE HIG BOTTOM SHEET (< lg) ── */}
      <InventoryPanelContainer
        isOpen={isAnyModalActive}
        panelKey={activeInspectorKey}
        isDesktopLg={isDesktopLg}
        isMounted={isMounted}
        fontClass={activeFontClass}
        fontFamily={activeFontFamily}
        onClose={() => {
          closeAllInventoryPanels();
          playInventorySound('close', isSoundEnabled);
        }}
      >
      {/* ── UNIFIED PRODUCT WORKSPACE SHEET / INSPECTOR ── */}
      {activeInspectorKey?.startsWith('inspect-') && inspectProduct && (() => {
        const inspectStockState = getStockVisualState(
          inspectProduct.stockLevel,
          inspectProduct.lowStockThreshold
        );
        const inspectBarMax = Math.max(30, inspectProduct.lowStockThreshold * 3);
        const inspectBarPct =
          inspectStockState.tier === 'out'
            ? 100
            : Math.min(100, Math.round((inspectProduct.stockLevel / inspectBarMax) * 100));

        return (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Header */}
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-2.5 shrink-0">
                <div className="min-w-0 space-y-0.5 sm:space-y-1">
                  <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                    <span className="font-mono text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-semibold">
                      {inspectProduct.sku}
                    </span>
                    <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {inspectProduct.category === 'Retail' ? (channelSettings.retailLabel || 'Retail Resale') : (channelSettings.backbarLabel || 'Backbar Supply')}
                    </span>
                    <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-extrabold border ${inspectStockState.badgeCls}`}>
                      {inspectStockState.label}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {inspectProduct.name}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                    {inspectProduct.brand || 'Tharo Professional'}
                    {inspectProduct.subCategory ? ` • ${inspectProduct.subCategory}` : ''}
                    {inspectProduct.volume ? ` • ${inspectProduct.volume}` : ''}
                    {inspectProduct.supplierName ? ` • Vendor: ${inspectProduct.supplierName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInspectProduct(null);
                    playInventorySound('close', isSoundEnabled);
                  }}
                  className="p-1 sm:p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 transition"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>

              {/* Sub-Tabs inside Workspace */}
              <div className="px-3.5 sm:px-5 pt-1.5 sm:pt-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-4 sm:gap-6 text-xs shrink-0 bg-white dark:bg-[#0f172a]">
                <button
                  type="button"
                  onClick={() => {
                    setInspectTab('overview');
                    playInventorySound('toggle', isSoundEnabled);
                  }}
                  className={`pb-2 sm:pb-2.5 font-bold border-b-2 transition cursor-pointer text-xs ${
                    inspectTab === 'overview'
                      ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                  }`}
                >
                  Overview & Actions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInspectTab('history');
                    playInventorySound('toggle', isSoundEnabled);
                    loadProductHistory(inspectProduct);
                  }}
                  className={`pb-2 sm:pb-2.5 font-bold border-b-2 transition cursor-pointer text-xs ${
                    inspectTab === 'history'
                      ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                  }`}
                >
                  Stock Ledger
                </button>
              </div>

              {/* Body */}
              <div className="p-3.5 sm:p-4 flex-1 space-y-3 overflow-y-auto overscroll-contain scrollbar-none">
                {inspectTab === 'overview' ? (
                  <>
                    {/* Top Metrics Stack (Clean single-column inside split inspector) */}
                    <div className="grid grid-cols-1 gap-2.5">
                      {/* Live Stock Control */}
                      <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex flex-col justify-between gap-2">
                        <div className="flex items-center justify-between gap-2 sm:gap-3">
                          <div>
                            <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                              Current Floor Stock
                            </span>
                            <div className="flex items-baseline gap-1.5 sm:gap-2 mt-0.5">
                              <span className={`text-xl sm:text-3xl font-black font-mono tracking-tight ${inspectStockState.textCls}`}>
                                {inspectProduct.stockLevel} units
                              </span>
                              <span className="text-[11px] sm:text-xs text-slate-400 font-medium">
                                (Min:{' '}
                                <button
                                  type="button"
                                  onClick={(e) => handleOpenBatchModal(inspectProduct, e)}
                                  title="Click to adjust Low Stock Alert Limit"
                                  className="text-slate-700 dark:text-slate-200 font-mono font-bold hover:underline cursor-pointer"
                                >
                                  {inspectProduct.lowStockThreshold}
                                </button>
                                )
                              </span>
                            </div>
                          </div>

                          <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 shadow-2xs shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleInlineStockAdjust(inspectProduct, -1, e)}
                              disabled={inspectProduct.stockLevel <= 0}
                              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-25 transition cursor-pointer font-bold text-sm sm:text-base active:scale-90 transition-transform duration-75"
                              aria-label="Decrease stock"
                            >
                              −
                            </button>
                            <span className={`px-2 sm:px-2.5 text-xs sm:text-base font-extrabold font-mono ${inspectStockState.textCls}`}>
                              {inspectProduct.stockLevel}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleInlineStockAdjust(inspectProduct, 1, e)}
                              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer font-bold text-sm sm:text-base active:scale-90 transition-transform duration-75"
                              aria-label="Increase stock"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1 sm:space-y-1.5">
                          <div className="w-full h-1.5 sm:h-2 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${inspectStockState.barCls}`}
                              style={{ width: `${Math.max(6, inspectBarPct)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400">
                            <span>Held value: <strong className="text-slate-600 dark:text-slate-300 font-mono">₹{((inspectProduct.stockLevel || 0) * (inspectProduct.costPrice || inspectProduct.price || 0)).toLocaleString('en-IN')}</strong></span>
                            <span>Max safe: {inspectBarMax} units</span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Pricing & Margin Breakdown */}
                      <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex flex-col justify-between">
                        <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                          Financial Metrics
                        </span>
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                          <div className="bg-white dark:bg-slate-800/80 p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-center">
                            <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Price</span>
                            <span className="text-xs sm:text-sm font-extrabold font-mono text-slate-900 dark:text-white block mt-0.5 truncate">
                              {inspectProduct.category === 'Retail'
                                ? `₹${inspectProduct.price.toLocaleString('en-IN')}`
                                : 'Internal'}
                            </span>
                          </div>
                          <div className="bg-white dark:bg-slate-800/80 p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-center">
                            <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Cost</span>
                            <span className="text-xs sm:text-sm font-extrabold font-mono text-slate-900 dark:text-white block mt-0.5 truncate">
                              ₹{(inspectProduct.costPrice || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="bg-white dark:bg-slate-800/80 p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-center">
                            <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                              {inspectProduct.category === 'Retail' ? 'Margin' : 'Comm.'}
                            </span>
                            <span className="text-xs sm:text-sm font-extrabold font-mono text-slate-900 dark:text-white block mt-0.5 truncate">
                              {inspectProduct.category === 'Retail'
                                ? `+₹${Math.max(0, inspectProduct.price - (inspectProduct.costPrice || 0)).toLocaleString('en-IN')}`
                                : `${inspectProduct.commissionRate || 0}%`}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Middle Row: Auto-Restock Configuration & Schedule Bar */}
                    <div className="p-2.5 sm:p-3 sm:px-3.5 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-xs text-slate-800 dark:text-slate-200">
                            {inspectProduct.autoRestockEnabled
                              ? `Auto-Replenish (+${inspectProduct.autoRestockQuantity || 5} units)`
                              : `Manual Mode (Set batch: +${inspectProduct.autoRestockQuantity || 5})`}
                          </span>
                          {inspectProduct.autoRestockDate && (
                            <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.5 rounded-md border border-indigo-200/50 dark:border-indigo-800/50">
                              <Calendar className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                              <span>
                                Auto-stock on {new Date(inspectProduct.autoRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                                {inspectProduct.autoRestockInterval && inspectProduct.autoRestockInterval !== 'none'
                                  ? ` (${inspectProduct.autoRestockInterval})`
                                  : ''}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {inspectProduct.autoRestockEnabled
                            ? `Auto-replenishes +${inspectProduct.autoRestockQuantity || 5} units when stock ≤ ${inspectProduct.lowStockThreshold}.`
                            : `Alerts & shortcuts restock +${inspectProduct.autoRestockQuantity || 5} units.`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleAutoRestock(inspectProduct, !inspectProduct.autoRestockEnabled)
                          }
                          className="flex-1 sm:flex-initial h-7 sm:h-8 px-2 sm:px-3 rounded-lg sm:rounded-xl font-bold text-[11px] sm:text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-2xs transition cursor-pointer text-center"
                        >
                          {inspectProduct.autoRestockEnabled ? 'Switch to Manual' : 'Enable Auto'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleOpenBatchModal(inspectProduct, e)}
                          className="flex-1 sm:flex-initial h-7 sm:h-8 px-2 sm:px-3 rounded-lg sm:rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-2xs text-[11px] sm:text-xs font-semibold cursor-pointer flex items-center justify-center gap-1 transition"
                          title="Configure batch size & auto-restock schedule"
                        >
                          <SlidersHorizontal className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500" />
                          <span>Configure</span>
                        </button>
                      </div>
                    </div>

                    {/* Bottom Row: Action Buttons */}
                    <div className="space-y-1.5 sm:space-y-2 pt-0.5">
                      {onNavigateToPOS && inspectProduct.category === 'Retail' && (
                        <button
                          type="button"
                          disabled={inspectProduct.stockLevel <= 0}
                          onClick={() => {
                            const target = inspectProduct;
                            setInspectProduct(null);
                            onNavigateToPOS(target);
                          }}
                          className="w-full h-8 sm:h-9 px-3 sm:px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-900 dark:text-white text-xs font-bold flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer shadow-2xs transition"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-600 dark:text-slate-300" />
                          <span>Sell in POS Billing</span>
                        </button>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        {/* 1-Tap Restock Set Batch */}
                        <button
                          type="button"
                          onClick={(e) => {
                            const target = inspectProduct;
                            handleInlineStockAdjust(target, target.autoRestockQuantity || 5, e);
                          }}
                          className="h-8 sm:h-9.5 px-2 sm:px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 shadow-2xs cursor-pointer transition truncate"
                        >
                          <PlusCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                          <span className="truncate">Restock (+{inspectProduct.autoRestockQuantity || 5})</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            const target = inspectProduct;
                            setInspectProduct(null);
                            handleOpenAdjustModal(target, e);
                          }}
                          className="h-8 sm:h-9.5 px-2 sm:px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer shadow-2xs transition truncate"
                        >
                          <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate">Custom Adjust</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            const target = inspectProduct;
                            setInspectProduct(null);
                            handleOpenEditModal(target, e);
                          }}
                          className="h-8 sm:h-9.5 px-2 sm:px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer shadow-2xs transition truncate"
                        >
                          <Edit2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate">Edit SKU</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => handleDeleteProduct(inspectProduct, e)}
                          className="h-8 sm:h-9.5 px-2 sm:px-3 rounded-xl border border-rose-200/80 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-700 dark:text-rose-400 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer shadow-2xs transition truncate"
                        >
                          <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="truncate">Remove SKU</span>
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2.5">
                    {isHistoryLoading ? (
                      <div className="py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
                        <span>Loading stock ledger...</span>
                      </div>
                    ) : historyEntries.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No stock adjustments or POS sales recorded yet for this SKU.
                      </div>
                    ) : (
                      historyEntries.map((entry, idx) => {
                        const badge = MOVEMENT_BADGE_MAP[entry.type] || MOVEMENT_BADGE_MAP.audit;
                        const deltaPrefix = entry.delta > 0 ? `+${entry.delta}` : String(entry.delta);
                        return (
                          <div
                            key={`${entry.date}_${idx}`}
                            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                                  {badge.label}
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-slate-200">{entry.reason}</span>
                              </div>
                              {entry.notes && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">{entry.notes}</p>
                              )}
                              <p className="text-[10px] text-slate-400">
                                {new Date(entry.date).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}{' '}
                                • {entry.previousStock} → {entry.newStock} units
                              </p>
                            </div>
                            <span
                              className={`font-mono font-extrabold text-xs shrink-0 ${
                                entry.delta > 0
                                  ? 'text-slate-900 dark:text-white'
                                  : entry.delta < 0
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {deltaPrefix}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
          </div>
        );
      })()}

      {/* ── ADD / EDIT PRODUCT INSPECTOR / SHEET ── */}
      {activeInspectorKey?.startsWith('product-') && isProductModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {editingProduct ? 'Edit Inventory Product' : 'Add New Inventory Product'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Configure SKU, pricing, supplier, channel, and reorder thresholds.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsProductModalOpen(false);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="flex-1 overflow-hidden flex flex-col min-h-0">
              <div className="p-4 space-y-3.5 overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  placeholder="e.g. Kerastase Bain Satin Hydrating Shampoo (250ml)"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Operational Channel *
                  </label>
                  <select
                    value={productForm.category}
                    onChange={(e) => {
                      const nextCat = e.target.value as 'Retail' | 'Professional_Supply';
                      setProductForm((prev) => ({
                        ...prev,
                        category: nextCat,
                        price: !editingProduct && nextCat === 'Professional_Supply' ? 0 : prev.price,
                        commissionRate: nextCat === 'Professional_Supply' ? 0 : prev.commissionRate || 10
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer font-medium"
                  >
                    <option value="Retail">{channelSettings.retailLabel || 'Retail'} Resale (Sold via POS)</option>
                    <option value="Professional_Supply">{channelSettings.backbarLabel || 'Backbar'} (In-Salon Consumable)</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Product Department / Category *
                    </label>
                  </div>
                  <select
                    value={productForm.subCategory}
                    onChange={(e) => {
                      if (e.target.value === '__add_new__') {
                        handleOpenAddCategoryModal('');
                      } else {
                        setProductForm((prev) => ({ ...prev, subCategory: e.target.value }));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer font-medium"
                  >
                    {availableSubCategories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    <option value="__add_new__">+ Create New Category...</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Brand / Manufacturer
                </label>
                <input
                  type="text"
                  value={productForm.brand}
                  onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
                  placeholder="e.g. Moroccanoil, Olaplex, L'Oréal Professional"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">SKU Code *</label>
                    <button
                      type="button"
                      onClick={() =>
                        setProductForm({ ...productForm, sku: `SKU-${Date.now().toString().slice(-6)}` })
                      }
                      className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    placeholder="KER-SAT-250"
                    className="w-full font-mono px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Volume / Pack Size
                  </label>
                  <input
                    type="text"
                    value={productForm.volume}
                    onChange={(e) => setProductForm({ ...productForm, volume: e.target.value })}
                    placeholder="250ml, 500g"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Supplier / Distributor
                  </label>
                  <input
                    type="text"
                    value={productForm.supplierName}
                    onChange={(e) => setProductForm({ ...productForm, supplierName: e.target.value })}
                    placeholder="e.g. Nykaa Pro India"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Current Stock Level
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.stockLevel}
                    onChange={(e) => setProductForm({ ...productForm, stockLevel: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Low Stock Alert Threshold
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.lowStockThreshold}
                    onChange={(e) =>
                      setProductForm({ ...productForm, lowStockThreshold: parseInt(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {productForm.category === 'Retail' ? 'Selling Price (₹) *' : 'Reference Value (₹)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required={productForm.category === 'Retail'}
                    value={productForm.price}
                    onChange={(e) => setProductForm({ ...productForm, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cost Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={productForm.costPrice}
                    onChange={(e) => setProductForm({ ...productForm, costPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {productForm.category === 'Retail' ? 'Staff Commission (%)' : 'Commission (Retail Only)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={productForm.category === 'Professional_Supply'}
                    value={productForm.category === 'Professional_Supply' ? 0 : productForm.commissionRate}
                    onChange={(e) =>
                      setProductForm({ ...productForm, commissionRate: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 disabled:opacity-50"
                  />
                </div>
              </div>

              {productForm.category === 'Retail' && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between px-1">
                  <span>Estimated unit retail margin:</span>
                  <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                    +₹{Math.max(0, (productForm.price || 0) - (productForm.costPrice || 0)).toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              {/* Automated Stock Replenishment Rule (Auto Restock vs Without Auto) */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {productForm.autoRestockEnabled ? 'Auto Stock Replenishment' : 'Manual Mode (Without Auto)'}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {productForm.autoRestockEnabled
                        ? 'Auto-replenishes configured limit whenever stock drops to or below threshold'
                        : 'Without auto: Uses configured set limit for 1-click restock in Alerts & Workspace'}
                    </div>
                  </div>

                  {/* Toggle Mode: Without Auto vs Auto */}
                  <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-[11px] font-semibold shrink-0">
                    <button
                      type="button"
                      onClick={() => setProductForm({ ...productForm, autoRestockEnabled: false })}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        !productForm.autoRestockEnabled
                          ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs font-bold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Without Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => setProductForm({ ...productForm, autoRestockEnabled: true })}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        productForm.autoRestockEnabled
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs font-bold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      <span>Auto</span>
                    </button>
                  </div>
                </div>

                {/* Batch / Set Limit Quantity Setting (Configurable for BOTH Auto and Without Auto) */}
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {productForm.autoRestockEnabled
                        ? 'Auto-Increase Set Limit (+units)'
                        : 'Configured Restock Batch (+units for Alert & 1-Click)'}
                    </label>
                    <div className="flex items-center gap-1">
                      {[3, 5, 10, 20].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setProductForm({ ...productForm, autoRestockQuantity: preset })}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                            productForm.autoRestockQuantity === preset
                              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          +{preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min="1"
                      required
                      value={productForm.autoRestockQuantity}
                      onChange={(e) =>
                        setProductForm({
                          ...productForm,
                          autoRestockQuantity: Math.max(1, parseInt(e.target.value) || 1)
                        })
                      }
                      placeholder="e.g. 3, 5, 10"
                      className="w-28 px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {productForm.autoRestockEnabled ? (
                        <>
                          When stock ≤ {productForm.lowStockThreshold || 0}, system auto-adds{' '}
                          <strong className="text-teal-700 dark:text-teal-300">
                            +{productForm.autoRestockQuantity || 5} units
                          </strong>.
                        </>
                      ) : (
                        <>
                          Alert button in watchlist will show{' '}
                          <strong className="text-teal-700 dark:text-teal-300">
                            +{productForm.autoRestockQuantity || 5}
                          </strong>{' '}
                          to increase stock by this set limit.
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Optional Auto-Restock by Date (Not compulsory) */}
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Auto-Restock by Date <span className="text-[10px] font-normal text-slate-400">(Optional / Not Compulsory)</span>
                      </label>
                    </div>
                    {productForm.autoRestockDate && (
                      <button
                        type="button"
                        onClick={() =>
                          setProductForm({
                            ...productForm,
                            autoRestockDate: '',
                            autoRestockInterval: 'none'
                          })
                        }
                        className="text-[10px] text-rose-600 dark:text-rose-400 hover:underline cursor-pointer font-medium"
                      >
                        Clear Date
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[10px] text-slate-500 mb-0.5">Target Date:</span>
                      <input
                        type="date"
                        value={productForm.autoRestockDate}
                        onChange={(e) => setProductForm({ ...productForm, autoRestockDate: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                    {productForm.autoRestockDate && (
                      <div>
                        <span className="block text-[10px] text-slate-500 mb-0.5">Repeat Interval:</span>
                        <select
                          value={productForm.autoRestockInterval}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              autoRestockInterval: e.target.value as any
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        >
                          <option value="none">One-time only</option>
                          <option value="weekly">Every week</option>
                          <option value="biweekly">Every 2 weeks</option>
                          <option value="monthly">Every month</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Not compulsory. If set, system will automatically restock +{productForm.autoRestockQuantity || 5} units on this date.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description & Usage Notes
                </label>
                <textarea
                  rows={2}
                  value={productForm.description}
                  onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                  placeholder="Usage instructions, ingredient notes, or retail pitch."
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>
            </div>

            {/* Pinned Footer */}
            <div className="px-5 py-3.5 sm:px-6 sm:py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0 bg-slate-50/90 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => {
                  setIsProductModalOpen(false);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-5 py-2.5 rounded-xl text-xs font-bold border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 shadow-2xs active:scale-[0.98] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />}
                <span>{editingProduct ? 'Save Changes' : 'Add to Inventory'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── STOCK ADJUSTMENT INSPECTOR / SHEET ── */}
      {activeInspectorKey?.startsWith('adjust-') && isAdjustModalOpen && adjustTargetProduct && (() => {
        const resultingStock =
          adjustMode === 'set'
            ? Math.max(0, adjustQuantity)
            : adjustMode === 'add'
            ? adjustTargetProduct.stockLevel + Math.max(0, adjustQuantity)
            : Math.max(0, adjustTargetProduct.stockLevel - Math.max(0, adjustQuantity));
        const resultingStockState = getStockVisualState(
          resultingStock,
          adjustTargetProduct.lowStockThreshold
        );

        return (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Stock Adjustment</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Restock shipments, deduct backbar consumption, or audit floor count.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsAdjustModalOpen(false);
                    playInventorySound('close', isSoundEnabled);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitStockAdjustment} className="flex-1 overflow-hidden flex flex-col min-h-0">
                <div className="p-4 space-y-3.5 overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0">
                {/* Clean stacked sections inside Split Inspector */}
                <div className="grid grid-cols-1 gap-3.5">
                  {/* Left Column: Product Selection & Setup */}
                  <div className="space-y-3.5">
                    {/* 1. Quick Barcode Scan / Search */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Find / Scan Product
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                          type="text"
                          value={adjustSearchQuery}
                          onChange={(e) => {
                            const q = e.target.value;
                            setAdjustSearchQuery(q);
                            const exactMatch = products.find(
                              (p) =>
                                p.sku.toLowerCase() === q.trim().toLowerCase() ||
                                p.barcode?.toLowerCase() === q.trim().toLowerCase()
                            );
                            if (exactMatch) {
                              setAdjustTargetProduct(exactMatch);
                              setAdjustUnitCost(exactMatch.costPrice || 0);
                              setAdjustSupplier(exactMatch.supplierName || exactMatch.brand || '');
                              setAdjustQuantity(exactMatch.autoRestockQuantity || 5);
                            }
                          }}
                          placeholder="Scan barcode or type SKU / product name..."
                          className="w-full pl-9 pr-8 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500 font-medium"
                        />
                        {adjustSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setAdjustSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer text-xs p-1"
                            aria-label="Clear search"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 2. Filtered Target Product Dropdown */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Target Product SKU
                        </label>
                        {adjustSearchQuery && (
                          <span className="text-[10px] text-teal-700 dark:text-teal-400 font-semibold">
                            {filteredAdjustProducts.length} match{filteredAdjustProducts.length === 1 ? '' : 'es'}
                          </span>
                        )}
                      </div>
                      <select
                        value={adjustTargetProduct._id}
                        onChange={(e) => {
                          const found = products.find((p) => p._id === e.target.value);
                          if (found) {
                            setAdjustTargetProduct(found);
                            setAdjustUnitCost(found.costPrice || 0);
                            setAdjustSupplier(found.supplierName || found.brand || '');
                            setAdjustQuantity(found.autoRestockQuantity || 5);
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer font-medium"
                      >
                        {(filteredAdjustProducts.some((p) => p._id === adjustTargetProduct._id)
                          ? filteredAdjustProducts
                          : [adjustTargetProduct, ...filteredAdjustProducts]
                        ).map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name} ({p.sku}) — Current: {p.stockLevel} units
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 3. Target Product Context & Quick Set Card */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                            {adjustTargetProduct.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {adjustTargetProduct.sku} • {adjustTargetProduct.brand || 'Product'} • {adjustTargetProduct.category === 'Retail' ? 'Retail Resale' : 'Backbar Supply'}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold font-mono shrink-0 border ${getStockVisualState(adjustTargetProduct.stockLevel, adjustTargetProduct.lowStockThreshold).badgeCls}`}>
                          {adjustTargetProduct.stockLevel} units
                        </span>
                      </div>

                      {/* Stock threshold progress indicator */}
                      <div className="w-full h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            adjustTargetProduct.stockLevel <= 0
                              ? 'bg-rose-500'
                              : adjustTargetProduct.stockLevel <= adjustTargetProduct.lowStockThreshold
                              ? 'bg-amber-500'
                              : 'bg-teal-600 dark:bg-teal-500'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(8, Math.round((adjustTargetProduct.stockLevel / Math.max(30, adjustTargetProduct.lowStockThreshold * 3)) * 100)))}%`
                          }}
                        />
                      </div>

                      {/* Mode & Toggle */}
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">Mode:</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1 text-[11px]">
                            {adjustTargetProduct.autoRestockEnabled ? (
                              <>
                                <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                                <span>Auto-Restock (+{adjustTargetProduct.autoRestockQuantity || 5})</span>
                              </>
                            ) : (
                              <>
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                <span>Manual (+{adjustTargetProduct.autoRestockQuantity || 5})</span>
                              </>
                            )}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleAutoRestock(adjustTargetProduct, !adjustTargetProduct.autoRestockEnabled)}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs transition cursor-pointer"
                        >
                          {adjustTargetProduct.autoRestockEnabled ? 'Switch to Manual' : 'Switch to Auto'}
                        </button>
                      </div>

                      {/* Configured Batch & 1-Click Apply */}
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Set Batch: <strong className="font-mono text-slate-900 dark:text-white">+{adjustTargetProduct.autoRestockQuantity || 5} units</strong>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              handleOpenBatchModal(adjustTargetProduct, e);
                            }}
                            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs transition cursor-pointer flex items-center gap-1"
                            title="Configure batch quantity limit and auto-restock schedule date"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                            <span>Edit Batch / Date</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustMode('add');
                              setAdjustQuantity(adjustTargetProduct.autoRestockQuantity || 5);
                            }}
                            className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs transition cursor-pointer flex items-center gap-1.5"
                          >
                            <PlusCircle className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                            <span>Apply Set (+{adjustTargetProduct.autoRestockQuantity || 5})</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Adjustment Action & Preview */}
                  <div className="space-y-3.5">
                    {/* Adjustment Type Tabs */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Adjustment Type
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustMode('add');
                            setAdjustReason('Shipment Received / PO Restock');
                          }}
                          className={`p-2.5 rounded-xl text-xs font-bold transition flex flex-col items-center gap-1 cursor-pointer border ${
                            adjustMode === 'add'
                              ? 'border-2 border-slate-800 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold shadow-xs'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold'
                          }`}
                        >
                          <PlusCircle className="w-4 h-4" />
                          <span>Restock (+)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAdjustMode('subtract');
                            setAdjustReason('Backbar Service Consumption');
                            setRecordPurchaseExpense(false);
                          }}
                          className={`p-2.5 rounded-xl text-xs font-bold transition flex flex-col items-center gap-1 cursor-pointer border ${
                            adjustMode === 'subtract'
                              ? 'border-2 border-slate-800 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold shadow-xs'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold'
                          }`}
                        >
                          <MinusCircle className="w-4 h-4" />
                          <span>Deduct (-)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAdjustMode('set');
                            setAdjustReason('Physical Inventory Audit Correction');
                            setRecordPurchaseExpense(false);
                          }}
                          className={`p-2.5 rounded-xl text-xs font-bold transition flex flex-col items-center gap-1 cursor-pointer border ${
                            adjustMode === 'set'
                              ? 'border-2 border-slate-800 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold shadow-xs'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold'
                          }`}
                        >
                          <Boxes className="w-4 h-4" />
                          <span>Set Exact (=)</span>
                        </button>
                      </div>
                    </div>

                    {/* Quantity & Presets */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {adjustMode === 'set' ? 'New Target Stock Level' : 'Quantity to Adjust'}
                        </label>
                        {adjustMode !== 'set' && (
                          <div className="flex items-center gap-1 flex-wrap">
                            {adjustMode === 'add' && adjustTargetProduct && (
                              <button
                                type="button"
                                onClick={() => setAdjustQuantity(adjustTargetProduct.autoRestockQuantity || 5)}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                                  adjustQuantity === (adjustTargetProduct.autoRestockQuantity || 5)
                                    ? 'border-2 border-slate-800 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-2xs'
                                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                                }`}
                              >
                                <span>+{adjustTargetProduct.autoRestockQuantity || 5} (Set)</span>
                              </button>
                            )}
                            {(adjustMode === 'add' ? [3, 5, 10, 20] : [1, 2, 5, 10])
                              .filter((q) => adjustMode !== 'add' || q !== (adjustTargetProduct?.autoRestockQuantity || 5))
                              .map((qtyPreset) => (
                                <button
                                  key={qtyPreset}
                                  type="button"
                                  onClick={() => setAdjustQuantity(qtyPreset)}
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                                    adjustQuantity === qtyPreset
                                      ? 'border-2 border-slate-800 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-2xs'
                                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                                  }`}
                                >
                                  {adjustMode === 'add' ? `+${qtyPreset}` : `-${qtyPreset}`}
                                </button>
                              ))}
                          </div>
                        )}
                      </div>

                      {/* Stepper with - and + container buttons */}
                      <div className="flex items-center h-12 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setAdjustQuantity((prev) => Math.max(0, prev - 1))}
                          className="w-12 h-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition cursor-pointer text-xl font-bold select-none shrink-0"
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min="0"
                          required
                          value={adjustQuantity}
                          onChange={(e) => setAdjustQuantity(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full text-center py-2 text-xl font-black font-mono bg-transparent text-slate-900 dark:text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() => setAdjustQuantity((prev) => prev + 1)}
                          className="w-12 h-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition cursor-pointer text-xl font-bold select-none shrink-0"
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>

                      {/* Live Calculation Preview Card */}
                      <div className="mt-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span>Current Stock: <strong className="text-slate-800 dark:text-slate-200 font-mono">{adjustTargetProduct.stockLevel} units</strong></span>
                          <span>
                            {adjustMode === 'add' ? 'Restocking' : adjustMode === 'subtract' ? 'Deducting' : 'Setting to'}:{' '}
                            <strong className="text-slate-800 dark:text-slate-200 font-mono">
                              {adjustMode === 'add' ? `+${adjustQuantity}` : adjustMode === 'subtract' ? `-${adjustQuantity}` : `=${adjustQuantity}`} units
                            </strong>
                          </span>
                        </div>
                        <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Resulting Stock:</span>
                          <div className="flex items-center gap-2">
                            <span className={`font-mono text-base font-extrabold ${resultingStockState.textCls}`}>
                              {resultingStock} units
                            </span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${resultingStockState.badgeCls}`}>
                              {resultingStockState.label}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Adjustment Reason */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Adjustment Reason
                      </label>
                      <select
                        value={adjustReason}
                        onChange={(e) => setAdjustReason(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                      >
                        <option value="Shipment Received / PO Restock">Shipment Received / PO Restock</option>
                        <option value="Backbar Service Consumption">Backbar Service Consumption</option>
                        <option value="Damaged / Broken / Spilled">Damaged / Broken / Spilled</option>
                        <option value="Expired / Past Shelf Life">Expired / Past Shelf Life</option>
                        <option value="Physical Inventory Audit Correction">Physical Inventory Audit Correction</option>
                        <option value="Client Return / Exchange">Client Return / Exchange</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Purchase Expense Section (Restock mode - spans full width) */}
                {adjustMode === 'add' && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
                    <div
                      onClick={() => setRecordPurchaseExpense(!recordPurchaseExpense)}
                      className="flex items-center justify-between gap-3 cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                          <Receipt className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-slate-900 dark:text-white block">
                            Record Purchase in Salon Expenses
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            Automatically log this restock shipment as a salon inventory expense.
                          </span>
                        </div>
                      </div>

                      {/* Clean Switch Toggle */}
                      <div className={`w-10 h-6 rounded-full transition-colors p-0.5 flex items-center ${
                        recordPurchaseExpense ? 'bg-slate-900 dark:bg-white justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                      }`}>
                        <div className={`w-5 h-5 rounded-full bg-white dark:bg-slate-900 shadow-2xs transition-all`} />
                      </div>
                    </div>

                    {recordPurchaseExpense && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800 animate-in fade-in duration-150">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Unit Cost (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={adjustUnitCost}
                            onChange={(e) => setAdjustUnitCost(parseFloat(e.target.value) || 0)}
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Vendor / Supplier
                          </label>
                          <input
                            type="text"
                            value={adjustSupplier}
                            onChange={(e) => setAdjustSupplier(e.target.value)}
                            placeholder="Supplier or Brand"
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Payment Mode
                          </label>
                          <select
                            value={adjustPaymentMethod}
                            onChange={(e) => setAdjustPaymentMethod(e.target.value as any)}
                            className="w-full px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer font-medium"
                          >
                            <option value="bank_transfer">Bank Transfer</option>
                            <option value="upi">UPI</option>
                            <option value="cash">Cash</option>
                            <option value="card">Card</option>
                          </select>
                        </div>
                        <div className="sm:col-span-3 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-800">
                          <span>Total Invoice Amount:</span>
                          <span className="font-mono font-extrabold text-sm text-slate-900 dark:text-white">
                            ₹{(Math.abs(adjustQuantity) * (adjustUnitCost || 0)).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Optional Notes / PO Reference */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Optional Reference Notes / PO Number
                  </label>
                  <input
                    type="text"
                    value={adjustNotes}
                    onChange={(e) => setAdjustNotes(e.target.value)}
                    placeholder="e.g. PO-8891 from Wholesale Distributor"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>
              </div>

              {/* Action Buttons (Pinned Footer) */}
              <div className="px-5 py-3.5 sm:px-6 sm:py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0 bg-slate-50/90 dark:bg-slate-900/80">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdjustModalOpen(false);
                    playInventorySound('close', isSoundEnabled);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 transition cursor-pointer shadow-2xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 shadow-2xs active:scale-[0.98] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-300" />}
                  <span>Confirm Adjustment</span>
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* ── QUICK BATCH LIMIT ADJUST INSPECTOR / SHEET ── */}
      {activeInspectorKey?.startsWith('batch-') && batchModalProduct && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Adjust Restock Batch & Low Stock Alert Limit
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure the low stock threshold and restock batch for <strong>{batchModalProduct.name}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBatchModalProduct(null);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1">
              {/* Mode: Auto Set vs Without Auto */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mode:
                </span>
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setBatchModalAuto(false)}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer border ${
                      !batchModalAuto
                        ? 'border-2 border-slate-800 dark:border-white bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs font-bold'
                        : 'border-transparent text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Without Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchModalAuto(true)}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer flex items-center gap-1 border ${
                      batchModalAuto
                        ? 'border-2 border-slate-800 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-bold'
                        : 'border-transparent text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span>Auto Set</span>
                  </button>
                </div>
              </div>

              {/* Low Stock Alert Limit (Threshold) */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Low Stock Alert Limit (Threshold)
                      </label>
                      <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/60">
                        ≤ {batchModalThreshold} units
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      When stock drops to {batchModalThreshold} or below, it triggers the amber Low Stock badge & Watchlist alert.
                    </p>
                  </div>

                  <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 shadow-2xs shrink-0">
                    <button
                      type="button"
                      onClick={() => setBatchModalThreshold((prev) => Math.max(0, prev - 1))}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer font-bold text-sm"
                      aria-label="Decrease low stock threshold"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={batchModalThreshold}
                      onChange={(e) => setBatchModalThreshold(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-10 text-center text-sm font-black font-mono bg-transparent text-slate-900 dark:text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => setBatchModalThreshold((prev) => prev + 1)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer font-bold text-sm"
                      aria-label="Increase low stock threshold"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Batch Quantity Stepper & Presets */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Restock Batch Quantity
                      </label>
                      <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border border-teal-200/80 dark:border-teal-800/60">
                        +{batchModalQty} units
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {batchModalAuto ? (
                        <>When stock drops ≤ {batchModalThreshold}, auto-adds <strong className="text-teal-700 dark:text-teal-300">+{batchModalQty} units</strong>.</>
                      ) : (
                        <>1-click restock adds <strong className="text-teal-700 dark:text-teal-300">+{batchModalQty} units</strong> to stock.</>
                      )}
                    </p>
                  </div>

                  <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 shadow-2xs shrink-0">
                    <button
                      type="button"
                      onClick={() => setBatchModalQty((prev) => Math.max(1, prev - 1))}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer font-bold text-sm"
                      aria-label="Decrease batch quantity"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="1"
                      value={batchModalQty}
                      onChange={(e) => setBatchModalQty(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-10 text-center text-sm font-black font-mono bg-transparent text-slate-900 dark:text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => setBatchModalQty((prev) => prev + 1)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer font-bold text-sm"
                      aria-label="Increase batch quantity"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Presets */}
                <div className="flex items-center gap-1 pt-1.5 border-t border-slate-200/60 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-medium mr-0.5">Presets:</span>
                  {[3, 5, 10, 15, 20].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBatchModalQty(preset)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                        batchModalQty === preset
                          ? 'border-slate-800 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-2xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                      }`}
                    >
                      +{preset}
                    </button>
                  ))}
                </div>
              </div>

            {/* Optional Auto-Restock by Date (Not compulsory) */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Auto-Restock by Date <span className="text-[10px] font-normal text-slate-400">(Optional / Not Compulsory)</span>
                  </label>
                </div>
                {batchModalDate && (
                  <button
                    type="button"
                    onClick={() => {
                      setBatchModalDate('');
                      setBatchModalInterval('none');
                    }}
                    className="text-[10px] text-rose-600 dark:text-rose-400 hover:underline cursor-pointer font-medium"
                  >
                    Clear Date
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <span className="block text-[10px] text-slate-500 mb-0.5">Target Date:</span>
                  <input
                    type="date"
                    value={batchModalDate}
                    onChange={(e) => setBatchModalDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                {batchModalDate && (
                  <div>
                    <span className="block text-[10px] text-slate-500 mb-0.5">Repeat Interval:</span>
                    <select
                      value={batchModalInterval}
                      onChange={(e) => setBatchModalInterval(e.target.value as any)}
                      className="w-full px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="none">One-time only</option>
                      <option value="weekly">Every week</option>
                      <option value="biweekly">Every 2 weeks</option>
                      <option value="monthly">Every month</option>
                    </select>
                  </div>
                )}
              </div>

              <p className="text-[10px] text-slate-400">
                {batchModalDate ? (
                  <>
                    Auto-replenishes <strong className="text-indigo-600 dark:text-indigo-400">+{batchModalQty} units</strong> on{' '}
                    <strong>{new Date(batchModalDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</strong>
                    {batchModalInterval !== 'none' ? ` (${batchModalInterval})` : ''}.
                  </>
                ) : (
                  'Not compulsory. If set, system will automatically restock on this date.'
                )}
              </p>
            </div>
          </div>

          <div className="p-4 px-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/80 dark:bg-slate-900/60">
            <button
              type="button"
              onClick={() => {
                const target = batchModalProduct;
                setBatchModalProduct(null);
                handleOpenAdjustModal(target);
              }}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer flex items-center gap-1.5"
              title="Open full Stock Adjustment modal with expense tracking"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Open Stock Adjustment</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBatchModalProduct(null);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveBatchModal}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 shadow-2xs active:scale-[0.98] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />}
                <span>Save Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── BULK PRODUCT SETTINGS INSPECTOR / SHEET ── */}
      {activeInspectorKey === 'bulk-threshold' && isBulkThresholdModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Header: Mode Switch Tabs (Left) + Close Button (Right) */}
            <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-white/10 shrink-0 flex items-center justify-between gap-3">
              <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setBulkModalTab('threshold');
                    setIsBatchMoreOpen(false);
                    playInventorySound('toggle', isSoundEnabled);
                  }}
                  className={`py-1.5 px-3 rounded-lg transition text-center cursor-pointer flex items-center gap-1.5 ${
                    bulkModalTab === 'threshold'
                      ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs border border-teal-700 dark:border-teal-500'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Set Low Stock Limit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkModalTab('batch');
                    setIsBatchMoreOpen(false);
                    playInventorySound('toggle', isSoundEnabled);
                  }}
                  className={`py-1.5 px-3 rounded-lg transition text-center cursor-pointer flex items-center gap-1.5 ${
                    bulkModalTab === 'batch'
                      ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs border border-teal-700 dark:border-teal-500'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Boxes className="w-3.5 h-3.5" />
                  <span>Set Restock Batch</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsBulkThresholdModalOpen(false);
                  setIsBatchMoreOpen(false);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body - Clean Proportional Layout */}
            <div className="p-4 space-y-3 flex-1 flex flex-col min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
              {/* TAB 1: LOW STOCK LIMIT (Exact approved 2-row layout) */}
              {bulkModalTab === 'threshold' ? (
                <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 space-y-2 shrink-0">
                  {/* Row 1: Target Scope Selector */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                      Apply To
                    </span>
                    <div className="inline-flex p-0.5 rounded-lg bg-slate-200/60 dark:bg-slate-800 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setBulkThresholdScope('all')}
                        className={`py-1 px-2.5 rounded-md transition cursor-pointer text-center ${
                          bulkThresholdScope === 'all'
                            ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        All ({products.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkThresholdScope('retail')}
                        className={`py-1 px-2.5 rounded-md transition cursor-pointer text-center ${
                          bulkThresholdScope === 'retail'
                            ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Retail ({products.filter((p) => p.category === 'Retail').length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkThresholdScope('backbar')}
                        className={`py-1 px-2.5 rounded-md transition cursor-pointer text-center ${
                          bulkThresholdScope === 'backbar'
                            ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Backbar ({products.filter((p) => p.category !== 'Retail').length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkThresholdScope('selected')}
                        className={`py-1 px-2.5 rounded-md transition cursor-pointer text-center ${
                          bulkThresholdScope === 'selected'
                            ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Selected ({selectedProductIds.length})
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Value Stepper + Quick Presets */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-200/60 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                        Alert Limit
                      </span>
                      <div className="inline-flex items-center h-7 w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden shrink-0">
                        <button
                          type="button"
                          onClick={() => setBulkThresholdValue((prev) => Math.max(0, prev - 1))}
                          className="w-7 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition cursor-pointer font-bold select-none shrink-0"
                          aria-label="Decrease"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          required
                          value={bulkThresholdValue}
                          onChange={(e) => setBulkThresholdValue(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-14 text-center py-0.5 text-xs font-black font-mono bg-transparent text-slate-900 dark:text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() => setBulkThresholdValue((prev) => prev + 1)}
                          className="w-7 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition cursor-pointer font-bold select-none shrink-0"
                          aria-label="Increase"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-[11px] text-slate-400 font-medium select-none">units</span>
                    </div>

                    {/* Presets */}
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-400 font-medium mr-0.5">Presets:</span>
                      {[2, 3, 4, 5, 10].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBulkThresholdValue(preset)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                            bulkThresholdValue === preset
                              ? 'border-slate-800 dark:border-white bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* TAB 2: RESTOCK BATCH (Ultra-compact row: Batch & Date side-by-side, presets removed, Apply To & Auto Restock in 3-dot) */
                <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 shrink-0">
                  <div className="flex items-center justify-between gap-2.5 flex-wrap">
                    {/* Left: Restock Batch Stepper (Presets removed!) */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                        Batch
                      </span>
                      <div className="inline-flex items-center h-7 w-26 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden shrink-0">
                        <button
                          type="button"
                          onClick={() => setBulkRestockBatchValue((prev) => Math.max(1, prev - 1))}
                          className="w-7 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition cursor-pointer font-bold select-none shrink-0"
                          aria-label="Decrease"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={1}
                          required
                          value={bulkRestockBatchValue}
                          onChange={(e) => setBulkRestockBatchValue(Math.max(1, parseInt(e.target.value) || 0))}
                          className="w-12 text-center py-0.5 text-xs font-black font-mono bg-transparent text-slate-900 dark:text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() => setBulkRestockBatchValue((prev) => prev + 1)}
                          className="w-7 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition cursor-pointer font-bold select-none shrink-0"
                          aria-label="Increase"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-[11px] text-slate-400 font-medium select-none">units</span>
                    </div>

                    {/* Middle: Restock Date (Beside Restock Batch) */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                        Date
                      </span>
                      <div className="inline-flex p-0.5 rounded-lg bg-slate-200/60 dark:bg-slate-800 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => { setBulkDateAction('keep'); setBulkRestockDate(''); }}
                          className={`py-0.5 px-2 rounded-md transition cursor-pointer ${
                            bulkDateAction === 'keep'
                              ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBulkDateAction('set');
                            if (!bulkRestockDate) {
                              const d = new Date();
                              d.setDate(d.getDate() + 7);
                              setBulkRestockDate(d.toISOString().split('T')[0]);
                            }
                          }}
                          className={`py-0.5 px-2 rounded-md transition cursor-pointer flex items-center gap-1 ${
                            bulkDateAction === 'set'
                              ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Calendar className="w-3 h-3 text-slate-500" />
                          <span>Set</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setBulkDateAction('clear'); setBulkRestockDate(''); }}
                          className={`py-0.5 px-2 rounded-md transition cursor-pointer ${
                            bulkDateAction === 'clear'
                              ? 'bg-white dark:bg-[#0f172a] text-rose-600 font-bold shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Clear
                        </button>
                      </div>
                      {bulkDateAction === 'set' && (
                        <input
                          type="date"
                          value={bulkRestockDate}
                          onChange={(e) => setBulkRestockDate(e.target.value)}
                          className="h-7 px-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono text-slate-800 dark:text-slate-200 focus:outline-none shadow-2xs"
                        />
                      )}
                    </div>

                    {/* Right: Three-Dot Popover (Apply Target Scope & Auto Restock Trigger) */}
                    <div className="relative shrink-0 ml-auto" ref={batchMoreMenuRef}>
                      <button
                        type="button"
                        onClick={() => {
                          setIsBatchMoreOpen((prev) => {
                            playInventorySound(prev ? 'close' : 'open', isSoundEnabled);
                            return !prev;
                          });
                        }}
                        className={`h-7 px-2.5 rounded-lg border transition cursor-pointer flex items-center gap-1.5 text-xs font-semibold ${
                          isBatchMoreOpen || bulkAutoRestockToggle !== 'keep' || bulkThresholdScope !== 'all'
                            ? 'border-teal-500/80 bg-teal-50/70 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 shadow-2xs font-bold'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        title="Configure Apply Scope & Auto Restock trigger"
                      >
                        <span className="text-[11px] capitalize">
                          {bulkThresholdScope === 'selected' ? `Selected (${selectedProductIds.length})` : bulkThresholdScope}
                          {bulkAutoRestockToggle === 'enable' ? ' • Auto' : bulkAutoRestockToggle === 'disable' ? ' • Manual' : ''}
                        </span>
                        <MoreHorizontal className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                      </button>

                      {/* Dropdown Popover */}
                      {isBatchMoreOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-full mt-1.5 z-50 w-64 p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3 animate-in fade-in zoom-in-95 duration-100"
                        >
                          {/* Header */}
                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                              Restock Options
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setIsBatchMoreOpen(false);
                                playInventorySound('close', isSoundEnabled);
                              }}
                              className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                              aria-label="Close menu"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* 1. Apply To Target */}
                          <div>
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                              Apply Target Scope
                            </span>
                            <div className="grid grid-cols-2 gap-1 text-xs font-semibold">
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkThresholdScope('all');
                                  playInventorySound('toggle', isSoundEnabled);
                                }}
                                className={`py-1 px-2 rounded-lg transition text-left text-[11px] cursor-pointer ${
                                  bulkThresholdScope === 'all'
                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                All ({products.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkThresholdScope('retail');
                                  playInventorySound('toggle', isSoundEnabled);
                                }}
                                className={`py-1 px-2 rounded-lg transition text-left text-[11px] cursor-pointer ${
                                  bulkThresholdScope === 'retail'
                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                Retail ({products.filter((p) => p.category === 'Retail').length})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkThresholdScope('backbar');
                                  playInventorySound('toggle', isSoundEnabled);
                                }}
                                className={`py-1 px-2 rounded-lg transition text-left text-[11px] cursor-pointer ${
                                  bulkThresholdScope === 'backbar'
                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                Backbar ({products.filter((p) => p.category !== 'Retail').length})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkThresholdScope('selected');
                                  playInventorySound('toggle', isSoundEnabled);
                                }}
                                className={`py-1 px-2 rounded-lg transition text-left text-[11px] cursor-pointer ${
                                  bulkThresholdScope === 'selected'
                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                Selected ({selectedProductIds.length})
                              </button>
                            </div>
                          </div>

                          {/* 2. Auto Restock Mode */}
                          <div>
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                              Auto Restock Trigger
                            </span>
                            <div className="inline-flex w-full p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkAutoRestockToggle('keep');
                                  playInventorySound('toggle', isSoundEnabled);
                                }}
                                className={`flex-1 py-1 rounded-md transition text-center text-[11px] cursor-pointer ${
                                  bulkAutoRestockToggle === 'keep'
                                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkAutoRestockToggle('enable');
                                  playInventorySound('toggle', isSoundEnabled);
                                }}
                                className={`flex-1 py-1 rounded-md transition text-center text-[11px] cursor-pointer ${
                                  bulkAutoRestockToggle === 'enable'
                                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                Auto
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkAutoRestockToggle('disable');
                                  playInventorySound('toggle', isSoundEnabled);
                                }}
                                className={`flex-1 py-1 rounded-md transition text-center text-[11px] cursor-pointer ${
                                  bulkAutoRestockToggle === 'disable'
                                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-bold shadow-2xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                Manual
                              </button>
                            </div>
                          </div>

                          {/* 3. Done Button to confirm both selections & close */}
                          <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => {
                                setIsBatchMoreOpen(false);
                                playInventorySound('close', isSoundEnabled);
                              }}
                              className="w-full py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs transition cursor-pointer shadow-2xs text-center active:scale-[0.98]"
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 2. PRODUCT CHECKLIST (WHEN SCOPE IS 'SELECTED') */}
              {bulkThresholdScope === 'selected' && (
                <div className="flex-1 flex flex-col min-h-0 space-y-2 p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between gap-2 shrink-0">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Pick Products ({selectedProductIds.length} of {products.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedProductIds(products.map((p) => p._id))}
                        className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer"
                      >
                        Select All
                      </button>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedProductIds([])}
                        className="text-xs font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="relative shrink-0">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={bulkSearchQuery}
                      onChange={(e) => setBulkSearchQuery(e.target.value)}
                      placeholder="Filter by product name, SKU, or category..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>

                  {/* Clean, comfortable list with ample height */}
                  <div className="max-h-[260px] sm:max-h-[300px] overflow-y-auto space-y-1.5 pr-1">
                    {products
                      .filter((p) =>
                        bulkSearchQuery
                          ? p.name.toLowerCase().includes(bulkSearchQuery.toLowerCase()) ||
                            p.sku.toLowerCase().includes(bulkSearchQuery.toLowerCase())
                          : true
                      )
                      .map((p) => {
                        const isChecked = selectedProductIds.includes(p._id);
                        return (
                          <label
                            key={p._id}
                            className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition select-none touch-manipulation ${
                              isChecked
                                ? 'bg-slate-100/90 dark:bg-slate-800/90 border-slate-400 dark:border-slate-500 shadow-2xs'
                                : 'bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-5 h-5 flex items-center justify-center shrink-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() =>
                                    setSelectedProductIds((prev) =>
                                      prev.includes(p._id) ? prev.filter((id) => id !== p._id) : [...prev, p._id]
                                    )
                                  }
                                  className="w-4 h-4 rounded text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 focus:ring-0 cursor-pointer accent-slate-900 dark:accent-slate-100"
                                />
                              </div>
                              <div className="min-w-0">
                                <span className="font-semibold text-xs text-slate-900 dark:text-white block truncate">
                                  {p.name}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {p.sku} • {p.category}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 ml-2">
                              <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                {bulkModalTab === 'threshold'
                                  ? `Min: ${p.lowStockThreshold}`
                                  : `Batch: +${p.autoRestockQuantity || 5}`}
                              </span>
                              {bulkModalTab === 'batch' && p.autoRestockDate && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                  <Calendar className="w-3 h-3 text-slate-500" />
                                  <span>{new Date(p.autoRestockDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}</span>
                                </span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* 3. PRODUCT PREVIEW (WHEN SCOPE IS 'ALL', 'RETAIL', OR 'BACKBAR') */}
              {bulkThresholdScope !== 'selected' && (
                <div className="flex-1 flex flex-col min-h-0 space-y-2 p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      Products to Update ({
                        bulkThresholdScope === 'all'
                          ? products.length
                          : bulkThresholdScope === 'retail'
                          ? products.filter((p) => p.category === 'Retail').length
                          : products.filter((p) => p.category !== 'Retail').length
                      })
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {bulkThresholdScope === 'all'
                        ? 'All catalog items'
                        : bulkThresholdScope === 'retail'
                        ? 'Retail products only'
                        : 'Backbar supplies only'}
                    </span>
                  </div>
                  <div className="max-h-[220px] sm:max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
                    {products
                      .filter((p) =>
                        bulkThresholdScope === 'all'
                          ? true
                          : bulkThresholdScope === 'retail'
                          ? p.category === 'Retail'
                          : p.category !== 'Retail'
                      )
                      .map((p) => (
                        <div
                          key={p._id}
                          className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/70 dark:border-slate-800 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                              {p.name}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {p.sku} • {p.category}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200/60 dark:border-slate-700/60 shrink-0 ml-2">
                            Current: {bulkModalTab === 'threshold' ? `Min ${p.lowStockThreshold}` : `+${p.autoRestockQuantity || 5}`}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3.5 px-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/80 dark:bg-slate-900/60">
              <button
                type="button"
                onClick={() => {
                  setIsBulkThresholdModalOpen(false);
                  setIsBatchMoreOpen(false);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={bulkModalTab === 'threshold' ? handleApplyBulkThreshold : handleApplyBulkRestockBatch}
                disabled={actionLoading || (bulkThresholdScope === 'selected' && selectedProductIds.length === 0)}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-teal-500 dark:border-teal-400 bg-white dark:bg-[#0f172a] text-teal-700 dark:text-teal-300 hover:bg-teal-50/60 dark:hover:bg-teal-950/40 shadow-2xs active:scale-[0.98] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
                <span>
                  {bulkModalTab === 'threshold' ? 'Apply Limit to ' : 'Apply Batch to '}
                  {bulkThresholdScope === 'all'
                    ? `${products.length} Products`
                    : bulkThresholdScope === 'retail'
                    ? `${products.filter((p) => p.category === 'Retail').length} Retail Products`
                    : bulkThresholdScope === 'backbar'
                    ? `${products.filter((p) => p.category !== 'Retail').length} Backbar Products`
                    : `${selectedProductIds.length} Selected`}
                </span>
              </button>
            </div>
        </div>
      )}

      {/* ── BULK DELETE CONFIRMATION INSPECTOR / SHEET ── */}
      {activeInspectorKey === 'bulk-delete' && isBulkDeleteModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Delete Selected Products
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Remove {selectedProductIds.length} {selectedProductIds.length === 1 ? 'product' : 'products'} from active inventory
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBulkDeleteModalOpen(false);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Are you sure you want to delete <strong className="text-slate-900 dark:text-white">{selectedProductIds.length} {selectedProductIds.length === 1 ? 'product' : 'products'}</strong>? They will be removed from your catalog and stock ledger.
              </p>

              {/* Product preview list */}
              <div className="max-h-36 overflow-y-auto space-y-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                {products
                  .filter((p) => selectedProductIds.includes(p._id))
                  .map((p) => (
                    <div key={p._id} className="flex items-center justify-between text-xs py-1 px-1.5">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{p.name}</span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0 ml-2">{p.sku}</span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Footer */}
            <div className="p-3.5 px-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/80 dark:bg-slate-900/60">
              <button
                type="button"
                onClick={() => {
                  setIsBulkDeleteModalOpen(false);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-2xs active:scale-[0.98] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Delete {selectedProductIds.length} {selectedProductIds.length === 1 ? 'Product' : 'Products'}</span>
              </button>
            </div>
        </div>
      )}

      {/* ── CHANNELS & CATEGORIES CUSTOMIZATION INSPECTOR / SHEET ── */}
      {activeInspectorKey === 'category-settings' && isCategorySettingsModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/60 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Channels &amp; Product Categories
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Customize your channel labels and organize salon departments
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCategorySettingsModalOpen(false);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleSaveChannelSettings} className="flex-1 overflow-hidden flex flex-col min-h-0">
              <div className="p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1">
                {/* Section 1: Operational Channel Display Names */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        Operational Channel Names
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Rename how these two inventory channels appear across your salon operations
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setChannelForm((prev) => ({
                          ...prev,
                          retailLabel: 'Retail',
                          backbarLabel: 'Backbar'
                        }));
                        playInventorySound('toggle', isSoundEnabled);
                      }}
                      className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                    >
                      Reset Names
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Retail Channel Label
                      </label>
                      <input
                        type="text"
                        required
                        value={channelForm.retailLabel}
                        onChange={(e) => setChannelForm({ ...channelForm, retailLabel: e.target.value })}
                        placeholder="e.g. Retail, Boutique, Take-Home"
                        className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                      <span className="block text-[10px] text-slate-400 mt-1">
                        Used for items sold at POS checkout to clients
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Backbar Channel Label
                      </label>
                      <input
                        type="text"
                        required
                        value={channelForm.backbarLabel}
                        onChange={(e) => setChannelForm({ ...channelForm, backbarLabel: e.target.value })}
                        placeholder="e.g. Backbar, In-Salon Use, Supplies"
                        className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                      <span className="block text-[10px] text-slate-400 mt-1">
                        Used for consumables used by stylists during services
                      </span>
                    </div>
                  </div>

                  {/* Live Tab Preview */}
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                      Live Tab Preview:
                    </span>
                    <div className="inline-flex items-center rounded-xl bg-slate-200/70 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
                      <span className="px-2.5 py-1 text-slate-500">All (16)</span>
                      <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold">
                        {channelForm.retailLabel.trim() || 'Retail'} (10)
                      </span>
                      <span className="px-2.5 py-1 text-slate-500">
                        {channelForm.backbarLabel.trim() || 'Backbar'} (6)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Section 2: Department / Product Categories */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        Department &amp; Product Categories ({channelForm.customCategories.length})
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Used to categorize products into filterable salon departments
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetCategoriesToDefault}
                      className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                    >
                      Reset Defaults
                    </button>
                  </div>

                  {/* Add New Category Input */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCategoryInput}
                      onChange={(e) => setNewCategoryInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCategoryToForm();
                        }
                      }}
                      placeholder="e.g. Beard & Shave, Extensions, Pedicure..."
                      className="flex-1 px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500 font-medium"
                    />
                    <button
                      type="button"
                      onClick={handleAddCategoryToForm}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:bg-slate-800 text-xs font-bold shadow-2xs active:scale-95 transition cursor-pointer flex items-center gap-1.5 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  {/* Categories Chip Flow List */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {channelForm.customCategories.map((cat) => {
                      const itemCount = products.filter((p) => (p.subCategory || 'Hair Care') === cat).length;
                      return (
                        <div
                          key={cat}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs"
                        >
                          <span>{cat}</span>
                          <span className="text-[10px] font-mono px-1 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400">
                            {itemCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCategoryFromForm(cat)}
                            title={`Remove category "${cat}"`}
                            className="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer ml-0.5"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="p-3.5 px-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/80 dark:bg-slate-900/60">
                <button
                  type="button"
                  onClick={() => {
                    setIsCategorySettingsModalOpen(false);
                    playInventorySound('close', isSoundEnabled);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs active:scale-[0.98] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Save Settings</span>
                </button>
              </div>
            </form>
        </div>
      )}

      {/* ── SMART ADD CATEGORY & PRODUCT ASSIGNMENT INSPECTOR / SHEET ── */}
      {activeInspectorKey === 'add-category' && isAddCategoryModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center text-[#008069] dark:text-emerald-400 shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Add Category &amp; Assign Products</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Smart auto-detection or interactive selection for salon inventory
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddCategoryModalOpen(false);
                  playInventorySound('close', isSoundEnabled);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleCreateCategoryWithProducts} className="flex-1 overflow-hidden flex flex-col min-h-0">
              <div className="p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1">
                {/* 1. Category Name Input & Suggestions */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                    <span>Category Name</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      Auto-detects matching salon products
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      autoFocus
                      value={newCategoryModalName}
                      onChange={(e) => handleCategoryNameChange(e.target.value)}
                      placeholder="e.g. Skin & Facial, Hair Care, Hair Color, Waxing, Spa & Body..."
                      className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008069] transition font-medium"
                    />
                    {newCategoryModalName && (
                      <button
                        type="button"
                        onClick={() => handleCategoryNameChange('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Preset Suggestions Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                      Suggestions:
                    </span>
                    {SUGGESTED_CATEGORY_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleApplyPresetCategory(preset)}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                          newCategoryModalName.toLowerCase() === preset.toLowerCase()
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-[#008069] dark:text-emerald-300 font-bold'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-emerald-300 hover:text-[#008069]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Smart Auto-Detect Recommendation Banner */}
                {newCategoryModalName.trim().length >= 2 && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between gap-3 animate-in fade-in duration-150">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Sparkles className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
                      <div className="text-xs text-slate-800 dark:text-slate-200 truncate">
                        <span className="font-bold text-[#008069] dark:text-emerald-400">
                          Smart Auto-Detect:
                        </span>{' '}
                        {matchedProductIds.length > 0 ? (
                          <span>
                            Found <b>{matchedProductIds.length}</b> product(s) matching{' '}
                            <span className="font-semibold text-slate-900 dark:text-white">
                              "{newCategoryModalName}"
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            No keyword match yet — check products below to assign manually.
                          </span>
                        )}
                      </div>
                    </div>
                    {matchedProductIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSelectAllMatched}
                        className="px-2.5 py-1 rounded-lg bg-[#008069] hover:bg-[#00705c] text-white text-[11px] font-bold shrink-0 transition active:scale-95 shadow-2xs cursor-pointer"
                      >
                        Auto-Select All ({matchedProductIds.length})
                      </button>
                    )}
                  </div>
                )}

                {/* 3. Interactive Product Checklist ("What all things the category has") */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <span>Select Products to Assign</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#008069]/10 text-[#008069] dark:bg-emerald-950 dark:text-emerald-400 border border-[#008069]/20">
                          {categoryModalSelectedProductIds.length} of {products.length} Selected
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Check all items that belong to this category department
                      </p>
                    </div>

                    {/* Quick Select / Deselect actions */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSelectAllFiltered}
                        className="text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline px-1.5 py-0.5 cursor-pointer"
                      >
                        Select Filtered
                      </button>
                      <span className="text-slate-300 dark:text-slate-700">•</span>
                      <button
                        type="button"
                        onClick={handleDeselectAll}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:underline px-1.5 py-0.5 cursor-pointer"
                      >
                        Deselect All
                      </button>
                    </div>
                  </div>

                  {/* Filter Tabs & Search Bar */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={categoryModalSearch}
                        onChange={(e) => setCategoryModalSearch(e.target.value)}
                        placeholder="Search products by name, brand, SKU..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#008069]"
                      />
                      {categoryModalSearch && (
                        <button
                          type="button"
                          onClick={() => setCategoryModalSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-medium shrink-0">
                      <button
                        type="button"
                        onClick={() => setCategoryModalFilterTab('all')}
                        className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                          categoryModalFilterTab === 'all'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-bold'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                        }`}
                      >
                        All ({products.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoryModalFilterTab('matched')}
                        className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                          categoryModalFilterTab === 'matched'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-bold'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                        }`}
                      >
                        Matched ({matchedProductIds.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoryModalFilterTab('selected')}
                        className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                          categoryModalFilterTab === 'selected'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-bold'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                        }`}
                      >
                        Selected ({categoryModalSelectedProductIds.length})
                      </button>
                    </div>
                  </div>

                  {/* Scrollable Products Checklist */}
                  <div className="max-h-56 sm:max-h-64 overflow-y-auto space-y-1.5 p-1 rounded-xl bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800">
                    {modalFilteredProducts.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">
                        No products match your filter search.
                      </div>
                    ) : (
                      modalFilteredProducts.map((p) => {
                        const isChecked = categoryModalSelectedProductIds.includes(p._id);
                        const isMatched = matchedProductIds.includes(p._id);
                        return (
                          <div
                            key={p._id}
                            onClick={() => handleToggleProductSelection(p._id)}
                            className={`p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                              isChecked
                                ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                                : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-4 h-4 rounded-md border flex items-center justify-center transition shrink-0 ${
                                  isChecked
                                    ? 'bg-[#008069] border-[#008069] text-white'
                                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                                  <span className="truncate">{p.name}</span>
                                  {isMatched && (
                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shrink-0">
                                      Auto-Match
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                                  <span>{p.brand || 'No Brand'}</span>
                                  <span>•</span>
                                  <span className="font-mono">{p.sku}</span>
                                  <span>•</span>
                                  <span className="text-slate-400">
                                    Current:{' '}
                                    <span className="font-medium text-slate-600 dark:text-slate-300">
                                      {p.subCategory || 'Hair Care'}
                                    </span>
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  p.category === 'Retail'
                                    ? 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                                    : 'bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                                }`}
                              >
                                {p.category === 'Retail'
                                  ? channelSettings.retailLabel || 'Retail'
                                  : channelSettings.backbarLabel || 'Backbar'}
                              </span>
                              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                {p.stockLevel} {p.volume || 'units'}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-3.5 px-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/80 dark:bg-slate-900/60">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddCategoryModalOpen(false);
                    playInventorySound('close', isSoundEnabled);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingCategory || !newCategoryModalName.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00705c] text-white shadow-2xs active:scale-[0.98] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCreatingCategory ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    Create Category ({categoryModalSelectedProductIds.length} Products)
                  </span>
                </button>
              </div>
            </form>
        </div>
      )}
      </InventoryPanelContainer>
      </div>

      {/* ── FLOATING SELECTION BAR (When Products Selected via Checkboxes) - Refined Minimal & Professional ── */}
      {selectedProductIds.length > 0 && !isAnyModalActive && isMounted && typeof document !== 'undefined' && createPortal(
        <div
          className={`fixed bottom-[74px] sm:bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-2xl bg-white/95 dark:bg-[#0f172a]/95 text-slate-800 dark:text-slate-100 shadow-2xl shadow-slate-900/15 dark:shadow-black/60 border border-slate-200/90 dark:border-slate-800 animate-in slide-in-from-bottom duration-150 backdrop-blur-md max-w-[calc(100vw-1.5rem)] ${activeFontClass}`}
          style={{ '--salon-custom-font': activeFontFamily, fontFamily: activeFontFamily } as React.CSSProperties}
        >
          {/* Selected Count */}
          <div className="flex items-center gap-1.5 pl-0.5 shrink-0">
            <span className="px-2 py-0.5 rounded-lg text-xs font-bold font-mono bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-700">
              {selectedProductIds.length}
            </span>
            <span className="hidden sm:inline text-xs font-semibold text-slate-600 dark:text-slate-300">
              selected
            </span>
          </div>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

          {/* Action 1: Set Low Stock Limit */}
          <button
            type="button"
            onClick={() => {
              closeAllInventoryPanels();
              setBulkModalTab('threshold');
              setBulkThresholdScope('selected');
              setIsBatchMoreOpen(false);
              setIsBulkThresholdModalOpen(true);
              playInventorySound('open', isSoundEnabled);
            }}
            className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-xl text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 active:scale-95 transition cursor-pointer flex items-center gap-1 sm:gap-1.5 shadow-2xs shrink-0"
            title="Set low stock alert limit for selected products"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span><span className="hidden sm:inline">Low Stock </span>Limit</span>
          </button>

          {/* Action 2: Set Restock Batch */}
          <button
            type="button"
            onClick={() => {
              closeAllInventoryPanels();
              setBulkModalTab('batch');
              setBulkThresholdScope('selected');
              setIsBatchMoreOpen(false);
              setIsBulkThresholdModalOpen(true);
              playInventorySound('open', isSoundEnabled);
            }}
            className="h-7 sm:h-8 px-2 sm:px-3 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 active:scale-95 transition cursor-pointer flex items-center gap-1 sm:gap-1.5 shadow-2xs shrink-0"
            title="Set restock batch size for selected products"
          >
            <Boxes className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span><span className="hidden sm:inline">Set </span>Restock</span>
          </button>

          {/* Action 3: Delete Selected Products */}
          <button
            type="button"
            onClick={() => {
              closeAllInventoryPanels();
              setIsBulkDeleteModalOpen(true);
              playInventorySound('open', isSoundEnabled);
            }}
            className="h-7 sm:h-8 px-2 sm:px-3 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 active:scale-95 transition cursor-pointer flex items-center gap-1.5 shadow-2xs shrink-0"
            title="Delete selected products"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

          {/* Dismiss / Clear Selection */}
          <button
            type="button"
            onClick={() => {
              setSelectedProductIds([]);
              playInventorySound('close', isSoundEnabled);
            }}
            className="w-7 h-7 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center justify-center cursor-pointer shrink-0"
            title="Clear selection"
            aria-label="Clear selection"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>,
        document.body
      )}
    </div>
    </MotionConfig>
  );
};

export default SalonInventoryView;
