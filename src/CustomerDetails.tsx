import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from './lib/supabaseclient';

type Props = {
  user: {
    id: string;
    email?: string;
    user_metadata?: { full_name?: string; phone?: string };
  };
};

type Child = {
  id: string;
  child_name: string;
  date_of_birth: string | null;
  age_group: string | null;
  school_name: string | null;
  class_name: string | null;
  section: string | null;
  roll_number: string | null;
  food_instructions: string | null;
  active: boolean;
};

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: 12,
  margin: '7px 0 15px',
  border: '1px solid #d7ddd6',
  borderRadius: 9,
  fontSize: 15,
  background: '#fff',
  color: '#24352e',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  color: '#263d32',
  fontSize: 14,
  fontWeight: 650,
  marginTop: 5,
};

const primaryButton: React.CSSProperties = {
  padding: 13,
  width: '100%',
  background: '#1e563f',
  color: 'white',
  border: 0,
  borderRadius: 9,
  fontSize: 15,
  fontWeight: 700,
  cursor: 'pointer',
};

const secondaryButton: React.CSSProperties = {
  padding: '9px 13px',
  background: '#edf4ee',
  color: '#1e563f',
  border: '1px solid #cbdccf',
  borderRadius: 8,
  fontWeight: 650,
  cursor: 'pointer',
};

const ageGroups = [
  { value: '3-5', label: '3–5 वर्ष' },
  { value: '5-8', label: '5–8 वर्ष' },
  { value: '8-10', label: '8–10 वर्ष' },
  { value: '10-12', label: '10–12 वर्ष' },
  { value: '12-15', label: '12–15 वर्ष' },
  { value: '15+', label: '15+ वर्ष' },
];

