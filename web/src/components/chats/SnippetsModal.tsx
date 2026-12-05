'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Snippet, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { SalonSelect } from '../salon/shared/SalonSelect';
import { TahoeConfirmPopover } from '../shared/TahoeConfirmPopover';
import type { TeamAgentOption } from './ChatAssignmentControls';
import {
  X,
  Search,
  FileText,
  Plus,
  Pencil,
  Trash2,
  Paperclip,
  Image as ImageIcon,
  Video,
  Volume2,
  Users,
  User,
  Lock,
} from 'lucide-react';

export type SnippetScope = 'everyone' | 'me' | 'agent';
export type SnippetMediaType = 'image' | 'video' | 'document' | 'audio';

export interface SnippetItem extends Snippet {
  scope?: SnippetScope;
  targetAgentId?: string;
  mediaUrl?: string;
  mediaType?: SnippetMediaType;
  createdBy?: string;
}

interface SnippetsModalProps {
  tenant: Tenant | null;
  onSelectSnippet: (snippetContent: string) => void;
  onSelectSnippetItem?: (snippet: SnippetItem) => void;
  onSnippetsChanged?: (snippets: SnippetItem[]) => void;
  teamAgents?: TeamAgentOption[];
  currentAgent?: TeamAgentOption | null;
  onClose: () => void;
}

const SCOPE_LABELS: Record<SnippetScope, string> = {
  everyone: 'Everyone',
  me: 'Only Me',
  agent: 'Specific Agent',
};

const MEDIA_TYPE_LABELS: Record<SnippetMediaType, string> = {
  image: 'Image',
  document: 'Document',
  video: 'Video',
  audio: 'Audio',
};

