import React, { useRef, useState } from 'react';
import { Building2, Upload, X, Check, Globe, Mail, Phone, User } from 'lucide-react';
import { useSafe } from '../../context/SafeContext';
import { compressImageToDataUrl } from '../../lib/imageUtils';

interface CompanyBrandingModalProps {
  onClose: () => void;
}

export const CompanyBrandingModal: React.FC<CompanyBrandingModalProps> = ({ onClose }) => {
  const { settings, profile, updateSettings, pushToast } = useSafe();
  const fileRef = useRef<HTMLInputElement>(null);

  const [ownerName, setOwnerName] = useState(settings?.ownerName || profile?.fullName || '');
  const [companyName, setCompanyName] = useState(settings?.companyName || '');
  const [companyLogo, setCompanyLogo] = useState(settings?.companyLogo || '');
  const [companyContact, setCompanyContact] = useState(settings?.companyContact || profile?.mobile || '');
  const [companyEmail, setCompanyEmail] = useState(settings?.companyEmail || profile?.email || '');
  const [companyWebsite, setCompanyWebsite] = useState(settings?.companyWebsite || '');
  const [saving, setSaving] = useState(false);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 260, 0.82);
      setCompanyLogo(compressed);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to process logo image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSettings({
        ownerName: ownerName.trim().slice(0, 120),
        companyName: companyName.trim().slice(0, 120),
        companyLogo: companyLogo.trim().slice(0, 180000),
        companyContact: companyContact.trim().slice(0, 40),
        companyEmail: companyEmail.trim().slice(0, 120),
        companyWebsite: companyWebsite.trim().slice(0, 240),
      });
      onClose();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save branding info.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/55 backdrop-blur-xs p-3 sm:p-4 flex items-start sm:items-center justify-center">
      <div className="w-full max-w-2xl my-auto rounded-2xl bg-white border border-[#E5EAF1] shadow-xl max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5EAF1] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                Company & Owner Information
              </h2>
              <p className="text-xs text-[#64748B]">
                Embedded automatically in generated Project PDF reports
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-5"
        >
          {/* Live PDF Header Preview */}
          <div className="rounded-xl overflow-hidden border border-[#E5EAF1]">
            <div className="bg-[#1D4ED8] px-5 py-3.5 text-white flex items-center gap-3.5 border-b-2 border-[#C5A34A]">
              <div className="h-11 w-11 rounded-lg bg-white/15 border border-[#C5A34A]/70 overflow-hidden flex items-center justify-center shrink-0">
                {companyLogo ? (
                  <img
                    src={companyLogo}
                    alt="Company logo preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Building2 className="h-5 w-5 text-white/80" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-wider text-blue-100">
                  RIKZEN SAFE WORLD
                </p>
                <p className="font-display text-sm font-bold truncate">
                  MY WEBSITE & PROJECT INFORMATION REPORT
                </p>
                <p className="text-[11px] text-blue-100 truncate">
                  {[companyName || 'Your Company', ownerName || 'Owner Name', companyEmail]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
          </div>

          {/* Logo Upload / URL */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1]">
            <div className="h-16 w-16 rounded-xl bg-white border border-[#E5EAF1] overflow-hidden flex items-center justify-center shrink-0">
              {companyLogo ? (
                <img
                  src={companyLogo}
                  alt="Company logo"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Building2 className="h-7 w-7 text-[#64748B]" />
              )}
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#E5EAF1] text-xs font-semibold text-[#172033] hover:border-[#2563EB] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>Upload Company Logo</span>
                </button>
                {companyLogo && (
                  <button
                    type="button"
                    onClick={() => setCompanyLogo('')}
                    className="px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </div>
              <p className="text-[11px] text-[#64748B]">
                Uploaded logos are compressed and embedded directly inside downloaded PDF reports.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#172033] flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-[#64748B]" />
                <span>Owner Name</span>
              </label>
              <input
                type="text"
                maxLength={120}
                placeholder="e.g. Riku Giri"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#172033] flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-[#64748B]" />
                <span>Company Name</span>
              </label>
              <input
                type="text"
                maxLength={120}
                placeholder="e.g. Rikzen Digital Studio"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#172033] flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#64748B]" />
                <span>Contact Number</span>
              </label>
              <input
                type="tel"
                maxLength={40}
                placeholder="+91 98765 43210"
                value={companyContact}
                onChange={(e) => setCompanyContact(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs font-mono text-[#172033] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#172033] flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#64748B]" />
                <span>Contact Email</span>
              </label>
              <input
                type="email"
                maxLength={120}
                placeholder="owner@company.com"
                value={companyEmail}
                onChange={(e) => setCompanyEmail(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-[#172033] flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-[#64748B]" />
                <span>Company / Portfolio Website</span>
              </label>
              <input
                type="url"
                maxLength={240}
                placeholder="https://yourcompany.com"
                value={companyWebsite}
                onChange={(e) => setCompanyWebsite(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E5EAF1]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-5 rounded-xl border border-[#E5EAF1] bg-white text-xs font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] inline-flex items-center gap-2 px-6 rounded-xl bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Owner & PDF Branding'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
