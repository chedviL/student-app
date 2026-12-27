import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Check, X, Loader2 } from 'lucide-react';
import type { Student } from '../../types/student';
import type { TuitionBalance } from '../../types/tuition';
import ManualPaymentModal from './ManualPaymentModal';
import { updateStudent } from '../../api/studentsApi';
import { useStudents } from '../../context/StudentsContext';
import { usePersistentState } from '../../hooks/usePersistentState';
import { useToast } from '../../context/ToastContext';
import { matchesWords, normalizeText } from '../../utils/searchHelpers';
import { isFreeOfCharge } from '../../utils/tuitionRules';
import { RankSelect } from '../tuition/RankSelect';
import { useFadeOnChange } from '../../hooks/useFadeOnChange';

type SortKey = 'name' | 'balance';
type FilterStatus = 'all' | 'debt' | 'ok' | 'attention';

export type BalancesState = 'loading' | 'ready' | 'error';

function statusBadge(balance: TuitionBalance | undefined, student: Student, state: BalancesState) {
  // not loaded is not the same as a student that needs attention
  if (!balance && student.tuitionCurrency && state !== 'ready') {
    return <span style={{ fontSize: 12, color: '#8b6544' }}>{state === 'loading' ? '...' : 'לא נטען'}</span>;
  }
  const unset = !balance || balance.status === 'no_currency' || !student.tuitionCurrency;
  if (unset && !isFreeOfCharge(student.tuition)) {
    return <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: '#fff3e0', color: '#e65100' }}>דורש טיפול</span>;
  }
  if (balance && balance.currentBalance < 0) {
    return <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: '#ffebee', color: '#c62828' }}>חייב</span>;
  }
  return <span style={{ padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: '#e8f5e9', color: '#2e7d32' }}>תקין</span>;
}

