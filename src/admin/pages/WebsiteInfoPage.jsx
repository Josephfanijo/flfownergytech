import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { clearCmsCache, getFallbackSiteSettings } from '../../services/cmsData';
import { logAdminAction } from '../utils/mediaUpload';

export default function WebsiteInfoPage() {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    async function load() {
      const fb = getFallbackSiteSettings();
      if (!supabase) {
        setForm({
          company_name: fb.name,
          company_description: fb.description,
          business_email: fb.email,
          business_phone: fb.businessPhone,
          whatsapp_number: fb.whatsappNumber,
          address: fb.address,
          operating_hours: fb.contactHours,
          project_enquiry_info: fb.projectEnquiryInfo,
          mission: fb.mission,
          vision: fb.vision,
        });
        setLoading(false);
        return;
      }

      const { data } = await supabase.from('site_settings').select('*').eq('key', 'main').maybeSingle();
      setForm({
        company_name: data?.company_name || fb.name,
        company_description: data?.company_description || fb.description,
        business_email: data?.business_email || fb.email,
        business_phone: data?.business_phone || fb.businessPhone,
        whatsapp_number: data?.whatsapp_number || fb.whatsappNumber,
        address: data?.address || fb.address,
        operating_hours: data?.operating_hours || fb.contactHours,
        project_enquiry_info: data?.project_enquiry_info || fb.projectEnquiryInfo,
        mission: data?.mission || fb.mission,
        vision: data?.vision || fb.vision,
      });
      setLoading(false);
    }
    load();
  }, []);

  const handleConfirmSave = async () => {
    if (!form || !supabase) return;
    setConfirmOpen(false);
    setSaving(true);
    setFeedback({ type: '', text: '' });

    const { error } = await supabase
      .from('site_settings')
      .upsert({ key: 'main', ...form }, { onConflict: 'key' });

    setSaving(false);
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }

    clearCmsCache();
    await logAdminAction('update_site_settings', 'site_settings', 'main');
    setFeedback({ type: 'success', text: 'Website information updated and live.' });
  };

  if (loading || !form) return <p>Loading website settings...</p>;

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.5rem', color: '#324763', margin: '0 0 0.2rem' }}>Website Information</h1>
        <p style={{ color: '#64748B', margin: 0, fontSize: '0.88rem' }}>
          Update public company description, contact email, phone, working hours, and enquiry information.
        </p>
      </div>

      {feedback.text && (
        <div className={`admin-alert ${feedback.type === 'error' ? 'admin-alert-error' : 'admin-alert-success'}`}>
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <form
        className="admin-card"
        onSubmit={(e) => {
          e.preventDefault();
          setConfirmOpen(true);
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '820px' }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
          <div>
            <label className="admin-label">Business Email</label>
            <input type="email" className="admin-input" required value={form.business_email} onChange={(e) => setForm({ ...form, business_email: e.target.value })} />
          </div>
          <div>
            <label className="admin-label">Business Phone</label>
            <input className="admin-input" required value={form.business_phone} onChange={(e) => setForm({ ...form, business_phone: e.target.value })} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
          <div>
            <label className="admin-label">Working Hours</label>
            <input className="admin-input" value={form.operating_hours} onChange={(e) => setForm({ ...form, operating_hours: e.target.value })} />
          </div>
          <div>
            <label className="admin-label">Operating Address / Region</label>
            <input className="admin-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
        </div>

        <div>
          <label className="admin-label">Company Description</label>
          <textarea className="admin-textarea" rows={3} value={form.company_description} onChange={(e) => setForm({ ...form, company_description: e.target.value })} />
        </div>

        <div>
          <label className="admin-label">Project Enquiry Information</label>
          <textarea className="admin-textarea" rows={2} value={form.project_enquiry_info} onChange={(e) => setForm({ ...form, project_enquiry_info: e.target.value })} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
          <div>
            <label className="admin-label">Mission</label>
            <textarea className="admin-textarea" rows={3} value={form.mission} onChange={(e) => setForm({ ...form, mission: e.target.value })} />
          </div>
          <div>
            <label className="admin-label">Vision</label>
            <textarea className="admin-textarea" rows={3} value={form.vision} onChange={(e) => setForm({ ...form, vision: e.target.value })} />
          </div>
        </div>

        <div>
          <button type="submit" disabled={saving} className="admin-btn admin-btn-primary">
            {saving ? 'Saving...' : 'Save Website Information'}
          </button>
        </div>
      </form>

      {confirmOpen && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal" style={{ maxWidth: '440px' }}>
            <h2 style={{ margin: '0 0 0.75rem', color: '#324763', fontSize: '1.15rem' }}>Confirm Settings Update</h2>
            <p style={{ fontSize: '0.9rem', color: '#475569' }}>
              Are you sure you want to update the public website contact and company information? Changes will appear live immediately.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" className="admin-btn admin-btn-outline" onClick={() => setConfirmOpen(false)}>Cancel</button>
              <button type="button" className="admin-btn admin-btn-primary" onClick={handleConfirmSave}>Confirm & Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
