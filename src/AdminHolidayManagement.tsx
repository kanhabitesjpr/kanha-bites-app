import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabaseclient';

type Holiday = {
  id: string;
  holiday_date: string;
  holiday_name: string;
  holiday_type: string;
  active: boolean;
  created_at?: string;
};

const emptyForm = {
  holiday_date: '',
  holiday_name: '',
  holiday_type: 'government',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  border: '1px solid #d5ddd5',
  borderRadius: 8,
  marginTop: 7,
  marginBottom: 14,
};

const primaryButton: React.CSSProperties = {
  padding: '11px 17px',
  background: '#174b38',
  color: '#fff',
  border: 0,
  borderRadius: 8,
  fontWeight: 700,
  cursor: 'pointer',
};

const secondaryButton: React.CSSProperties = {
  ...primaryButton,
  background: '#e9eee9',
  color: '#174b38',
};

export default function AdminHolidayManagement() {
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const loadHolidays = useCallback(async () => {
    if (!supabase) {
      setMessage('Supabase कनेक्शन उपलब्ध नहीं है।');
      setLoading(false);
      return;
    }

    setLoading(true);

    let query = supabase
      .from('public_holidays')
      .select(
        'id, holiday_date, holiday_name, holiday_type, active, created_at'
      )
      .order('holiday_date', { ascending: true });

    if (!showInactive) {
      query = query.eq('active', true);
    }

    const { data, error } = await query;

    if (error) {
      setMessage(
        'Holiday List अभी लोड नहीं हुई। Database Setup के बाद यह सुविधा शुरू होगी।'
      );
    } else {
      setHolidays((data || []) as Holiday[]);
    }

    setLoading(false);
  }, [showInactive]);

  useEffect(() => {
    void loadHolidays();
  }, [loadHolidays]);

  function updateField(field: keyof typeof emptyForm, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function saveHoliday(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase) return;

    if (!form.holiday_date || !form.holiday_name.trim()) {
      setMessage('छुट्टी की तारीख और नाम भरना जरूरी है।');
      return;
    }

    setSaving(true);
    setMessage('');

    const holidayData = {
      holiday_date: form.holiday_date,
      holiday_name: form.holiday_name.trim(),
      holiday_type: form.holiday_type,
      active: true,
    };

    const result = editingId
      ? await supabase
          .from('public_holidays')
          .update(holidayData)
          .eq('id', editingId)
      : await supabase.from('public_holidays').insert(holidayData);

    if (result.error) {
      setMessage('छुट्टी Save नहीं हुई: ' + result.error.message);
    } else {
      setMessage(editingId ? 'छुट्टी अपडेट हो गई।' : 'नई छुट्टी जोड़ दी गई।');
      setForm(emptyForm);
      setEditingId(null);
      await loadHolidays();
    }

    setSaving(false);
  }

  function editHoliday(holiday: Holiday) {
    setEditingId(holiday.id);
    setForm({
      holiday_date: holiday.holiday_date,
      holiday_name: holiday.holiday_name,
      holiday_type: holiday.holiday_type,
    });
    setMessage('');
  }

  async function deactivateHoliday(holiday: Holiday) {
    if (!supabase) return;

    const confirmed = window.confirm(
      `"${holiday.holiday_name}" को Holiday List से हटाना चाहते हैं?`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('public_holidays')
      .update({ active: false })
      .eq('id', holiday.id);

    if (error) {
      setMessage('छुट्टी हटाई नहीं जा सकी: ' + error.message);
    } else {
      setMessage('छुट्टी Inactive कर दी गई।');
      await loadHolidays();
    }
  }

  async function restoreHoliday(holiday: Holiday) {
    if (!supabase) return;

    const { error } = await supabase
      .from('public_holidays')
      .update({ active: true })
      .eq('id', holiday.id);

    if (error) {
      setMessage('छुट्टी Restore नहीं हुई: ' + error.message);
    } else {
      setMessage('छुट्टी फिर से Active कर दी गई।');
      await loadHolidays();
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage('');
  }

  function formatDate(date: string) {
    return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  return (
    <section
      style={{
        background: '#fff',
        border: '1px solid #e2e8e2',
        borderRadius: 15,
        padding: 20,
        marginTop: 16,
      }}
    >
      <h2 style={{ color: '#174b38', marginTop: 0 }}>📅 Holiday Management</h2>

      <p style={{ color: '#65736b', lineHeight: 1.6 }}>
        सरकारी छुट्टियाँ और अन्य Non-Delivery Dates यहाँ Manage करें।
      </p>

      <form
        onSubmit={saveHoliday}
        style={{
          background: '#f8f8f3',
          borderRadius: 12,
          padding: 16,
          marginTop: 16,
        }}
      >
        <h3 style={{ color: '#174b38', marginTop: 0 }}>
          {editingId ? 'छुट्टी Edit करें' : 'नई छुट्टी जोड़ें'}
        </h3>

        <label>छुट्टी का नाम</label>
        <input
          required
          maxLength={100}
          value={form.holiday_name}
          onChange={(event) => updateField('holiday_name', event.target.value)}
          placeholder="जैसे दीपावली, होली, गणतंत्र दिवस"
          style={inputStyle}
        />

        <label>छुट्टी की तारीख</label>
        <input
          required
          type="date"
          value={form.holiday_date}
          onChange={(event) => updateField('holiday_date', event.target.value)}
          style={inputStyle}
        />

        <label>छुट्टी का प्रकार</label>
        <select
          value={form.holiday_type}
          onChange={(event) => updateField('holiday_type', event.target.value)}
          style={inputStyle}
        >
          <option value="government">Government Holiday</option>
          <option value="school">School Holiday</option>
          <option value="kitchen">Kitchen Closed</option>
          <option value="special">Special Holiday</option>
        </select>

        <button type="submit" disabled={saving} style={primaryButton}>
          {saving ? 'Saving...' : editingId ? 'Update Holiday' : 'Add Holiday'}
        </button>

        {editingId && (
          <button type="button" onClick={cancelEdit} style={secondaryButton}>
            Cancel
          </button>
        )}
      </form>

      {message && (
        <p
          role="status"
          style={{
            background: '#f2eee2',
            padding: 12,
            borderRadius: 8,
            overflowWrap: 'anywhere',
          }}
        >
          {message}
        </p>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          margin: '20px 0 12px',
        }}
      >
        <h3 style={{ color: '#174b38', margin: 0 }}>
          Holiday List ({holidays.length})
        </h3>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowInactive((value) => !value)}
            style={secondaryButton}
          >
            {showInactive ? 'Active Only' : 'Show Inactive'}
          </button>

          <button
            type="button"
            onClick={() => void loadHolidays()}
            disabled={loading}
            style={primaryButton}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <p>Holiday List लोड हो रही है...</p>
      ) : holidays.length === 0 ? (
        <p style={{ color: '#65736b' }}>अभी कोई Holiday Record नहीं मिला।</p>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {holidays.map((holiday) => (
            <article
              key={holiday.id}
              style={{
                border: '1px solid #e5e9e3',
                borderRadius: 10,
                padding: 14,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div>
                <strong style={{ color: '#174b38' }}>
                  {holiday.holiday_name}
                </strong>

                <div style={{ fontSize: 13, color: '#65736b', marginTop: 5 }}>
                  {formatDate(holiday.holiday_date)} • {holiday.holiday_type}
                </div>

                <div style={{ fontSize: 12, marginTop: 4 }}>
                  {holiday.active ? 'Active' : 'Inactive'}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => editHoliday(holiday)}
                  style={secondaryButton}
                >
                  Edit
                </button>

                {holiday.active ? (
                  <button
                    type="button"
                    onClick={() => void deactivateHoliday(holiday)}
                    style={{
                      ...primaryButton,
                      background: '#a33c32',
                    }}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void restoreHoliday(holiday)}
                    style={primaryButton}
                  >
                    Restore
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <p style={{ color: '#8a6b3d', fontSize: 12, marginTop: 16 }}>
        नोट: Holiday जोड़ने से Delivery Order अपने आप बंद होने का नियम Database
        Function में भी लागू करना होगा। वह अंतिम SQL चरण में होगा।
      </p>
    </section>
  );
}
