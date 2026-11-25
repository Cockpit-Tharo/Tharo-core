'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Search,
  Plus,
  Filter,
  MapPin,
  Bed,
  Bath,
  Maximize2,
  ShieldCheck,
  CheckCircle,
  Share2,
  Tag,
  Edit2,
  Trash2,
  Sparkles
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateProperty, CountryCode } from '@/types/realEstate';
import { ReConfirmDialog } from '../shared/RealEstatePrimitives';

export const RealEstatePropertiesView: React.FC = () => {
  const [properties, setProperties] = useState<RealEstateProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletePropTarget, setDeletePropTarget] = useState<{
    id: string;
    title: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeletingProp, setIsDeletingProp] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [countryFilter, setCountryFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProp, setEditingProp] = useState<RealEstateProperty | null>(null);

  // Form State
  const [formTitle, setFormTitle] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formCountry, setFormCountry] = useState<CountryCode>('IN');
  const [formCity, setFormCity] = useState('Mumbai');
  const [formCommunity, setFormCommunity] = useState('Bandra Kurla Complex');
  const [formAddress, setFormAddress] = useState('');
  const [formType, setFormType] = useState<RealEstateProperty['propertyType']>('Apartment');
  const [formBedrooms, setFormBedrooms] = useState(3);
  const [formBathrooms, setFormBathrooms] = useState(3);
  const [formBuiltUpArea, setFormBuiltUpArea] = useState(1850);
  const [formPrice, setFormPrice] = useState(45000000);
  const [formPermit, setFormPermit] = useState('');
  const [formFurnishing, setFormFurnishing] = useState<RealEstateProperty['furnishingStatus']>('Semi-Furnished');

  const fetchProperties = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchTerm) params.set('search', searchTerm);
      if (countryFilter !== 'all') params.set('country', countryFilter);
      if (typeFilter !== 'all') params.set('propertyType', typeFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const res = await apiClient(`/api/real-estate/properties?${params.toString()}`);
      if (res?.properties) setProperties(res.properties);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProperties();
  }, [countryFilter, typeFilter, statusFilter]);

  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const pricePerSqFt = Math.round(Number(formPrice) / Number(formBuiltUpArea));
      const payload = {
        title: formTitle,
        propertyCode: formCode || `PROP-${Math.floor(1000 + Math.random() * 9000)}`,
        country: formCountry,
        city: formCity,
        community: formCommunity,
        address: formAddress || `${formCommunity}, ${formCity}`,
        propertyType: formType,
        listingType: 'Sale',
        bedrooms: Number(formBedrooms),
        bathrooms: Number(formBathrooms),
        builtUpAreaSqFt: Number(formBuiltUpArea),
        carpetAreaSqFt: Math.round(Number(formBuiltUpArea) * 0.8),
        price: Number(formPrice),
        currency: formCountry === 'AE' ? 'AED' : 'INR',
        pricePerSqFt,
        status: 'Active',
        images: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80'],
        permitNumber: formPermit || (formCountry === 'AE' ? 'TRAKHEESI-2024-9921' : 'MH-RERA-2024-8891'),
        furnishingStatus: formFurnishing,
        featured: true,
        assignedAgentName: 'Vikram Singhania',
        portalSyndication: { propertyFinder: true, bayut: true, ninetyNineAcres: true }
      };

      if (editingProp) {
        await apiClient(`/api/real-estate/properties/${editingProp._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
      } else {
        await apiClient('/api/real-estate/properties', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }

      setIsModalOpen(false);
      setEditingProp(null);
      fetchProperties();
    } catch (err: any) {
      alert(`Error saving property: ${err.message}`);
    }
  };

  const handleDeleteProperty = (
    prop: RealEstateProperty,
    e?: React.MouseEvent<HTMLElement>
  ) => {
    setDeletePropTarget({
      id: prop._id,
      title: prop.title || 'this property',
      anchorEl: e?.currentTarget ?? null
    });
  };

  const confirmDeleteProperty = async () => {
    if (!deletePropTarget) return;
    setIsDeletingProp(true);
    try {
      await apiClient(`/api/real-estate/properties/${deletePropTarget.id}`, { method: 'DELETE' });
      setDeletePropTarget(null);
      fetchProperties();
    } catch (err: any) {
      alert(`Error deleting property: ${err.message}`);
    } finally {
      setIsDeletingProp(false);
    }
  };

  const openEdit = (prop: RealEstateProperty) => {
    setEditingProp(prop);
    setFormTitle(prop.title);
    setFormCode(prop.propertyCode);
    setFormCountry(prop.country);
    setFormCity(prop.city);
    setFormCommunity(prop.community);
    setFormAddress(prop.address);
    setFormType(prop.propertyType);
    setFormBedrooms(prop.bedrooms);
    setFormBathrooms(prop.bathrooms);
    setFormBuiltUpArea(prop.builtUpAreaSqFt);
    setFormPrice(prop.price);
    setFormPermit(prop.permitNumber || '');
    setFormFurnishing(prop.furnishingStatus);
    setIsModalOpen(true);
  };

  const formatPrice = (val: number, cur: string) => {
    if (cur === 'AED') return `AED ${val.toLocaleString()}`;
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
    return `₹${val.toLocaleString()}`;
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Property Catalog & Syndication Engine
          </h2>
          <p className="text-xs text-slate-500">
            Universal property identity, multi-portal marketing and verified compliance permits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingProp(null);
            setFormTitle('');
            setFormCode(`PROP-${Math.floor(1000 + Math.random() * 9000)}`);
            setFormAddress('');
            setFormPermit('');
            setIsModalOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Property Listing</span>
        </button>
      </div>

      {/* ── FILTERS ── */}
      <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by community, city, or property code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchProperties()}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>

        <select
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          <option value="all">All Jurisdictions</option>
          <option value="IN">India (RERA)</option>
          <option value="AE">Dubai (DLD / Trakheesi)</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          <option value="all">All Types</option>
          <option value="Apartment">Apartment</option>
          <option value="Villa">Villa</option>
          <option value="Penthouse">Penthouse</option>
          <option value="Office">Office</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          <option value="all">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Under Offer">Under Offer</option>
          <option value="Sold">Sold</option>
        </select>
      </div>

      {/* ── PROPERTY CARDS GRID ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {properties.map((prop) => (
          <div
            key={prop._id}
            className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs overflow-hidden flex flex-col justify-between group hover:shadow-md transition"
          >
            <div>
              {/* Image & Badges */}
              <div className="relative h-44 w-full bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src={prop.images[0] || 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80'}
                  alt={prop.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-black/70 text-white backdrop-blur-xs">
                    {prop.propertyType}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-600/90 text-white backdrop-blur-xs">
                    {prop.country === 'AE' ? 'Dubai' : 'India'}
                  </span>
                </div>

                <div className="absolute top-2.5 right-2.5">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    prop.status === 'Active' ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'
                  }`}>
                    {prop.status}
                  </span>
                </div>

                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-white text-[10.5px] bg-black/60 backdrop-blur-xs px-2.5 py-1 rounded-lg">
                  <span className="font-semibold">{prop.propertyCode}</span>
                  {prop.permitNumber && (
                    <span className="flex items-center gap-1 truncate text-slate-200">
                      <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                      {prop.permitNumber}
                    </span>
                  )}
                </div>
              </div>

              {/* Details Body */}
              <div className="p-4 space-y-2">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">
                  {prop.title}
                </h3>

                <p className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">{prop.community}, {prop.city}</span>
                </p>

                <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1">
                    <Bed className="w-3.5 h-3.5 text-slate-400" />
                    <span>{prop.bedrooms} Beds</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Bath className="w-3.5 h-3.5 text-slate-400" />
                    <span>{prop.bathrooms} Baths</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>{prop.builtUpAreaSqFt} sqft</span>
                  </div>
                </div>

                <div className="pt-1 flex items-baseline justify-between">
                  <div>
                    <div className="text-base font-bold text-slate-900 dark:text-white">
                      {formatPrice(prop.price, prop.currency)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {prop.currency} {prop.pricePerSqFt.toLocaleString()} / sqft
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(prop)}
                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                      title="Edit Property"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteProperty(prop, e)}
                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Portal Syndication Footer */}
            <div className="px-4 py-2.5 bg-slate-50/75 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 flex items-center justify-between">
              <span>Syndication:</span>
              <div className="flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
                <span>PropertyFinder · Bayut · 99acres</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── CREATE / EDIT PROPERTY MODAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              {editingProp ? 'Edit Property Listing' : 'Add Property to Catalog'}
            </h3>

            <form onSubmit={handleSaveProperty} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Property Title *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Skyline Lumina 3BHK Residence"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country Jurisdiction
                  </label>
                  <select
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="IN">India (RERA)</option>
                    <option value="AE">Dubai (DLD)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Property Type
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="Apartment">Apartment</option>
                    <option value="Villa">Villa</option>
                    <option value="Townhouse">Townhouse</option>
                    <option value="Penthouse">Penthouse</option>
                    <option value="Office">Office</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    required
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Community / Micro-market
                  </label>
                  <input
                    type="text"
                    required
                    value={formCommunity}
                    onChange={(e) => setFormCommunity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bedrooms
                  </label>
                  <input
                    type="number"
                    value={formBedrooms}
                    onChange={(e) => setFormBedrooms(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bathrooms
                  </label>
                  <input
                    type="number"
                    value={formBathrooms}
                    onChange={(e) => setFormBathrooms(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Built-up (sqft)
                  </label>
                  <input
                    type="number"
                    value={formBuiltUpArea}
                    onChange={(e) => setFormBuiltUpArea(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Price ({formCountry === 'AE' ? 'AED' : 'INR'}) *
                  </label>
                  <input
                    type="number"
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Permit / RERA Number
                  </label>
                  <input
                    type="text"
                    value={formPermit}
                    onChange={(e) => setFormPermit(e.target.value)}
                    placeholder="TRAKHEESI / RERA Reg"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  {editingProp ? 'Update Listing' : 'Publish Property'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReConfirmDialog
        open={Boolean(deletePropTarget)}
        title="Remove Property Listing"
        description={`Remove "${deletePropTarget?.title || 'this property'}" from your active catalog?`}
        confirmLabel="Remove Property"
        destructive
        loading={isDeletingProp}
        anchorEl={deletePropTarget?.anchorEl ?? null}
        onConfirm={confirmDeleteProperty}
        onCancel={() => setDeletePropTarget(null)}
      />
    </div>
  );
};