export default function CustomerDetails({ user }: Props) {
  const [children, setChildren] = useState<Child[]>([]);
  const [householdId, setHouseholdId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const [childName, setChildName] = useState('');
  const [dob, setDob] = useState('');
  const [ageGroup, setAgeGroup] = useState('');
  const [school, setSchool] = useState('');
  const [className, setClassName] = useState('');
  const [section, setSection] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [foodInstructions, setFoodInstructions] = useState('');
  const [allergies, setAllergies] = useState('');
  const [kitchenInstructions, setKitchenInstructions] = useState('');

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [showForm, setShowForm] = useState(false);

  const loadChildren = useCallback(async () => {
    if (!supabase) {
      setMessage('Database connection नहीं मिला।');
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const { data: household, error: householdError } = await supabase
        .from('households')
        .select('id')
        .eq('parent_user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (householdError) throw householdError;

      if (!household) {
        setHouseholdId('');
        setChildren([]);
        setLoading(false);
        return;
      }

      setHouseholdId(household.id);

      const { data, error } = await supabase
        .from('children')
        .select(
          'id, child_name, date_of_birth, age_group, school_name, class_name, section, roll_number, food_instructions, active'
        )
        .eq('household_id', household.id)
        .order('child_name');

      if (error) throw error;
      setChildren((data || []) as Child[]);
    } catch (error) {
      setMessage(
        'बच्चों की जानकारी लोड नहीं हुई: ' +
          (error instanceof Error ? error.message : 'अज्ञात समस्या')
      );
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void loadChildren();
  }, [loadChildren]);

  function resetForm() {
    setEditingId(null);
    setChildName('');
    setDob('');
    setAgeGroup('');
    setSchool('');
    setClassName('');
    setSection('');
    setRollNumber('');
    setFoodInstructions('');
    setAllergies('');
    setKitchenInstructions('');
    setShowForm(false);
  }

  async function startEditing(child: Child) {
    if (!supabase) return;

    setEditingId(child.id);
    setChildName(child.child_name || '');
    setDob(child.date_of_birth || '');
    setAgeGroup(child.age_group || '');
    setSchool(child.school_name || '');
    setClassName(child.class_name || '');
    setSection(child.section || '');
    setRollNumber(child.roll_number || '');
    setFoodInstructions(child.food_instructions || '');
    setAllergies('');
    setKitchenInstructions('');
    setMessage('');
    setShowForm(true);

    const { data, error } = await supabase
      .from('child_food_safety')
      .select('allergy_details, kitchen_instructions')
      .eq('child_id', child.id)
      .maybeSingle();

    if (error) {
      setMessage('Food Safety जानकारी लोड नहीं हुई: ' + error.message);
      return;
    }

    setAllergies(data?.allergy_details || '');
    setKitchenInstructions(data?.kitchen_instructions || '');
  }

  async function saveSafety(childId: string) {
    if (!supabase) throw new Error('Database connection नहीं मिला।');

    const { data: existing, error: findError } = await supabase
      .from('child_food_safety')
      .select('id')
      .eq('child_id', childId)
      .maybeSingle();

    if (findError) throw findError;

    const safetyPayload = {
      allergy_details: allergies.trim() || null,
      kitchen_instructions: kitchenInstructions.trim() || null,
    };

    if (existing) {
      const { error } = await supabase
        .from('child_food_safety')
        .update(safetyPayload)
        .eq('id', existing.id);

      if (error) throw error;
    } else if (allergies.trim() || kitchenInstructions.trim()) {
      const { error } = await supabase
        .from('child_food_safety')
        .insert({ child_id: childId, ...safetyPayload });

      if (error) throw error;
    }
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase) {
      setMessage('Database connection नहीं मिला।');
      return;
    }

    if (!childName.trim() || !ageGroup) {
      setMessage('बच्चे का नाम और Age Group भरना जरूरी है।');
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      let currentHouseholdId = householdId;

      if (!currentHouseholdId) {
        // Re-check before creating: a household may already exist even if an
        // earlier read failed or another screen created it concurrently.
        const { data: existingHousehold, error: existingError } = await supabase
          .from('households')
          .select('id')
          .eq('parent_user_id', user.id)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (existingError) throw existingError;

        if (existingHousehold?.id) {
          currentHouseholdId = existingHousehold.id;
          setHouseholdId(existingHousehold.id);
        } else {
          const { data: created, error: createError } = await supabase
            .from('households')
            .insert({
              parent_user_id: user.id,
              household_name:
                user.user_metadata?.full_name ||
                user.email ||
                'Customer Family',
            })
            .select('id')
            .single();

          if (createError) {
            // If another request won the race, fetch the row it created.
            const { data: racedHousehold, error: raceError } = await supabase
              .from('households')
              .select('id')
              .eq('parent_user_id', user.id)
              .order('created_at', { ascending: true })
              .limit(1)
              .maybeSingle();

            if (raceError || !racedHousehold?.id) throw createError;
            currentHouseholdId = racedHousehold.id;
            setHouseholdId(racedHousehold.id);
          } else {
            currentHouseholdId = created.id;
            setHouseholdId(created.id);
          }
        }
      }

      const childPayload = {
        child_name: childName.trim(),
        date_of_birth: dob || null,
        age_group: ageGroup,
        school_name: school.trim() || null,
        class_name: className.trim() || null,
        section: section.trim() || null,
        roll_number: rollNumber.trim() || null,
        food_instructions: foodInstructions.trim() || null,
      };

      let childId = editingId;

      if (editingId) {
        const { error } = await supabase
          .from('children')
          .update(childPayload)
          .eq('id', editingId)
          .eq('household_id', currentHouseholdId);

        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('children')
          .insert({
            household_id: currentHouseholdId,
            ...childPayload,
            active: true,
          })
          .select('id')
          .single();

        if (error) throw error;
        childId = data.id;
      }

      if (childId) await saveSafety(childId);

      setMessage(
        editingId
          ? 'बच्चे की जानकारी अपडेट हो गई।'
          : 'बच्चे की जानकारी सफलतापूर्वक सेव हो गई।'
      );

      resetForm();
      await loadChildren();
    } catch (error) {
      setMessage(
        'जानकारी सेव नहीं हुई: ' +
          (error instanceof Error ? error.message : 'अज्ञात समस्या')
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleChildStatus(child: Child) {
    if (!supabase) return;

    const nextStatus = !child.active;
    const confirmed = window.confirm(
      nextStatus
        ? `${child.child_name} को फिर से Active करना है?`
        : `${child.child_name} को Inactive करना है?`
    );

    if (!confirmed) return;

    setMessage('');

    const { error } = await supabase
      .from('children')
      .update({ active: nextStatus })
      .eq('id', child.id)
      .eq('household_id', householdId);

    if (error) {
      setMessage('Status अपडेट नहीं हुआ: ' + error.message);
      return;
    }

    setMessage(
      nextStatus
        ? 'बच्चे का Status Active कर दिया गया।'
        : 'बच्चे का Status Inactive कर दिया गया।'
    );

    await loadChildren();
  }

  return (
    <section
      style={{
        maxWidth: 760,
        margin: '20px auto',
        padding: 20,
        background: '#fffdf7',
        border: '1px solid #e8e4d8',
        borderRadius: 16,
        color: '#263d32',
      }}
    >
      <h2 style={{ color: '#173d30', marginTop: 0 }}>
        Customer Profile और बच्चों की जानकारी
      </h2>

      <p style={{ color: '#53645a', lineHeight: 1.6 }}>
        यहाँ अपने परिवार के बच्चों की जानकारी जोड़ें और अपडेट करें। सही जानकारी
        से Kitchen Preparation और School Delivery में मदद मिलेगी।
      </p>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          margin: '18px 0',
        }}
      >
        <strong>बच्चों की सूची ({children.length})</strong>
        <button
          type="button"
          style={secondaryButton}
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
        >
          + नया बच्चा जोड़ें
        </button>
      </div>

      {showForm && (
        <div
          style={{
            borderTop: '1px solid #e5e5dc',
            paddingTop: 18,
            marginTop: 16,
          }}
        >
          <h3 style={{ color: '#173d30' }}>
            {editingId ? 'बच्चे की जानकारी Edit करें' : 'नया बच्चा जोड़ें'}
          </h3>

          <form onSubmit={saveDetails}>
            <label style={labelStyle}>बच्चे का पूरा नाम *</label>
            <input
              required
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              placeholder="बच्चे का नाम"
              style={inputStyle}
            />

            <label style={labelStyle}>Age Group *</label>
            <select
              required
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value)}
              style={inputStyle}
            >
              <option value="">बच्चे का आयु वर्ग चुनें</option>
              {ageGroups.map((age) => (
                <option key={age.value} value={age.value}>
                  {age.label}
                </option>
              ))}
            </select>

            <label style={labelStyle}>जन्मतिथि</label>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              style={inputStyle}
            />

            <label style={labelStyle}>स्कूल का नाम</label>
            <input
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              placeholder="जैसे Dream Land Academy"
              style={inputStyle}
            />

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle}>क्लास</label>
                <input
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="जैसे 2"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>सेक्शन</label>
                <input
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  placeholder="जैसे A"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>रोल नंबर</label>
                <input
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  placeholder="रोल नंबर"
                  style={inputStyle}
                />
              </div>
            </div>

            <label style={labelStyle}>खाने से जुड़ी पसंद और निर्देश</label>
            <textarea
              value={foodInstructions}
              onChange={(e) => setFoodInstructions(e.target.value)}
              placeholder="जैसे कम मसाले वाला खाना, पसंदीदा भोजन"
              style={{ ...inputStyle, minHeight: 76 }}
            />

            <label style={labelStyle}>Food Allergies</label>
            <textarea
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="जैसे मूंगफली, दूध आदि से एलर्जी"
              style={{ ...inputStyle, minHeight: 76 }}
            />

            <label style={labelStyle}>Kitchen / Special Instructions</label>
            <textarea
              value={kitchenInstructions}
              onChange={(e) => setKitchenInstructions(e.target.value)}
              placeholder="खाना तैयार करते समय विशेष सावधानी"
              style={{ ...inputStyle, minHeight: 76 }}
            />

            <button
              type="submit"
              disabled={saving}
              style={{
                ...primaryButton,
                opacity: saving ? 0.7 : 1,
              }}
            >
              {saving
                ? 'सेव हो रहा है...'
                : editingId
                ? 'बच्चे की जानकारी अपडेट करें'
                : 'बच्चे की जानकारी सेव करें'}
            </button>

            <button
              type="button"
              onClick={resetForm}
              style={{
                ...secondaryButton,
                width: '100%',
                marginTop: 10,
                padding: 12,
              }}
            >
              Cancel
            </button>
          </form>
        </div>
      )}

      {message && (
        <p
          role="status"
          style={{
            marginTop: 14,
            padding: 10,
            borderRadius: 8,
            background: message.includes('नहीं') ? '#fff1f0' : '#edf7ef',
            color: message.includes('नहीं') ? '#b42318' : '#21633c',
            overflowWrap: 'anywhere',
          }}
        >
          {message}
        </p>
      )}

      {loading ? (
        <p>बच्चों की जानकारी लोड हो रही है...</p>
      ) : children.length === 0 ? (
        <div
          style={{
            padding: 16,
            background: '#f4f7f1',
            borderRadius: 10,
            marginBottom: 16,
          }}
        >
          अभी कोई बच्चा सेव नहीं है। नया बच्चा जोड़ने के लिए ऊपर बटन दबाएँ।
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12, marginBottom: 20 }}>
          {children.map((child) => (
            <div
              key={child.id}
              style={{
                padding: 15,
                border: '1px solid #e0e6dc',
                borderRadius: 12,
                background: child.active ? '#ffffff' : '#f5f5f5',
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
                <div>
                  <strong style={{ fontSize: 17 }}>{child.child_name}</strong>
                  <div
                    style={{
                      fontSize: 12,
                      marginTop: 5,
                      color: child.active ? '#167044' : '#b42318',
                    }}
                  >
                    {child.active ? '● Active' : '● Inactive'}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    style={secondaryButton}
                    onClick={() => void startEditing(child)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    style={{
                      ...secondaryButton,
                      background: child.active ? '#fff1f0' : '#edf4ee',
                      color: child.active ? '#b42318' : '#1e563f',
                    }}
                    onClick={() => void toggleChildStatus(child)}
                  >
                    {child.active ? 'Inactive करें' : 'Active करें'}
                  </button>
                </div>
              </div>

              <div
                style={{
                  color: '#53645a',
                  fontSize: 13,
                  lineHeight: 1.8,
                  marginTop: 10,
                }}
              >
                <div>
                  Age Group:{' '}
                  {ageGroups.find((a) => a.value === child.age_group)?.label ||
                    child.age_group ||
                    '—'}
                </div>
                <div>जन्मतिथि: {child.date_of_birth || '—'}</div>
                <div>स्कूल: {child.school_name || '—'}</div>
                <div>
                  क्लास / सेक्शन:{' '}
                  {[child.class_name, child.section]
                    .filter(Boolean)
                    .join(' / ') || '—'}
                </div>
                <div>रोल नंबर: {child.roll_number || '—'}</div>
                <div>Food Instructions: {child.food_instructions || '—'}</div>
              </div>
            </div>
          ))}
        </div>
      )}

    </section>
  );
}