export const SnippetsModal: React.FC<SnippetsModalProps> = ({
  tenant,
  onSelectSnippet,
  onSelectSnippetItem,
  onSnippetsChanged,
  teamAgents: propTeamAgents,
  currentAgent: propCurrentAgent,
  onClose,
}) => {
  const [snippets, setSnippets] = useState<SnippetItem[]>([]);
  const [fetchedAgents, setFetchedAgents] = useState<TeamAgentOption[]>([]);
  const [fetchedAgent, setFetchedAgent] = useState<TeamAgentOption | null>(null);
  const agents = useMemo(
    () => (Array.isArray(propTeamAgents) && propTeamAgents.length > 0 ? propTeamAgents : fetchedAgents),
    [propTeamAgents, fetchedAgents]
  );
  const activeAgent = propCurrentAgent ?? fetchedAgent;
  const onSnippetsChangedRef = useRef(onSnippetsChanged);
  useEffect(() => {
    onSnippetsChangedRef.current = onSnippetsChanged;
  }, [onSnippetsChanged]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSnippet, setEditingSnippet] = useState<SnippetItem | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCategory, setFormCategory] = useState('General');
  const [formScope, setFormScope] = useState<SnippetScope>('everyone');
  const [formTargetAgentId, setFormTargetAgentId] = useState('');
  const [formMediaUrl, setFormMediaUrl] = useState('');
  const [formMediaType, setFormMediaType] = useState<'' | SnippetMediaType>('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    snippet: SnippetItem;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchSnippets = useCallback(async () => {
    if (!tenant) return;
    setIsLoading(true);
    setListError(null);
    try {
      const res = await apiClient<{ snippets?: SnippetItem[] }>(`/api/tenants/${tenant.slug}/snippets`);
      const nextList = Array.isArray(res?.snippets) ? res.snippets : [];
      setSnippets(nextList);
      onSnippetsChangedRef.current?.(nextList);
    } catch (err: unknown) {
      console.error('Failed to load canned snippets:', err);
      setListError(err instanceof Error ? err.message : 'Unable to load snippets');
    } finally {
      setIsLoading(false);
    }
  }, [tenant]);

  useEffect(() => {
    if (!tenant) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchSnippets();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [tenant, fetchSnippets]);

  useEffect(() => {
    if (!tenant) return;
    if ((propTeamAgents && propTeamAgents.length > 0) && propCurrentAgent) return;
    let cancelled = false;
    (async () => {
      try {
        const [agentsRes, meRes] = await Promise.all([
          propTeamAgents?.length
            ? Promise.resolve({ agents: propTeamAgents })
            : apiClient<{ agents?: TeamAgentOption[] }>('/api/agents').catch(() => ({ agents: [] })),
          propCurrentAgent
            ? Promise.resolve({ user: propCurrentAgent })
            : apiClient<{ user?: TeamAgentOption | null }>('/api/agents/me').catch(() => ({ user: null })),
        ]);
        if (cancelled) return;
        if (Array.isArray(agentsRes?.agents)) setFetchedAgents(agentsRes.agents);
        if (meRes?.user) setFetchedAgent(meRes.user);
      } catch {
        // Non-fatal fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tenant, propTeamAgents, propCurrentAgent]);

  const openCreateForm = () => {
    setEditingSnippet(null);
    setFormCode('');
    setFormTitle('');
    setFormContent('');
    setFormCategory('General');
    setFormScope('everyone');
    setFormTargetAgentId('');
    setFormMediaUrl('');
    setFormMediaType('');
    setSaveError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (snippet: SnippetItem) => {
    setEditingSnippet(snippet);
    const normalizedCode = snippet.code.startsWith('/') ? snippet.code : `/${snippet.code}`;
    setFormCode(normalizedCode);
    setFormTitle(snippet.title || '');
    setFormContent(snippet.content || '');
    setFormCategory(snippet.category || 'General');
    setFormScope(snippet.scope || 'everyone');
    setFormTargetAgentId(snippet.targetAgentId ? String(snippet.targetAgentId) : '');
    setFormMediaUrl(snippet.mediaUrl || '');
    setFormMediaType(snippet.mediaType || '');
    setSaveError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingSnippet(null);
    setSaveError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !formCode.trim() || !formContent.trim() || isSaving) return;
    if (formScope === 'agent' && !formTargetAgentId) {
      setSaveError('Please select a target agent for agent-scoped snippets.');
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const cleanMediaUrl = formMediaUrl.trim();
      const payload: Record<string, unknown> = {
        code: formCode.trim(),
        title: formTitle.trim() || formCode.trim().replace(/^\/+/, ''),
        content: formContent.trim(),
        category: formCategory.trim() || 'General',
        scope: formScope,
        ...(formScope === 'agent' ? { targetAgentId: formTargetAgentId } : {}),
        mediaUrl: cleanMediaUrl,
        mediaType: cleanMediaUrl ? formMediaType || 'document' : '',
      };

      if (editingSnippet) {
        await apiClient(`/api/tenants/${tenant.slug}/snippets/${editingSnippet._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiClient(`/api/tenants/${tenant.slug}/snippets`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      closeForm();
      await fetchSnippets();
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save snippet.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!tenant || !deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setListError(null);
    try {
      await apiClient(`/api/tenants/${tenant.slug}/snippets/${deleteTarget.snippet._id}`, {
        method: 'DELETE',
      });
      setDeleteTarget(null);
      await fetchSnippets();
    } catch (err: unknown) {
      setListError(err instanceof Error ? err.message : 'Failed to delete snippet.');
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const canManageSnippet = (snippet: SnippetItem): boolean => {
    if (!activeAgent) return true;
    if (activeAgent.role === 'VIEWER') return false;
    if (activeAgent.role === 'SUPER_ADMIN' || activeAgent.role === 'TENANT_ADMIN') return true;
    if (!snippet.createdBy) return false;
    const myId = String(activeAgent.id || activeAgent._id || '');
    return Boolean(myId && String(snippet.createdBy) === myId);
  };

  const resolveAgentLabel = (agentId?: string): string => {
    if (!agentId) return 'Agent';
    const found = agents.find((a) => String(a.id || a._id || '') === String(agentId));
    return found?.name || found?.email || 'Agent';
  };

  const renderMediaIcon = (mediaType?: SnippetMediaType) => {
    switch (mediaType) {
      case 'image':
        return <ImageIcon className="w-3 h-3 shrink-0" />;
      case 'video':
        return <Video className="w-3 h-3 shrink-0" />;
      case 'audio':
        return <Volume2 className="w-3 h-3 shrink-0" />;
      default:
        return <Paperclip className="w-3 h-3 shrink-0" />;
    }
  };

  const filteredSnippets = snippets.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.code.toLowerCase().includes(q) ||
      s.title.toLowerCase().includes(q) ||
      s.content.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] dark:bg-black/[0.2] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl rounded-[24px] shadow-2xl max-w-xl w-full flex flex-col max-h-[85vh] overflow-hidden border border-slate-200/80 dark:border-white/15">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-white/[0.04] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
              {isFormOpen ? (editingSnippet ? 'Edit Snippet' : 'New Snippet') : 'Quick Canned Snippets'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close snippets"
            data-tahoe-tooltip="Close"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!isFormOpen ? (
            <>
              {/* Search & New Button */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 salon-tahoe-search-well h-8 rounded-xl flex items-center">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Search className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="text"
                    placeholder="Search shortcuts (/greeting, /hours)"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`w-full h-full pl-9 ${
                      searchQuery ? 'pr-7' : 'pr-3'
                    } text-xs bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      data-tahoe-tooltip="Clear search"
                      className="w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center absolute right-2 cursor-pointer transition-colors"
                    >
                      <X className="w-2.5 h-2.5 stroke-[2.5]" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="h-8 flex items-center gap-1 px-3 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-xl transition cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>

              {listError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 rounded-xl">
                  {listError}
                </div>
              )}

              {/* Snippets List */}
              <div className="space-y-2 mt-2">
                {isLoading ? (
                  <div className="py-8 text-center text-xs text-slate-400">Loading snippets</div>
                ) : filteredSnippets.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No snippets found. Click &quot;New&quot; to create one.
                  </div>
                ) : (
                  filteredSnippets.map((snippet) => {
                    const scope = snippet.scope || 'everyone';
                    const manageable = canManageSnippet(snippet);
                    const formattedCode = snippet.code.startsWith('/') ? snippet.code : `/${snippet.code}`;

                    return (
                      <div
                        key={snippet._id}
                        onClick={() => {
                          if (onSelectSnippetItem) {
                            onSelectSnippetItem(snippet);
                          } else {
                            onSelectSnippet(snippet.content);
                          }
                          onClose();
                        }}
                        className="p-3 border border-slate-200/80 dark:border-white/10 hover:border-[#008069] dark:hover:border-emerald-500 rounded-2xl cursor-pointer transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] group space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#008069]/10 text-[#008069] dark:text-emerald-400 group-hover:bg-[#008069] group-hover:text-white transition shrink-0">
                              {formattedCode}
                            </span>
                            <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                              {snippet.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {manageable && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditForm(snippet);
                                  }}
                                  aria-label={`Edit ${snippet.title}`}
                                  data-tahoe-tooltip="Edit snippet"
                                  className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-[#008069] dark:hover:text-emerald-400 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTarget({ snippet, anchorEl: e.currentTarget });
                                  }}
                                  aria-label={`Delete ${snippet.title}`}
                                  data-tahoe-tooltip="Delete snippet"
                                  className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-normal break-words leading-relaxed">
                          {snippet.content}
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.07] text-[10.5px] font-medium text-slate-600 dark:text-zinc-300">
                              {scope === 'everyone' ? (
                                <Users className="w-3 h-3 shrink-0" />
                              ) : scope === 'me' ? (
                                <Lock className="w-3 h-3 shrink-0" />
                              ) : (
                                <User className="w-3 h-3 shrink-0" />
                              )}
                              <span>
                                {scope === 'agent'
                                  ? `Agent: ${resolveAgentLabel(snippet.targetAgentId)}`
                                  : SCOPE_LABELS[scope]}
                              </span>
                            </span>

                            {snippet.mediaUrl && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#008069]/10 text-[#008069] dark:text-emerald-300 text-[10.5px] font-medium">
                                {renderMediaIcon(snippet.mediaType)}
                                <span>
                                  {snippet.mediaType ? MEDIA_TYPE_LABELS[snippet.mediaType] : 'Media'} attached
                                </span>
                              </span>
                            )}
                          </div>
                          <span className="text-[10.5px] text-slate-400">Click to insert</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <form onSubmit={handleSave} className="space-y-3">
              {saveError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 rounded-xl">
                  {saveError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="flex flex-col justify-end">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Shortcut Code (e.g. /hours)
                  </label>
                  <input
                    type="text"
                    placeholder="/hours"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                    required
                  />
                </div>

                <div className="flex flex-col justify-end">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    placeholder="Operating Hours"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="flex flex-col justify-end">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Visibility Scope
                  </label>
                  <SalonSelect
                    value={formScope}
                    onValueChange={(val) => {
                      const nextScope = val as SnippetScope;
                      setFormScope(nextScope);
                      if (nextScope === 'agent' && !formTargetAgentId && agents.length > 0) {
                        setFormTargetAgentId(String(agents[0].id || agents[0]._id || ''));
                      }
                    }}
                    menuZIndex={290}
                    aria-label="Visibility scope"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl"
                  >
                    <option value="everyone">Everyone in workspace</option>
                    <option value="me">Only me</option>
                    <option value="agent">Specific agent</option>
                  </SalonSelect>
                </div>

                {formScope === 'agent' ? (
                  <div className="flex flex-col justify-end">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Target Agent
                    </label>
                    <SalonSelect
                      value={formTargetAgentId}
                      onValueChange={(val) => setFormTargetAgentId(val)}
                      menuZIndex={290}
                      required
                      aria-label="Target agent"
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl"
                    >
                      <option value="">Select team member</option>
                      {agents.map((a) => {
                        const aid = String(a.id || a._id || '');
                        return (
                          <option key={aid} value={aid}>
                            {a.name || a.email || aid}
                          </option>
                        );
                      })}
                    </SalonSelect>
                  </div>
                ) : (
                  <div className="flex flex-col justify-end">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      placeholder="General"
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Response Content
                </label>
                <textarea
                  rows={4}
                  placeholder="We are open Monday to Saturday, 9:00 AM to 7:00 PM"
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2 flex flex-col justify-end">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Media Attachment URL (optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://example.com/brochure.pdf"
                    value={formMediaUrl}
                    onChange={(e) => setFormMediaUrl(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                  />
                </div>

                <div className="flex flex-col justify-end">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Media Type
                  </label>
                  <SalonSelect
                    value={formMediaType}
                    onValueChange={(val) => setFormMediaType(val as '' | SnippetMediaType)}
                    menuZIndex={290}
                    aria-label="Media type"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl"
                  >
                    <option value="">None</option>
                    <option value="image">Image</option>
                    <option value="document">Document</option>
                    <option value="video">Video</option>
                    <option value="audio">Audio</option>
                  </SalonSelect>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={isSaving}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] disabled:opacity-50 rounded-xl transition cursor-pointer"
                >
                  {isSaving ? 'Saving' : editingSnippet ? 'Update Snippet' : 'Save Snippet'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <TahoeConfirmPopover
        open={Boolean(deleteTarget)}
        anchorEl={deleteTarget?.anchorEl || null}
        title="Delete Snippet"
        description={
          deleteTarget
            ? `Remove shortcut ${
                deleteTarget.snippet.code.startsWith('/')
                  ? deleteTarget.snippet.code
                  : `/${deleteTarget.snippet.code}`
              } (${deleteTarget.snippet.title})?`
            : ''
        }
        confirmLabel="Delete"
        tone="danger"
        accentTheme="emerald"
        isBusy={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
