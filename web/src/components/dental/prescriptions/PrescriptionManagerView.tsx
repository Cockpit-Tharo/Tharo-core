'use client';

import React, { useState } from 'react';
import { DentalPrescription, DentalPrescriptionItem, DentalPatientEMR } from '@/types/dental';
import {
  FileText,
  Plus,
  Printer,
  Share2,
  AlertTriangle,
  CheckCircle2,
  Stethoscope,
  Trash2,
  RefreshCw,
  Search,
  Pill,
  Sparkles,
  X
} from 'lucide-react';

interface PrescriptionManagerViewProps {
  prescriptions: DentalPrescription[];
  patients: DentalPatientEMR[];
  clinicName?: string;
  loading?: boolean;
  onRefresh?: () => void;
  onCreatePrescription: (payload: any) => Promise<boolean>;
}

// Common Indian Dental Drug Presets
const DENTAL_DRUG_PRESETS: Array<{
  label: string;
  item: DentalPrescriptionItem;
  isPenicillin: boolean;
}> = [
  {
    label: 'Augmentin 625mg',
    item: {
      medicineName: 'Augmentin 625mg Tab',
      genericComposition: 'Amoxicillin 500mg + Clavulanic Acid 125mg',
      dosage: '1 Tab TID (Every 8h)',
      duration: '5 Days',
      instructions: 'Take after meals. Complete full 5-day course.'
    },
    isPenicillin: true
  },
  {
    label: 'Zerodol-SP',
    item: {
      medicineName: 'Zerodol-SP Tab',
      genericComposition: 'Aceclofenac 100mg + Paracetamol 325mg + Serratiopeptidase 15mg',
      dosage: '1 Tab BID (Morning & Night)',
      duration: '3 Days',
      instructions: 'Take strictly after food for pain and anti-inflammatory relief.'
    },
    isPenicillin: false
  },
  {
    label: 'Pantocid 40mg',
    item: {
      medicineName: 'Pantocid 40mg Cap',
      genericComposition: 'Pantoprazole 40mg',
      dosage: '1 Cap OD (Morning)',
      duration: '5 Days',
      instructions: 'Take 30 minutes before breakfast on an empty stomach.'
    },
    isPenicillin: false
  },
  {
    label: 'Clohex Plus Mouthwash',
    item: {
      medicineName: 'Clohex Plus 0.2% Oral Rinse',
      genericComposition: 'Chlorhexidine Gluconate 0.2%',
      dosage: '10ml Rinse BID',
      duration: '14 Days',
      instructions: 'Swish vigorously for 60 seconds after brushing, do not swallow or rinse with water for 30 mins.'
    },
    isPenicillin: false
  },
  {
    label: 'Dalacin C 300mg (Penicillin Safe)',
    item: {
      medicineName: 'Dalacin C 300mg Cap',
      genericComposition: 'Clindamycin Hydrochloride 300mg',
      dosage: '1 Cap TID (Every 8h)',
      duration: '5 Days',
      instructions: 'Safe alternative for penicillin-allergic patients. Take with a full glass of water.'
    },
    isPenicillin: false
  },
  {
    label: 'Flagyl 400mg',
    item: {
      medicineName: 'Flagyl 400mg Tab',
      genericComposition: 'Metronidazole 400mg',
      dosage: '1 Tab TID',
      duration: '5 Days',
      instructions: 'For deep periodontal or anaerobic infection. Strictly avoid alcohol.'
    },
    isPenicillin: false
  }
];

