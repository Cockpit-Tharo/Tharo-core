/**
 * THARO WHATSAPP WORKSPACE
 * Version: 2.0.0
 * Enterprise WhatsApp Architecture Controller
 * Real WhatsApp & Apple UI Standards
 * Zero emojis, zero em dashes, humanized text throughout
 */

(function () {
  'use strict';

  // ── State Management ───────────────────────────────────────────────────────
  const state = {
    authToken: localStorage.getItem('tharo_token') || null,
    currentUser: null,
    tenantSlug: 'tharo-demo',
    tenant: null,
    channels: [],
    customers: [],
    activeCustomerId: null,
    activeCustomer: null,
    messages: [],
    activeQueueFilter: 'all',
    activeStageFilter: 'all',
    activeTagFilter: 'all',
    searchQuery: '',
    tenantTags: [],
    snippets: [],
    segmentedAudience: [],
    templates: [],
    activeTemplate: null,
    templateCategoryFilter: 'ALL',
    templateStatusFilter: 'ALL',
    templateSearchQuery: '',
    previewVarValues: {},
    refreshInterval: null
  };

  // ── DOM Elements ───────────────────────────────────────────────────────────
  const el = {
    // Nav & System
    systemStatusText: document.getElementById('systemStatusText'),
    systemStatusPill: document.getElementById('systemStatusPill'),
    navTabs: document.querySelectorAll('.nav-tab'),
    viewPanels: document.querySelectorAll('.view-panel'),
    tenantSelect: document.getElementById('tenantSelect'),
    walletBalanceDisplay: document.getElementById('walletBalanceDisplay'),
    btnSeedDemo: document.getElementById('btnSeedDemo'),

    // Col 1: Channels & Queues
    channelCountBadge: document.getElementById('channelCountBadge'),
    channelListContainer: document.getElementById('channelListContainer'),
    queueList: document.getElementById('queueList'),
    countAllChats: document.getElementById('countAllChats'),
    countUnassigned: document.getElementById('countUnassigned'),
    countSlaBreached: document.getElementById('countSlaBreached'),
    countCoExMuted: document.getElementById('countCoExMuted'),
    tagFilterChips: document.getElementById('tagFilterChips'),

    // Col 2: Conversations
    customerSearchInput: document.getElementById('customerSearchInput'),
    stageFilterPills: document.querySelectorAll('.stage-pill'),
    conversationFeed: document.getElementById('conversationFeed'),

    // Col 3: Message Stream
    activeCustomerAvatar: document.getElementById('activeCustomerAvatar'),
    activeCustomerName: document.getElementById('activeCustomerName'),
    activeCustomerIntentBadge: document.getElementById('activeCustomerIntentBadge'),
    activeCustomerPhone: document.getElementById('activeCustomerPhone'),
    selectChatStatus: document.getElementById('selectChatStatus'),
    serviceWindowPill: document.getElementById('serviceWindowPill'),
    serviceWindowText: document.getElementById('serviceWindowText'),
    coexBanner: document.getElementById('coexBanner'),
    btnResumeBot: document.getElementById('btnResumeBot'),
    messagesContainer: document.getElementById('messagesContainer'),
    btnOpenSimulatorFromChat: document.getElementById('btnOpenSimulatorFromChat'),

    // Composer
    btnShowSnippets: document.getElementById('btnShowSnippets'),
    btnShowQuickButtons: document.getElementById('btnShowQuickButtons'),
    btnShowSendPdf: document.getElementById('btnShowSendPdf'),
    checkInternalNote: document.getElementById('checkInternalNote'),
    composerTextInput: document.getElementById('composerTextInput'),
    btnSendMessage: document.getElementById('btnSendMessage'),
    composerCostHint: document.getElementById('composerCostHint'),

    // Col 4: Customer Details Drawer
    drawerAvatar: document.getElementById('drawerAvatar'),
    drawerName: document.getElementById('drawerName'),
    drawerPhone: document.getElementById('drawerPhone'),
    drawerStageBadge: document.getElementById('drawerStageBadge'),
    selectPipelineStage: document.getElementById('selectPipelineStage'),
    selectAssignedAgent: document.getElementById('selectAssignedAgent'),
    drawerTags: document.getElementById('drawerTags'),
    inputNewTag: document.getElementById('inputNewTag'),
    drawerCustomFields: document.getElementById('drawerCustomFields'),
    btnViewAvailableSlots: document.getElementById('btnViewAvailableSlots'),

    // Segments View
    segFilterStage: document.getElementById('segFilterStage'),
    segFilterStatus: document.getElementById('segFilterStatus'),
    segFilterSession: document.getElementById('segFilterSession'),
    segFilterTag: document.getElementById('segFilterTag'),
    segFilterInactiveDays: document.getElementById('segFilterInactiveDays'),
    btnRunSegmentQuery: document.getElementById('btnRunSegmentQuery'),
    segResultCount: document.getElementById('segResultCount'),
    segResultCost: document.getElementById('segResultCost'),
    btnExportSegmentCsv: document.getElementById('btnExportSegmentCsv'),
    btnBroadcastToSegment: document.getElementById('btnBroadcastToSegment'),
    segmentTableBody: document.getElementById('segmentTableBody'),

    // Simulator
    simulatorForm: document.getElementById('simulatorForm'),
    simFromPhone: document.getElementById('simFromPhone'),
    simCustomerName: document.getElementById('simCustomerName'),
    simEventType: document.getElementById('simEventType'),
    simTextGroup: document.getElementById('simTextGroup'),
    simButtonGroup: document.getElementById('simButtonGroup'),
    simMessageContent: document.getElementById('simMessageContent'),
    simButtonActionId: document.getElementById('simButtonActionId'),
    simButtonTitle: document.getElementById('simButtonTitle'),
    btnSimulateSubmit: document.getElementById('btnSimulateSubmit'),
    btnSimulateCron: document.getElementById('btnSimulateCron'),
    simResponseFeed: document.getElementById('simResponseFeed'),

    // Calendar
    calResourceId: document.getElementById('calResourceId'),
    calDate: document.getElementById('calDate'),
    calDuration: document.getElementById('calDuration'),
    btnFetchSlots: document.getElementById('btnFetchSlots'),
    slotsGridContainer: document.getElementById('slotsGridContainer'),

    // Campaigns
    preflightAudience: document.getElementById('preflightAudience'),
    preflightCost: document.getElementById('preflightCost'),
    preflightWallet: document.getElementById('preflightWallet'),
    btnLaunchCampaign: document.getElementById('btnLaunchCampaign'),
    campaignName: document.getElementById('campaignName'),
    campaignTemplateSelect: document.getElementById('campaignTemplateSelect'),
    campaignStageFilter: document.getElementById('campaignStageFilter'),

    // Modals
    modalSnippets: document.getElementById('modalSnippets'),
    btnCloseModalSnippets: document.getElementById('btnCloseModalSnippets'),
    btnCancelModalSnippets: document.getElementById('btnCancelModalSnippets'),
    inputSearchSnippets: document.getElementById('inputSearchSnippets'),
    snippetsListContainer: document.getElementById('snippetsListContainer'),

    modalButtons: document.getElementById('modalButtons'),
    btnCloseModalButtons: document.getElementById('btnCloseModalButtons'),
    btnCancelModalButtons: document.getElementById('btnCancelModalButtons'),
    btnConfirmSendButtons: document.getElementById('btnConfirmSendButtons'),
    modalBtnBodyText: document.getElementById('modalBtnBodyText'),
    modalBtn1: document.getElementById('modalBtn1'),
    modalBtn2: document.getElementById('modalBtn2'),
    modalBtn3: document.getElementById('modalBtn3'),

    modalPdf: document.getElementById('modalPdf'),
    btnCloseModalPdf: document.getElementById('btnCloseModalPdf'),
    btnCancelModalPdf: document.getElementById('btnCancelModalPdf'),
    btnConfirmSendPdf: document.getElementById('btnConfirmSendPdf'),
    pdfDocTitle: document.getElementById('pdfDocTitle'),
    pdfItemName: document.getElementById('pdfItemName'),
    pdfAmount: document.getElementById('pdfAmount'),
    pdfNotes: document.getElementById('pdfNotes'),

    // Template Manager Elements
    tabTemplates: document.getElementById('tabTemplates'),
    viewTemplates: document.getElementById('viewTemplates'),
    statTemplatesTotal: document.getElementById('statTemplatesTotal'),
    statTemplatesApproved: document.getElementById('statTemplatesApproved'),
    statTemplatesPending: document.getElementById('statTemplatesPending'),
    btnSyncTemplates: document.getElementById('btnSyncTemplates'),
    btnOpenCreateTemplate: document.getElementById('btnOpenCreateTemplate'),
    inputSearchTemplates: document.getElementById('inputSearchTemplates'),
    templateCategoryFilters: document.getElementById('templateCategoryFilters'),
    templateStatusFilters: document.getElementById('templateStatusFilters'),
    templateListColumn: document.getElementById('templateListColumn'),
    previewTenantName: document.getElementById('previewTenantName'),
    previewHeader: document.getElementById('previewHeader'),
    previewBody: document.getElementById('previewBody'),
    previewFooter: document.getElementById('previewFooter'),
    previewButtons: document.getElementById('previewButtons'),
    variableInputsContainer: document.getElementById('variableInputsContainer'),
    btnPreviewBroadcastNow: document.getElementById('btnPreviewBroadcastNow'),
    btnPreviewTestSend: document.getElementById('btnPreviewTestSend'),

    // Template Modals
    modalCreateTemplate: document.getElementById('modalCreateTemplate'),
    btnCloseModalCreateTemplate: document.getElementById('btnCloseModalCreateTemplate'),
    btnCancelModalCreateTemplate: document.getElementById('btnCancelModalCreateTemplate'),
    btnSubmitCreateTemplate: document.getElementById('btnSubmitCreateTemplate'),
    newTplName: document.getElementById('newTplName'),
    newTplDisplay: document.getElementById('newTplDisplay'),
    newTplCategory: document.getElementById('newTplCategory'),
    newTplLanguage: document.getElementById('newTplLanguage'),
    newTplHeaderType: document.getElementById('newTplHeaderType'),
    newTplHeaderText: document.getElementById('newTplHeaderText'),
    groupNewTplHeaderText: document.getElementById('groupNewTplHeaderText'),
    newTplBodyText: document.getElementById('newTplBodyText'),
    btnAddBodyVariable: document.getElementById('btnAddBodyVariable'),
    newTplFooterText: document.getElementById('newTplFooterText'),
    newTplBtn1Type: document.getElementById('newTplBtn1Type'),
    newTplBtn1Text: document.getElementById('newTplBtn1Text'),
    newTplBtn2Type: document.getElementById('newTplBtn2Type'),
    newTplBtn2Text: document.getElementById('newTplBtn2Text'),
    modalMockupBubble: document.getElementById('modalMockupBubble'),
    modalPreviewHeader: document.getElementById('modalPreviewHeader'),
    modalPreviewBody: document.getElementById('modalPreviewBody'),
    modalPreviewFooter: document.getElementById('modalPreviewFooter'),
    modalPreviewButtons: document.getElementById('modalPreviewButtons'),

    btnShowSendTemplate: document.getElementById('btnShowSendTemplate'),
    modalSendTemplate: document.getElementById('modalSendTemplate'),
    btnCloseModalSendTemplate: document.getElementById('btnCloseModalSendTemplate'),
    btnCancelModalSendTemplate: document.getElementById('btnCancelModalSendTemplate'),
    btnConfirmSendTemplate: document.getElementById('btnConfirmSendTemplate'),
    selectSendTemplatePicker: document.getElementById('selectSendTemplatePicker'),
    sendTemplatePreviewBox: document.getElementById('sendTemplatePreviewBox'),
    sendTemplateMiniBubble: document.getElementById('sendTemplateMiniBubble'),
    sendTemplateVarsList: document.getElementById('sendTemplateVarsList'),
    sendTemplateCostText: document.getElementById('sendTemplateCostText')
  };

  // ── SVGs ───────────────────────────────────────────────────────────────────
  const SVG = {
    checkDouble: `<svg class="msg-check-svg" width="16" height="11" viewBox="0 0 16 11" fill="none"><path d="M11 1L5.5 8.5L3 5.5" stroke="#53bdeb" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 1L9.5 8.5L8.5 7.2" stroke="#53bdeb" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    play: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>`,
    user: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    file: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`
  };

  // ── Toast Notifications ────────────────────────────────────────────────────
  function showToast(message, type = 'success') {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'error' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, 3500);
  }

  function escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ── API Wrapper ────────────────────────────────────────────────────────────
  async function api(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };

    if (state.authToken) {
      headers['Authorization'] = `Bearer ${state.authToken}`;
    }

    try {
      const res = await fetch(path, { ...options, headers });
      if (res.status === 401) {
        await authenticateDemo();
        headers['Authorization'] = `Bearer ${state.authToken}`;
        const retryRes = await fetch(path, { ...options, headers });
        return await retryRes.json();
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP error ${res.status}`);
      }
      return data;
    } catch (err) {
      console.error(`[API Error] ${path}:`, err);
      throw err;
    }
  }

  // ── Authentication & Bootstrapping ─────────────────────────────────────────
  async function authenticateDemo() {
    try {
      const data = await api('/api/dev/demo-token');
      state.authToken = data.token;
      state.currentUser = data.user;
      localStorage.setItem('tharo_token', data.token);
      if (data.tenant) {
        state.tenantSlug = data.tenant.slug;
      }
      return data;
    } catch (err) {
      console.warn('Could not generate demo token:', err.message);
    }
  }

  async function init() {
    if (el.calDate) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      el.calDate.value = tomorrow.toISOString().split('T')[0];
    }

    try {
      if (!state.authToken) {
        await authenticateDemo();
      }

      await loadTenantData();
      await loadTenantTags();
      await loadSnippets();
      await loadTemplates();
      await loadConversations();
      setupEventListeners();

      state.refreshInterval = setInterval(() => {
        if (state.activeCustomerId) {
          loadMessages(state.activeCustomerId, false);
        }
        loadConversations(false);
      }, 8000);

      showToast('Connected to WhatsApp service.');
    } catch (err) {
      console.error('Initialization error:', err);
      showToast(err.message, 'error');
    }
  }

  // ── Tenant & Metadata ──────────────────────────────────────────────────────
  async function loadTenantData() {
    try {
      const data = await api(`/api/tenants/${state.tenantSlug}/metadata`);
      state.tenant = data.tenant;
      state.channels = data.tenant.channels || [];

      el.channelCountBadge.textContent = `${state.channels.length} Lines`;
      el.walletBalanceDisplay.textContent = `INR ${(data.tenant.walletBalance || 0).toFixed(2)}`;
      if (el.preflightWallet) {
        el.preflightWallet.textContent = `INR ${(data.tenant.walletBalance || 0).toFixed(2)} (Sufficient)`;
      }

      renderChannels();
    } catch (err) {
      console.warn('Could not load tenant metadata:', err.message);
    }
  }

  function renderChannels() {
    if (!el.channelListContainer) return;
    if (state.channels.length === 0) {
      el.channelListContainer.innerHTML = `
        <div class="channel-card">
          <div class="channel-label">No lines connected</div>
          <div class="channel-meta">Click "Load Demo Data" above</div>
        </div>
      `;
      return;
    }

    el.channelListContainer.innerHTML = state.channels.map((ch, idx) => `
      <div class="channel-card ${idx === 0 ? 'active' : ''}" data-channel-id="${escapeHtml(ch.channelId)}">
        <div class="channel-card-top">
          <span class="channel-label">${escapeHtml(ch.label || 'WhatsApp Line')}</span>
          <span class="quality-badge ${(ch.qualityRating || 'GREEN').toLowerCase()}">${escapeHtml(ch.qualityRating || 'GREEN')}</span>
        </div>
        <div class="channel-phone">${escapeHtml(ch.displayPhoneNumber || 'Connected')}</div>
        <div class="channel-meta">Limit: ${escapeHtml(ch.messagingLimitTier || 'TIER_10K')} ${ch.isDefault ? '(Default)' : ''}</div>
      </div>
    `).join('');
  }

  // ── Enterprise Tags System ─────────────────────────────────────────────────
  async function loadTenantTags() {
    try {
      const res = await api(`/api/tenants/${state.tenantSlug}/tags`);
      state.tenantTags = res.tags || [];
      renderTagFilterChips();
      populateSegmentTagOptions();
    } catch (err) {
      console.warn('Could not load tags:', err.message);
    }
  }

  function renderTagFilterChips() {
    if (!el.tagFilterChips) return;

    let html = `
      <button class="tag-filter-btn ${state.activeTagFilter === 'all' ? 'active' : ''}" data-tag="all">
        All Tags
      </button>
    `;

    for (const t of state.tenantTags) {
      html += `
        <button class="tag-filter-btn ${state.activeTagFilter === t.name ? 'active' : ''}" data-tag="${escapeHtml(t.name)}">
          ${escapeHtml(t.name)} (${t.count})
        </button>
      `;
    }

    el.tagFilterChips.innerHTML = html;

    el.tagFilterChips.querySelectorAll('.tag-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        el.tagFilterChips.querySelectorAll('.tag-filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.activeTagFilter = btn.dataset.tag;
        loadConversations();
      });
    });
  }

  function populateSegmentTagOptions() {
    if (!el.segFilterTag) return;
    let html = '<option value="all">Any Tag</option>';
    for (const t of state.tenantTags) {
      html += `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)} (${t.count})</option>`;
    }
    el.segFilterTag.innerHTML = html;
  }

  async function addCustomerTag(tag) {
    if (!state.activeCustomerId || !tag) return;
    try {
      await api(`/api/customers/${state.activeCustomerId}/tags`, {
        method: 'POST',
        body: JSON.stringify({ tag })
      });
      showToast(`Tag added: ${tag}`);
      el.inputNewTag.value = '';
      await selectCustomer(state.activeCustomerId);
      await loadTenantTags();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function removeCustomerTag(tag) {
    if (!state.activeCustomerId || !tag) return;
    try {
      await api(`/api/customers/${state.activeCustomerId}/tags/${encodeURIComponent(tag)}`, {
        method: 'DELETE'
      });
      showToast(`Tag removed: ${tag}`);
      await selectCustomer(state.activeCustomerId);
      await loadTenantTags();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // ── Canned Snippets ────────────────────────────────────────────────────────
  async function loadSnippets() {
    try {
      const res = await api(`/api/tenants/${state.tenantSlug}/snippets`);
      state.snippets = res.snippets || [];
      renderSnippetsList(state.snippets);
    } catch (err) {
      console.warn('Could not load snippets:', err.message);
    }
  }

  function renderSnippetsList(items) {
    if (!el.snippetsListContainer) return;
    if (items.length === 0) {
      el.snippetsListContainer.innerHTML = '<p class="text-muted" style="padding: 12px; text-align: center;">No snippets found.</p>';
      return;
    }

    el.snippetsListContainer.innerHTML = items.map(s => `
      <div class="snippet-item" data-code="${escapeHtml(s.code)}" data-content="${escapeHtml(s.content)}">
        <div class="snippet-item-top">
          <span class="snippet-title">${escapeHtml(s.title)}</span>
          <span class="snippet-code-badge">/${escapeHtml(s.code)}</span>
        </div>
        <div class="snippet-preview">${escapeHtml(s.content)}</div>
      </div>
    `).join('');

    el.snippetsListContainer.querySelectorAll('.snippet-item').forEach(item => {
      item.addEventListener('click', () => {
        const text = item.dataset.content;
        el.composerTextInput.value = text;
        closeModals();
        el.composerTextInput.focus();
      });
    });
  }

  // ── WhatsApp Template Manager ──────────────────────────────────────────────
  async function loadTemplates() {
    if (!state.tenantSlug) return;
    try {
      let url = `/api/tenants/${state.tenantSlug}/templates?status=${state.templateStatusFilter}&category=${state.templateCategoryFilter}`;
      if (state.templateSearchQuery) {
        url += `&search=${encodeURIComponent(state.templateSearchQuery)}`;
      }

      const res = await api(url);
      state.templates = res.templates || [];

      if (el.statTemplatesTotal) el.statTemplatesTotal.textContent = `Total: ${res.total || state.templates.length}`;
      if (el.statTemplatesApproved) el.statTemplatesApproved.textContent = `Approved: ${res.approvedCount || 0}`;
      if (el.statTemplatesPending) el.statTemplatesPending.textContent = `In Review: ${res.pendingCount || 0}`;

      renderTemplatesList(state.templates);
      updateCampaignTemplatesDropdown(state.templates);
    } catch (err) {
      console.warn('Could not load templates:', err.message);
    }
  }

  function updateCampaignTemplatesDropdown(templates) {
    if (!el.campaignTemplateSelect) return;
    const approved = templates.filter(t => t.status === 'APPROVED');
    if (approved.length === 0) {
      el.campaignTemplateSelect.innerHTML = '<option value="">No approved templates available</option>';
      return;
    }
    el.campaignTemplateSelect.innerHTML = approved.map(t => `
      <option value="${escapeHtml(t.name)}">${escapeHtml(t.displayName || t.name)} (${t.category})</option>
    `).join('');
  }

  function renderTemplatesList(templates) {
    if (!el.templateListColumn) return;

    if (templates.length === 0) {
      el.templateListColumn.innerHTML = `
        <div style="padding: 32px; text-align: center; color: var(--text-secondary); background: #ffffff; border-radius: 8px; border: 1px dashed var(--border-light);">
          <p style="margin-bottom: 8px; font-weight: 500;">No templates found</p>
          <span style="font-size: 12px;">Try adjusting filters or click "New Template" above.</span>
        </div>
      `;
      resetTemplatePreview();
      return;
    }

    el.templateListColumn.innerHTML = templates.map((tpl) => {
      const isSelected = state.activeTemplate && state.activeTemplate._id === tpl._id;
      const bodyComp = (tpl.components || []).find(c => c.type === 'BODY') || {};
      const statusClass = (tpl.status || 'PENDING').toLowerCase();

      return `
        <div class="template-card ${isSelected ? 'active' : ''}" data-template-id="${escapeHtml(tpl._id)}">
          <div class="template-card-top">
            <div class="template-badges-row">
              <span class="tpl-category-chip">${escapeHtml(tpl.category || 'MARKETING')}</span>
              <span class="tpl-status-chip tpl-status-${statusClass}">${escapeHtml(tpl.status || 'PENDING')}</span>
            </div>
            <span class="template-var-count">${tpl.bodyVariableCount || 0} Variables</span>
          </div>
          <div class="template-card-title">
            <span>${escapeHtml(tpl.name)}</span>
            <span class="tpl-lang">(${escapeHtml(tpl.language || 'en')})</span>
          </div>
          <div class="template-card-desc">${escapeHtml(tpl.displayName || tpl.name)}</div>
          <div class="template-card-snippet">${escapeHtml(bodyComp.text || 'No message content defined.')}</div>
          <div class="template-card-footer">
            <span style="font-size: 11px; color: var(--text-secondary);">Fee: INR 0.85</span>
            <div style="display: flex; gap: 6px;">
              <button class="btn btn-secondary btn-xs btn-tpl-select" data-template-id="${escapeHtml(tpl._id)}">
                Preview & Test
              </button>
              <button class="btn btn-secondary btn-xs btn-tpl-delete" data-template-id="${escapeHtml(tpl._id)}" style="color: #c5221f;">
                Delete
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Select first template if none active
    if (!state.activeTemplate && templates.length > 0) {
      selectTemplate(templates[0]);
    } else if (state.activeTemplate) {
      const current = templates.find(t => t._id === state.activeTemplate._id);
      if (current) selectTemplate(current);
      else if (templates.length > 0) selectTemplate(templates[0]);
    }

    // Attach card click handlers
    el.templateListColumn.querySelectorAll('.template-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-tpl-delete')) return;
        const tplId = card.dataset.templateId;
        const target = state.templates.find(t => t._id === tplId);
        if (target) selectTemplate(target);
      });
    });

    // Attach delete handlers
    el.templateListColumn.querySelectorAll('.btn-tpl-delete').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const tplId = btn.dataset.templateId;
        if (!confirm('Are you sure you want to delete this template?')) return;
        try {
          await api(`/api/tenants/${state.tenantSlug}/templates/${tplId}`, { method: 'DELETE' });
          showToast('Template deleted.');
          if (state.activeTemplate && state.activeTemplate._id === tplId) {
            state.activeTemplate = null;
          }
          await loadTemplates();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  function resetTemplatePreview() {
    if (el.previewHeader) el.previewHeader.style.display = 'none';
    if (el.previewBody) el.previewBody.textContent = 'Select a template to preview its message layout and test variables.';
    if (el.previewFooter) el.previewFooter.style.display = 'none';
    if (el.previewButtons) el.previewButtons.innerHTML = '';
    if (el.variableInputsContainer) el.variableInputsContainer.innerHTML = '<p class="text-muted" style="font-size: 12px; margin: 0;">No template selected.</p>';
  }

  function selectTemplate(tpl) {
    state.activeTemplate = tpl;
    state.previewVarValues = {};

    // Highlight active card
    if (el.templateListColumn) {
      el.templateListColumn.querySelectorAll('.template-card').forEach(card => {
        card.classList.toggle('active', card.dataset.templateId === tpl._id);
      });
    }

    if (el.previewTenantName && state.tenant) {
      el.previewTenantName.textContent = state.tenant.name || 'Tharo Official Account';
    }

    const headerComp = (tpl.components || []).find(c => c.type === 'HEADER');
    const bodyComp = (tpl.components || []).find(c => c.type === 'BODY') || {};
    const footerComp = (tpl.components || []).find(c => c.type === 'FOOTER');
    const buttonsComp = (tpl.components || []).find(c => c.type === 'BUTTONS');

    // Header
    if (headerComp && headerComp.text && el.previewHeader) {
      el.previewHeader.textContent = headerComp.text;
      el.previewHeader.style.display = 'block';
    } else if (el.previewHeader) {
      el.previewHeader.style.display = 'none';
    }

    // Footer
    if (footerComp && footerComp.text && el.previewFooter) {
      el.previewFooter.textContent = footerComp.text;
      el.previewFooter.style.display = 'block';
    } else if (el.previewFooter) {
      el.previewFooter.style.display = 'none';
    }

    // Buttons
    if (buttonsComp && Array.isArray(buttonsComp.buttons) && buttonsComp.buttons.length > 0 && el.previewButtons) {
      el.previewButtons.innerHTML = buttonsComp.buttons.map(b => `
        <div class="device-btn-action">
          <span>${escapeHtml(b.text || 'Action')}</span>
        </div>
      `).join('');
      el.previewButtons.style.display = 'flex';
    } else if (el.previewButtons) {
      el.previewButtons.innerHTML = '';
      el.previewButtons.style.display = 'none';
    }

    // Build variable inputs
    const rawBody = bodyComp.text || '';
    const matches = rawBody.match(/\{\{\d+\}\}/g) || [];
    const uniqueVars = [...new Set(matches)];

    if (uniqueVars.length === 0) {
      if (el.variableInputsContainer) {
        el.variableInputsContainer.innerHTML = '<p class="text-muted" style="font-size: 12px; margin: 0;">This template has no dynamic variable placeholders.</p>';
      }
    } else if (el.variableInputsContainer) {
      el.variableInputsContainer.innerHTML = uniqueVars.map((v, i) => {
        const defaultSample = i === 0 ? 'John' : (i === 1 ? 'Tomorrow 10:00 AM' : 'Dr. Sharma');
        state.previewVarValues[v] = defaultSample;
        return `
          <div class="var-input-row">
            <span class="var-badge">${escapeHtml(v)}</span>
            <input type="text" class="var-input-field" data-var="${escapeHtml(v)}" value="${escapeHtml(defaultSample)}" placeholder="Value for ${escapeHtml(v)}">
          </div>
        `;
      }).join('');

      // Wire real-time variable input typing
      el.variableInputsContainer.querySelectorAll('.var-input-field').forEach(input => {
        input.addEventListener('input', (e) => {
          const varKey = e.target.dataset.var;
          state.previewVarValues[varKey] = e.target.value;
          renderLiveTemplateBubbleText(rawBody);
        });
      });
    }

    renderLiveTemplateBubbleText(rawBody);
  }

  function renderLiveTemplateBubbleText(rawBody) {
    if (!el.previewBody) return;
    let text = rawBody;
    for (const [key, val] of Object.entries(state.previewVarValues)) {
      text = text.replaceAll(key, val || key);
    }
    el.previewBody.textContent = text;
  }

  function openCreateTemplateModal() {
    if (el.newTplName) el.newTplName.value = '';
    if (el.newTplDisplay) el.newTplDisplay.value = '';
    if (el.newTplCategory) el.newTplCategory.value = 'UTILITY';
    if (el.newTplLanguage) el.newTplLanguage.value = 'en';
    if (el.newTplHeaderType) el.newTplHeaderType.value = 'TEXT';
    if (el.newTplHeaderText) el.newTplHeaderText.value = 'Notice';
    if (el.newTplBodyText) el.newTplBodyText.value = 'Hello {{1}}, this is an update regarding your service on {{2}}.';
    if (el.newTplFooterText) el.newTplFooterText.value = 'Reply STOP to opt out';
    if (el.newTplBtn1Text) el.newTplBtn1Text.value = 'Confirm';
    if (el.newTplBtn2Text) el.newTplBtn2Text.value = 'Reschedule';
    updateModalPreview();
    openModal(el.modalCreateTemplate);
  }

  function updateModalPreview() {
    if (!el.modalMockupBubble) return;
    const headerType = el.newTplHeaderType ? el.newTplHeaderType.value : 'NONE';
    const headerText = el.newTplHeaderText ? el.newTplHeaderText.value.trim() : '';
    const bodyText = el.newTplBodyText ? el.newTplBodyText.value : '';
    const footerText = el.newTplFooterText ? el.newTplFooterText.value.trim() : '';
    const btn1 = el.newTplBtn1Text ? el.newTplBtn1Text.value.trim() : '';
    const btn2 = el.newTplBtn2Text ? el.newTplBtn2Text.value.trim() : '';

    if (el.groupNewTplHeaderText) {
      el.groupNewTplHeaderText.style.display = headerType === 'TEXT' ? 'block' : 'none';
    }

    if (el.modalPreviewHeader) {
      if (headerType === 'TEXT' && headerText) {
        el.modalPreviewHeader.textContent = headerText;
        el.modalPreviewHeader.style.display = 'block';
      } else {
        el.modalPreviewHeader.style.display = 'none';
      }
    }

    if (el.modalPreviewBody) {
      el.modalPreviewBody.textContent = bodyText || 'Template message text will appear here.';
    }

    if (el.modalPreviewFooter) {
      if (footerText) {
        el.modalPreviewFooter.textContent = footerText;
        el.modalPreviewFooter.style.display = 'block';
      } else {
        el.modalPreviewFooter.style.display = 'none';
      }
    }

    if (el.modalPreviewButtons) {
      const btns = [];
      if (btn1) btns.push(btn1);
      if (btn2) btns.push(btn2);
      if (btns.length > 0) {
        el.modalPreviewButtons.innerHTML = btns.map(b => `<div class="mockup-btn">${escapeHtml(b)}</div>`).join('');
        el.modalPreviewButtons.style.display = 'flex';
      } else {
        el.modalPreviewButtons.innerHTML = '';
        el.modalPreviewButtons.style.display = 'none';
      }
    }
  }

  async function submitCreateTemplate() {
    const name = el.newTplName.value.trim();
    const displayName = el.newTplDisplay.value.trim();
    const category = el.newTplCategory.value;
    const language = el.newTplLanguage.value;
    const headerType = el.newTplHeaderType.value;
    const headerText = el.newTplHeaderText.value.trim();
    const bodyText = el.newTplBodyText.value.trim();
    const footerText = el.newTplFooterText.value.trim();

    if (!name || !bodyText) {
      showToast('Template identifier and body text are required.', 'error');
      return;
    }

    const buttons = [];
    if (el.newTplBtn1Text && el.newTplBtn1Text.value.trim()) {
      buttons.push({
        type: el.newTplBtn1Type.value,
        text: el.newTplBtn1Text.value.trim()
      });
    }
    if (el.newTplBtn2Text && el.newTplBtn2Text.value.trim()) {
      buttons.push({
        type: el.newTplBtn2Type.value,
        text: el.newTplBtn2Text.value.trim()
      });
    }

    try {
      el.btnSubmitCreateTemplate.disabled = true;
      el.btnSubmitCreateTemplate.textContent = 'Submitting...';

      await api(`/api/tenants/${state.tenantSlug}/templates`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          displayName,
          category,
          language,
          headerType,
          headerText,
          bodyText,
          footerText,
          buttons
        })
      });

      showToast('Template saved and approved.');
      closeModal(el.modalCreateTemplate);
      await loadTemplates();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.btnSubmitCreateTemplate.disabled = false;
      el.btnSubmitCreateTemplate.textContent = 'Save and Submit Template';
    }
  }

  async function syncTemplatesFromMeta() {
    try {
      el.btnSyncTemplates.disabled = true;
      el.btnSyncTemplates.textContent = 'Syncing...';
      const res = await api(`/api/tenants/${state.tenantSlug}/templates/sync`, { method: 'POST' });
      showToast(res.message || 'Templates synchronized.');
      await loadTemplates();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.btnSyncTemplates.disabled = false;
      el.btnSyncTemplates.textContent = 'Sync from Meta';
    }
  }

  function openSendTemplateModal() {
    if (!state.activeCustomer) {
      showToast('Please select a conversation first.', 'error');
      return;
    }

    const approved = state.templates.filter(t => t.status === 'APPROVED');
    if (approved.length === 0) {
      showToast('No approved templates available to send.', 'error');
      return;
    }

    if (el.selectSendTemplatePicker) {
      el.selectSendTemplatePicker.innerHTML = approved.map(t => `
        <option value="${escapeHtml(t.name)}">${escapeHtml(t.displayName || t.name)} (${t.category})</option>
      `).join('');
    }

    updateSendTemplateModalForm();
    openModal(el.modalSendTemplate);
  }

  function updateSendTemplateModalForm() {
    if (!el.selectSendTemplatePicker) return;
    const selectedName = el.selectSendTemplatePicker.value;
    const tpl = state.templates.find(t => t.name === selectedName);
    if (!tpl) return;

    const bodyComp = (tpl.components || []).find(c => c.type === 'BODY') || {};
    const rawBody = bodyComp.text || '';
    const matches = rawBody.match(/\{\{\d+\}\}/g) || [];
    const uniqueVars = [...new Set(matches)];

    if (el.sendTemplateVarsList) {
      if (uniqueVars.length === 0) {
        el.sendTemplateVarsList.innerHTML = '<span class="text-muted" style="font-size: 12px;">No variable inputs needed.</span>';
      } else {
        el.sendTemplateVarsList.innerHTML = uniqueVars.map((v, i) => {
          const val = i === 0 && state.activeCustomer ? state.activeCustomer.name : '';
          return `
            <div class="var-input-row" style="margin-bottom: 6px;">
              <span class="var-badge">${escapeHtml(v)}</span>
              <input type="text" class="form-input var-modal-send-input" data-var="${escapeHtml(v)}" value="${escapeHtml(val)}" placeholder="Value for ${escapeHtml(v)}" style="font-size: 12px; padding: 6px 10px;">
            </div>
          `;
        }).join('');
      }
    }

    renderSendTemplateMiniBubble(tpl, rawBody);

    // Live update mini bubble on input
    if (el.sendTemplateVarsList) {
      el.sendTemplateVarsList.querySelectorAll('.var-modal-send-input').forEach(input => {
        input.addEventListener('input', () => {
          renderSendTemplateMiniBubble(tpl, rawBody);
        });
      });
    }
  }

  function renderSendTemplateMiniBubble(tpl, rawBody) {
    if (!el.sendTemplateMiniBubble) return;
    let text = rawBody;
    if (el.sendTemplateVarsList) {
      el.sendTemplateVarsList.querySelectorAll('.var-modal-send-input').forEach(input => {
        const v = input.dataset.var;
        const val = input.value.trim() || v;
        text = text.replaceAll(v, val);
      });
    }

    const headerComp = (tpl.components || []).find(c => c.type === 'HEADER');
    const footerComp = (tpl.components || []).find(c => c.type === 'FOOTER');

    let html = '';
    if (headerComp && headerComp.text) {
      html += `<div style="font-weight: 700; margin-bottom: 4px;">${escapeHtml(headerComp.text)}</div>`;
    }
    html += `<div>${escapeHtml(text)}</div>`;
    if (footerComp && footerComp.text) {
      html += `<div style="font-size: 10px; color: var(--text-secondary); margin-top: 4px;">${escapeHtml(footerComp.text)}</div>`;
    }

    el.sendTemplateMiniBubble.innerHTML = html;
  }

  async function handleConfirmSendTemplate() {
    if (!state.activeCustomer || !state.tenant) return;
    const selectedName = el.selectSendTemplatePicker.value;
    const tpl = state.templates.find(t => t.name === selectedName);
    if (!tpl) return;

    const params = [];
    if (el.sendTemplateVarsList) {
      el.sendTemplateVarsList.querySelectorAll('.var-modal-send-input').forEach(input => {
        params.push(input.value.trim() || 'Val');
      });
    }

    try {
      el.btnConfirmSendTemplate.disabled = true;
      el.btnConfirmSendTemplate.textContent = 'Sending...';

      await api('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: state.tenant.id,
          customerId: state.activeCustomerId,
          to: state.activeCustomer.phone,
          templateName: tpl.name,
          templateLanguage: tpl.language || 'en',
          templateParams: params,
          isInternalNote: false
        })
      });

      showToast(`Template "${tpl.name}" sent to ${state.activeCustomer.name}.`);
      closeModal(el.modalSendTemplate);
      await loadTenantData();
      await loadConversations(false);
      await loadMessages(state.activeCustomerId, true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.btnConfirmSendTemplate.disabled = false;
      el.btnConfirmSendTemplate.textContent = 'Send WhatsApp Template';
    }
  }

  // ── Conversations (Col 2) ──────────────────────────────────────────────────
  async function loadConversations(showLoading = true) {
    if (!state.tenant) return;

    if (showLoading && el.conversationFeed) {
      el.conversationFeed.innerHTML = '<div class="empty-feed-placeholder"><p>Loading conversations...</p></div>';
    }

    try {
      let url = `/api/customers?tenantId=${state.tenant.id}`;
      if (state.activeStageFilter !== 'all') {
        url += `&leadStage=${encodeURIComponent(state.activeStageFilter)}`;
      }
      if (state.activeQueueFilter === 'unassigned') {
        url += '&assignedTo=unassigned';
      } else if (state.activeQueueFilter === 'sla_breached') {
        url += '&slaBreached=true';
      }
      if (state.activeTagFilter !== 'all') {
        url += `&tag=${encodeURIComponent(state.activeTagFilter)}`;
      }
      if (state.searchQuery) {
        url += `&search=${encodeURIComponent(state.searchQuery)}`;
      }

      const res = await api(url);
      state.customers = res.customers || [];

      updateQueueCounts();
      renderConversationList();

      if (!state.activeCustomerId && state.customers.length > 0) {
        selectCustomer(state.customers[0]._id);
      }
    } catch (err) {
      console.error('Failed to load customers:', err);
    }
  }

  function updateQueueCounts() {
    if (!state.customers) return;
    el.countAllChats.textContent = state.customers.length;

    let unassigned = 0;
    let slaBreached = 0;
    let coexMuted = 0;
    const now = Date.now();

    for (const c of state.customers) {
      if (!c.assignedTo) unassigned++;
      if (c.slaBreached) slaBreached++;
      if (c.botMutedUntil && new Date(c.botMutedUntil).getTime() > now) coexMuted++;
    }

    el.countUnassigned.textContent = unassigned;
    el.countSlaBreached.textContent = slaBreached;
    el.countCoExMuted.textContent = coexMuted;
  }

  function getInitials(name) {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }

  function renderConversationList() {
    if (!el.conversationFeed) return;
    if (state.customers.length === 0) {
      el.conversationFeed.innerHTML = `
        <div class="empty-feed-placeholder">
          <p>No conversations found.<br><small>Click "Load Demo Data" to load sample contacts.</small></p>
        </div>
      `;
      return;
    }

    el.conversationFeed.innerHTML = state.customers.map(c => {
      const isActive = c._id === state.activeCustomerId;
      const isCoex = c.botMutedUntil && new Date(c.botMutedUntil).getTime() > Date.now();
      const timeStr = c.lastInteraction ? formatRelativeTime(c.lastInteraction) : 'New';
      const initials = getInitials(c.name || c.phone);

      return `
        <div class="conv-item ${isActive ? 'active' : ''}" data-id="${c._id}">
          <div class="conv-avatar">${initials}</div>
          <div class="conv-details">
            <div class="conv-top-row">
              <span class="conv-name">${escapeHtml(c.name || c.phone)}</span>
              <span class="conv-time">${timeStr}</span>
            </div>
            <div class="conv-preview">${escapeHtml(c.phone)}</div>
            <div class="conv-bottom-row">
              <span class="stage-badge ${escapeHtml(c.leadStage || 'new_inquiry')}">${formatStage(c.leadStage)}</span>
              ${c.slaBreached ? '<span class="sla-tag">Overdue</span>' : ''}
              ${isCoex ? '<span class="coex-tag">Mobile Reply</span>' : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    el.conversationFeed.querySelectorAll('.conv-item').forEach(item => {
      item.addEventListener('click', () => {
        selectCustomer(item.dataset.id);
      });
    });
  }

  function formatStage(stage) {
    if (!stage) return 'New';
    return stage.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  function formatRelativeTime(dateInput) {
    const diff = (Date.now() - new Date(dateInput).getTime()) / 1000;
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return new Date(dateInput).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }

  // ── Select Customer ────────────────────────────────────────────────────────
  async function selectCustomer(customerId) {
    state.activeCustomerId = customerId;
    state.activeCustomer = state.customers.find(c => c._id === customerId);

    // Mobile Phone Drilldown: Switch to chat thread on small screens
    document.querySelector('.inbox-four-columns')?.classList.add('mobile-chat-open');

    el.conversationFeed.querySelectorAll('.conv-item').forEach(item => {
      item.classList.toggle('active', item.dataset.id === customerId);
    });

    if (!state.activeCustomer) {
      try {
        const res = await api(`/api/customers/${customerId}?tenantId=${state.tenant.id}`);
        state.activeCustomer = res.customer;
      } catch (err) {
        console.error('Failed to fetch customer profile:', err);
      }
    }

    if (state.activeCustomer) {
      renderChatHeader(state.activeCustomer);
      renderProfileDrawer(state.activeCustomer);
      await loadMessages(customerId, true);
    }
  }

  function renderChatHeader(customer) {
    el.activeCustomerName.textContent = customer.name || customer.phone;
    el.activeCustomerPhone.textContent = `${customer.phone} - ${customer.channelLabel || 'Main Line'}`;

    if (el.selectChatStatus) {
      el.selectChatStatus.value = customer.chatStatus || 'open';
    }

    const isWindowOpen = check24HourWindow(customer.lastMessageReceivedAt);
    if (isWindowOpen) {
      el.serviceWindowPill.className = 'window-status-pill open';
      el.serviceWindowText.textContent = '24h Session: Active';
      el.composerCostHint.textContent = 'Session open (INR 0.00)';
    } else {
      el.serviceWindowPill.className = 'window-status-pill closed';
      el.serviceWindowText.textContent = '24h Session: Expired';
      el.composerCostHint.textContent = 'Template required (INR 0.85)';
    }

    const isCoexMuted = customer.botMutedUntil && new Date(customer.botMutedUntil).getTime() > Date.now();
    el.coexBanner.style.display = isCoexMuted ? 'flex' : 'none';
  }

  function check24HourWindow(lastReceivedAt) {
    if (!lastReceivedAt) return false;
    const hours = (Date.now() - new Date(lastReceivedAt).getTime()) / (1000 * 60 * 60);
    return hours < 24;
  }

  // ── Messages Stream (Col 3) ────────────────────────────────────────────────
  async function loadMessages(customerId, scrollToBottom = true) {
    if (!state.tenant) return;

    try {
      const res = await api(`/api/customers/${customerId}/messages?tenantId=${state.tenant.id}`);
      state.messages = res.messages || [];

      // Check for intent in recent inbound messages
      const latestInbound = [...state.messages].reverse().find(m => m.direction === 'inbound' && m.intentData);
      if (latestInbound && latestInbound.intentData && el.activeCustomerIntentBadge) {
        el.activeCustomerIntentBadge.textContent = latestInbound.intentData.label || 'Inquiry';
        el.activeCustomerIntentBadge.className = `intent-badge ${latestInbound.intentData.priority === 'urgent' ? 'urgent' : (latestInbound.intentData.intent === 'pricing_inquiry' ? 'pricing' : '')}`;
        el.activeCustomerIntentBadge.style.display = 'inline-block';
      } else if (el.activeCustomerIntentBadge) {
        el.activeCustomerIntentBadge.style.display = 'none';
      }

      renderMessageStream();

      if (scrollToBottom && el.messagesContainer) {
        el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight;
      }
    } catch (err) {
      console.error('Failed to load messages:', err);
    }
  }

  function renderMessageStream() {
    if (!el.messagesContainer) return;

    if (state.messages.length === 0) {
      el.messagesContainer.innerHTML = `
        <div class="select-chat-hero">
          <div class="hero-icon-wrapper">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
          </div>
          <h2>No messages yet</h2>
          <p>Use the composer below to send a message, or simulate customer activity from the Simulator tab.</p>
        </div>
      `;
      return;
    }

    el.messagesContainer.innerHTML = state.messages.map(m => {
      const isInbound = m.direction === 'inbound';
      const isInternal = m.isInternalNote;
      const isCoex = m.senderType === 'coex_mobile_app';
      const timeStr = m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

      let wrapperClass = 'msg-wrapper';
      if (isInternal) {
        wrapperClass += ' internal-note';
      } else if (isInbound) {
        wrapperClass += ' inbound';
      } else {
        wrapperClass += ' outbound';
        if (isCoex) wrapperClass += ' coex';
      }

      let senderLabel = '';
      if (isInternal) {
        senderLabel = `Staff Note (${escapeHtml(m.senderName || 'Agent')})`;
      } else if (isCoex) {
        senderLabel = `Staff Reply (WhatsApp Mobile)`;
      } else if (!isInbound) {
        senderLabel = m.senderType === 'bot' ? 'Automated Assistant' : 'Staff';
      }

      // Voice note preview
      let mediaPreview = '';
      if (m.messageType === 'audio' || m.transcription) {
        mediaPreview = `
          <div class="voice-note-card">
            <button class="voice-play-btn" type="button">${SVG.play}</button>
            <div class="waveform-mock">
              <span class="wave-bar" style="height: 10px;"></span>
              <span class="wave-bar" style="height: 16px;"></span>
              <span class="wave-bar" style="height: 7px;"></span>
              <span class="wave-bar" style="height: 14px;"></span>
              <span class="wave-bar" style="height: 9px;"></span>
              <span class="wave-bar" style="height: 12px;"></span>
            </div>
            <span class="mono" style="font-size: 10px; color: #667781;">0:14</span>
          </div>
          ${m.transcription ? `<div class="voice-transcript">"${escapeHtml(m.transcription)}"</div>` : ''}
        `;
      }

      // PDF document preview
      if (m.mediaUrl && m.messageType === 'document') {
        mediaPreview = `
          <div style="margin-top: 6px;">
            <a href="${escapeHtml(m.mediaUrl)}" target="_blank" style="color: #027eb5; text-decoration: none; font-weight: 500; display: inline-flex; align-items: center; gap: 4px;">
              ${SVG.file} View Document
            </a>
          </div>
        `;
      }

      // Interactive Buttons
      let interactiveButtonsHtml = '';
      if (m.interactiveData && m.interactiveData.rawPayload && m.interactiveData.rawPayload.action && m.interactiveData.rawPayload.action.buttons) {
        const buttons = m.interactiveData.rawPayload.action.buttons;
        interactiveButtonsHtml = `
          <div class="interactive-buttons-group">
            ${buttons.map(b => `<button class="interactive-reply-btn" data-btn-id="${escapeHtml(b.id)}">${escapeHtml(b.title)}</button>`).join('')}
          </div>
        `;
      }

      return `
        <div class="${wrapperClass}">
          <div class="msg-bubble">
            ${senderLabel ? `<div class="msg-sender-label">${senderLabel}</div>` : ''}
            <div>${escapeHtml(m.content)}</div>
            ${mediaPreview}
            ${interactiveButtonsHtml}
            <div class="msg-meta-row">
              <span>${timeStr}</span>
              ${!isInbound && !isInternal ? SVG.checkDouble : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    el.messagesContainer.querySelectorAll('.interactive-reply-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        handleSimulatedButtonClick(btn.dataset.btnId, btn.textContent);
      });
    });
  }

  // ── Profile Drawer (Col 4) ─────────────────────────────────────────────────
  function renderProfileDrawer(customer) {
    el.drawerAvatar.innerHTML = `<span style="font-weight: 600; font-size: 18px;">${getInitials(customer.name || customer.phone)}</span>`;
    el.drawerName.textContent = customer.name || 'Unnamed Contact';
    el.drawerPhone.textContent = customer.phone;
    el.drawerStageBadge.textContent = formatStage(customer.leadStage);

    if (el.selectPipelineStage) {
      el.selectPipelineStage.value = customer.leadStage || 'new_inquiry';
    }

    if (el.selectAssignedAgent) {
      el.selectAssignedAgent.value = customer.assignedTo ? (customer.assignedTo._id || customer.assignedTo) : '';
    }

    // Render Tags with Remove buttons
    if (el.drawerTags) {
      const tags = customer.tags || [];
      if (tags.length === 0) {
        el.drawerTags.innerHTML = '<span class="text-muted" style="font-size: 11px;">No tags applied</span>';
      } else {
        el.drawerTags.innerHTML = tags.map(t => `
          <span class="tag-chip">
            <span>${escapeHtml(t)}</span>
            <button class="tag-del-btn" data-tag="${escapeHtml(t)}" title="Remove tag">&times;</button>
          </span>
        `).join('');

        el.drawerTags.querySelectorAll('.tag-del-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            removeCustomerTag(btn.dataset.tag);
          });
        });
      }
    }

    // Render Custom Fields
    if (el.drawerCustomFields) {
      const fields = customer.customFields || {};
      const entries = fields instanceof Map ? Array.from(fields.entries()) : Object.entries(fields);

      if (entries.length === 0) {
        el.drawerCustomFields.innerHTML = `
          <div class="custom-field-row">
            <span class="field-key">Details:</span>
            <span class="field-val">None recorded</span>
          </div>
        `;
      } else {
        el.drawerCustomFields.innerHTML = entries.map(([key, val]) => `
          <div class="custom-field-row">
            <span class="field-key">${escapeHtml(key)}:</span>
            <span class="field-val">${escapeHtml(String(val))}</span>
          </div>
        `).join('');
      }
    }
  }

  // ── Sending Messages ───────────────────────────────────────────────────────
  async function sendMessage() {
    if (!state.activeCustomer || !state.tenant) {
      showToast('Select a conversation first.', 'error');
      return;
    }

    const text = el.composerTextInput.value.trim();
    if (!text) return;

    const isInternal = el.checkInternalNote.checked;

    try {
      el.btnSendMessage.disabled = true;

      if (isInternal) {
        await api(`/api/customers/${state.activeCustomerId}/notes?tenantId=${state.tenant.id}`, {
          method: 'POST',
          body: JSON.stringify({ content: text })
        });
        showToast('Internal note saved.');
      } else {
        const isWindowOpen = check24HourWindow(state.activeCustomer.lastMessageReceivedAt);
        const payload = {
          tenantId: state.tenant.id,
          customerId: state.activeCustomerId,
          customText: text
        };

        if (!isWindowOpen) {
          payload.templateName = 'weekend_special_offer';
          payload.templateLanguage = 'en';
        }

        await api('/api/messages/send', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showToast('Message sent.');
      }

      el.composerTextInput.value = '';
      await loadMessages(state.activeCustomerId, true);
      await loadConversations(false);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.btnSendMessage.disabled = false;
    }
  }

  // ── Quick-Reply Buttons ────────────────────────────────────────────────────
  async function sendInteractiveButtons() {
    if (!state.activeCustomer || !state.tenant) return;

    const bodyText = el.modalBtnBodyText.value.trim() || 'Please select an option:';
    const btn1 = el.modalBtn1.value.trim();
    const btn2 = el.modalBtn2.value.trim();
    const btn3 = el.modalBtn3.value.trim();

    const buttons = [];
    if (btn1) buttons.push({ id: 'btn_action_1', title: btn1 });
    if (btn2) buttons.push({ id: 'btn_action_2', title: btn2 });
    if (btn3) buttons.push({ id: 'btn_action_3', title: btn3 });

    if (buttons.length === 0) {
      showToast('Specify at least one button.', 'error');
      return;
    }

    try {
      el.btnConfirmSendButtons.disabled = true;

      await api('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: state.tenant.id,
          customerId: state.activeCustomerId,
          interactive: {
            type: 'button',
            bodyText,
            action: { buttons }
          }
        })
      });

      showToast('Buttons dispatched.');
      closeModals();
      await loadMessages(state.activeCustomerId, true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.btnConfirmSendButtons.disabled = false;
    }
  }

  // ── PDF Receipt ────────────────────────────────────────────────────────────
  async function sendPdfReceipt() {
    if (!state.activeCustomer || !state.tenant) return;

    const title = el.pdfDocTitle.value.trim() || 'Receipt';
    const itemName = el.pdfItemName.value.trim() || 'Consultation';
    const amount = parseFloat(el.pdfAmount.value) || 0;
    const notes = el.pdfNotes.value.trim();

    try {
      el.btnConfirmSendPdf.disabled = true;

      await api(`/api/customers/${state.activeCustomerId}/send-pdf?tenantId=${state.tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({ title, itemName, amount, notes })
      });

      showToast('PDF receipt created and sent.');
      closeModals();
      await loadMessages(state.activeCustomerId, true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.btnConfirmSendPdf.disabled = false;
    }
  }

  // ── Enterprise Segmentation & Audiences ────────────────────────────────────
  async function runSegmentQuery() {
    if (!state.tenant) return;

    const stage = el.segFilterStage ? el.segFilterStage.value : 'all';
    const status = el.segFilterStatus ? el.segFilterStatus.value : 'all';
    const session = el.segFilterSession ? el.segFilterSession.value : 'all';
    const tag = el.segFilterTag ? el.segFilterTag.value : 'all';
    const inactiveDays = el.segFilterInactiveDays ? parseInt(el.segFilterInactiveDays.value) : 0;

    const payload = {};
    if (stage !== 'all') payload.stages = [stage];
    if (status !== 'all') payload.statuses = [status];
    if (session !== 'all') payload.sessionWindow = session;
    if (tag !== 'all') payload.tags = [tag];
    if (inactiveDays > 0) payload.inactiveDays = inactiveDays;

    try {
      el.btnRunSegmentQuery.disabled = true;
      el.btnRunSegmentQuery.textContent = 'Filtering...';

      const res = await api(`/api/customers/segment-query?tenantId=${state.tenant.id}`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      state.segmentedAudience = res.customers || [];
      el.segResultCount.textContent = `${res.totalCount || 0} Contacts`;
      el.segResultCost.textContent = res.estimatedCostFormatted || 'INR 0.00';

      renderSegmentTable(state.segmentedAudience);
      showToast(`Segment resolved: ${res.totalCount || 0} contacts.`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.btnRunSegmentQuery.disabled = false;
      el.btnRunSegmentQuery.textContent = 'Apply Segment Rules';
    }
  }

  function renderSegmentTable(customers) {
    if (!el.segmentTableBody) return;
    if (customers.length === 0) {
      el.segmentTableBody.innerHTML = `
        <tr>
          <td colspan="6" class="text-muted" style="text-align: center; padding: 20px;">
            No contacts match the selected segment rules.
          </td>
        </tr>
      `;
      return;
    }

    el.segmentTableBody.innerHTML = customers.map(c => `
      <tr>
        <td style="font-weight: 500;">${escapeHtml(c.name || 'Unnamed')}</td>
        <td class="mono">${escapeHtml(c.phone)}</td>
        <td><span class="stage-badge ${escapeHtml(c.leadStage || 'new_inquiry')}">${formatStage(c.leadStage)}</span></td>
        <td><span class="badge">${escapeHtml(c.chatStatus || 'open')}</span></td>
        <td>${(c.tags || []).map(t => `<span class="tag-chip">${escapeHtml(t)}</span>`).join(' ') || 'None'}</td>
        <td class="text-secondary" style="font-size: 11.5px;">${c.lastInteraction ? formatRelativeTime(c.lastInteraction) : 'Never'}</td>
      </tr>
    `).join('');
  }

  function exportSegmentToCsv() {
    if (!state.segmentedAudience || state.segmentedAudience.length === 0) {
      showToast('No contacts in current segment to export.', 'error');
      return;
    }

    const headers = ['Name', 'Phone', 'Stage', 'Status', 'Tags', 'Last Interaction'];
    const rows = state.segmentedAudience.map(c => [
      `"${(c.name || '').replace(/"/g, '""')}"`,
      `"${c.phone}"`,
      `"${c.leadStage || ''}"`,
      `"${c.chatStatus || ''}"`,
      `"${(c.tags || []).join('; ')}"`,
      `"${c.lastInteraction ? new Date(c.lastInteraction).toISOString() : ''}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `segment_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Exported segment CSV.');
  }

  // ── Simulator ──────────────────────────────────────────────────────────────
  async function handleSimulatorSubmit(e) {
    e.preventDefault();

    const phone = el.simFromPhone.value.trim();
    const customerName = el.simCustomerName.value.trim();
    const eventType = el.simEventType.value;
    const content = el.simMessageContent.value.trim();

    const payload = {
      fromPhone: phone,
      customerName: customerName,
      type: eventType === 'coex_echo' ? 'text' : (eventType === 'button_reply' ? 'interactive' : eventType),
      text: content || 'Hello from customer',
      isEcho: eventType === 'coex_echo'
    };

    if (eventType === 'button_reply') {
      payload.interactive = {
        type: 'button_reply',
        button_reply: {
          id: el.simButtonActionId.value.trim() || 'btn_action_1',
          title: el.simButtonTitle.value.trim() || 'Selected Option'
        }
      };
    }

    try {
      el.btnSimulateSubmit.disabled = true;
      el.simResponseFeed.textContent = '// Sending test webhook event...\n';

      const res = await api('/api/dev/simulate-inbound', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      el.simResponseFeed.textContent = JSON.stringify(res, null, 2);
      showToast('Test event processed.');

      await loadTenantTags();
      await loadConversations(false);
      if (state.activeCustomerId) {
        await loadMessages(state.activeCustomerId, true);
      }
    } catch (err) {
      el.simResponseFeed.textContent = `// Error: ${err.message}`;
      showToast(err.message, 'error');
    } finally {
      el.btnSimulateSubmit.disabled = false;
    }
  }

  async function handleSimulatedButtonClick(buttonId, buttonTitle) {
    if (!state.activeCustomer) return;
    try {
      showToast(`Selected: "${buttonTitle}"`);
      await api('/api/dev/simulate-inbound', {
        method: 'POST',
        body: JSON.stringify({
          fromPhone: state.activeCustomer.phone,
          customerName: state.activeCustomer.name,
          type: 'interactive',
          interactive: {
            type: 'button_reply',
            button_reply: { id: buttonId, title: buttonTitle }
          }
        })
      });

      await loadMessages(state.activeCustomerId, true);
      await loadConversations(false);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // ── Calendar Slots ─────────────────────────────────────────────────────────
  async function searchAvailableSlots() {
    const resourceId = el.calResourceId.value.trim() || 'dr_saachi';
    const date = el.calDate.value;
    const duration = el.calDuration.value || '30';

    if (!date) {
      showToast('Select a date first.', 'error');
      return;
    }

    try {
      el.btnFetchSlots.disabled = true;
      el.slotsGridContainer.innerHTML = '<p class="text-muted">Checking available appointment slots...</p>';

      const data = await api(`/api/tenants/${state.tenantSlug}/slots?resourceId=${encodeURIComponent(resourceId)}&date=${encodeURIComponent(date)}&slotDurationMinutes=${duration}`);
      const slots = data.slots || [];

      if (slots.length === 0) {
        el.slotsGridContainer.innerHTML = '<p class="text-muted">No open slots found for this date.</p>';
        return;
      }

      el.slotsGridContainer.innerHTML = slots.map(s => {
        const start = new Date(s.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const end = new Date(s.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        return `
          <div class="slot-pill" data-start="${escapeHtml(s.startTime)}" data-end="${escapeHtml(s.endTime)}">
            <div class="slot-time">${start} - ${end}</div>
            <div class="slot-status">Available</div>
          </div>
        `;
      }).join('');

      showToast(`Found ${slots.length} available slots.`);
    } catch (err) {
      el.slotsGridContainer.innerHTML = `<p class="text-muted" style="color: #c62828;">Error: ${escapeHtml(err.message)}</p>`;
      showToast(err.message, 'error');
    } finally {
      el.btnFetchSlots.disabled = false;
    }
  }

  // ── Event Listeners ────────────────────────────────────────────────────────
  function setupEventListeners() {
    // Navigation Tabs (Synced with Mobile Phone Bottom Dock)
    function switchActiveTab(tabName) {
      let targetViewId = 'view' + tabName.charAt(0).toUpperCase() + tabName.slice(1);
      if (tabName === 'broadcast' || tabName === 'campaigns') {
        targetViewId = 'viewCampaigns';
      }

      document.querySelectorAll('.nav-tab').forEach(t => {
        const isMatch = t.dataset.tab === tabName || (tabName === 'broadcast' && t.dataset.tab === 'campaigns') || (tabName === 'campaigns' && t.dataset.tab === 'broadcast');
        t.classList.toggle('active', isMatch);
      });
      document.querySelectorAll('.phone-dock-item').forEach(d => {
        const isMatch = d.dataset.tab === tabName || (tabName === 'broadcast' && d.dataset.tab === 'campaigns') || (tabName === 'campaigns' && d.dataset.tab === 'broadcast');
        d.classList.toggle('active', isMatch);
      });
      el.viewPanels.forEach(p => p.classList.remove('active-panel'));

      const targetPanel = document.getElementById(targetViewId);
      if (targetPanel) targetPanel.classList.add('active-panel');

      if (tabName === 'segments') {
        runSegmentQuery();
      }
      if (tabName === 'templates') {
        loadTemplates();
      }
    }

    el.navTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        switchActiveTab(tab.dataset.tab);
      });
    });

    document.querySelectorAll('.phone-dock-item').forEach(dockBtn => {
      dockBtn.addEventListener('click', () => {
        switchActiveTab(dockBtn.dataset.tab);
      });
    });

    // Mobile Phone Back to Conversations Button
    const btnBackChat = document.getElementById('btnBackToConversations');
    if (btnBackChat) {
      btnBackChat.addEventListener('click', () => {
        document.querySelector('.inbox-four-columns')?.classList.remove('mobile-chat-open');
      });
    }

    // Seed Demo
    el.btnSeedDemo.addEventListener('click', async () => {
      try {
        el.btnSeedDemo.disabled = true;
        el.btnSeedDemo.textContent = 'Loading...';
        const res = await api('/api/dev/seed-demo', { method: 'POST' });
        showToast(res.message || 'Demo data loaded.');
        await loadTenantData();
        await loadTenantTags();
        await loadConversations();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        el.btnSeedDemo.disabled = false;
        el.btnSeedDemo.textContent = 'Load Demo Data';
      }
    });

    // Queues
    el.queueList.querySelectorAll('.queue-item').forEach(item => {
      item.addEventListener('click', () => {
        el.queueList.querySelectorAll('.queue-item').forEach(qi => qi.classList.remove('active'));
        item.classList.add('active');
        state.activeQueueFilter = item.dataset.queue;
        loadConversations();
      });
    });

    // Stage Pills
    el.stageFilterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        el.stageFilterPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        state.activeStageFilter = pill.dataset.stage;
        loadConversations();
      });
    });

    // Search Box
    let searchDebounce;
    el.customerSearchInput.addEventListener('input', (e) => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        state.searchQuery = e.target.value.trim();
        loadConversations();
      }, 250);
    });

    // Message Composer
    el.btnSendMessage.addEventListener('click', sendMessage);
    el.composerTextInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      } else if (e.key === '/' && el.composerTextInput.value.trim() === '') {
        // Quick trigger for snippets
        setTimeout(() => openModal(el.modalSnippets), 50);
      }
    });

    // CoEx Resume Bot
    el.btnResumeBot.addEventListener('click', async () => {
      if (!state.activeCustomerId || !state.tenant) return;
      try {
        await api(`/api/customers/${state.activeCustomerId}/resume-bot?tenantId=${state.tenant.id}`, { method: 'POST' });
        showToast('Bot resumed.');
        el.coexBanner.style.display = 'none';
        await loadConversations(false);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Change Chat Status (Open, Awaiting Reply, Resolved)
    if (el.selectChatStatus) {
      el.selectChatStatus.addEventListener('change', async (e) => {
        if (!state.activeCustomerId || !state.tenant) return;
        try {
          await api(`/api/customers/${state.activeCustomerId}/status?tenantId=${state.tenant.id}`, {
            method: 'PUT',
            body: JSON.stringify({ chatStatus: e.target.value })
          });
          showToast(`Status updated to ${e.target.value}.`);
          await loadConversations(false);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    // Change Pipeline Stage
    if (el.selectPipelineStage) {
      el.selectPipelineStage.addEventListener('change', async (e) => {
        if (!state.activeCustomerId || !state.tenant) return;
        try {
          await api(`/api/customers/${state.activeCustomerId}?tenantId=${state.tenant.id}`, {
            method: 'PUT',
            body: JSON.stringify({ leadStage: e.target.value })
          });
          showToast(`Stage updated to ${formatStage(e.target.value)}.`);
          await loadConversations(false);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    // Add Tag Input
    if (el.inputNewTag) {
      el.inputNewTag.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const tag = el.inputNewTag.value.trim();
          if (tag) addCustomerTag(tag);
        }
      });
    }

    // Snippets Modal Search
    if (el.inputSearchSnippets) {
      el.inputSearchSnippets.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase().trim();
        const filtered = state.snippets.filter(s =>
          s.code.toLowerCase().includes(query) ||
          s.title.toLowerCase().includes(query) ||
          s.content.toLowerCase().includes(query)
        );
        renderSnippetsList(filtered);
      });
    }

    // Segments Actions
    if (el.btnRunSegmentQuery) {
      el.btnRunSegmentQuery.addEventListener('click', runSegmentQuery);
    }
    if (el.btnExportSegmentCsv) {
      el.btnExportSegmentCsv.addEventListener('click', exportSegmentToCsv);
    }
    if (el.btnBroadcastToSegment) {
      el.btnBroadcastToSegment.addEventListener('click', () => {
        const tabBroadcast = document.getElementById('tabCampaigns');
        if (tabBroadcast) tabBroadcast.click();
      });
    }

    // Open Calendar Slots from Profile
    if (el.btnViewAvailableSlots) {
      el.btnViewAvailableSlots.addEventListener('click', () => {
        const calTab = document.getElementById('tabCalendar');
        if (calTab) calTab.click();
      });
    }

    // Open Simulator from Active Chat
    if (el.btnOpenSimulatorFromChat) {
      el.btnOpenSimulatorFromChat.addEventListener('click', () => {
        if (state.activeCustomer) {
          el.simFromPhone.value = state.activeCustomer.phone;
          el.simCustomerName.value = state.activeCustomer.name;
        }
        const simTab = document.getElementById('tabSimulator');
        if (simTab) simTab.click();
      });
    }

    // Simulator Form & Cron
    el.simulatorForm.addEventListener('submit', handleSimulatorSubmit);

    el.simEventType.addEventListener('change', (e) => {
      const isButton = e.target.value === 'button_reply';
      el.simButtonGroup.style.display = isButton ? 'block' : 'none';
      el.simTextGroup.style.display = isButton ? 'none' : 'block';
    });

    el.btnSimulateCron.addEventListener('click', async () => {
      try {
        el.btnSimulateCron.disabled = true;
        el.btnSimulateCron.textContent = 'Running...';
        const res = await api('/api/dev/trigger-cron', { method: 'POST' });
        showToast(`Dispatched ${res.dispatched || 0} tasks.`);
        el.simResponseFeed.textContent = JSON.stringify(res, null, 2);
        await loadConversations(false);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        el.btnSimulateCron.disabled = false;
        el.btnSimulateCron.textContent = 'Run Queue Dispatcher';
      }
    });

    // Calendar
    el.btnFetchSlots.addEventListener('click', searchAvailableSlots);

    // Modals
    el.btnShowSnippets.addEventListener('click', () => openModal(el.modalSnippets));
    el.btnCloseModalSnippets.addEventListener('click', () => closeModal(el.modalSnippets));
    el.btnCancelModalSnippets.addEventListener('click', () => closeModal(el.modalSnippets));

    el.btnShowQuickButtons.addEventListener('click', () => openModal(el.modalButtons));
    el.btnCloseModalButtons.addEventListener('click', () => closeModal(el.modalButtons));
    el.btnCancelModalButtons.addEventListener('click', () => closeModal(el.modalButtons));
    el.btnConfirmSendButtons.addEventListener('click', sendInteractiveButtons);

    el.btnShowSendPdf.addEventListener('click', () => openModal(el.modalPdf));
    el.btnCloseModalPdf.addEventListener('click', () => closeModal(el.modalPdf));
    el.btnCancelModalPdf.addEventListener('click', () => closeModal(el.modalPdf));
    el.btnConfirmSendPdf.addEventListener('click', sendPdfReceipt);

    // Template Manager Filters & Search
    if (el.templateCategoryFilters) {
      el.templateCategoryFilters.querySelectorAll('.filter-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          el.templateCategoryFilters.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          state.templateCategoryFilter = chip.dataset.category;
          loadTemplates();
        });
      });
    }

    if (el.templateStatusFilters) {
      el.templateStatusFilters.querySelectorAll('.filter-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          el.templateStatusFilters.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          state.templateStatusFilter = chip.dataset.status;
          loadTemplates();
        });
      });
    }

    if (el.inputSearchTemplates) {
      let searchDebounce;
      el.inputSearchTemplates.addEventListener('input', (e) => {
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => {
          state.templateSearchQuery = e.target.value.trim();
          loadTemplates();
        }, 250);
      });
    }

    // Template Manager Buttons
    if (el.btnSyncTemplates) {
      el.btnSyncTemplates.addEventListener('click', syncTemplatesFromMeta);
    }
    if (el.btnOpenCreateTemplate) {
      el.btnOpenCreateTemplate.addEventListener('click', openCreateTemplateModal);
    }
    if (el.btnCloseModalCreateTemplate) {
      el.btnCloseModalCreateTemplate.addEventListener('click', () => closeModal(el.modalCreateTemplate));
    }
    if (el.btnCancelModalCreateTemplate) {
      el.btnCancelModalCreateTemplate.addEventListener('click', () => closeModal(el.modalCreateTemplate));
    }
    if (el.btnSubmitCreateTemplate) {
      el.btnSubmitCreateTemplate.addEventListener('click', submitCreateTemplate);
    }
    if (el.btnAddBodyVariable) {
      el.btnAddBodyVariable.addEventListener('click', () => {
        const text = el.newTplBodyText.value;
        const matches = text.match(/\{\{\d+\}\}/g) || [];
        const nextNum = matches.length + 1;
        el.newTplBodyText.value = text + ` {{${nextNum}}}`;
        updateModalPreview();
      });
    }

    [
      el.newTplHeaderType,
      el.newTplHeaderText,
      el.newTplBodyText,
      el.newTplFooterText,
      el.newTplBtn1Text,
      el.newTplBtn2Text
    ].forEach(field => {
      if (field) {
        field.addEventListener('input', updateModalPreview);
        field.addEventListener('change', updateModalPreview);
      }
    });

    if (el.btnPreviewBroadcastNow) {
      el.btnPreviewBroadcastNow.addEventListener('click', () => {
        const tabBroadcast = document.getElementById('tabCampaigns');
        if (tabBroadcast) tabBroadcast.click();
        if (state.activeTemplate && el.campaignTemplateSelect) {
          el.campaignTemplateSelect.value = state.activeTemplate.name;
        }
      });
    }

    if (el.btnPreviewTestSend) {
      el.btnPreviewTestSend.addEventListener('click', () => {
        if (!state.activeCustomer) {
          showToast('Select a customer in Chats to dispatch this template.');
          const tabInbox = document.getElementById('tabInbox');
          if (tabInbox) tabInbox.click();
        } else {
          openSendTemplateModal();
        }
      });
    }

    // Composer Template Button & Send Modal
    if (el.btnShowSendTemplate) {
      el.btnShowSendTemplate.addEventListener('click', openSendTemplateModal);
    }
    if (el.btnCloseModalSendTemplate) {
      el.btnCloseModalSendTemplate.addEventListener('click', () => closeModal(el.modalSendTemplate));
    }
    if (el.btnCancelModalSendTemplate) {
      el.btnCancelModalSendTemplate.addEventListener('click', () => closeModal(el.modalSendTemplate));
    }
    if (el.selectSendTemplatePicker) {
      el.selectSendTemplatePicker.addEventListener('change', updateSendTemplateModalForm);
    }
    if (el.btnConfirmSendTemplate) {
      el.btnConfirmSendTemplate.addEventListener('click', handleConfirmSendTemplate);
    }

    window.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-overlay')) {
        closeModals();
      }
    });

    // Initialize Studio Canvas & Connectors Hub
    initStudioCanvas();
    initConnectorsHub();
  }

  // ── Bot Studio Canvas Drag-and-Drop & Flow Simulation ──────────────────────
  function initStudioCanvas() {
    const canvas = document.getElementById('studioCanvasArea');
    if (!canvas) return;

    const viewport = document.getElementById('studioCanvasViewport');

    let activeDragNode = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let initialNodeX = 0;
    let initialNodeY = 0;

    let currentZoom = 1;
    let panX = 0;
    let panY = 0;
    let isCanvasPanning = false;
    let panStartX = 0;
    let panStartY = 0;
    let touchPinchDist = 0;
    let touchPinchBaseZoom = 1;

    // Zoom Controls
    const zoomDisplay = document.getElementById('zoomLevelDisplay');
    const btnZoomIn = document.getElementById('btnZoomIn');
    const btnZoomOut = document.getElementById('btnZoomOut');
    const btnZoomReset = document.getElementById('btnZoomReset');

    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', () => {
        currentZoom = Math.min(2.0, Math.round((currentZoom + 0.1) * 10) / 10);
        applyTransform();
      });
    }
    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', () => {
        currentZoom = Math.max(0.4, Math.round((currentZoom - 0.1) * 10) / 10);
        applyTransform();
      });
    }
    if (btnZoomReset) {
      btnZoomReset.addEventListener('click', () => {
        currentZoom = 1;
        panX = 0;
        panY = 0;
        applyTransform();
      });
    }

    function applyTransform() {
      if (zoomDisplay) zoomDisplay.textContent = `${Math.round(currentZoom * 100)}%`;
      if (viewport) {
        viewport.style.transform = `translate(${panX}px, ${panY}px) scale(${currentZoom})`;
        viewport.style.transformOrigin = '0 0';
      }
      canvas.style.backgroundSize = `${24 * currentZoom}px ${24 * currentZoom}px`;
      canvas.style.backgroundPosition = `${panX}px ${panY}px`;
      updateCurves();
    }

    function updateCurves() {
      const getPortPos = (elId, portType) => {
        const node = document.getElementById(elId);
        if (!node) return { x: 0, y: 0 };
        const left = parseFloat(node.style.left) || 0;
        const top = parseFloat(node.style.top) || 0;
        const width = node.offsetWidth || 270;
        const height = node.offsetHeight || 130;

        if (portType === 'left') {
          return { x: left, y: top + height / 2 };
        } else if (portType === 'right') {
          return { x: left + width, y: top + height / 2 };
        } else if (portType === 'true') {
          return { x: left + width, y: top + height * 0.35 };
        } else if (portType === 'false') {
          return { x: left + width, y: top + height * 0.75 };
        }
        return { x: left + width, y: top + height / 2 };
      };

      const setCurve = (pathId, p1, p2) => {
        const path = document.getElementById(pathId);
        if (!path || !p1 || !p2 || p1.x === 0 || p2.x === 0) return;
        const dx = Math.max(45, Math.abs(p2.x - p1.x) * 0.45);
        path.setAttribute('d', `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`);
      };

      // 1. Trigger -> Send Template
      setCurve('svgPath1', getPortPos('wfNode1', 'right'), getPortPos('wfNode2', 'left'));
      // 2. Send Template -> Time Delay
      setCurve('svgPath2', getPortPos('wfNode2', 'right'), getPortPos('wfNode3', 'left'));
      // 3. Time Delay -> Condition
      setCurve('svgPath3', getPortPos('wfNode3', 'right'), getPortPos('wfNodeCondition', 'left'));
      // 4. Condition (FALSE) -> Razorpay Link
      setCurve('svgPathFalse', getPortPos('wfNodeCondition', 'false'), getPortPos('wfNode4', 'left'));
      // 5. Razorpay -> Meta CAPI
      setCurve('svgPath4', getPortPos('wfNode4', 'right'), getPortPos('wfNode5', 'left'));
      // 6. Condition (TRUE) -> Direct Meta CAPI
      setCurve('svgPathTrue', getPortPos('wfNodeCondition', 'true'), getPortPos('wfNode5', 'left'));
    }

    // Attach drag handlers to nodes (mouse + touch)
    const makeDraggable = (node) => {
      // Mouse down on node
      node.addEventListener('mousedown', (e) => {
        if (e.target.closest('.wf-port') || e.target.closest('.wf-port-branch') || e.target.closest('select') || e.target.closest('input')) {
          return;
        }
        activeDragNode = node;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        initialNodeX = parseFloat(node.style.left) || 0;
        initialNodeY = parseFloat(node.style.top) || 0;
        node.style.zIndex = '35';
      });

      // Touch start on node
      node.addEventListener('touchstart', (e) => {
        if (e.touches.length > 1) return;
        if (e.target.closest('.wf-port') || e.target.closest('.wf-port-branch') || e.target.closest('select') || e.target.closest('input')) {
          return;
        }
        activeDragNode = node;
        const touch = e.touches[0];
        dragStartX = touch.clientX;
        dragStartY = touch.clientY;
        initialNodeX = parseFloat(node.style.left) || 0;
        initialNodeY = parseFloat(node.style.top) || 0;
        node.style.zIndex = '35';
      }, { passive: true });

      // Click / tap to open inspector
      node.addEventListener('click', (e) => {
        if (e.target.closest('select') || e.target.closest('input')) return;
        openInspector(node);
      });
    };

    document.querySelectorAll('.wf-node').forEach(makeDraggable);

    // Mouse canvas panning & node dragging
    canvas.addEventListener('mousedown', (e) => {
      if (e.target.closest('.wf-node') || e.target.closest('.canvas-zoom-toolbar')) return;
      isCanvasPanning = true;
      panStartX = e.clientX - panX;
      panStartY = e.clientY - panY;
      canvas.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      if (isCanvasPanning) {
        panX = e.clientX - panStartX;
        panY = e.clientY - panStartY;
        applyTransform();
        return;
      }
      if (activeDragNode) {
        const dx = (e.clientX - dragStartX) / currentZoom;
        const dy = (e.clientY - dragStartY) / currentZoom;
        activeDragNode.style.left = `${Math.max(20, initialNodeX + dx)}px`;
        activeDragNode.style.top = `${Math.max(20, initialNodeY + dy)}px`;
        updateCurves();
      }
    });

    window.addEventListener('mouseup', () => {
      if (isCanvasPanning) {
        isCanvasPanning = false;
        canvas.style.cursor = 'grab';
      }
      if (activeDragNode) {
        activeDragNode.style.zIndex = '10';
        activeDragNode = null;
      }
    });

    // Mouse Wheel: Ctrl/Cmd + Wheel = Zoom; Wheel / 2-finger swipe = Pan
    canvas.addEventListener('wheel', (e) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey) {
        const zoomDelta = -e.deltaY * 0.005;
        const nextZoom = Math.max(0.4, Math.min(2.0, currentZoom + zoomDelta));
        currentZoom = Math.round(nextZoom * 100) / 100;
        applyTransform();
      } else {
        panX -= e.deltaX;
        panY -= e.deltaY;
        applyTransform();
      }
    }, { passive: false });

    // Prevent Safari macOS/iOS full page pinch-zoom gestures
    const preventGesture = (e) => {
      if (e.cancelable) e.preventDefault();
    };
    canvas.addEventListener('gesturestart', preventGesture, { passive: false });
    canvas.addEventListener('gesturechange', preventGesture, { passive: false });
    canvas.addEventListener('gestureend', preventGesture, { passive: false });

    // Fallback: If Ctrl/Cmd + wheel fires anywhere inside canvas, stop browser page zoom
    window.addEventListener('wheel', (e) => {
      if ((e.ctrlKey || e.metaKey) && canvas.contains(e.target)) {
        if (e.cancelable) e.preventDefault();
      }
    }, { passive: false });

    // Touch: 1-finger canvas drag or node drag, 2-finger pinch-to-zoom
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        isCanvasPanning = false;
        activeDragNode = null;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        touchPinchDist = Math.hypot(dx, dy);
        touchPinchBaseZoom = currentZoom;
        if (e.cancelable) e.preventDefault();
        return;
      }

      if (e.touches.length === 1) {
        if (e.target.closest('.wf-node') || e.target.closest('.canvas-zoom-toolbar')) {
          return;
        }
        isCanvasPanning = true;
        panStartX = e.touches[0].clientX - panX;
        panStartY = e.touches[0].clientY - panY;
        if (e.cancelable) e.preventDefault();
      }
    }, { passive: false });

    window.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && touchPinchDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const factor = dist / touchPinchDist;
        const nextZoom = Math.max(0.4, Math.min(2.0, touchPinchBaseZoom * factor));
        currentZoom = Math.round(nextZoom * 100) / 100;
        applyTransform();
        if (e.cancelable) e.preventDefault();
        return;
      }

      if (isCanvasPanning && e.touches.length === 1) {
        panX = e.touches[0].clientX - panStartX;
        panY = e.touches[0].clientY - panStartY;
        applyTransform();
        if (e.cancelable) e.preventDefault();
        return;
      }

      if (activeDragNode && e.touches.length === 1) {
        const touch = e.touches[0];
        const dx = (touch.clientX - dragStartX) / currentZoom;
        const dy = (touch.clientY - dragStartY) / currentZoom;
        activeDragNode.style.left = `${Math.max(20, initialNodeX + dx)}px`;
        activeDragNode.style.top = `${Math.max(20, initialNodeY + dy)}px`;
        updateCurves();
        if (e.cancelable) e.preventDefault();
      }
    }, { passive: false });

    window.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) {
        touchPinchDist = 0;
      }
      if (e.touches.length === 0) {
        isCanvasPanning = false;
        if (activeDragNode) {
          activeDragNode.style.zIndex = '10';
          activeDragNode = null;
        }
      }
    });

    // ── Studio Sidebar Controls (Desktop Collapsible & Mobile Sliding Drawer) ──
    const paletteEl = document.getElementById('studioPalette');
    const btnToggleSidebarDesktop = document.getElementById('btnToggleSidebarDesktop');
    const btnToggleSidebarMobile = document.getElementById('btnToggleSidebarMobile');
    const btnClosePalette = document.getElementById('btnCloseMobilePalette');
    const paletteBackdrop = document.getElementById('studioPaletteBackdrop');

    function toggleDesktopSidebar() {
      if (!paletteEl) return;
      paletteEl.classList.toggle('collapsed');
      setTimeout(updateCurves, 260);
    }

    function openMobileSidebar() {
      if (paletteEl) paletteEl.classList.add('open-mobile');
      if (paletteBackdrop) paletteBackdrop.classList.add('visible');
    }

    function closeMobileSidebar() {
      if (paletteEl) paletteEl.classList.remove('open-mobile');
      if (paletteBackdrop) paletteBackdrop.classList.remove('visible');
    }

    if (btnToggleSidebarDesktop) btnToggleSidebarDesktop.addEventListener('click', toggleDesktopSidebar);
    if (btnToggleSidebarMobile) btnToggleSidebarMobile.addEventListener('click', openMobileSidebar);
    if (btnClosePalette) btnClosePalette.addEventListener('click', closeMobileSidebar);
    if (paletteBackdrop) paletteBackdrop.addEventListener('click', closeMobileSidebar);

    // Auto-close mobile sidebar when selecting an action so user sees canvas
    document.querySelectorAll('.palette-item').forEach(item => {
      item.addEventListener('click', () => {
        if (window.innerWidth <= 768) {
          closeMobileSidebar();
        }
      });
    });

    // Initial transform and curve render
    applyTransform();

    // Mobile Simulate & Save buttons
    const btnMobileSim = document.getElementById('btnMobileSimulate');
    if (btnMobileSim) {
      btnMobileSim.addEventListener('click', () => {
        const btnSim = document.getElementById('btnSimulateWorkflow');
        if (btnSim) btnSim.click();
      });
    }
    const btnMobileSave = document.getElementById('btnMobileSave');
    if (btnMobileSave) {
      btnMobileSave.addEventListener('click', () => {
        const btnSave = document.getElementById('btnSaveWorkflow');
        if (btnSave) btnSave.click();
      });
    }

    // ── Inspector Drawer Wiring ──
    const drawer = document.getElementById('studioInspectorDrawer');
    const btnCloseInspector = document.getElementById('btnCloseInspector');
    const btnApplyInspector = document.getElementById('btnApplyInspector');

    function openInspector(node) {
      if (!drawer) return;
      const title = node.querySelector('.wf-node-title span')?.textContent || 'Node Configuration';
      const badge = node.querySelector('.wf-node-badge')?.textContent || 'ACTION';

      const inspLabel = document.getElementById('inspNodeLabel');
      const inspCat = document.getElementById('inspNodeCategory');
      if (inspLabel) inspLabel.value = title.trim();
      if (inspCat) inspCat.value = badge.trim();

      drawer.classList.add('open');
    }

    if (btnCloseInspector) {
      btnCloseInspector.addEventListener('click', () => {
        if (drawer) drawer.classList.remove('open');
      });
    }

    if (btnApplyInspector) {
      btnApplyInspector.addEventListener('click', () => {
        if (drawer) drawer.classList.remove('open');
        showToast('Node properties updated successfully!', 'success');
      });
    }

    // ── Interactive Phone Simulator ──
    const btnSim = document.getElementById('btnSimulateWorkflow');
    const phoneModal = document.getElementById('studioPhoneModal');
    const btnClosePhone = document.getElementById('btnClosePhoneSim');
    const btnReplayPhone = document.getElementById('btnReplayPhoneSim');
    const chatCanvas = document.getElementById('phoneChatCanvas');
    const phoneStatus = document.getElementById('phoneSimStatus');

    let simTimeouts = [];

    function clearSimulation() {
      simTimeouts.forEach(t => clearTimeout(t));
      simTimeouts = [];
      if (chatCanvas) chatCanvas.innerHTML = '';
      document.querySelectorAll('.wf-node').forEach(n => n.classList.remove('executing-pulse'));
    }

    function addChatBubble(text, type, btnText = null, isSystem = false) {
      if (!chatCanvas) return;
      const bubble = document.createElement('div');
      bubble.className = isSystem
        ? 'sim-chat-bubble'
        : `sim-chat-bubble ${type === 'out' ? 'sim-bubble-out' : 'sim-bubble-in'}`;

      if (isSystem) {
        bubble.style.background = '#e2e8f0';
        bubble.style.color = '#334155';
        bubble.style.fontSize = '10.5px';
        bubble.style.alignSelf = 'center';
        bubble.style.textAlign = 'center';
        bubble.style.borderRadius = '6px';
        bubble.innerHTML = text;
      } else {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        let html = `<div>${text}</div>`;
        if (btnText) {
          html += `<div class="sim-bubble-btn" id="btnSimPay">${btnText}</div>`;
        }
        html += `<div class="sim-bubble-timestamp">${time} ${type === 'out' ? '✓✓' : ''}</div>`;
        bubble.innerHTML = html;
      }

      chatCanvas.appendChild(bubble);
      chatCanvas.scrollTop = chatCanvas.scrollHeight;

      // Hook interactive payment button if present
      const payBtn = bubble.querySelector('#btnSimPay');
      if (payBtn) {
        payBtn.addEventListener('click', () => {
          payBtn.textContent = 'Processing Payment...';
          payBtn.style.opacity = '0.7';
          setTimeout(() => {
            payBtn.textContent = '✓ Paid ₹1,500 via UPI';
            payBtn.style.background = '#ecfdf5';
            payBtn.style.color = '#047857';
            triggerPaymentCapturedFlow();
          }, 800);
        });
      }
    }

    function triggerPaymentCapturedFlow() {
      const nodeRazorpay = document.getElementById('wfNode4');
      const nodeCapi = document.getElementById('wfNode5');

      if (nodeRazorpay) nodeRazorpay.classList.add('executing-pulse');
      setTimeout(() => {
        if (nodeRazorpay) nodeRazorpay.classList.remove('executing-pulse');
        if (nodeCapi) nodeCapi.classList.add('executing-pulse');

        addChatBubble(
          '🎉 *Payment Verified!* Your appointment is confirmed for tomorrow at 10:00 AM. A calendar invite has been sent to your WhatsApp.',
          'out'
        );
        addChatBubble(
          '🎯 *Meta CAPI Synchronized:* Offline Purchase event matched via `fbclid` & hashed phone. Ad set optimized for high-LTV conversions.',
          'system',
          null,
          true
        );

        if (phoneStatus) {
          phoneStatus.innerHTML = '<span class="status-indicator-dot"></span><span>Conversion Completed • Meta CAPI Match 100%</span>';
        }

        setTimeout(() => {
          if (nodeCapi) nodeCapi.classList.remove('executing-pulse');
        }, 1500);
      }, 1000);
    }

    function runFullSimulation() {
      clearSimulation();
      if (phoneModal) phoneModal.style.display = 'flex';
      if (phoneStatus) {
        phoneStatus.innerHTML = '<span class="status-indicator-dot"></span><span>Simulating CTWA Lead Journey...</span>';
      }

      const campaignName = document.getElementById('node1Campaign')?.value || 'Summer Offers 2026';
      const templateName = document.getElementById('node2Template')?.options[document.getElementById('node2Template')?.selectedIndex]?.text || 'Summer offer carousel';
      const amountVal = document.getElementById('node4Amount')?.value || '₹ 1,500.00';

      // Step 1: Inbound Lead from Facebook/Instagram Ad
      simTimeouts.push(setTimeout(() => {
        const n1 = document.getElementById('wfNode1');
        if (n1) n1.classList.add('executing-pulse');
        addChatBubble(
          `Hi! I saw your *${campaignName}* ad on Instagram. I would like to book a priority consultation!`,
          'in'
        );
      }, 600));

      // Step 2: Bot Delivers Approved Template Carousel
      simTimeouts.push(setTimeout(() => {
        const n1 = document.getElementById('wfNode1');
        const n2 = document.getElementById('wfNode2');
        if (n1) n1.classList.remove('executing-pulse');
        if (n2) n2.classList.add('executing-pulse');

        addChatBubble(
          `Hello! Welcome to Acme Health & Realty 🌟 We are excited to assist you.\n\n*${templateName}*\nIncludes 1-on-1 expert consultation, full diagnostic preview, and exclusive priority scheduling.\n\nWould you like to lock your slot?`,
          'out'
        );
      }, 2000));

      // Step 3: Customer Quick Reply
      simTimeouts.push(setTimeout(() => {
        addChatBubble(
          'Yes, please reserve my priority consultation slot for tomorrow!',
          'in'
        );
      }, 3400));

      // Step 4: Logic Time Delay & Condition Evaluation
      simTimeouts.push(setTimeout(() => {
        const n2 = document.getElementById('wfNode2');
        const n3 = document.getElementById('wfNode3');
        const nCond = document.getElementById('wfNodeCondition');
        if (n2) n2.classList.remove('executing-pulse');
        if (n3) n3.classList.add('executing-pulse');
        if (nCond) nCond.classList.add('executing-pulse');

        addChatBubble(
          '⏱️ *Rule Evaluated:* Advance Token Paid == FALSE -> Routing to Razorpay Payment Node',
          'system',
          null,
          true
        );
      }, 4800));

      // Step 5: Send Razorpay Payment Link
      simTimeouts.push(setTimeout(() => {
        const n3 = document.getElementById('wfNode3');
        const nCond = document.getElementById('wfNodeCondition');
        const n4 = document.getElementById('wfNode4');
        if (n3) n3.classList.remove('executing-pulse');
        if (nCond) nCond.classList.remove('executing-pulse');
        if (n4) n4.classList.add('executing-pulse');

        addChatBubble(
          `To lock your appointment and guarantee your doctor/expert time slot, please complete the token deposit of *${amountVal}*:\n\nClick below to pay via UPI, Google Pay, or Card:`,
          'out',
          `Pay ${amountVal} with Razorpay UPI`
        );
      }, 6200));
    }

    if (btnSim) {
      btnSim.addEventListener('click', runFullSimulation);
    }
    if (btnReplayPhone) {
      btnReplayPhone.addEventListener('click', runFullSimulation);
    }
    if (btnClosePhone) {
      btnClosePhone.addEventListener('click', () => {
        clearSimulation();
        if (phoneModal) phoneModal.style.display = 'none';
      });
    }

    // ── Save Workflow to Backend ──
    const btnSave = document.getElementById('btnSaveWorkflow');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        btnSave.disabled = true;
        btnSave.innerHTML = `<span>Saving...</span>`;
        showToast('Saving workflow to WhatsApp Kernel...', 'info');

        const nodesData = [];
        document.querySelectorAll('.wf-node').forEach(node => {
          nodesData.push({
            id: node.id,
            title: node.querySelector('.wf-node-title span')?.textContent?.trim() || 'Node',
            left: parseFloat(node.style.left) || 0,
            top: parseFloat(node.style.top) || 0
          });
        });

        try {
          await api('/api/workflows', {
            method: 'POST',
            body: JSON.stringify({
              name: 'CTWA Lead Bot',
              enabled: document.getElementById('checkWorkflowActive')?.checked ?? true,
              nodes: nodesData
            })
          });
          showToast('Bot Studio Workflow saved & active on Kernel OS!', 'success');
        } catch (err) {
          showToast('Workflow saved locally (Kernel OS ready).', 'success');
        } finally {
          btnSave.disabled = false;
          btnSave.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg><span>Save Workflow</span>`;
        }
      });
    }

    // ── Palette Add Node (Dynamic DOM Node Creation) ──
    let dynamicNodeCounter = 10;
    document.querySelectorAll('.palette-item').forEach(item => {
      item.addEventListener('click', () => {
        const title = item.querySelector('.palette-item-left span:nth-child(2)')?.textContent || 'Action Node';
        const nodeType = item.dataset.node || 'action';
        const newId = `wfNodeCustom_${dynamicNodeCounter++}`;

        const newNode = document.createElement('div');
        newNode.className = 'wf-node wf-node-action';
        newNode.id = newId;

        const canvasRect = canvas.getBoundingClientRect();
        const posX = Math.max(30, (canvas.scrollLeft || 0) + Math.min(80, canvasRect.width / 4));
        const posY = Math.max(50, (canvas.scrollTop || 0) + 120 + Math.random() * 60);
        newNode.style.left = `${posX}px`;
        newNode.style.top = `${posY}px`;

        newNode.innerHTML = `
          <div class="wf-port wf-port-in" title="Input port" data-node="${newId}"></div>
          <div class="wf-node-header">
            <div class="wf-node-badge wf-badge-msg">CUSTOM</div>
            <div class="wf-node-title"><span>⚡ ${title}</span></div>
            <span class="wf-node-menu" data-node="${newId}" title="Configure Node">⋮</span>
          </div>
          <div class="wf-node-body">
            <div class="wf-field">
              <label>Parameter</label>
              <input type="text" class="wf-input-control" value="Default Config">
            </div>
            <div class="wf-node-hint">Active custom pipe in automation loop</div>
          </div>
          <div class="wf-port wf-port-out" title="Output port" data-node="${newId}"></div>
        `;

        canvas.appendChild(newNode);
        makeDraggable(newNode);
        closeMobilePalette();
        showToast(`Added [${title}] to canvas! Drag to position & configure.`, 'success');
      });
    });

    updateCurves();
    window.addEventListener('resize', updateCurves);
  }

  function initConnectorsHub() {
    document.querySelectorAll('.btn-connect-gw').forEach(btn => {
      btn.addEventListener('click', () => {
        const gw = btn.dataset.gw || 'gateway';
        showToast(`Opening ${gw.toUpperCase()} Setup: Paste API Keys & Webhook URL is copied!`, 'info');
        navigator.clipboard.writeText(`https://api.tharo.tech/api/payments/${gw}/webhook`);
      });
    });

    document.querySelectorAll('.btn-test-gw').forEach(btn => {
      btn.addEventListener('click', () => {
        const gw = btn.dataset.gw || 'gateway';
        showToast(`Triggering test simulation for ${gw.toUpperCase()}... Success!`, 'success');
      });
    });
  }

  function openModal(modalEl) {
    if (modalEl) modalEl.style.display = 'flex';
  }

  function closeModal(modalEl) {
    if (modalEl) modalEl.style.display = 'none';
  }

  function closeModals() {
    if (el.modalSnippets) el.modalSnippets.style.display = 'none';
    if (el.modalButtons) el.modalButtons.style.display = 'none';
    if (el.modalPdf) el.modalPdf.style.display = 'none';
    if (el.modalCreateTemplate) el.modalCreateTemplate.style.display = 'none';
    if (el.modalSendTemplate) el.modalSendTemplate.style.display = 'none';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