export default function PaymentsStudentsTable({
  students,
  balances,
  balancesState = 'ready',
  onRefreshNeeded,
}: {
  students: Student[];
  balances: TuitionBalance[];
  balancesState?: BalancesState;
  onRefreshNeeded?: () => void;
}) {
  const navigate = useNavigate();
  const { updateLocal } = useStudents();
  const [search, setSearch] = usePersistentState("view:paymentsTable:search", '');
  const [filterStatus, setFilterStatus] = usePersistentState<FilterStatus>("view:paymentsTable:filterStatus", 'all');
  const [filterCurrency, setFilterCurrency] = usePersistentState("view:paymentsTable:filterCurrency", '');
  const [filterRank, setFilterRank] = usePersistentState("view:paymentsTable:filterRank", '');
  const [sortKey, setSortKey] = usePersistentState<SortKey>("view:paymentsTable:sortKey", 'name');
  const [sortAsc, setSortAsc] = usePersistentState("view:paymentsTable:sortAsc", true);
  // gentle fade of the rows when a filter or the sort changes (not on every keystroke)
  const rowsRef = useFadeOnChange<HTMLTableSectionElement>(JSON.stringify([filterStatus, filterCurrency, filterRank, sortKey, sortAsc]));
  const [showModal, setShowModal] = useState(false);

  // ── Row-level edit state ──
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ tuition: string; tuitionRank: string }>({ tuition: '', tuitionRank: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const toast = useToast();

  function startEdit(s: Student, e: React.MouseEvent) {
    e.stopPropagation();
    setEditingId(s.id);
    setEditDraft({ tuition: s.tuition ?? '', tuitionRank: s.tuitionRank ?? '' });
    setEditError('');
  }

  function cancelEdit(e: React.MouseEvent) {
    e.stopPropagation();
    setEditingId(null);
    setEditError('');
  }

  async function saveEdit(studentId: string, e: React.MouseEvent) {
    e.stopPropagation();
    setEditSaving(true);
    setEditError('');
    try {
      const saved = await updateStudent(studentId, { tuition: editDraft.tuition, tuitionRank: editDraft.tuitionRank });
      updateLocal(saved);
      setEditingId(null);
      toast.success('נשמר');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'שגיאה בשמירה');
    } finally {
      setEditSaving(false);
    }
  }

  const balanceMap = useMemo(() => {
    const m = new Map<string, TuitionBalance>();
    for (const b of balances) m.set(b.studentId, b);
    return m;
  }, [balances]);

  const ranks = useMemo(() => [...new Set(students.map((s) => s.tuitionRank).filter(Boolean))].sort(), [students]);

  const filtered = useMemo(() => {
    let list = students.filter((s) => {
      // class as a whole phrase: "קיבוץ ב" must not match every "קיבוץ" with a ב in the name
      if (search &&
        !matchesWords(search, [s.lastName, s.firstName, s.passportOrId]) &&
        !matchesWords(search, [s.fatherName]) &&
        !normalizeText(s.className).includes(normalizeText(search))
      ) return false;
      if (filterCurrency && s.tuitionCurrency !== filterCurrency) return false;
      if (filterRank && s.tuitionRank !== filterRank) return false;
      const bal = balanceMap.get(s.id);
      if (filterStatus === 'debt') return bal && bal.currentBalance < 0;
      if (filterStatus === 'ok') return bal && bal.currentBalance >= 0 && bal.status !== 'no_currency';
      if (filterStatus === 'attention') return !isFreeOfCharge(s.tuition) && (!s.tuitionCurrency || (bal && bal.status === 'no_currency'));
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortKey === 'balance') {
        const ba = balanceMap.get(a.id)?.currentBalance ?? 0;
        const bb = balanceMap.get(b.id)?.currentBalance ?? 0;
        return sortAsc ? ba - bb : bb - ba;
      }
      const cmp = `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'he');
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [students, search, filterStatus, filterCurrency, filterRank, sortKey, sortAsc, balanceMap]);

  const inp: React.CSSProperties = {
    padding: '7px 12px', borderRadius: 10, border: '1.5px solid rgba(200,134,63,0.4)',
    background: '#fffef9', color: '#4c2415', fontSize: 13, fontWeight: 600,
    fontFamily: 'inherit', outline: 'none',
  };

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((v) => !v);
    else { setSortKey(key); setSortAsc(true); }
  }

  return (
    <div style={{ direction: 'rtl' }}>
      {balancesState === 'error' && (
        <p role="alert" style={{ color: '#c62828', fontWeight: 700, fontSize: 14 }}>
          היתרות לא נטענו.{' '}
          <button onClick={() => onRefreshNeeded?.()} style={{ cursor: 'pointer' }}>לנסות שוב</button>
        </p>
      )}
      {/* Toolbar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16, alignItems: 'center' }}>
        <input
          style={{ ...inp, flex: '1 1 180px' }}
          placeholder="חיפוש שם / ת&quot;ז / שיעור / שם האב"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select style={inp} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as FilterStatus)}>
          <option value="all">כולם</option>
          <option value="debt">חייבים</option>
          <option value="ok">תקינים</option>
          <option value="attention">דורש טיפול</option>
        </select>
        <select style={inp} value={filterCurrency} onChange={(e) => setFilterCurrency(e.target.value)}>
          <option value="">כל המטבעות</option>
          <option value="ILS">₪ שקל</option>
          <option value="USD">$ דולר</option>
        </select>
        {ranks.length > 0 && (
          <select style={inp} value={filterRank} onChange={(e) => setFilterRank(e.target.value)}>
            <option value="">כל הדירוגים</option>
            {ranks.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        )}
        <button
          onClick={() => setShowModal(true)}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '8px 16px', borderRadius: 10,
            border: '1px solid rgba(200,134,63,0.45)',
            background: 'linear-gradient(180deg,#f5e6c8,#e8c98a)',
            color: '#5a3420', fontWeight: 800, fontSize: 13, cursor: 'pointer',
          }}
        >
          <Plus size={14} />
          תשלום ידני
        </button>
      </div>

      <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: 'calc(100vh - 340px)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ color: '#8b6544', fontWeight: 700, borderBottom: '2px solid rgba(231,212,175,0.9)', background: 'rgba(255,253,248,0.97)' }}>
              <th style={{ padding: '8px 6px', textAlign: 'center', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2, width: 36 }}></th>
              <th
                style={{ padding: '8px 12px', textAlign: 'right', cursor: 'pointer', userSelect: 'none', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}
                onClick={() => toggleSort('name')}
              >
                שם {sortKey === 'name' ? (sortAsc ? '↑' : '↓') : ''}
              </th>
              <th style={{ padding: '8px 12px', textAlign: 'right', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}>ת"ז / דרכון</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}>שיעור</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}>שם האב</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}>שכ"ל חודשי</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}>מטבע</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}>אמצעי</th>
              <th
                style={{ padding: '8px 12px', textAlign: 'left', cursor: 'pointer', userSelect: 'none', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}
                onClick={() => toggleSort('balance')}
              >
                יתרה {sortKey === 'balance' ? (sortAsc ? '↑' : '↓') : ''}
              </th>
              <th style={{ padding: '8px 12px', textAlign: 'center', position: 'sticky', top: 0, background: 'rgba(255,253,248,0.97)', zIndex: 2 }}>סטטוס</th>
            </tr>
          </thead>
          <tbody ref={rowsRef}>
            {filtered.length === 0 && (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 24, color: '#8b6544' }}>לא נמצאו תלמידים</td></tr>
            )}
            {filtered.map((s) => {
              const bal = balanceMap.get(s.id);
              const sym = s.tuitionCurrency === 'USD' ? '$' : s.tuitionCurrency === 'ILS' ? '₪' : '';
              const balVal = bal?.currentBalance;
              const isEditing = editingId === s.id;
              const cellInp: React.CSSProperties = {
                padding: '3px 7px', borderRadius: 7, border: '1.5px solid #c58a46',
                background: '#fffef9', color: '#4c2415', fontSize: 13, fontWeight: 700,
                fontFamily: 'inherit', outline: 'none', width: '100%',
              };
              return (
                <tr
                  key={s.id}
                  onClick={() => !isEditing && navigate(`/student/${encodeURIComponent(s.passportOrId || s.id)}/tuition`)}
                  style={{
                    borderBottom: '1px solid rgba(231,212,175,0.35)',
                    cursor: isEditing ? 'default' : 'pointer',
                    transition: 'background 0.15s',
                    background: isEditing ? 'rgba(255,248,220,0.85)' : undefined,
                  }}
                  onMouseEnter={(e) => { if (!isEditing) e.currentTarget.style.background = 'rgba(255,248,230,0.7)'; }}
                  onMouseLeave={(e) => { if (!isEditing) e.currentTarget.style.background = ''; }}
                >
                  {/* Edit button / Save+Cancel */}
                  <td style={{ padding: '6px', textAlign: 'center', width: 36 }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'center' }}>
                        {editSaving
                          ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite', color: '#8b6544' }} />
                          : <>
                              <button onClick={(e) => saveEdit(s.id, e)} title="שמור"
                                style={{ width: 22, height: 22, borderRadius: 6, border: 'none', background: '#c8f0c8', color: '#1b5e20', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Check size={12} />
                              </button>
                              <button onClick={cancelEdit} title="בטל"
                                style={{ width: 22, height: 22, borderRadius: 6, border: 'none', background: '#fde0dc', color: '#7f1616', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <X size={12} />
                              </button>
                            </>
                        }
                      </div>
                    ) : (
                      <button onClick={(e) => startEdit(s, e)} title="ערוך"
                        style={{ width: 26, height: 26, borderRadius: 7, border: '1px solid rgba(200,134,63,0.35)', background: 'rgba(245,230,200,0.5)', color: '#c8863f', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.15s' }}>
                        <Pencil size={13} />
                      </button>
                    )}
                  </td>

                  <td style={{ padding: '9px 12px', fontWeight: 700, color: '#4c2415' }}>{s.lastName} {s.firstName}</td>
                  <td style={{ padding: '9px 12px', color: '#8b6544' }}>{s.passportOrId || '—'}</td>
                  <td style={{ padding: '9px 12px', color: '#8b6544' }}>{s.className || '—'}</td>
                  <td style={{ padding: '9px 12px', color: '#8b6544' }}>{s.fatherName || '—'}</td>

                  {/* שכ"ל — editable */}
                  <td style={{ padding: '6px 12px', color: '#5a3420' }}>
                    {isEditing ? (
                      <input
                        style={{ ...cellInp, width: 80 }}
                        value={editDraft.tuition}
                        onChange={(e) => setEditDraft((d) => ({ ...d, tuition: e.target.value }))}
                        onClick={(e) => e.stopPropagation()}
                        dir="ltr"
                      />
                    ) : (
                      s.tuition ? `${s.tuition} ${sym}` : '—'
                    )}
                  </td>

                  <td style={{ padding: '9px 12px', color: '#5a3420' }}>{s.tuitionCurrency || '—'}</td>

                  {/* אמצעי (tuitionRank) — editable */}
                  <td style={{ padding: '6px 12px', color: '#8b6544' }}>
                    {isEditing ? (
                      <RankSelect
                        style={{ ...cellInp, width: 110 }}
                        value={editDraft.tuitionRank}
                        onChange={(v) => setEditDraft((d) => ({ ...d, tuitionRank: v }))}
                      />
                    ) : (
                      s.tuitionRank || '—'
                    )}
                  </td>

                  <td style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 800, direction: 'ltr', color: balVal === undefined ? '#8b6544' : balVal < 0 ? '#c62828' : '#2e7d32' }}>
                    {balVal === undefined ? '—' : `${balVal < 0 ? '-' : '+'}${Math.abs(balVal).toLocaleString('he-IL')} ${sym}`}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                    {editError && isEditing
                      ? <span style={{ fontSize: 11, color: '#c62828' }}>{editError}</span>
                      : statusBadge(bal, s, balancesState)
                    }
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showModal && (
        <ManualPaymentModal
          students={students}
          onClose={() => setShowModal(false)}
          onSaved={() => onRefreshNeeded?.()}
        />
      )}
    </div>
  );
}
