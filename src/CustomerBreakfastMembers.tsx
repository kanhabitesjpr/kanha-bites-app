import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from './lib/supabaseclient';

type Props = { user: { id: string } };
type Recipient = {
  id: string;
  full_name: string;
  relationship: string | null;
  age_group: string | null;
  food_preferences: string | null;
  allergy_notes: string | null;
  active: boolean;
};
const blank = {
  full_name: '',
  relationship: 'self',
  age_group: '',
  food_preferences: '',
  allergy_notes: '',
};
const input: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 11,
  margin: '6px 0 13px',
  border: '1px solid #d8dfd8',
  borderRadius: 8,
  fontSize: 14,
};
const label: React.CSSProperties = {
  display: 'block',
  fontWeight: 650,
  fontSize: 13,
  color: '#284537',
};
const button: React.CSSProperties = {
  padding: '9px 12px',
  border: '1px solid #cbdccf',
  borderRadius: 8,
  background: '#edf4ee',
  color: '#1e563f',
  fontWeight: 650,
  cursor: 'pointer',
};

export default function CustomerBreakfastMembers({ user }: Props) {
  const [householdId, setHouseholdId] = useState('');
  const [items, setItems] = useState<Recipient[]>([]);
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!supabase) {
      setMessage('Database connection नहीं मिला।');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: household, error: hError } = await supabase
        .from('households')
        .select('id')
        .eq('parent_user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (hError) throw hError;
      if (!household) {
        setHouseholdId('');
        setItems([]);
        setMessage('पहले Customer Details में Family Details सेव करें।');
        return;
      }
      setHouseholdId(household.id);
      const { data, error } = await supabase
        .from('household_recipients')
        .select(
          'id, full_name, relationship, age_group, food_preferences, allergy_notes, active'
        )
        .eq('household_id', household.id)
        .order('full_name');
      if (error) throw error;
      setItems((data || []) as Recipient[]);
      setMessage('');
    } catch (e) {
      setMessage(
        'जानकारी लोड नहीं हुई: ' +
          (e instanceof Error ? e.message : 'अज्ञात समस्या')
      );
    } finally {
      setLoading(false);
    }
  }, [user.id]);
  useEffect(() => {
    void load();
  }, [load]);

  function edit(item: Recipient) {
    setEditingId(item.id);
    setForm({
      full_name: item.full_name || '',
      relationship: item.relationship || 'self',
      age_group: item.age_group || '',
      food_preferences: item.food_preferences || '',
      allergy_notes: item.allergy_notes || '',
    });
    setShowForm(true);
    setMessage('');
  }
  function cancel() {
    setEditingId(null);
    setForm(blank);
    setShowForm(false);
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !householdId) return;
    if (!form.full_name.trim()) {
      setMessage('सदस्य का नाम जरूरी है।');
      return;
    }
    setSaving(true);
    setMessage('');
    const payload = {
      full_name: form.full_name.trim(),
      relationship: form.relationship,
      age_group: form.age_group || null,
      food_preferences: form.food_preferences.trim() || null,
      allergy_notes: form.allergy_notes.trim() || null,
    };
    try {
      const result = editingId
        ? await supabase
            .from('household_recipients')
            .update(payload)
            .eq('id', editingId)
            .eq('household_id', householdId)
        : await supabase
            .from('household_recipients')
            .insert({ household_id: householdId, ...payload, active: true });
      if (result.error) throw result.error;
      setMessage(
        editingId
          ? 'Breakfast सदस्य की जानकारी अपडेट हो गई।'
          : 'नया Breakfast सदस्य सेव हो गया।'
      );
      cancel();
      await load();
    } catch (e) {
      setMessage(
        'सेव नहीं हुआ: ' + (e instanceof Error ? e.message : 'अज्ञात समस्या')
      );
    } finally {
      setSaving(false);
    }
  }
  async function toggle(item: Recipient) {
    if (!supabase || !householdId) return;
    const next = !item.active;
    if (
      !window.confirm(
        `${item.full_name} को ${next ? 'Active' : 'Inactive'} करना है?`
      )
    )
      return;
    const { error } = await supabase
      .from('household_recipients')
      .update({ active: next })
      .eq('id', item.id)
      .eq('household_id', householdId);
    if (error) setMessage('Status नहीं बदला: ' + error.message);
    else {
      setMessage(`सदस्य ${next ? 'Active' : 'Inactive'} कर दिया गया।`);
      await load();
    }
  }

  return (
    <section
      style={{
        margin: '22px 0',
        padding: 18,
        border: '1px solid #e5e2d8',
        borderRadius: 14,
        background: '#fffdf7',
        color: '#263d32',
      }}
    >
      <h2 style={{ marginTop: 0, color: '#174b38' }}>🍽️ Breakfast Members</h2>
      <p style={{ color: '#64736b', lineHeight: 1.6 }}>
        अपने या परिवार के उन सदस्यों की जानकारी यहाँ रखें जिनके लिए Morning
        Breakfast लेना है।
      </p>
      <button
        style={button}
        type="button"
        onClick={() => {
          setEditingId(null);
          setForm(blank);
          setShowForm(true);
        }}
      >
        + नया सदस्य जोड़ें
      </button>
      {loading ? (
        <p>लोड हो रहा है...</p>
      ) : items.length === 0 ? (
        <p>अभी कोई Breakfast सदस्य सेव नहीं है।</p>
      ) : (
        <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
          {items.map((item) => (
            <article
              key={item.id}
              style={{
                border: '1px solid #e1e7df',
                borderRadius: 10,
                padding: 13,
                background: item.active ? '#fff' : '#f5f5f5',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <strong>{item.full_name}</strong>
                <span
                  style={{
                    color: item.active ? '#167044' : '#b42318',
                    fontSize: 12,
                  }}
                >
                  {item.active ? '● Active' : '● Inactive'}
                </span>
              </div>
              <div
                style={{
                  fontSize: 13,
                  color: '#64736b',
                  lineHeight: 1.7,
                  marginTop: 6,
                }}
              >
                संबंध: {item.relationship || '—'} · उम्र:{' '}
                {item.age_group || '—'}
                <br />
                खाने की पसंद: {item.food_preferences || '—'}
                <br />
                Allergy / सावधानी: {item.allergy_notes || '—'}
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                  marginTop: 10,
                }}
              >
                <button type="button" style={button} onClick={() => edit(item)}>
                  Edit
                </button>
                <button
                  type="button"
                  style={button}
                  onClick={() => void toggle(item)}
                >
                  {item.active ? 'Inactive करें' : 'Active करें'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {showForm && (
        <form
          onSubmit={save}
          style={{
            borderTop: '1px solid #e5e5dc',
            marginTop: 18,
            paddingTop: 14,
          }}
        >
          <h3>
            {editingId ? 'सदस्य की जानकारी Edit करें' : 'नया Breakfast सदस्य'}
          </h3>
          <label style={label}>पूरा नाम *</label>
          <input
            required
            style={input}
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
          <label style={label}>आपसे संबंध</label>
          <select
            style={input}
            value={form.relationship}
            onChange={(e) => setForm({ ...form, relationship: e.target.value })}
          >
            <option value="self">स्वयं</option>
            <option value="husband">पति</option>
            <option value="wife">पत्नी</option>
            <option value="father">पिता</option>
            <option value="mother">माता</option>
            <option value="child">बच्चा</option>
            <option value="other">अन्य</option>
          </select>
          <label style={label}>Age Group</label>
          <select
            style={input}
            value={form.age_group}
            onChange={(e) => setForm({ ...form, age_group: e.target.value })}
          >
            <option value="">चुनें</option>
            <option value="3-5">3–5 वर्ष</option>
            <option value="5-8">5–8 वर्ष</option>
            <option value="8-10">8–10 वर्ष</option>
            <option value="10-12">10–12 वर्ष</option>
            <option value="12-15">12–15 वर्ष</option>
            <option value="15+">15+ वर्ष</option>
            <option value="adult">वयस्क</option>
          </select>
          <label style={label}>खाने की पसंद</label>
          <textarea
            rows={2}
            style={input}
            value={form.food_preferences}
            onChange={(e) =>
              setForm({ ...form, food_preferences: e.target.value })
            }
            placeholder="जैसे कम मिर्च, कम तेल, Jain"
          />
          <label style={label}>Allergy / विशेष सावधानी</label>
          <textarea
            rows={2}
            style={input}
            value={form.allergy_notes}
            onChange={(e) =>
              setForm({ ...form, allergy_notes: e.target.value })
            }
          />
          <button
            disabled={saving}
            style={{
              ...button,
              width: '100%',
              background: '#1e563f',
              color: '#fff',
            }}
          >
            {saving
              ? 'सेव हो रहा है...'
              : editingId
              ? 'जानकारी अपडेट करें'
              : 'सदस्य सेव करें'}
          </button>
          <button
            type="button"
            onClick={cancel}
            style={{ ...button, width: '100%', marginTop: 8 }}
          >
            Cancel
          </button>
        </form>
      )}
      {message && (
        <p
          role="status"
          style={{
            padding: 10,
            background: '#f1f6ef',
            borderRadius: 8,
            overflowWrap: 'anywhere',
          }}
        >
          {message}
        </p>
      )}
    </section>
  );
}
