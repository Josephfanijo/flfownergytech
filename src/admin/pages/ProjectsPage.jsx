import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Upload,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { clearCmsCache } from '../../services/cmsData';
import { validateAndUploadMedia, logAdminAction } from '../utils/mediaUpload';

const CATEGORY_OPTIONS = [
  { label: 'Electrical Installation', slug: 'electrical-installation' },
  { label: 'Solar Energy', slug: 'solar-energy' },
  { label: 'CCTV & Security Systems', slug: 'cctv-security' },
  { label: 'Property Management', slug: 'property-management' },
];

function toSlug(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [allMedia, setAllMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [filterCat, setFilterCat] = useState('all');

  const [editing, setEditing] = useState(null);
  const [projectMedia, setProjectMedia] = useState([]);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [keepMediaOnDelete, setKeepMediaOnDelete] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadData = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [projRes, mediaRes] = await Promise.all([
      supabase.from('projects').select('*').order('sort_order', { ascending: true }),
      supabase.from('media').select('*').order('sort_order', { ascending: true }),
    ]);
    setProjects(projRes.data || []);
    setAllMedia(mediaRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openNew = () => {
    setEditing({
      id: null,
      title: '',
      slug: '',
      category: 'Solar Energy',
      category_slug: 'solar-energy',
      location: 'Nigeria',
      description: '',
      specificationsText: '',
      cover_media_id: '',
      status: 'draft',
      sort_order: projects.length,
    });
    setProjectMedia([]);
  };

  const openEdit = (proj) => {
    const linked = allMedia
      .filter((m) => m.project_id === proj.id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    setEditing({
      ...proj,
      specificationsText: Array.isArray(proj.specifications) ? proj.specifications.join('\n') : '',
    });
    setProjectMedia(linked);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing || !supabase) return;
    setSaving(true);
    setFeedback({ type: '', text: '' });

    const specs = editing.specificationsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const catObj = CATEGORY_OPTIONS.find((c) => c.label === editing.category) || CATEGORY_OPTIONS[0];
    const payload = {
      title: editing.title.trim(),
      slug: editing.slug?.trim() || `${toSlug(editing.title)}-${Date.now().toString(36)}`,
      category: catObj.label,
      category_slug: catObj.slug,
      location: editing.location.trim() || 'Nigeria',
      description: editing.description.trim(),
      specifications: specs,
      cover_media_id: editing.cover_media_id || null,
      status: editing.status,
      sort_order: Number(editing.sort_order) || 0,
    };

    let projId = editing.id;
    if (projId) {
      const { error } = await supabase.from('projects').update(payload).eq('id', projId);
      if (error) {
        setSaving(false);
        setFeedback({ type: 'error', text: error.message });
        return;
      }
      await logAdminAction('update_project', 'projects', projId, { title: payload.title });
    } else {
      const { data, error } = await supabase.from('projects').insert(payload).select('*').single();
      if (error) {
        setSaving(false);
        setFeedback({ type: 'error', text: error.message });
        return;
      }
      projId = data.id;
      await logAdminAction('create_project', 'projects', projId, { title: payload.title });
    }

    // Save media sort order
    for (let i = 0; i < projectMedia.length; i++) {
      await supabase.from('media').update({ sort_order: i }).eq('id', projectMedia[i].id);
    }

    clearCmsCache();
    setSaving(false);
    setEditing(null);
    setFeedback({ type: 'success', text: 'Project saved and synchronized.' });
    loadData();
  };

  const handleUploadProjectMedia = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !editing?.id) return;
    setUploadingMedia(true);
    const uploaded = [];
    for (const file of files) {
      try {
        const m = await validateAndUploadMedia({
          file,
          categorySlug: editing.category_slug,
          projectId: editing.id,
          status: 'published',
        });
        uploaded.push(m);
      } catch (err) {
        setFeedback({ type: 'error', text: err.message });
      }
    }
    setProjectMedia((prev) => [...prev, ...uploaded]);
    setUploadingMedia(false);
    e.target.value = '';
    loadData();
  };

  const moveMedia = (idx, dir) => {
    const next = [...projectMedia];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setProjectMedia(next);
  };

  const togglePublish = async (proj) => {
    if (!supabase) return;
    const nextStatus = proj.status === 'published' ? 'draft' : 'published';
    await supabase.from('projects').update({ status: nextStatus }).eq('id', proj.id);
    clearCmsCache();
    await logAdminAction('toggle_project_status', 'projects', proj.id, { status: nextStatus });
    loadData();
  };

  const confirmSoftDelete = async () => {
    if (!deleteConfirm || !supabase) return;
    if (!keepMediaOnDelete) {
      await supabase.from('media').update({ project_id: null }).eq('project_id', deleteConfirm.id);
    }
    await supabase
      .from('projects')
      .update({ deleted_at: new Date().toISOString(), status: 'draft' })
      .eq('id', deleteConfirm.id);

    clearCmsCache();
    await logAdminAction('archive_project', 'projects', deleteConfirm.id, { title: deleteConfirm.title });
    setDeleteConfirm(null);
    setFeedback({ type: 'success', text: 'Project moved to archive.' });
    loadData();
  };

  const restoreProject = async (proj) => {
    if (!supabase) return;
    await supabase.from('projects').update({ deleted_at: null }).eq('id', proj.id);
    clearCmsCache();
    await logAdminAction('restore_project', 'projects', proj.id, { title: proj.title });
    setFeedback({ type: 'success', text: 'Project restored as draft.' });
    loadData();
  };

  const visibleProjects = projects.filter((p) => {
    const isArchived = Boolean(p.deleted_at);
    if (showArchived !== isArchived) return false;
    if (filterCat !== 'all' && p.category_slug !== filterCat) return false;
    return true;
  });

  const imageChoices = allMedia.filter((m) => m.type === 'image');

  return (
    <div>
      <div style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', color: '#324763', margin: '0 0 0.2rem' }}>Project Management</h1>
          <p style={{ color: '#64748B', margin: 0, fontSize: '0.88rem' }}>
            Create, edit, publish, or archive projects across the four service categories.
          </p>
        </div>
        <button type="button" className="admin-btn admin-btn-primary" onClick={openNew}>
          <Plus size={16} /> Add New Project
        </button>
      </div>

      {feedback.text && (
        <div className={`admin-alert ${feedback.type === 'error' ? 'admin-alert-error' : 'admin-alert-success'}`}>
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="admin-card" style={{ marginBottom: '1.25rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <select className="admin-select" style={{ maxWidth: '240px' }} value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
          <option value="all">All Categories</option>
          {CATEGORY_OPTIONS.map((c) => (
            <option key={c.slug} value={c.slug}>{c.label}</option>
          ))}
        </select>

        <button
          type="button"
          className={`admin-btn admin-btn-sm ${showArchived ? 'admin-btn-navy' : 'admin-btn-outline'}`}
          onClick={() => setShowArchived(!showArchived)}
        >
          {showArchived ? 'Viewing Archived Projects' : 'View Archive'}
        </button>
      </div>

      <div className="admin-card">
        {loading ? (
          <p>Loading projects...</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProjects.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600, color: '#324763' }}>{p.title}</td>
                    <td>{p.category}</td>
                    <td>{p.location}</td>
                    <td>
                      {p.deleted_at ? (
                        <span className="admin-badge admin-badge-archived">Archived</span>
                      ) : (
                        <span className={`admin-badge ${p.status === 'published' ? 'admin-badge-published' : 'admin-badge-draft'}`}>
                          {p.status}
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        {!p.deleted_at ? (
                          <>
                            <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => openEdit(p)}>
                              <Edit2 size={13} /> Edit
                            </button>
                            <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => togglePublish(p)}>
                              {p.status === 'published' ? 'Unpublish' : 'Publish'}
                            </button>
                            <button type="button" className="admin-btn admin-btn-danger admin-btn-sm" onClick={() => setDeleteConfirm(p)}>
                              <Trash2 size={13} />
                            </button>
                          </>
                        ) : (
                          <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => restoreProject(p)}>
                            <RotateCcw size={13} /> Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleProjects.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: '#64748B', padding: '2rem' }}>
                      No projects found in this view.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {editing && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal">
            <h2 style={{ margin: '0 0 1rem', color: '#324763', fontSize: '1.2rem' }}>
              {editing.id ? 'Edit Project' : 'Add New Project'}
            </h2>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label className="admin-label">Project Title *</label>
                <input
                  required
                  className="admin-input"
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="admin-label">Category *</label>
                  <select
                    className="admin-select"
                    value={editing.category}
                    onChange={(e) => {
                      const cat = CATEGORY_OPTIONS.find((c) => c.label === e.target.value);
                      setEditing({ ...editing, category: e.target.value, category_slug: cat?.slug || 'solar-energy' });
                    }}
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.slug} value={c.label}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="admin-label">Location</label>
                  <input
                    className="admin-input"
                    value={editing.location}
                    onChange={(e) => setEditing({ ...editing, location: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="admin-label">Description *</label>
                <textarea
                  required
                  className="admin-textarea"
                  rows={3}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>

              <div>
                <label className="admin-label">Technical Specifications (one per line)</label>
                <textarea
                  className="admin-textarea"
                  rows={3}
                  placeholder="15kVA Pure Sine Wave Inverter&#10;Lithium LiFePO4 Storage"
                  value={editing.specificationsText}
                  onChange={(e) => setEditing({ ...editing, specificationsText: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="admin-label">Cover Image</label>
                  <select
                    className="admin-select"
                    value={editing.cover_media_id || ''}
                    onChange={(e) => setEditing({ ...editing, cover_media_id: e.target.value })}
                  >
                    <option value="">— Select Cover Image —</option>
                    {imageChoices.map((img) => (
                      <option key={img.id} value={img.id}>
                        {img.title || img.filename} ({img.category_slug})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="admin-label">Status</label>
                  <select
                    className="admin-select"
                    value={editing.status}
                    onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                  >
                    <option value="draft">Draft (Hidden)</option>
                    <option value="published">Published (Live)</option>
                  </select>
                </div>
              </div>

              {editing.id && (
                <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '0.9rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                    <label className="admin-label" style={{ margin: 0 }}>Project Photos & Videos ({projectMedia.length})</label>
                    <label className="admin-btn admin-btn-outline admin-btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> {uploadingMedia ? 'Uploading...' : 'Add Media'}
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                        onChange={handleUploadProjectMedia}
                        disabled={uploadingMedia}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '200px', overflowY: 'auto' }}>
                    {projectMedia.map((m, idx) => (
                      <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.4rem', background: '#F8FAFC', borderRadius: '6px' }}>
                        {m.type === 'image' ? (
                          <img src={m.public_url} alt="" style={{ width: '44px', height: '32px', objectFit: 'cover', borderRadius: '4px' }} />
                        ) : (
                          <div style={{ width: '44px', height: '32px', background: '#324763', color: '#fff', fontSize: '0.65rem', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px' }}>VIDEO</div>
                        )}
                        <span style={{ flex: 1, fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {m.title || m.filename}
                        </span>
                        <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => moveMedia(idx, -1)} disabled={idx === 0}>
                          <ArrowUp size={12} />
                        </button>
                        <button type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={() => moveMedia(idx, 1)} disabled={idx === projectMedia.length - 1}>
                          <ArrowDown size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button type="button" className="admin-btn admin-btn-outline" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="admin-btn admin-btn-primary">
                  {saving ? 'Saving...' : 'Save Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Soft Delete Confirmation */}
      {deleteConfirm && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal" style={{ maxWidth: '460px' }}>
            <h2 style={{ margin: '0 0 0.75rem', color: '#324763', fontSize: '1.15rem' }}>Archive Project</h2>
            <p style={{ fontSize: '0.9rem', color: '#475569' }}>
              Are you sure you want to archive <strong>{deleteConfirm.title}</strong>? It will be hidden from the public website and can be restored anytime.
            </p>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', marginBottom: '1rem' }}>
              <input
                type="checkbox"
                checked={keepMediaOnDelete}
                onChange={(e) => setKeepMediaOnDelete(e.target.checked)}
              />
              Keep linked photos and videos in the Media Library (Recommended)
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" className="admin-btn admin-btn-outline" onClick={() => setDeleteConfirm(null)}>
                Cancel
              </button>
              <button type="button" className="admin-btn admin-btn-danger" onClick={confirmSoftDelete}>
                Archive Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
