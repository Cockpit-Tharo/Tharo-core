# Backup: Working Centered Popup Modals & Bottom Sheets

- **Git Backup Tag**: ackup-salon-centered-modals-20261117 (commit 09c74c)
- **Restore Command**: git checkout backup-salon-centered-modals-20261117 -- web/src/components/salon/schedule/SalonScheduleView.tsx\n
\	sx
      {/* ── MODAL 0: SEND REAL SALON SELF-BOOKING LINK ── */}
      {isQuickDispatchOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0f172a] border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 overflow-y-auto animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Send Booking Link
                </h3>
                <p className="text-[11px] text-slate-500">
                  Send live self-booking link to client via WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickDispatchOpen(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Client Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Priya Sharma"
                    value={quickClientName}
                    onChange={(e) => setQuickClientName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    WhatsApp Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={quickClientPhone}
                    onChange={(e) => setQuickClientPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Pre-select Service (Optional)
                  </label>
                  <select
                    value={quickServiceId}
                    onChange={(e) => setQuickServiceId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="">Any Service</option>
                    {ALL_SALON_SERVICES.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} (₹{s.price})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Pre-select Stylist (Optional)
                  </label>
                  <select
                    value={quickStylistName}
                    onChange={(e) => setQuickStylistName(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="all">Client Chooses Stylist</option>
                    {stylists.map(s => (
                      <option key={s.id} value={s.name} disabled={s.status === 'off_duty'}>
                        {s.name}{s.status === 'off_duty' ? ' (Absent)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Booking Link Preview
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(getPublicBookingUrl());
                          showToast('Booking link copied to clipboard!');
                        } catch {}
                      }}
                      className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                    <a
                      href={getPublicBookingUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10.5px] font-semibold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open</span>
                    </a>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400 break-all select-all">
                  {getPublicBookingUrl()}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsQuickDispatchOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendBookingLink}
                  disabled={isSendingLink}
                  className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white dark:bg-white dark:text-slate-900 text-xs font-bold transition flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {isSendingLink ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Send Link</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 1: NEW SALON APPOINTMENT (Clean, Monochrome, All Services Visible, Live Availability Grid) ── */}
      {isBookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0f172a] border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Book Appointment
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select service, stylist, and an available time slot
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBookingModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBooking} className="p-4 space-y-4 text-xs overflow-y-auto">
              {/* Client Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Priya Sharma"
                    value={bookingForm.clientName}
                    onChange={e => setBookingForm({ ...bookingForm, clientName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-slate-500 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={bookingForm.clientPhone}
                    onChange={e => setBookingForm({ ...bookingForm, clientPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-slate-500 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* FIELD: Services (Every service visible from basic haircutting onward) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Services *
                  </label>
                  <span className="text-[10px] text-slate-400">
                    Duration: {bookingForm.durationMinutes} mins
                  </span>
                </div>
                <select
                  value={bookingForm.serviceId}
                  onChange={e => {
                    const srv = ALL_SALON_SERVICES.find(s => s.id === e.target.value);
                    if (srv) {
                      setBookingForm({
                        ...bookingForm,
                        serviceId: srv.id,
                        serviceName: srv.name,
                        price: srv.price,
                        durationMinutes: srv.durationMinutes,
                        stylistName: srv.recommendedStylist
                      });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  {SERVICE_GROUPS.map(group => (
                    <optgroup key={group} label={group} className="font-bold text-slate-700 dark:text-slate-300">
                      {ALL_SALON_SERVICES.filter(s => s.category === group).map(s => (
                        <option key={s.id} value={s.id} className="font-normal text-slate-800 dark:text-slate-200">
                          {s.name} - ₹{s.price} ({s.durationMinutes} mins)
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {/* FIELD: Stylist (Named stylists only) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Stylist *
                  </label>
                  <span className="text-[10px] text-slate-400">
                    Matches service specialty
                  </span>
                </div>
                <select
                  value={bookingForm.stylistName}
                  onChange={e => setBookingForm({ ...bookingForm, stylistName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  {stylists.map(s => (
                    <option key={s.id} value={s.name} disabled={s.status === 'off_duty'}>
                      {s.name} ({s.specialty}){s.status === 'off_duty' ? ' · Absent' : s.status === 'in_chair' ? ' · On Chair' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date & Quick Switchers */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Date *
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBookingForm({ ...bookingForm, date: toLocalIsoDate(new Date()) });
                      }}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tmrw = new Date();
                        tmrw.setDate(tmrw.getDate() + 1);
                        setBookingForm({ ...bookingForm, date: toLocalIsoDate(tmrw) });
                      }}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    >
                      Tomorrow
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={bookingForm.date}
                  onChange={e => setBookingForm({ ...bookingForm, date: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none font-mono"
                />
              </div>

              {/* LIVE TIME SLOT AVAILABILITY: Available slots normal, busy slots in low colour */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Time Slot *
                  </label>
                  <span className="text-[10px] text-slate-400">
                    Busy slots shown in low colour
                  </span>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                  {OPERATING_HOURS.map(hour => {
                    const timeStr = `${String(hour).padStart(2, '0')}:00`;
                    const isBusy = checkSlotBusy(hour, bookingForm.stylistName, bookingForm.date);
                    const isSelected = bookingForm.timeStr === timeStr;

                    if (isBusy) {
                      // Low colour, disabled style as requested by user
                      return (
                        <div
                          key={hour}
                          title={`${bookingForm.stylistName} is already booked at ${timeStr}`}
                          className="py-1.5 px-2 rounded-lg text-center text-[10.5px] font-mono border border-slate-200/50 dark:border-slate-800/50 bg-slate-100/60 dark:bg-slate-800/30 text-slate-400/70 dark:text-slate-600 line-through select-none cursor-not-allowed"
                        >
                          {timeStr}
                        </div>
                      );
                    }

                    // Available slot (normal clickable style)
                    return (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => setBookingForm({ ...bookingForm, timeStr })}
                        className={`py-1.5 px-2 rounded-lg text-center text-[10.5px] font-mono font-semibold transition cursor-pointer border ${
                          isSelected
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 shadow-2xs'
                            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {timeStr}
                      </button>
                    );
                  })}
                </div>

                <p className="text-[10px] text-slate-400 mt-1.5">
                  Selected: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{bookingForm.timeStr}</span> with {bookingForm.stylistName} on {bookingForm.date}
                </p>
              </div>

              {/* Notes */}
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Styling Notes / Preferences
                </label>
                <input
                  type="text"
                  placeholder="Notes, formula, scalp sensitivity..."
                  value={bookingForm.notes}
                  onChange={e => setBookingForm({ ...bookingForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              {/* Modal Footer */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs">
                  <span className="text-slate-400">Total: </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    ₹{bookingForm.price}
                  </span>
                  <span className="text-slate-400 text-[10px]"> ({bookingForm.durationMinutes} mins)</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBookingModalOpen(false)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer active:scale-95"
                  >
                    Confirm Appointment
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: APPOINTMENT DETAILS ── */}
      {selectedAppointment && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0f172a] border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">
                  Appointment Details
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {selectedAppointment.clientName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAppointment(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto">
              {/* Service Info Card */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Service</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedAppointment.serviceName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Stylist</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedAppointment.stylistName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Scheduled Time</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatTimeDisplay(selectedAppointment.scheduledTime)} ({selectedAppointment.durationMinutes} mins)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Service Fee</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">₹{selectedAppointment.price}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Client Phone</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{selectedAppointment.clientPhone}</span>
                </div>
                {selectedAppointment.notes && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Notes</span>
                    <p className="text-slate-700 dark:text-slate-300 text-[11px] mt-0.5">"{selectedAppointment.notes}"</p>
                  </div>
                )}
              </div>

              {/* Change Stylist Selector */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 text-xs">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Change Stylist
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={assignStylistVal}
                    onChange={e => setAssignStylistVal(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    {stylists.map(s => (
                      <option key={s.id} value={s.name}>
                        {s.name} ({s.specialty})
                      </option>
                    ))}
                  </select>
                  {assignStylistVal && assignStylistVal !== selectedAppointment.stylistName && (
                    <button
                      type="button"
                      onClick={() => handleReassignStylist(selectedAppointment._id, assignStylistVal)}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold text-xs"
                    >
                      Update
                    </button>
                  )}
                </div>
              </div>

              {/* Status Action Buttons */}
              <div className="space-y-2">
                <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">
                  Update Appointment State
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedAppointment._id, 'confirmed')}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                      selectedAppointment.status === 'confirmed'
                        ? 'bg-teal-700 text-white dark:bg-teal-600 border-teal-700 dark:border-teal-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 hover:text-teal-700'
                    }`}
                  >
                    Confirmed
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedAppointment._id, 'in_chair')}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                      selectedAppointment.status === 'in_chair'
                        ? 'bg-teal-700 text-white dark:bg-teal-600 border-teal-700 dark:border-teal-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 hover:text-teal-700'
                    }`}
                  >
                    In Chair
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedAppointment._id, 'completed')}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                      selectedAppointment.status === 'completed'
                        ? 'bg-teal-700 text-white dark:bg-teal-600 border-teal-700 dark:border-teal-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 hover:text-teal-700'
                    }`}
                  >
                    Completed
                  </button>
                </div>
              </div>

              {/* WhatsApp Trigger */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    onNavigateToChats?.(selectedAppointment.clientPhone);
                    setSelectedAppointment(null);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-xs font-semibold transition"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Send WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedAppointment(null)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: SALON WORKING DAYS & HOLIDAYS (Edge-to-Edge Spaceless, Mobile Bottom-Sheet) ── */}
      {isHolidayModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0f172a] border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <CalendarOff className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Working Days & Holidays
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsHolidayModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body: Spaceless Edge-to-Edge Sections */}
            <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800">
              {/* Section 1: Weekly Recurring Off Days */}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Weekly Closed Days
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Regular weekly closure
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Tap any day to toggle regular closure (e.g. salons closed on Mondays):
                </p>
                <div className="grid grid-cols-7 gap-1 pt-0.5">
                  {[
                    { id: 1, label: 'Mon' },
                    { id: 2, label: 'Tue' },
                    { id: 3, label: 'Wed' },
                    { id: 4, label: 'Thu' },
                    { id: 5, label: 'Fri' },
                    { id: 6, label: 'Sat' },
                    { id: 0, label: 'Sun' }
                  ].map(d => {
                    const isActive = weeklyOffDays.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleToggleWeeklyOff(d.id)}
                        className={`h-12 rounded-lg text-xs font-semibold transition cursor-pointer flex flex-col items-center justify-center border ${
                          isActive
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white shadow-2xs'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="font-bold">{d.label}</span>
                        <span className="text-[8.5px] font-mono leading-none mt-1 opacity-80">
                          {isActive ? 'Closed' : 'Open'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Add Custom Holiday Date */}
              <form onSubmit={handleAddCustomHoliday} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Add Specific Holiday Date
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Single date closure
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <input
                      type="date"
                      value={newHolidayDate}
                      onChange={e => setNewHolidayDate(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      placeholder="Holiday name (e.g. Diwali)"
                      value={newHolidayName}
                      onChange={e => setNewHolidayName(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-0.5">
                  <button
                    type="submit"
                    className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white dark:bg-teal-600 dark:hover:bg-teal-700 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Holiday</span>
                  </button>
                </div>
              </form>

              {/* Section 3: List of Configured Specific Holidays */}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Configured Holidays ({holidays.length})
                  </span>
                  <span className="text-[10.5px] text-slate-400">
                    Upcoming dates show cross lines
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                  {holidays.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-400">
                      No custom holidays added
                    </div>
                  ) : (
                    holidays.map(h => (
                      <div
                        key={h.date}
                        className="py-2 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                            {h.date}
                          </span>
                          <span className="font-medium text-slate-900 dark:text-white truncate">
                            {h.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(h.date)}
                          className="p-1 text-slate-400 hover:text-red-500 transition cursor-pointer shrink-0"
                          title={`Delete holiday ${h.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsHolidayModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold transition cursor-pointer shadow-2xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
\\n