import React, { useEffect, useState } from 'react';
import { ArrowUp, ArrowDown, Plus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { clearCmsCache } from '../../services/cmsData';
import { logAdminAction } from '../utils/mediaUpload';

export default function HomepagePage() {
  const [slides, setSlides] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [allImages, setAllImages] = useState([]);
  const [allProjects, setAllProjects] = useState([]);
  const [selectedSlideMediaId, setSelectedSlideMediaId] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadData = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [slidesRes, featRes, imgRes, projRes] = await Promise.all([
      supabase.from('homepage_slides').select('*, media:media(id, public_url, alt_text, title, category_slug)').order('sort_order', { ascending: true }),
      supabase.from('featured_projects').select('*, project:projects(id, title, category, status)').order('sort_order', { ascending: true }),
      supabase.from('media').select('id, title, filename, public_url, category_slug').eq('type', 'image').eq('status', 'published').order('created_at', { ascending: false }),
      supabase.from('projects').select('id, title, category').eq('status', 'published').is('deleted_at', null).order('title'),
    ]);
    setSlides(slidesRes.data || []);
    setFeatured(featRes.data || []);
    setAllImages(imgRes.data || []);
    setAllProjects(projRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const addSlide = async () => {
    if (!selectedSlideMediaId || !supabase) return;
    const { error } = await supabase.from('homepage_slides').insert({
      media_id: selectedSlideMediaId,
      sort_order: slides.length,
      active: true,
    });
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }
    clearCmsCache();
    await logAdminAction('add_homepage_slide', 'homepage_slides', selectedSlideMediaId);
    setSelectedSlideMediaId('');
    setFeedback({ type: 'success', text: 'Slide added to hero slideshow.' });
    loadData();
  };

  const moveSlide = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length || !supabase) return;
    const next = [...slides];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSlides(next);
    await Promise.all(next.map((s, i) => supabase.from('homepage_slides').update({ sort_order: i }).eq('id', s.id)));
    clearCmsCache();
    await logAdminAction('reorder_homepage_slides', 'homepage_slides');
  };

  const removeSlide = async (id) => {
    if (!supabase) return;
    await supabase.from('homepage_slides').delete().eq('id', id);
    clearCmsCache();
    await logAdminAction('remove_homepage_slide', 'homepage_slides', id);
    loadData();
  };

  const addFeatured = async () => {
    if (!selectedProjectId || !supabase) return;
    const { error } = await supabase.from('featured_projects').insert({
      project_id: selectedProjectId,
      sort_order: featured.length,
    });
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }
    clearCmsCache();
    await logAdminAction('add_featured_project', 'featured_projects', selectedProjectId);
    setSelectedProjectId('');
    setFeedback({ type: 'success', text: 'Project added to homepage cards.' });
    loadData();
  };

  const moveFeatured = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= featured.length || !supabase) return;
    const next = [...featured];
    [next[idx], next[target]] = [next[target], next[idx]];
    setFeatured(next);
    await Promise.all(next.map((f, i) => supabase.from('featured_projects').update({ sort_order: i }).eq('id', f.id)));
    clearCmsCache();
    await logAdminAction('reorder_featured_projects', 'featured_projects');
  };

  const removeFeatured = async (id) => {
    if (!supabase) return;
    await supabase.from('featured_projects').delete().eq('id', id);
    clearCmsCache();
    await logAdminAction('remove_featured_project', 'featured_projects', id);
    loadData();
  };

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.5rem', color: '#324763', margin: '0 0 0.2rem' }}>Homepage Content</h1>
        <p style={{ color: '#64748B', margin: 0, fontSize: '0.88rem' }}>
          Manage hero slideshow images (15-second interval preserved) and featured project cards on the homepage.
        </p>
      </div>

      {feedback.text && (
        <div className={`admin-alert ${feedback.type === 'error' ? 'admin-alert-error' : 'admin-alert-success'}`}>
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <p>Loading homepage configuration...</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem' }}>
          {/* Hero Slideshow */}
          <div className="admin-card">
            <h2 style={{ fontSize: '1.1rem', color: '#324763', margin: '0 0 0.85rem' }}>
              Hero Slideshow Images ({slides.length})
            </h2>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              <select className="admin-select" value={selectedSlideMediaId} onChange={(e) => setSelectedSlideMediaId(e.target.value)}>
                <option value="">— Choose image to add —</option>
                {allImages.map((img) => (
                  <option key={img.id} value={img.id}>
                    {img.title || img.filename} ({img.category_slug})
                  </option>
                ))}
              </select>
              <button type="button" className="admin-btn admin-btn-primary admin-btn-sm" onClick={addSlide} disabled={!selectedSlideMediaId}>
                <Plus size={14} /> Add
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '420px', overflowY: 'auto' }}>
              {slides.map((s, idx) => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.45rem', background: '#F8FAFC', borderRadius: '8px' }}>
                  <img src={s.media?.public_url} alt="" style={{ width: '56px', height: '38px', objectFit: 'cover', borderRadius: '4px' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#324763', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      #{idx + 1} · {s.media?.title || s.media?.alt_text || 'Slide'}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{s.media?.category_slug}</div>
                  </div>
                  <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => moveSlide(idx, -1)} disabled={idx === 0}><ArrowUp size={12} /></button>
                  <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => moveSlide(idx, 1)} disabled={idx === slides.length - 1}><ArrowDown size={12} /></button>
                  <button type="button" className="admin-btn admin-btn-danger admin-btn-sm" onClick={() => removeSlide(s.id)}><Trash2 size={12} /></button>
                </div>
              ))}
            </div>
          </div>

          {/* Featured Projects */}
          <div className="admin-card">
            <h2 style={{ fontSize: '1.1rem', color: '#324763', margin: '0 0 0.85rem' }}>
              Featured Homepage Projects ({featured.length})
            </h2>
            <p className="admin-hint" style={{ marginTop: 0, marginBottom: '0.75rem' }}>
              The top 3 published projects appear in the &quot;Our Projects&quot; section on the homepage.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              <select className="admin-select" value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)}>
                <option value="">— Choose project to feature —</option>
                {allProjects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title} ({p.category})</option>
                ))}
              </select>
              <button type="button" className="admin-btn admin-btn-primary admin-btn-sm" onClick={addFeatured} disabled={!selectedProjectId}>
                <Plus size={14} /> Add
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {featured.map((f, idx) => (
                <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.55rem', background: '#F8FAFC', borderRadius: '8px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600, color: '#324763' }}>#{idx + 1} · {f.project?.title}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{f.project?.category}</div>
                  </div>
                  <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => moveFeatured(idx, -1)} disabled={idx === 0}><ArrowUp size={12} /></button>
                  <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => moveFeatured(idx, 1)} disabled={idx === featured.length - 1}><ArrowDown size={12} /></button>
                  <button type="button" className="admin-btn admin-btn-danger admin-btn-sm" onClick={() => removeFeatured(f.id)}><Trash2 size={12} /></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
