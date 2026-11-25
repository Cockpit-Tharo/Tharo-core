'use client';

import React, { useState, useEffect } from 'react';
import { Snippet, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { X, Search, FileText, Plus, Check } from 'lucide-react';

interface SnippetsModalProps {
  tenant: Tenant | null;
  onSelectSnippet: (snippetContent: string) => void;
  onClose: () => void;
}

export const SnippetsModal: React.FC<SnippetsModalProps> = ({
  tenant,
  onSelectSnippet,
  onClose,
}) => {
  const [snippets, setSnippets] = useState<Snippet[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);

  const fetchSnippets = async () => {
    if (!tenant) return;
    setIsLoading(true);
    try {
      const res = await apiClient(`/api/tenants/${tenant.slug}/snippets`);
      setSnippets(res.snippets || []);
    } catch (err) {
      console.error('Failed to load canned snippets:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSnippets();
  }, [tenant]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !newCode.trim() || !newContent.trim()) return;

    try {
      setSaveError(null);
      await apiClient(`/api/tenants/${tenant.slug}/snippets`, {
        method: 'POST',
        body: JSON.stringify({
          code: newCode.trim(),
          title: newTitle.trim() || newCode.trim(),
          content: newContent.trim(),
          category: 'general',
        }),
      });
      setNewCode('');
      setNewTitle('');
      setNewContent('');
      setIsCreating(false);
      await fetchSnippets();
    } catch (err: any) {
      setSaveError(err.message || 'Failed to save snippet.');
    }
  };

  const filteredSnippets = snippets.filter((s) => {
    const q = searchQuery.toLowerCase();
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
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Quick Canned Snippets</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!isCreating ? (
            <>
              {/* Search & New Button */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Search className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="text"
                    placeholder="Search shortcuts (e.g. /greeting, /hours)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-100/80 dark:bg-white/5 text-slate-900 dark:text-white border border-slate-200/80 dark:border-white/10 rounded-xl focus:outline-none focus:border-[#008069]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreating(true)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-xl transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>

              {/* Snippets List */}
              <div className="space-y-2 mt-2">
                {isLoading ? (
                  <div className="py-8 text-center text-xs text-slate-400">Loading snippets...</div>
                ) : filteredSnippets.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No snippets found. Click &quot;New&quot; to create one.
                  </div>
                ) : (
                  filteredSnippets.map((snippet) => (
                    <div
                      key={snippet._id}
                      onClick={() => {
                        onSelectSnippet(snippet.content);
                        onClose();
                      }}
                      className="p-3 border border-slate-200/80 dark:border-white/10 hover:border-[#008069] dark:hover:border-emerald-500 rounded-2xl cursor-pointer transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] group"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#008069]/10 text-[#008069] dark:text-emerald-400 group-hover:bg-[#008069] group-hover:text-white transition">
                            {snippet.code}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">{snippet.title}</span>
                        </div>
                        <span className="text-[10.5px] text-slate-400">Click to insert</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{snippet.content}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <form onSubmit={handleCreate} className="space-y-3">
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
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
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
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Response Content
                </label>
                <textarea
                  rows={4}
                  placeholder="We are open Monday to Saturday, 9:00 AM to 7:00 PM."
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-xl transition cursor-pointer"
                >
                  Save Snippet
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
