import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabaseclient';

import CustomerNotifications from './CustomerNotifications';
type AnyRow = Record<string, any>;

type Props = {
  user: {
    id: string;
    email?: string;
    user_metadata?: { full_name?: string };
  };
};

const todayLocal = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return [year, month, day].join('-');
};

const normalizeSlot = (value: unknown) =>
  String(value || '')
    .trim()
    .toLowerCase();

const normalizeCategory = (value: unknown) =>
  String(value || '')
    .trim()
    .toLowerCase();

// Admin Menu uses Lunch/Breakfast as meal types. The order's "morning"
// value is only its preparation/delivery slot, not the meal type.
const isKidsMenu = (menu: AnyRow) => {
  const category = normalizeCategory(menu.category);
  return category === 'kids' || category === 'kids lunch';
};

const isBreakfastMenu = (menu: AnyRow) => {
  const category = normalizeCategory(menu.category);
  return ['adult', 'family', 'general'].includes(category);
};

const isKidsMenuSlot = (value: unknown) =>
  ['lunch', 'morning'].includes(normalizeSlot(value));

const isBreakfastMenuSlot = (value: unknown) =>
  normalizeSlot(value) === 'breakfast';

export default function KitchenDashboard({ user }: Props) {
  const [orders, setOrders] = useState<AnyRow[]>([]);
  const [children, setChildren] = useState<AnyRow[]>([]);
  const [recipients, setRecipients] = useState<AnyRow[]>([]);
  const [households, setHouseholds] = useState<AnyRow[]>([]);
  const [safety, setSafety] = useState<AnyRow[]>([]);
  const [dailyMenus, setDailyMenus] = useState<AnyRow[]>([]);
  const [menuItems, setMenuItems] = useState<AnyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayLocal());
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) {
      setMessage(
        'Supabase कनेक्शन उपलब्ध नहीं है। Environment Variables जाँचें।'
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage('');

    const [
      orderResult,
      childResult,
      recipientResult,
      householdResult,
      safetyResult,
      menuResult,
      menuItemResult,
    ] = await Promise.all([
      supabase
        .from('delivery_orders')
        .select('*')
        .eq('delivery_date', selectedDate)
        .order('created_at', { ascending: true }),

      supabase.from('children').select('*'),

      supabase.from('household_recipients').select('*'),

      supabase.from('households').select('*'),

      supabase.from('child_food_safety').select('*'),

      supabase.from('daily_menus').select('*').eq('menu_date', selectedDate),

      supabase.from('menu_items').select('*').eq('active', true),
    ]);

    const failed = [
      orderResult,
      childResult,
      recipientResult,
      householdResult,
      safetyResult,
      menuResult,
      menuItemResult,
    ].find((result) => result.error);

    if (failed?.error) {
      setMessage('Kitchen जानकारी लोड नहीं हुई: ' + failed.error.message);
      setLoading(false);
      return;
    }

    setOrders(orderResult.data || []);
    setChildren(childResult.data || []);
    setRecipients(recipientResult.data || []);
    setHouseholds(householdResult.data || []);
    setSafety(safetyResult.data || []);
    setDailyMenus(menuResult.data || []);
    setMenuItems(menuItemResult.data || []);

    setLoading(false);
  }, [selectedDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateKitchenStatus = async (
    orderId: string,
    newStatus: 'preparing' | 'ready'
  ) => {
    if (!supabase || updatingOrderId) return;

    const confirmed = window.confirm(
      newStatus === 'preparing'
        ? 'क्या आप इस Order की तैयारी शुरू करना चाहते हैं?'
        : 'क्या यह Order पूरी तरह तैयार और पैक हो गया है?'
    );

    if (!confirmed) return;

    setUpdatingOrderId(orderId);
    setMessage('');

    try {
      const { error } = await supabase.rpc('kitchen_update_order_status', {
        p_order_id: orderId,
        p_new_status: newStatus,
      });

      if (error) throw error;

      await loadData();

      setMessage(
        newStatus === 'preparing'
          ? 'Order की तैयारी शुरू हो गई है।'
          : 'Order Ready मार्क कर दिया गया है।'
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'अज्ञात समस्या';

      setMessage('Status अपडेट नहीं हुआ: ' + detail);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const preparedRows = useMemo<AnyRow[]>(() => {
    return orders
      .filter((order) =>
        ['pending', 'preparing', 'ready'].includes(
          String(order.status || '').toLowerCase()
        )
      )
      .map((order) => {
        const child = children.find((item) => item.id === order.child_id);

        const recipient = recipients.find(
          (item) => item.id === order.recipient_id
        );

        const household = households.find(
          (item) =>
            item.id ===
            (order.household_id ||
              child?.household_id ||
              recipient?.household_id)
        );

        const foodSafety = safety.find(
          (item) => item.child_id === order.child_id
        );

        const isBreakfast =
          order.order_source === 'adult_subscription' ||
          order.order_source === 'family' ||
          Boolean(order.recipient_id);

        const slotMenus = dailyMenus
          .filter((menu) => {
            if (isBreakfast) {
              return (
                isBreakfastMenuSlot(menu.meal_slot) && isBreakfastMenu(menu)
              );
            }

            return isKidsMenuSlot(menu.meal_slot) && isKidsMenu(menu);
          })
          .map((menu) => {
            const menuItem = menuItems.find(
              (item) => item.id === menu.menu_item_id
            );

            return {
              ...menu,
              item_name: menuItem?.item_name || 'डिश का नाम उपलब्ध नहीं',
              item_category: menu.category || menuItem?.category || 'अन्य',
            };
          });

        return {
          ...order,
          child,
          recipient,
          household,
          foodSafety,
          slotMenus,
          isBreakfast,
        };
      });
  }, [orders, children, recipients, households, safety, dailyMenus, menuItems]);

  const schoolGroups = useMemo(() => {
    const groups = new Map<string, AnyRow[]>();

    preparedRows.forEach((row) => {
      const groupName = row.isBreakfast
        ? '🍱 Morning Breakfast'
        : String(row.child?.school_name || 'स्कूल की जानकारी नहीं').trim();

      const list = groups.get(groupName) || [];
      list.push(row);
      groups.set(groupName, list);
    });

    return Array.from(groups.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], 'hi')
    );
  }, [preparedRows]);

  const slotGroups = useMemo(() => {
    const groups = new Map<string, number>();

    preparedRows.forEach((row) => {
      const slot = row.meal_slot || 'समय निर्धारित नहीं';
      groups.set(slot, (groups.get(slot) || 0) + 1);
    });

    return Array.from(groups.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], 'hi')
    );
  }, [preparedRows]);
  const statusCounts = useMemo(
    () => ({
      pending: preparedRows.filter((row) => row.status === 'pending').length,
      preparing: preparedRows.filter((row) => row.status === 'preparing')
        .length,
      ready: preparedRows.filter((row) => row.status === 'ready').length,
    }),
    [preparedRows]
  );
  const statusLabel = (status: string) => {
    const labels: Record<string, string> = {
      pending: 'तैयारी बाकी',
      preparing: 'तैयारी जारी',
      ready: 'Ready / Packed',
    };

    return labels[status] || '-';
  };

  // Kitchen prepares every valid order, regardless of pickup or delivery.
  // Delivery fulfillment and rider status remain Admin/Rider responsibilities.
  const canUpdateStatus = (row: AnyRow) =>
    row.delivery_date >= todayLocal() &&
    (row.status === 'pending' || row.status === 'preparing');

  const statusStyle = (status: string): React.CSSProperties => {
    const colors: Record<string, { bg: string; color: string }> = {
      pending: { bg: '#fff3e6', color: '#a45c25' },
      preparing: { bg: '#eaf1ff', color: '#315ca8' },
      ready: { bg: '#e8f5eb', color: '#1e7040' },
    };

    const selected = colors[status] || {
      bg: '#f0f0f0',
      color: '#555',
    };

    return {
      display: 'inline-block',
      padding: '5px 9px',
      borderRadius: 7,
      background: selected.bg,
      color: selected.color,
      fontSize: 11,
      fontWeight: 800,
    };
  };

  return (
    <main style={styles.page}>
      <CustomerNotifications />
      <header style={styles.header}>
        <div>
          <div style={styles.eyebrow}>KANHA BITES • KITCHEN OPERATIONS</div>

          <h1 style={styles.title}>Kitchen Dashboard</h1>

          <p style={styles.subTitle}>
            नमस्ते{' '}
            {user.user_metadata?.full_name || user.email || 'Kitchen Team'} — आज
            की तैयारी और पैकिंग सूची
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          style={styles.refreshButton}
          disabled={loading || Boolean(updatingOrderId)}
        >
          ↻ Refresh
        </button>
      </header>

      <section style={styles.toolbar}>
        <label style={styles.dateLabel}>
          तैयारी की तारीख
          <input
            type="date"
            value={selectedDate}
            onChange={(event) => setSelectedDate(event.target.value)}
            style={styles.dateInput}
          />
        </label>

        <div style={styles.stat}>
          <strong style={styles.statStrong}>{preparedRows.length}</strong>
          <span>कुल पैकेट</span>
        </div>

        <div style={styles.stat}>
          <strong style={styles.statStrong}>{schoolGroups.length}</strong>
          <span>स्कूल / सर्विस ग्रुप</span>
        </div>

        <div style={styles.stat}>
          <strong style={styles.statStrong}>{slotGroups.length}</strong>
          <span>Preparation Slots</span>
        </div>

        <div style={styles.stat}>
          <strong style={styles.statStrong}>{statusCounts.pending}</strong>
          <span>Pending Orders</span>
        </div>

        <div style={styles.stat}>
          <strong style={styles.statStrong}>{statusCounts.preparing}</strong>
          <span>Preparing</span>
        </div>

        <div style={styles.stat}>
          <strong style={styles.statStrong}>{statusCounts.ready}</strong>
          <span>Ready / Packed</span>
        </div>
      </section>

      {message && (
        <div
          role="status"
          style={{
            ...styles.message,
            background:
              message.includes('नहीं') || message.includes('Error')
                ? '#fff1ed'
                : '#eaf5ed',
            color:
              message.includes('नहीं') || message.includes('Error')
                ? '#9d3324'
                : '#1e7040',
          }}
        >
          {message}
        </div>
      )}

      <section style={styles.group}>
        <h2 style={styles.groupTitle}>🍱 आज का Kitchen Menu</h2>

        {[
          {
            key: 'kids',
            title: '🎒 Kids Tiffin / Lunch',
            matches: (menu: AnyRow) =>
              isKidsMenuSlot(menu.meal_slot) && isKidsMenu(menu),
          },
          {
            key: 'breakfast',
            title: '🍱 Morning Breakfast',
            matches: (menu: AnyRow) =>
              isBreakfastMenuSlot(menu.meal_slot) && isBreakfastMenu(menu),
          },
        ].map((section) => {
          const sectionMenus = dailyMenus.filter(section.matches);

          return (
            <div key={section.key} style={{ marginTop: 16 }}>
              <h3 style={{ fontSize: 15, color: '#1e563f' }}>
                {section.title}
              </h3>

              {sectionMenus.length > 0 ? (
                sectionMenus.map((menu) => {
                  const item = menuItems.find(
                    (mi) => mi.id === menu.menu_item_id
                  );

                  return (
                    <div key={menu.id} style={styles.menuItem}>
                      <strong>
                        {menu.category || item?.category || 'अन्य'}
                      </strong>
                      <span>{item?.item_name || 'डिश का नाम उपलब्ध नहीं'}</span>
                      {menu.notes && (
                        <small style={styles.small}>{menu.notes}</small>
                      )}
                    </div>
                  );
                })
              ) : (
                <p style={styles.noMenu}>इस सेवा का मेन्यू अभी सेट नहीं है।</p>
              )}
            </div>
          );
        })}
      </section>

      {loading ? (
        <div style={styles.empty}>Kitchen Orders लोड हो रहे हैं...</div>
      ) : preparedRows.length === 0 ? (
        <div style={styles.empty}>
          इस तारीख के लिए कोई Pending, Preparing या Ready Order नहीं है। पहले
          Admin Panel से Daily Orders Generate करें।
        </div>
      ) : (
        <>
          <section style={styles.slotSection}>
            <h2 style={styles.sectionTitle}>आज के Preparation Time Slots</h2>

            <div style={styles.slotList}>
              {slotGroups.map(([slot, count]) => (
                <div key={slot} style={styles.slotCard}>
                  <strong>{slot}</strong>
                  <span>{count} पैकेट</span>
                </div>
              ))}
            </div>
          </section>

          {schoolGroups.map(([school, rows]) => (
            <section key={school} style={styles.group}>
              <div style={styles.groupHeader}>
                <div>
                  <h2 style={styles.groupTitle}>{school}</h2>
                  <span style={styles.groupMeta}>{rows.length} पैकेट</span>
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  style={styles.printButton}
                >
                  Print List
                </button>
              </div>

              <div style={styles.orderList}>
                {rows.map((row) => {
                  const personName = row.isBreakfast
                    ? row.recipient?.full_name || 'Recipient का नाम उपलब्ध नहीं'
                    : row.child?.child_name || 'बच्चे का नाम उपलब्ध नहीं';

                  const preferences = row.isBreakfast
                    ? row.recipient?.food_preferences
                    : row.child?.food_instructions;

                  const allergyNotes = row.isBreakfast
                    ? row.recipient?.allergy_notes
                    : row.foodSafety?.allergy_details;

                  const isUpdating = updatingOrderId === row.id;

                  return (
                    <article key={row.id} style={styles.orderCard}>
                      <div style={styles.orderTop}>
                        <div>
                          <div style={styles.serviceTag}>
                            {row.isBreakfast
                              ? '🍱 MORNING BREAKFAST'
                              : '🎒 KIDS TIFFIN'}
                          </div>

                          <h3 style={styles.childName}>{personName}</h3>

                          <small style={styles.small}>
                            घर: {row.household?.household_name || '-'}
                          </small>

                          {row.isBreakfast && row.recipient && (
                            <small style={styles.small}>
                              रिश्ता: {row.recipient.relationship || '-'}
                              {' · '}
                              उम्र समूह: {row.recipient.age_group || '-'}
                            </small>
                          )}
                        </div>

                        <div style={styles.deliverySlot}>
                          {row.meal_slot || 'समय निर्धारित नहीं'}
                        </div>
                      </div>

                      <div style={styles.detailsGrid}>
                        {!row.isBreakfast && (
                          <>
                            <div style={styles.detailBox}>
                              <span style={styles.detailLabel}>स्कूल</span>
                              <strong>{row.child?.school_name || '-'}</strong>
                            </div>

                            <div style={styles.detailBox}>
                              <span style={styles.detailLabel}>Age Group</span>
                              <strong>
                                {row.child?.age_group ||
                                  'उम्र समूह उपलब्ध नहीं'}
                              </strong>
                            </div>

                            <div style={styles.detailBox}>
                              <span style={styles.detailLabel}>
                                क्लास / सेक्शन
                              </span>
                              <strong>
                                {row.child?.class_name || '-'}
                                {row.child?.section
                                  ? ' / ' + row.child.section
                                  : ''}
                              </strong>
                            </div>

                            <div style={styles.detailBox}>
                              <span style={styles.detailLabel}>रोल नंबर</span>
                              <strong>{row.child?.roll_number || '-'}</strong>
                            </div>
                          </>
                        )}

                        {row.isBreakfast && (
                          <div style={styles.detailBox}>
                            <span style={styles.detailLabel}>
                              Recipient जानकारी
                            </span>
                            <strong>
                              {row.recipient?.full_name || 'नाम उपलब्ध नहीं'}
                            </strong>
                            <span>
                              {row.recipient?.age_group ||
                                'उम्र समूह उपलब्ध नहीं'}
                            </span>
                          </div>
                        )}

                        <div style={styles.detailBox}>
                          <span style={styles.detailLabel}>
                            Meal Category / Dish
                          </span>

                          {row.slotMenus?.length ? (
                            row.slotMenus.map((menu: AnyRow, index: number) => (
                              <div
                                key={menu.id || index}
                                style={styles.menuItem}
                              >
                                <strong>{menu.item_category}</strong>
                                <span>{menu.item_name}</span>

                                {menu.notes && (
                                  <small style={styles.small}>
                                    {menu.notes}
                                  </small>
                                )}
                              </div>
                            ))
                          ) : (
                            <span style={styles.noMenu}>
                              इस स्लॉट का मेन्यू सेट नहीं है
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={styles.instructionBox}>
                        <span style={styles.detailLabel}>
                          {row.isBreakfast
                            ? 'Food Preferences'
                            : 'खाने के निर्देश'}
                        </span>

                        <p style={styles.instructionText}>
                          {preferences || 'कोई विशेष निर्देश नहीं'}
                        </p>
                      </div>

                      {allergyNotes && (
                        <div style={styles.allergyBox}>
                          <strong>⚠ एलर्जी / Allergy</strong>
                          <p>{allergyNotes}</p>
                        </div>
                      )}

                      {!row.isBreakfast &&
                        row.foodSafety?.kitchen_instructions && (
                          <div style={styles.specialBox}>
                            <strong>विशेष Kitchen Instructions</strong>
                            <p>{row.foodSafety.kitchen_instructions}</p>
                          </div>
                        )}

                      {!row.isBreakfast &&
                        row.foodSafety?.special_handling_code && (
                          <div style={styles.handlingBox}>
                            <strong>Special Handling Code:</strong>{' '}
                            {row.foodSafety.special_handling_code}
                          </div>
                        )}

                      <div style={styles.orderFooter}>
                        <span>
                          Kitchen Status:{' '}
                          <strong style={statusStyle(row.status)}>
                            {statusLabel(row.status)}
                          </strong>
                        </span>

                        <span style={styles.orderId}>
                          Order: {String(row.id).slice(0, 8)}
                        </span>
                      </div>

                      {canUpdateStatus(row) && (
                        <div style={styles.actionRow}>
                          {row.status === 'pending' && (
                            <button
                              type="button"
                              disabled={Boolean(updatingOrderId)}
                              onClick={() =>
                                void updateKitchenStatus(row.id, 'preparing')
                              }
                              style={{
                                ...styles.prepareButton,
                                opacity: updatingOrderId ? 0.6 : 1,
                              }}
                            >
                              {isUpdating
                                ? 'अपडेट हो रहा है...'
                                : '▶ Start Preparing'}
                            </button>
                          )}

                          {row.status === 'preparing' && (
                            <button
                              type="button"
                              disabled={Boolean(updatingOrderId)}
                              onClick={() =>
                                void updateKitchenStatus(row.id, 'ready')
                              }
                              style={{
                                ...styles.readyButton,
                                opacity: updatingOrderId ? 0.6 : 1,
                              }}
                            >
                              {isUpdating
                                ? 'अपडेट हो रहा है...'
                                : '✓ Mark Ready'}
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          <p style={styles.note}>
            नोट: मेन्यू तारीख और Meal Slot के अनुसार दिखाया जाता है। एक ही स्लॉट
            का निर्धारित मेन्यू उस स्लॉट के सभी संबंधित Orders को दिखेगा। Kids
            की Allergy जानकारी Child Food Safety रिकॉर्ड से और Breakfast की
            Allergy तथा Food Preferences Recipient रिकॉर्ड से ली जाती हैं।
          </p>
        </>
      )}
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    maxWidth: 1180,
    margin: '0 auto',
    padding: '20px 16px 48px',
    color: '#18352b',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
    flexWrap: 'wrap',
    marginBottom: 20,
  },
  eyebrow: {
    color: '#b66a2c',
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: 1.5,
  },
  title: {
    margin: '6px 0',
    fontSize: 28,
    color: '#173d30',
  },
  subTitle: {
    margin: 0,
    color: '#66766e',
  },
  refreshButton: {
    border: 0,
    borderRadius: 10,
    padding: '11px 16px',
    background: '#1e563f',
    color: 'white',
    fontWeight: 700,
    cursor: 'pointer',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'end',
    flexWrap: 'wrap',
    gap: 14,
    background: '#f5f2e9',
    border: '1px solid #e8e1d2',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  dateLabel: {
    display: 'grid',
    gap: 6,
    fontSize: 12,
    fontWeight: 700,
    color: '#52645a',
  },
  dateInput: {
    border: '1px solid #d6d2c8',
    borderRadius: 9,
    padding: 10,
    background: 'white',
    color: '#18352b',
    fontSize: 14,
  },
  stat: {
    minWidth: 110,
    display: 'grid',
    gap: 2,
    padding: '4px 14px',
    borderLeft: '1px solid #ded8ca',
  },
  statStrong: {
    fontSize: 23,
    color: '#1e563f',
  },
  slotSection: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 17,
    color: '#173d30',
    margin: '0 0 12px',
  },
  slotList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
  },
  slotCard: {
    display: 'grid',
    gap: 5,
    background: '#edf5ef',
    border: '1px solid #d6e6d9',
    borderRadius: 11,
    padding: '12px 16px',
    color: '#1e563f',
    fontSize: 13,
  },
  group: {
    background: 'white',
    border: '1px solid #e6e9e4',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    boxShadow: '0 4px 18px rgba(24,53,43,.05)',
  },
  groupHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  groupTitle: {
    margin: 0,
    fontSize: 19,
  },
  groupMeta: {
    color: '#64746b',
    fontSize: 12,
  },
  printButton: {
    border: '1px solid #cbd8cf',
    background: '#f7faf7',
    color: '#1e563f',
    borderRadius: 9,
    padding: '8px 12px',
    cursor: 'pointer',
    fontWeight: 700,
  },
  orderList: {
    display: 'grid',
    gap: 12,
  },
  orderCard: {
    border: '1px solid #e5e9e4',
    borderRadius: 13,
    padding: 14,
    background: '#fffefa',
  },
  orderTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  serviceTag: {
    display: 'inline-block',
    color: '#a45c25',
    background: '#fff3e6',
    borderRadius: 6,
    padding: '4px 7px',
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  childName: {
    margin: 0,
    fontSize: 17,
    color: '#173d30',
  },
  small: {
    display: 'block',
    color: '#718078',
    fontSize: 11,
    marginTop: 4,
  },
  deliverySlot: {
    background: '#edf5ef',
    color: '#1e563f',
    padding: '7px 11px',
    borderRadius: 8,
    fontSize: 12,
    fontWeight: 800,
  },
  detailsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
    gap: 10,
    marginBottom: 12,
  },
  detailBox: {
    display: 'grid',
    alignContent: 'start',
    gap: 6,
    background: '#f7f7f1',
    borderRadius: 9,
    padding: 10,
    fontSize: 13,
  },
  detailLabel: {
    color: '#718078',
    fontSize: 11,
    fontWeight: 700,
  },
  menuItem: {
    display: 'grid',
    gap: 3,
    padding: '6px 0',
    borderBottom: '1px solid #e5e9e4',
  },
  noMenu: {
    color: '#a15c20',
    fontSize: 12,
  },
  instructionBox: {
    background: '#f7f7f1',
    borderRadius: 9,
    padding: 10,
    marginBottom: 10,
  },
  instructionText: {
    margin: '5px 0 0',
    fontSize: 13,
  },
  allergyBox: {
    background: '#fff0ed',
    border: '1px solid #f3c6bd',
    color: '#a12c20',
    borderRadius: 9,
    padding: 11,
    marginBottom: 9,
    fontSize: 13,
  },
  specialBox: {
    background: '#fff8e8',
    border: '1px solid #f0dfb3',
    color: '#78531c',
    borderRadius: 9,
    padding: 11,
    marginBottom: 9,
    fontSize: 13,
  },
  handlingBox: {
    background: '#f1f0fa',
    color: '#51458b',
    borderRadius: 9,
    padding: 10,
    marginBottom: 9,
    fontSize: 12,
  },
  orderFooter: {
    display: 'flex',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderTop: '1px solid #e8eae5',
    paddingTop: 10,
    marginTop: 10,
    fontSize: 11,
    color: '#64746b',
  },
  orderId: {
    color: '#87928b',
  },
  actionRow: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 10,
    flexWrap: 'wrap',
    borderTop: '1px solid #e8eae5',
    marginTop: 12,
    paddingTop: 12,
  },
  prepareButton: {
    border: 0,
    borderRadius: 9,
    padding: '10px 15px',
    background: '#315ca8',
    color: 'white',
    fontWeight: 800,
    cursor: 'pointer',
  },
  readyButton: {
    border: 0,
    borderRadius: 9,
    padding: '10px 15px',
    background: '#1e7040',
    color: 'white',
    fontWeight: 800,
    cursor: 'pointer',
  },
  message: {
    background: '#eaf5ed',
    color: '#1e7040',
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
  },
  empty: {
    background: '#f7f6f0',
    border: '1px dashed #c9cfc8',
    borderRadius: 14,
    padding: 28,
    textAlign: 'center',
    color: '#68766e',
  },
  note: {
    color: '#738078',
    fontSize: 12,
    lineHeight: 1.6,
    marginTop: 16,
  },
};
