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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#111b21] rounded-xl shadow-2xl max-w-xl w-full flex flex-col max-h-[85vh] overflow-hidden border border-[#e9edef] dark:border-[#202c33] transition-colors">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#e9edef] dark:border-[#202c33] flex items-center justify-between bg-[#f0f2f5] dark:bg-[#202c33] transition-colors">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#008069] dark:text-[#00a884]" />
            <h2 className="text-[16px] font-semibold text-[#111b21] dark:text-[#e9edef]">Quick Canned Snippets</h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#2a3942] transition"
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
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8696a0]">
                    <Search className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="text"
                    placeholder="Search shortcuts (e.g. /greeting, /hours)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#f0f2f5] dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] border border-[#e9edef] dark:border-[#2a3942] rounded-lg focus:outline-none focus:bg-white dark:focus:bg-[#111b21] focus:border-[#008069]"
                  />
                </div>
                <button
                  onClick={() => setIsCreating(true)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-lg transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>

              {/* Snippets List */}
              <div className="space-y-2 mt-2">
                {isLoading ? (
                  <div className="py-8 text-center text-xs text-[#667781] dark:text-[#8696a0]">Loading snippets...</div>
                ) : filteredSnippets.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#667781] dark:text-[#8696a0]">
                    No snippets found. Click "New" to create one.
                  </div>
                ) : (
                  filteredSnippets.map((snippet) => (
                    <div
                      key={snippet._id}
                      onClick={() => {
                        onSelectSnippet(snippet.content);
                        onClose();
                      }}
                      className="p-3 border border-[#e9edef] dark:border-[#202c33] hover:border-[#008069] dark:hover:border-[#00a884] rounded-lg cursor-pointer transition hover:bg-[#f0f2f5]/60 dark:hover:bg-[#202c33]/60 group"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-[#e9edef] dark:bg-[#202c33] text-[#008069] dark:text-[#00a884] group-hover:bg-[#008069] group-hover:text-white transition">
                            {snippet.code}
                          </span>
                          <span className="text-xs font-semibold text-[#111b21] dark:text-[#e9edef]">{snippet.title}</span>
                        </div>
                        <span className="text-[10px] text-[#8696a0]">Click to insert</span>
                      </div>
                      <p className="text-xs text-[#54656f] dark:text-[#8696a0] line-clamp-2">{snippet.content}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <form onSubmit={handleCreate} className="space-y-3">
              {saveError && (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 rounded-lg">
                  {saveError}
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
                  Shortcut Code (e.g. /hours)
                </label>
                <input
                  type="text"
                  placeholder="/hours"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
                  Title
                </label>
                <input
                  type="text"
                  placeholder="Operating Hours"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
                  Response Content
                </label>
                <textarea
                  rows={4}
                  placeholder="We are open Monday to Saturday, 9:00 AM to 7:00 PM."
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-3 py-1.5 text-xs text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#202c33] rounded-md transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-md transition"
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
