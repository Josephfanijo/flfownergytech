import React, { useEffect, useState } from 'react';
import { Edit2, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { clearCmsCache } from '../../services/cmsData';
import { logAdminAction } from '../utils/mediaUpload';

export default function ServicesPage() {
  const [services, setServices] = useState([]);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadData = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [srvRes, imgRes] = await Promise.all([
      supabase.from('services').select('*').order('sort_order', { ascending: true }),
      supabase.from('media').select('id, title, filename, public_url, category_slug').eq('type', 'image').order('created_at', { ascending: false }),
    ]);
    setServices(srvRes.data || []);
    setImages(imgRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const openEdit = (srv) => {
    setEditing({
      ...srv,
      processText: Array.isArray(srv.process) ? srv.process.join('\n') : '',
      offeringsJson: JSON.stringify(srv.offerings || [], null, 2),
      faqsJson: JSON.stringify(srv.faqs || [], null, 2),
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing || !supabase) return;
    setSaving(true);
    setFeedback({ type: '', text: '' });

    let parsedOfferings = editing.offerings || [];
    let parsedFaqs = editing.faqs || [];
    try {
      parsedOfferings = JSON.parse(editing.offeringsJson);
      parsedFaqs = JSON.parse(editing.faqsJson);
    } catch {
      setSaving(false);
      setFeedback({ type: 'error', text: 'Offerings or FAQs JSON format is invalid.' });
      return;
    }

    const processArr = editing.processText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const selectedImg = images.find((i) => i.id === editing.cover_media_id);
    const { error } = await supabase
      .from('services')
      .update({
        title: editing.title.trim(),
        short_title: editing.short_title.trim(),
        hero_headline: editing.hero_headline.trim(),
        badge: editing.badge.trim(),
        description: editing.description.trim(),
        cover_media_id: editing.cover_media_id || null,
        cover_image_url: selectedImg?.public_url || editing.cover_image_url,
        process: processArr,
        offerings: parsedOfferings,
        faqs: parsedFaqs,
      })
      .eq('id', editing.id);

    setSaving(false);
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }

    clearCmsCache();
    await logAdminAction('update_service', 'services', editing.id, { title: editing.title });
    setEditing(null);
    setFeedback({ type: 'success', text: 'Service updated successfully.' });
    loadData();
  };

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.5rem', color: '#324763', margin: '0 0 0.2rem' }}>Service Management</h1>
        <p style={{ color: '#64748B', margin: 0, fontSize: '0.88rem' }}>
          Edit the four core services&apos; titles, descriptions, photos, offerings, and FAQs. Service URLs remain fixed.
        </p>
      </div>

      {feedback.text && (
        <div className={`admin-alert ${feedback.type === 'error' ? 'admin-alert-error' : 'admin-alert-success'}`}>
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <p>Loading services...</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
          {services.map((srv) => (
            <div key={srv.id} className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#E87A00', fontWeight: 700 }}>{srv.badge}</div>
                  <h2 style={{ fontSize: '1.1rem', color: '#324763', margin: '0.2rem 0' }}>{srv.title}</h2>
                  <div style={{ fontSize: '0.78rem', color: '#64748B' }}>URL: {srv.path}</div>
                </div>
                <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => openEdit(srv)}>
                  <Edit2 size={13} /> Edit
                </button>
              </div>
              <p style={{ fontSize: '0.86rem', color: '#475569', margin: 0 }}>{srv.description}</p>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal">
            <h2 style={{ margin: '0 0 1rem', color: '#324763', fontSize: '1.2rem' }}>Edit Service: {editing.title}</h2>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="admin-label">Title</label>
                  <input className="admin-input" required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                </div>
                <div>
                  <label className="admin-label">Short Title (Nav/Footer)</label>
                  <input className="admin-input" required value={editing.short_title} onChange={(e) => setEditing({ ...editing, short_title: e.target.value })} />
                </div>
              </div>

              <div>
                <label className="admin-label">Hero Headline</label>
                <input className="admin-input" required value={editing.hero_headline} onChange={(e) => setEditing({ ...editing, hero_headline: e.target.value })} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="admin-label">Badge Label</label>
                  <input className="admin-input" value={editing.badge} onChange={(e) => setEditing({ ...editing, badge: e.target.value })} />
                </div>
                <div>
                  <label className="admin-label">Service Photo</label>
                  <select className="admin-select" value={editing.cover_media_id || ''} onChange={(e) => setEditing({ ...editing, cover_media_id: e.target.value })}>
                    <option value="">— Keep Current ({editing.cover_image_url}) —</option>
                    {images.map((img) => (
                      <option key={img.id} value={img.id}>{img.title || img.filename}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="admin-label">Description</label>
                <textarea className="admin-textarea" rows={3} required value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
              </div>

              <div>
                <label className="admin-label">Process Steps (one per line)</label>
                <textarea className="admin-textarea" rows={4} value={editing.processText} onChange={(e) => setEditing({ ...editing, processText: e.target.value })} />
              </div>

              <div>
                <label className="admin-label">Offerings (JSON array of {`{title, desc}`})</label>
                <textarea className="admin-textarea" rows={4} style={{ fontFamily: 'monospace', fontSize: '0.8rem' }} value={editing.offeringsJson} onChange={(e) => setEditing({ ...editing, offeringsJson: e.target.value })} />
              </div>

              <div>
                <label className="admin-label">FAQs (JSON array of {`{q, a}`})</label>
                <textarea className="admin-textarea" rows={4} style={{ fontFamily: 'monospace', fontSize: '0.8rem' }} value={editing.faqsJson} onChange={(e) => setEditing({ ...editing, faqsJson: e.target.value })} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="admin-btn admin-btn-outline" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" disabled={saving} className="admin-btn admin-btn-primary">{saving ? 'Saving...' : 'Save Service'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