export const PrescriptionManagerView: React.FC<PrescriptionManagerViewProps> = ({
  prescriptions,
  patients,
  clinicName = 'ABC Dental Clinic & Implant Centre',
  loading = false,
  onRefresh,
  onCreatePrescription
}) => {
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [viewingRx, setViewingRx] = useState<DentalPrescription | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Form State
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(patients[0]?.customerId || '');
  const [selectedDoctor, setSelectedDoctor] = useState<{ id: string; name: string; regNo: string }>({
    id: 'doc_manoj',
    name: 'Dr. Manoj BDS, MDS (Conservative Dentistry)',
    regNo: 'KDC-14892-A'
  });
  const [diagnosis, setDiagnosis] = useState('Acute Irreversible Pulpitis');
  const [clinicalFindings, setClinicalFindings] = useState('Deep occlusal caries with severe lingering thermal sensitivity.');
  const [rxItems, setRxItems] = useState<DentalPrescriptionItem[]>([
    DENTAL_DRUG_PRESETS[0].item,
    DENTAL_DRUG_PRESETS[1].item,
    DENTAL_DRUG_PRESETS[2].item
  ]);
  const [overrideAllergy, setOverrideAllergy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [contraindicationError, setContraindicationError] = useState<string | null>(null);

  // Selected Patient Details
  const selectedPatient = patients.find(p => p.customerId === selectedCustomerId) || patients[0];
  const hasPenicillinAllergy = selectedPatient?.medicalAlerts.some(a =>
    a.toLowerCase().includes('penicillin')
  ) || false;

  const hasPenicillinItem = rxItems.some(i => {
    const med = i.medicineName.toLowerCase();
    const gen = (i.genericComposition || '').toLowerCase();
    return med.includes('amox') || med.includes('augmentin') || gen.includes('amoxicillin');
  });

  const showAllergyWarning = hasPenicillinAllergy && hasPenicillinItem;

  const handleAddPreset = (preset: typeof DENTAL_DRUG_PRESETS[0]) => {
    // Avoid exact duplicate
    if (!rxItems.some(i => i.medicineName === preset.item.medicineName)) {
      setRxItems([...rxItems, { ...preset.item }]);
    }
  };

  const handleRemoveItem = (index: number) => {
    setRxItems(rxItems.filter((_, idx) => idx !== index));
  };

  const handleSavePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    if (rxItems.length === 0) {
      alert('Please add at least one medication to the prescription.');
      return;
    }

    setSubmitting(true);
    setContraindicationError(null);
    try {
      const payload = {
        branchId: 'branch_calicut',
        customerId: selectedPatient.customerId,
        patientName: selectedPatient.name,
        patientPhone: selectedPatient.phone,
        patientAge: selectedPatient.age,
        patientGender: selectedPatient.gender,
        doctorId: selectedDoctor.id,
        doctorName: selectedDoctor.name,
        doctorRegNo: selectedDoctor.regNo,
        diagnosis,
        clinicalFindings,
        items: rxItems,
        allergiesNoted: selectedPatient.medicalAlerts || [],
        overrideAllergyWarning: overrideAllergy
      };

      const success = await onCreatePrescription(payload);
      if (success) {
        setIsComposerOpen(false);
      }
    } catch (err: any) {
      if (err?.code === 'PENICILLIN_ALLERGY_WARNING' || err?.message?.includes('Penicillin')) {
        setContraindicationError(err.message || 'CONTRAINDICATION: Patient has Penicillin Allergy.');
      } else {
        alert(err.message || 'Failed to save prescription');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filteredPrescriptions = prescriptions.filter(p =>
    p.patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.diagnosis.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.patientPhone.includes(searchQuery)
  );

  return (
    <div className="space-y-4">
      {/* ── HEADER STRIP ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Pill className="w-4 h-4 text-teal-600" />
            <span>Dental E-Prescriptions & Clinical Rx</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {filteredPrescriptions.length} Records
            </span>
          </h3>
          <p className="text-xs text-slate-400">
            Penicillin allergy cross-checks, standard Indian dental pharmacopeia, and printable / WhatsApp Rx slips.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-600 hover:text-slate-900 transition cursor-pointer"
              title="Refresh Prescriptions"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search Rx by patient, diagnosis..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 rounded-xl focus:outline-none focus:border-teal-500 w-52 sm:w-60"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsComposerOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Write New Rx</span>
          </button>
        </div>
      </div>

      {/* ── PRESCRIPTIONS TABLE ── */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Patient Name & Phone</th>
                <th className="py-3 px-4">Consultant Doctor</th>
                <th className="py-3 px-4">Diagnosis & Chief Complaint</th>
                <th className="py-3 px-4">Prescribed Medicines</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPrescriptions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No prescriptions found. Click "+ Write New Rx" to create one.
                  </td>
                </tr>
              ) : (
                filteredPrescriptions.map(rx => (
                  <tr
                    key={rx._id || `${rx.customerId}-${rx.date}`}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition"
                  >
                    <td className="py-3 px-4 font-mono text-slate-500 text-[11px] whitespace-nowrap">
                      {new Date(rx.date).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{rx.patientName}</div>
                      <div className="text-[11px] font-mono text-slate-400">{rx.patientPhone}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{rx.doctorName}</div>
                      <div className="text-[10px] text-teal-600 font-mono">Reg: {rx.doctorRegNo}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">{rx.diagnosis}</div>
                      {rx.clinicalFindings && (
                        <div className="text-[11px] text-slate-400 truncate max-w-xs">{rx.clinicalFindings}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {rx.items.map((item, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                          >
                            {item.medicineName.split(' ')[0]} ({item.dosage})
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingRx(rx)}
                          className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900 text-teal-700 dark:text-teal-300 font-bold text-[10.5px] border border-teal-200 dark:border-teal-800 flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>View & Print</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── MODAL 1: WRITE NEW PRESCRIPTION COMPOSER ── */}
      {isComposerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 border border-teal-200 dark:border-teal-800">
                  <Pill className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Compose Dental E-Prescription (Rx)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Indian dental drug formulas with automatic allergy cross-check guard.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePrescription} className="space-y-4 text-xs">
              {/* Patient Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Select Patient
                  </label>
                  <select
                    value={selectedCustomerId}
                    onChange={e => setSelectedCustomerId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  >
                    {patients.map(p => (
                      <option key={p.customerId} value={p.customerId}>
                        {p.name} ({p.phone}) {p.medicalAlerts.length > 0 ? `[Alert: ${p.medicalAlerts.join(', ')}]` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Consultant Dentist
                  </label>
                  <select
                    value={selectedDoctor.id}
                    onChange={e => {
                      if (e.target.value === 'doc_manoj') {
                        setSelectedDoctor({
                          id: 'doc_manoj',
                          name: 'Dr. Manoj BDS, MDS (Endodontist)',
                          regNo: 'KDC-14892-A'
                        });
                      } else if (e.target.value === 'doc_priya') {
                        setSelectedDoctor({
                          id: 'doc_priya',
                          name: 'Dr. Priya BDS (Implantologist)',
                          regNo: 'KDC-18291-B'
                        });
                      } else {
                        setSelectedDoctor({
                          id: 'doc_suresh',
                          name: 'Dr. Suresh BDS, MDS (Orthodontist)',
                          regNo: 'KDC-11029-A'
                        });
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  >
                    <option value="doc_manoj">Dr. Manoj BDS, MDS (Reg: KDC-14892-A)</option>
                    <option value="doc_priya">Dr. Priya BDS (Reg: KDC-18291-B)</option>
                    <option value="doc_suresh">Dr. Suresh BDS, MDS (Reg: KDC-11029-A)</option>
                  </select>
                </div>
              </div>

              {/* Patient Medical Alerts Banner */}
              {selectedPatient && selectedPatient.medicalAlerts.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-bold text-amber-900 dark:text-amber-200 text-xs">
                      Documented Medical Alerts: {selectedPatient.medicalAlerts.join(', ')}
                    </span>
                  </div>
                  {hasPenicillinAllergy && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white uppercase">
                      Penicillin Allergy
                    </span>
                  )}
                </div>
              )}

              {/* Diagnosis & Findings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Diagnosis / Clinical Indication
                  </label>
                  <input
                    type="text"
                    required
                    value={diagnosis}
                    onChange={e => setDiagnosis(e.target.value)}
                    placeholder="e.g. Acute Irreversible Pulpitis #36"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Clinical Examination / Findings
                  </label>
                  <input
                    type="text"
                    value={clinicalFindings}
                    onChange={e => setClinicalFindings(e.target.value)}
                    placeholder="e.g. Tenderness on vertical percussion, disto-occlusal cavity"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Quick Drug Preset Buttons */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  <span>Standard Indian Dental Drug Presets (Click to Add)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DENTAL_DRUG_PRESETS.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleAddPreset(preset)}
                      className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-[11px] border border-slate-200 dark:border-slate-700 transition cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3 text-teal-600" />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Prescribed Items Table */}
              <div className="space-y-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                  Prescription Items ({rxItems.length})
                </label>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {rxItems.map((item, idx) => {
                    const isPenItem =
                      item.medicineName.toLowerCase().includes('amox') ||
                      item.medicineName.toLowerCase().includes('augmentin');
                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          isPenItem && hasPenicillinAllergy
                            ? 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-300 dark:border-rose-900'
                            : 'bg-slate-50/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>{item.medicineName}</span>
                            {isPenItem && hasPenicillinAllergy && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-600 text-white flex items-center gap-1">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                CONTRAINDICATED
                              </span>
                            )}
                          </div>
                          {item.genericComposition && (
                            <div className="text-[10.5px] text-slate-400 font-mono">
                              {item.genericComposition}
                            </div>
                          )}
                          <div className="text-[11px] text-teal-700 dark:text-teal-300">
                            {item.dosage} • {item.duration} •{' '}
                            <span className="text-slate-500">{item.instructions}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 self-end sm:self-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Penicillin Allergy Contraindication Alert Guard */}
              {showAllergyWarning && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border-2 border-rose-500 dark:border-rose-700 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-black text-rose-800 dark:text-rose-200 text-xs uppercase tracking-wide">
                        Severe Clinical Contraindication Detected
                      </div>
                      <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5">
                        Patient has a recorded <strong>Penicillin Allergy</strong>. Prescribing Augmentin or Amoxicillin
                        risks acute anaphylaxis.
                      </p>
                      <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 mt-1">
                        Recommended safe alternative: <strong>Dalacin C 300mg (Clindamycin)</strong> or{' '}
                        <strong>Erythromycin 500mg</strong>.
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 pt-1 border-t border-rose-200 dark:border-rose-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideAllergy}
                      onChange={e => setOverrideAllergy(e.target.checked)}
                      className="rounded text-rose-600 focus:ring-rose-500"
                    />
                    <span className="text-[11px] font-bold text-rose-900 dark:text-rose-200">
                      I acknowledge the allergy risk and require clinical override under my KDC registration.
                    </span>
                  </label>
                </div>
              )}

              {contraindicationError && (
                <div className="p-3 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 text-xs font-bold">
                  {contraindicationError}
                </div>
              )}

              {/* Form Buttons */}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:bg-slate-100 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || (showAllergyWarning && !overrideAllergy)}
                  className={`px-5 py-2 rounded-xl font-bold text-xs shadow-xs text-white ${
                    showAllergyWarning && !overrideAllergy
                      ? 'bg-slate-400 cursor-not-allowed'
                      : 'bg-teal-600 hover:bg-teal-700 cursor-pointer'
                  }`}
                >
                  {submitting ? 'Saving Rx...' : 'Sign & Issue Prescription'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: VIEW & PRINT OFFICIAL RX SLIP ── */}
      {viewingRx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-8 space-y-6 shadow-2xl text-slate-900 print:p-0 my-8">
            {/* Action Bar */}
            <div className="flex items-center justify-between border-b pb-3 print:hidden">
              <span className="font-bold text-xs text-slate-500">Official Clinical Rx Slip</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Rx</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const text = `*${clinicName}*\n*Prescription for ${viewingRx.patientName}*\nDoctor: ${viewingRx.doctorName}\nDiagnosis: ${viewingRx.diagnosis}\n\n*Medications:*\n${viewingRx.items
                      .map((i, idx) => `${idx + 1}. ${i.medicineName} - ${i.dosage} x ${i.duration} (${i.instructions || ''})`)
                      .join('\n')}`;
                    navigator.clipboard.writeText(text);
                    alert('Copied Prescription summary to clipboard for WhatsApp!');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Copy WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingRx(null)}
                  className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Letterhead Header */}
            <div className="border-b-2 border-teal-700 pb-4 text-center space-y-1">
              <h2 className="text-xl font-black text-teal-800 tracking-tight">{clinicName}</h2>
              <div className="text-xs text-slate-600 font-medium">
                Comprehensive Dental Care • Implantology • Orthodontics • Aesthetic Dentistry
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                Mavoor Road, Calicut, Kerala • Ph: +91 98765 43210
              </div>
            </div>

            {/* Doctor & Patient Info Strip */}
            <div className="grid grid-cols-2 gap-4 text-xs border-b pb-3">
              <div>
                <div className="font-bold text-slate-800">{viewingRx.doctorName}</div>
                <div className="text-[11px] font-mono text-teal-700 font-semibold">
                  Reg No: {viewingRx.doctorRegNo}
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold text-slate-800">
                  Date: {new Date(viewingRx.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Patient: {viewingRx.patientName} ({viewingRx.patientPhone})
                </div>
              </div>
            </div>

            {/* Diagnosis */}
            <div className="text-xs">
              <span className="font-bold text-slate-700">Diagnosis: </span>
              <span className="font-semibold text-slate-900">{viewingRx.diagnosis}</span>
              {viewingRx.clinicalFindings && (
                <div className="text-[11px] text-slate-500 italic mt-0.5">
                  Clinical Findings: {viewingRx.clinicalFindings}
                </div>
              )}
            </div>

            {/* Rx Symbol & Medication Table */}
            <div className="space-y-2">
              <div className="text-2xl font-serif font-black text-teal-800">℞</div>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b text-[11px] font-bold text-slate-500">
                    <th className="py-2">#</th>
                    <th className="py-2">Medicine Name & Formulation</th>
                    <th className="py-2">Dosage</th>
                    <th className="py-2">Duration</th>
                    <th className="py-2">Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingRx.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 font-bold text-slate-400">{idx + 1}</td>
                      <td className="py-2.5">
                        <div className="font-bold text-slate-900">{item.medicineName}</div>
                        {item.genericComposition && (
                          <div className="text-[10px] text-slate-500 font-mono">{item.genericComposition}</div>
                        )}
                      </td>
                      <td className="py-2.5 font-mono font-semibold text-teal-700">{item.dosage}</td>
                      <td className="py-2.5 font-mono">{item.duration}</td>
                      <td className="py-2.5 text-slate-600 text-[11px]">{item.instructions || 'As advised'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Signature Block */}
            <div className="pt-10 flex justify-between items-end text-xs">
              <div className="text-[10px] text-slate-400 italic">
                *Computer-generated digital clinical prescription. Valid across all licensed pharmacies in India.
              </div>
              <div className="text-center">
                <div className="w-36 border-b border-slate-400 mb-1"></div>
                <div className="font-bold text-slate-800">{viewingRx.doctorName.split(' ')[0]} {viewingRx.doctorName.split(' ')[1]}</div>
                <div className="text-[10px] text-slate-500">Authorized Signature & Seal</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PrescriptionManagerView;

