'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  WorkflowNodeData,
  WorkflowNodeConfig,
  InteractiveButtonConfig,
  ListRowConfig,
  SwitchRouteConfig,
  CATEGORY_SINGULAR,
  getPaletteDef
} from './AutomationTypes';
import { NodeIconBadge } from './NodeIconBadge';
import { X, Copy, Trash2, Plus } from 'lucide-react';
import styles from './AutomationStudio.module.css';

interface ApprovedTemplateOption {
  name: string;
  language: string;
  category?: string;
}

interface NodeInspectorPanelProps {
  node: WorkflowNodeData;
  tenant: Tenant | null;
  onChangeNode: (updated: WorkflowNodeData) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onClose: () => void;
}

const INSPECTOR_SPRING = { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.85 };

export const NodeInspectorPanel: React.FC<NodeInspectorPanelProps> = ({
  node,
  tenant,
  onChangeNode,
  onDuplicateNode,
  onDeleteNode,
  onClose
}) => {
  const [templates, setTemplates] = useState<ApprovedTemplateOption[]>([]);
  const [tenantTags, setTenantTags] = useState<string[]>([]);

  useEffect(() => {
    if (!tenant) return;
    let active = true;

    apiClient(`/api/tenants/${tenant.slug}/templates?status=APPROVED`)
      .then((res) => {
        if (!active) return;
        const list: Array<{ name: string; language?: string; category?: string }> = Array.isArray(
          res.templates
        )
          ? res.templates
          : [];
        setTemplates(
          list.map((t) => ({
            name: t.name,
            language: t.language || 'en',
            category: t.category
          }))
        );
      })
      .catch(() => {
        if (active) setTemplates([]);
      });

    apiClient(`/api/customers/tags?tenantId=${tenant.id}`)
      .then((res) => {
        if (!active) return;
        const raw: Array<string | { name?: string }> = Array.isArray(res.tags) ? res.tags : [];
        setTenantTags(
          raw.map((t) => (typeof t === 'string' ? t : t.name || '')).filter(Boolean)
        );
      })
      .catch(() => {
        if (active) setTenantTags([]);
      });

    return () => {
      active = false;
    };
  }, [tenant]);

  const setConfig = (patch: Partial<WorkflowNodeConfig>) => {
    onChangeNode({
      ...node,
      config: {
        ...(node.config || {}),
        ...patch
      }
    });
  };

  const insertVariable = (fieldKey: string, token: string) => {
    const existing = String(node.config?.[fieldKey] || '');
    setConfig({ [fieldKey]: `${existing}${existing && !existing.endsWith(' ') ? ' ' : ''}${token}` });
  };

  const def = getPaletteDef(node.type);
  const cfg = node.config || {};
  const inputCls =
    'w-full px-3 py-2 text-[12.5px] rounded-xl bg-white/90 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none focus:border-[#008069] dark:focus:border-emerald-500 transition';
  const labelCls = 'block text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400 mb-1.5';

  return (
    <motion.aside
      initial={{ x: 340, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 340, opacity: 0 }}
      transition={INSPECTOR_SPRING}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed md:absolute top-16 md:top-3 right-3 bottom-3 w-[340px] max-w-[calc(100vw-1.5rem)] z-30 rounded-3xl flex flex-col overflow-hidden ${styles.glassPanel}`}
    >
      {/* Inspector Header (Desktop controls grouped cleanly at top) */}
      <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <NodeIconBadge type={node.type} size="md" />
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white truncate">
              {def.label}
            </h3>
            <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
              {CATEGORY_SINGULAR[node.category] || 'Step'} Configuration
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onDuplicateNode(node.id)}
            title="Duplicate node"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteNode(node.id)}
            title="Delete node"
            className="w-7 h-7 rounded-full flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close inspector"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className={`flex-1 overflow-y-auto px-4 pb-5 space-y-4 ${styles.customScroll}`}>
        <div>
          <label className={labelCls}>Step Name</label>
          <input
            type="text"
            value={node.label}
            onChange={(e) => onChangeNode({ ...node, label: e.target.value })}
            className={inputCls}
            placeholder="Step title shown on canvas"
          />
        </div>

        {/* TRIGGERS */}
        {node.type === 'trigger_ctwa' && (
          <div>
            <label className={labelCls}>Ad Campaign Filter</label>
            <input
              type="text"
              value={cfg.campaign || ''}
              onChange={(e) => setConfig({ campaign: e.target.value })}
              placeholder="All Campaigns or partial campaign name"
              className={inputCls}
            />
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
              Leave as All Campaigns or enter part of your Meta ad headline to scope triggers.
            </p>
          </div>
        )}

        {node.type === 'trigger_keyword' && (
          <>
            <div>
              <label className={labelCls}>Match Rule</label>
              <select
                value={cfg.matchMode || 'contains'}
                onChange={(e) => setConfig({ matchMode: e.target.value })}
                className={inputCls}
              >
                <option value="contains">Contains Phrase</option>
                <option value="starts_with">Starts With Phrase</option>
                <option value="exact">Exact Match</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Keywords (comma-separated)</label>
              <textarea
                rows={3}
                value={cfg.keywords || ''}
                onChange={(e) => setConfig({ keywords: e.target.value })}
                placeholder="price, fee, consultation, cost"
                className={inputCls}
              />
            </div>
          </>
        )}

        {node.type === 'trigger_message' && (
          <div>
            <label className={labelCls}>Trigger Scope</label>
            <div className={`grid grid-cols-2 p-0.5 rounded-xl ${styles.segmentedTrack}`}>
              <button
                type="button"
                onClick={() => setConfig({ onlyFirstMessage: true })}
                className={`py-1.5 text-[11.5px] font-medium rounded-[10px] cursor-pointer transition ${
                  cfg.onlyFirstMessage !== false
                    ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                First Inbound
              </button>
              <button
                type="button"
                onClick={() => setConfig({ onlyFirstMessage: false })}
                className={`py-1.5 text-[11.5px] font-medium rounded-[10px] cursor-pointer transition ${
                  cfg.onlyFirstMessage === false
                    ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Every Message
              </button>
            </div>
          </div>
        )}

        {node.type === 'trigger_tag_added' && (
          <div>
            <label className={labelCls}>Required Label Name</label>
            <input
              type="text"
              value={cfg.tagName || ''}
              onChange={(e) => setConfig({ tagName: e.target.value })}
              placeholder="e.g. hot-lead (blank for any label)"
              className={inputCls}
            />
            {tenantTags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tenantTags.slice(0, 8).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setConfig({ tagName: tag })}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-[#008069]/15 cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {node.type === 'trigger_payment' && (
          <div>
            <label className={labelCls}>Minimum Amount (INR)</label>
            <input
              type="number"
              min={0}
              value={cfg.minAmount ?? 0}
              onChange={(e) => setConfig({ minAmount: Number(e.target.value) })}
              className={inputCls}
            />
          </div>
        )}

        {node.type === 'trigger_manual' && (
          <div className="p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] text-[12px] text-slate-600 dark:text-zinc-300 leading-relaxed">
            Runs whenever a team member launches this workflow from the Contacts bulk bar or directly inside a customer Chats sidebar.
          </div>
        )}

        {/* MESSAGING & AI */}
        {node.type === 'send_text' && (
          <>
            <div>
              <label className={labelCls}>WhatsApp Message Text</label>
              <textarea
                rows={4}
                value={cfg.message || ''}
                onChange={(e) => setConfig({ message: e.target.value })}
                placeholder="Write a personalized WhatsApp message..."
                className={inputCls}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['{{name}}', '{{first_name}}', '{{phone}}', '{{email}}'].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertVariable('message', tok)}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-300 hover:bg-[#008069]/15 cursor-pointer"
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>
            {tenant?.channels && tenant.channels.length > 0 && (
              <div>
                <label className={labelCls}>Dispatch Line</label>
                <select
                  value={cfg.channelId || ''}
                  onChange={(e) => setConfig({ channelId: e.target.value })}
                  className={inputCls}
                >
                  <option value="">Workspace Default Line</option>
                  {tenant.channels.map((ch) => (
                    <option key={ch.channelId} value={ch.channelId}>
                      {ch.label} ({ch.displayPhoneNumber})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}

        {node.type === 'send_media' && (
          <>
            <div>
              <label className={labelCls}>Attachment Format</label>
              <select
                value={cfg.mediaType || 'image'}
                onChange={(e) => setConfig({ mediaType: e.target.value })}
                className={inputCls}
              >
                <option value="image">Image (JPG / PNG)</option>
                <option value="video">Video (MP4)</option>
                <option value="document">Document (PDF Brochure)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Hosted Media URL</label>
              <input
                type="url"
                value={cfg.mediaUrl || ''}
                onChange={(e) => setConfig({ mediaUrl: e.target.value })}
                placeholder="https://cdn.example.com/brochure.pdf"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Caption</label>
              <textarea
                rows={2}
                value={cfg.caption || ''}
                onChange={(e) => setConfig({ caption: e.target.value })}
                placeholder="Optional caption below media"
                className={inputCls}
              />
            </div>
          </>
        )}

        {node.type === 'send_template' && (
          <>
            <div>
              <label className={labelCls}>Approved Meta Template</label>
              {templates.length > 0 ? (
                <select
                  value={cfg.templateName || ''}
                  onChange={(e) => {
                    const picked = templates.find((t) => t.name === e.target.value);
                    setConfig({
                      templateName: e.target.value,
                      language: picked?.language || cfg.language || 'en'
                    });
                  }}
                  className={inputCls}
                >
                  <option value="">Select approved template...</option>
                  {templates.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name} ({t.language})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={cfg.templateName || ''}
                  onChange={(e) => setConfig({ templateName: e.target.value })}
                  placeholder="Exact Meta template name"
                  className={inputCls}
                />
              )}
            </div>
            <div>
              <label className={labelCls}>Body Parameter 1</label>
              <input
                type="text"
                value={(cfg.templateParams && cfg.templateParams[0]) || '{{name}}'}
                onChange={(e) => setConfig({ templateParams: [e.target.value] })}
                className={inputCls}
              />
            </div>
          </>
        )}

        {node.type === 'send_interactive' && (
          <>
            <div>
              <label className={labelCls}>Header Text (optional)</label>
              <input
                type="text"
                value={cfg.headerText || ''}
                onChange={(e) => setConfig({ headerText: e.target.value })}
                placeholder="Welcome header"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Message Body</label>
              <textarea
                rows={3}
                value={cfg.bodyText || ''}
                onChange={(e) => setConfig({ bodyText: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                  Quick Reply Buttons (max 3)
                </label>
                {(!Array.isArray(cfg.buttons) || cfg.buttons.length < 3) && (
                  <button
                    type="button"
                    onClick={() => {
                      const prev = Array.isArray(cfg.buttons) ? cfg.buttons : [];
                      setConfig({
                        buttons: [
                          ...prev,
                          { id: `btn_${prev.length}`, title: `Option ${prev.length + 1}` }
                        ]
                      });
                    }}
                    className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Button</span>
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {(Array.isArray(cfg.buttons) ? cfg.buttons : []).map(
                  (btn: InteractiveButtonConfig, idx: number) => (
                    <div key={btn.id || idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={20}
                        value={btn.title || ''}
                        onChange={(e) => {
                          const list = Array.isArray(cfg.buttons) ? cfg.buttons : [];
                          const updated = [...list];
                          updated[idx] = { ...btn, title: e.target.value };
                          setConfig({ buttons: updated });
                        }}
                        placeholder={`Button ${idx + 1} (max 20 chars)`}
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const list = Array.isArray(cfg.buttons) ? cfg.buttons : [];
                          setConfig({ buttons: list.filter((_, i) => i !== idx) });
                        }}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                )}
              </div>
            </div>
          </>
        )}

        {node.type === 'send_list' && (
          <>
            <div>
              <label className={labelCls}>Message Body</label>
              <textarea
                rows={3}
                value={cfg.bodyText || ''}
                onChange={(e) => setConfig({ bodyText: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Drawer Button Title</label>
              <input
                type="text"
                maxLength={20}
                value={cfg.buttonTitle || 'View Options'}
                onChange={(e) => setConfig({ buttonTitle: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                  List Items
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const prev = Array.isArray(cfg.rows) ? cfg.rows : [];
                    setConfig({
                      rows: [
                        ...prev,
                        { id: `row_${prev.length}`, title: `Service ${prev.length + 1}`, description: '' }
                      ]
                    });
                  }}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Item</span>
                </button>
              </div>
              <div className="space-y-2">
                {(Array.isArray(cfg.rows) ? cfg.rows : []).map((row: ListRowConfig, idx: number) => (
                  <div key={row.id || idx} className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={row.title || ''}
                        onChange={(e) => {
                          const list = Array.isArray(cfg.rows) ? cfg.rows : [];
                          const updated = [...list];
                          updated[idx] = { ...row, title: e.target.value };
                          setConfig({ rows: updated });
                        }}
                        placeholder="Option title"
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const list = Array.isArray(cfg.rows) ? cfg.rows : [];
                          setConfig({ rows: list.filter((_, i) => i !== idx) });
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={row.description || ''}
                      onChange={(e) => {
                        const list = Array.isArray(cfg.rows) ? cfg.rows : [];
                        const updated = [...list];
                        updated[idx] = { ...row, description: e.target.value };
                        setConfig({ rows: updated });
                      }}
                      placeholder="Short description"
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {(node.type === 'ai_response' || node.type === 'ai_reply') && (
          <>
            <div>
              <label className={labelCls}>AI System Instructions</label>
              <textarea
                rows={4}
                value={cfg.systemPrompt || ''}
                onChange={(e) => setConfig({ systemPrompt: e.target.value })}
                placeholder="Instructions for how the AI concierge should reply in this step..."
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Fallback Text (if AI disabled or rate-limited)</label>
              <textarea
                rows={2}
                value={cfg.fallbackText || ''}
                onChange={(e) => setConfig({ fallbackText: e.target.value })}
                className={inputCls}
              />
            </div>
          </>
        )}

        {/* LOGIC & TIMING */}
        {node.type === 'condition' && (
          <>
            <div>
              <label className={labelCls}>Evaluation Rule</label>
              <select
                value={cfg.conditionRule || 'advance_paid'}
                onChange={(e) => setConfig({ conditionRule: e.target.value })}
                className={inputCls}
              >
                <option value="advance_paid">Advance / Razorpay Paid</option>
                <option value="window_24h">24h Customer Session Active</option>
                <option value="has_tag">Contact Has Specific Label</option>
                <option value="last_message">Inbound Message Text</option>
              </select>
            </div>
            {cfg.conditionRule === 'has_tag' && (
              <div>
                <label className={labelCls}>Label Name</label>
                <input
                  type="text"
                  value={cfg.tagName || cfg.value || ''}
                  onChange={(e) => setConfig({ tagName: e.target.value, value: e.target.value })}
                  placeholder="e.g. vip"
                  className={inputCls}
                />
              </div>
            )}
            {cfg.conditionRule === 'last_message' && (
              <>
                <div>
                  <label className={labelCls}>Operator</label>
                  <select
                    value={cfg.operator || 'contains'}
                    onChange={(e) => setConfig({ operator: e.target.value })}
                    className={inputCls}
                  >
                    <option value="contains">Contains</option>
                    <option value="not_contains">Does Not Contain</option>
                    <option value="equals">Equals Exactly</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Match Value</label>
                  <input
                    type="text"
                    value={cfg.value || ''}
                    onChange={(e) => setConfig({ value: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </>
            )}
          </>
        )}

        {node.type === 'multi_switch' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                Keyword Branches
              </label>
              <button
                type="button"
                onClick={() => {
                  const prev = Array.isArray(cfg.routes) ? cfg.routes : [];
                  setConfig({
                    routes: [
                      ...prev,
                      { id: `route_${prev.length}`, label: `Route ${prev.length + 1}`, keyword: '' }
                    ]
                  });
                }}
                className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Route</span>
              </button>
            </div>
            <div className="space-y-2.5">
              {(Array.isArray(cfg.routes) ? cfg.routes : []).map(
                (r: SwitchRouteConfig, idx: number) => (
                  <div key={r.id || idx} className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={r.label || ''}
                        onChange={(e) => {
                          const list = Array.isArray(cfg.routes) ? cfg.routes : [];
                          const updated = [...list];
                          updated[idx] = { ...r, label: e.target.value };
                          setConfig({ routes: updated });
                        }}
                        placeholder="Port label (e.g. Pricing)"
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const list = Array.isArray(cfg.routes) ? cfg.routes : [];
                          setConfig({ routes: list.filter((_, i) => i !== idx) });
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={r.keyword || ''}
                      onChange={(e) => {
                        const list = Array.isArray(cfg.routes) ? cfg.routes : [];
                        const updated = [...list];
                        updated[idx] = { ...r, keyword: e.target.value };
                        setConfig({ routes: updated });
                      }}
                    placeholder="Comma keywords: price, cost, fee"
                    className={inputCls}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {node.type === 'working_hours' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Open Time</label>
                <input
                  type="time"
                  value={cfg.startTime || '09:00'}
                  onChange={(e) => setConfig({ startTime: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Close Time</label>
                <input
                  type="time"
                  value={cfg.endTime || '20:00'}
                  onChange={(e) => setConfig({ endTime: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Timezone</label>
              <input
                type="text"
                value={cfg.timezone || 'Asia/Kolkata'}
                onChange={(e) => setConfig({ timezone: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
        )}

        {(node.type === 'time_delay' || node.type === 'delay') && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Duration</label>
              <input
                type="number"
                min={1}
                value={cfg.duration ?? 15}
                onChange={(e) => setConfig({ duration: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Unit</label>
              <select
                value={cfg.unit || 'minutes'}
                onChange={(e) => setConfig({ unit: e.target.value })}
                className={inputCls}
              >
                <option value="seconds">Seconds</option>
                <option value="minutes">Minutes</option>
                <option value="hours">Hours</option>
                <option value="days">Days</option>
              </select>
            </div>
          </div>
        )}

        {node.type === 'wait_reply' && (
          <div>
            <label className={labelCls}>Timeout Minutes (0 for unlimited)</label>
            <input
              type="number"
              min={0}
              value={cfg.timeoutMinutes ?? 60}
              onChange={(e) => setConfig({ timeoutMinutes: Number(e.target.value) })}
              className={inputCls}
            />
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
              Pauses the customer execution thread until they reply, or follows the Timeout branch after expiry.
            </p>
          </div>
        )}

        {node.type === 'wait_till' && (
          <div>
            <label className={labelCls}>Target Resume Date & Time</label>
            <input
              type="datetime-local"
              value={cfg.targetDateTime || ''}
              onChange={(e) => setConfig({ targetDateTime: e.target.value })}
              className={inputCls}
            />
          </div>
        )}

        {node.type === 'stop_flow' && (
          <div className="p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] text-[12px] text-slate-600 dark:text-zinc-300">
            Cleanly closes the active branch run and records completion in Workflow Run history.
          </div>
        )}

        {/* CRM & ACTIONS */}
        {node.type === 'add_tag' && (
          <>
            <div>
              <label className={labelCls}>Label Operation</label>
              <div className={`grid grid-cols-2 p-0.5 rounded-xl ${styles.segmentedTrack}`}>
                <button
                  type="button"
                  onClick={() => setConfig({ action: 'add' })}
                  className={`py-1.5 text-[11.5px] font-medium rounded-[10px] cursor-pointer transition ${
                    cfg.action !== 'remove'
                      ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                      : 'text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  Apply Label
                </button>
                <button
                  type="button"
                  onClick={() => setConfig({ action: 'remove' })}
                  className={`py-1.5 text-[11.5px] font-medium rounded-[10px] cursor-pointer transition ${
                    cfg.action === 'remove'
                      ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                      : 'text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  Remove Label
                </button>
              </div>
            </div>
            <div>
              <label className={labelCls}>Label(s) (comma-separated)</label>
              <input
                type="text"
                value={cfg.tagName || ''}
                onChange={(e) => setConfig({ tagName: e.target.value })}
                placeholder="e.g. qualified-lead, vip"
                className={inputCls}
              />
              {tenantTags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tenantTags.slice(0, 8).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setConfig({ tagName: tag })}
                      className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-[#008069]/15 cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {(node.type === 'update_status' || node.type === 'update_stage') && (
          <div>
            <label className={labelCls}>Target Chat Status</label>
            <select
              value={cfg.chatStatus || 'resolved'}
              onChange={(e) => setConfig({ chatStatus: e.target.value })}
              className={inputCls}
            >
              <option value="open">Open</option>
              <option value="awaiting_reply">Awaiting Reply</option>
              <option value="resolved">Resolved</option>
              <option value="expired">Expired</option>
            </select>
          </div>
        )}

        {node.type === 'assign_agent' && (
          <div>
            <label className={labelCls}>Team Queue Name</label>
            <input
              type="text"
              value={cfg.chatQueue || ''}
              onChange={(e) => setConfig({ chatQueue: e.target.value })}
              placeholder="sales_desk"
              className={inputCls}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['sales_desk', 'appointments_desk', 'billing_desk', 'triage_desk'].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setConfig({ chatQueue: q })}
                  className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-[#008069]/15 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {node.type === 'internal_note' && (
          <div>
            <label className={labelCls}>Internal Team Note</label>
            <textarea
              rows={3}
              value={cfg.note || ''}
              onChange={(e) => setConfig({ note: e.target.value })}
              placeholder="Private team timeline note..."
              className={inputCls}
            />
          </div>
        )}

        {(node.type === 'payment_razorpay' || node.type === 'payment_link') && (
          <>
            <div>
              <label className={labelCls}>Amount (INR)</label>
              <input
                type="number"
                min={1}
                value={cfg.amount || '1500'}
                onChange={(e) => setConfig({ amount: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Payment Description</label>
              <input
                type="text"
                value={cfg.description || ''}
                onChange={(e) => setConfig({ description: e.target.value })}
                placeholder="Consultation Advance"
                className={inputCls}
              />
            </div>
          </>
        )}

        {(node.type === 'capi_milestone' || node.type === 'capi_event') && (
          <>
            <div>
              <label className={labelCls}>Meta Conversions API Event</label>
              <select
                value={cfg.eventName || 'Lead'}
                onChange={(e) => setConfig({ eventName: e.target.value })}
                className={inputCls}
              >
                <option value="Lead">Lead</option>
                <option value="Schedule">Schedule</option>
                <option value="InitiateCheckout">InitiateCheckout</option>
                <option value="Purchase">Purchase</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Conversion Value (INR)</label>
              <input
                type="number"
                min={0}
                value={cfg.value ?? 1500}
                onChange={(e) => setConfig({ value: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
          </>
        )}

        {node.type === 'webhook_http' && (
          <div>
            <label className={labelCls}>External Webhook HTTPS URL</label>
            <input
              type="url"
              value={cfg.url || ''}
              onChange={(e) => setConfig({ url: e.target.value })}
              placeholder="https://api.yourcrm.com/webhooks/tharo"
              className={inputCls}
            />
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
              Dispatches a JSON POST with customer profile, labels, and workflow variables (SSRF protected).
            </p>
          </div>
        )}
      </div>
    </motion.aside>
  );
};
