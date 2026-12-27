import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, Pencil, User, Users } from 'lucide-react';
import { BulkPicker } from '../components/edit/BulkPicker';
import { EditForm } from '../components/edit/EditForm';
import { EDIT_SECTIONS, type EditSection } from '../components/edit/editSections';
import { StudentPicker } from '../components/edit/StudentPicker';
import { useStudents } from '../context/StudentsContext';
import type { Student } from '../types/student';
import './EditPage.css';

const STEPS = ['בחר מצב', 'בחר תלמיד/ים', 'בחר תחום', 'ערוך'];

/** Editing in four steps: one student or a group, who, which area, and the form itself. */
export default function EditPage() {
  const { students } = useStudents();
  const [mode, setMode] = useState<'single' | 'bulk' | null>(null);
  const [picked, setPicked] = useState<Student[]>([]);
  const [section, setSection] = useState<EditSection['id'] | null>(null);

  const step = !mode ? 1 : picked.length === 0 ? 2 : !section ? 3 : 4;

  // always the current data, not the copy from when the student was picked: otherwise
  // a second edit starts from old values
  const currentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const current = picked.map((s) => currentById.get(s.id) ?? s);

  function reset() {
    setMode(null);
    setPicked([]);
    setSection(null);
  }

  // after saving or going back: the same people, another area
  const backToSections = () => setSection(null);

  return (
    <motion.div className="search-page with-navbar" initial={false} animate={{ opacity: 1 }}>
      <div className="search-shell">
        <div className="edit-page-header">
          <h2 className="edit-page-title">
            <Pencil size={28} className="edit-page-title-icon" />
            עריכת תלמידים
          </h2>
          <p className="edit-page-subtitle">ערוך תלמיד בודד או שנה נתונים לקבוצת תלמידים בבת אחת</p>
        </div>

        <StepIndicator current={step} />

        <AnimatePresence mode="wait">
          {step === 1 && (
            <StepPanel key="mode">
              <div className="edit-modes-grid edit-modes-grid--narrow">
                <ModeCard
                  icon={<User size={26} />}
                  iconClass="icon-personal"
                  label="תלמיד בודד"
                  desc="חפש תלמיד ועדכן את הנתונים שלו"
                  onClick={() => setMode('single')}
                />
                <ModeCard
                  icon={<Users size={26} />}
                  iconClass="icon-class"
                  label="עריכה בקבוצה"
                  desc="בחר שיעור, קהילה או תלמידים ידנית — שנה בבת אחת"
                  onClick={() => setMode('bulk')}
                />
              </div>
            </StepPanel>
          )}

          {step === 2 && (
            <StepPanel key={`pick-${mode}`}>
              <div className="edit-back-row">
                <button className="edit-back-link" onClick={reset}>
                  <ChevronRight size={15} /> חזרה
                </button>
              </div>
              {mode === 'single' ? (
                <StudentPicker onSelect={(student) => setPicked([student])} />
              ) : (
                <BulkPicker onConfirm={setPicked} />
              )}
            </StepPanel>
          )}

          {step === 3 && (
            <StepPanel key="section">
              {/* a group is described as it was when it was chosen */}
              <PickedBanner students={mode === 'bulk' ? picked : current} isGroup={mode === 'bulk'} onChange={reset} />
              <div className="edit-modes-grid">
                {EDIT_SECTIONS.map(({ id, icon: Icon, iconClass, label, desc }) => (
                  <ModeCard
                    key={id}
                    icon={<Icon size={24} />}
                    iconClass={iconClass}
                    label={label}
                    desc={desc}
                    onClick={() => setSection(id)}
                  />
                ))}
              </div>
            </StepPanel>
          )}

          {step === 4 && section && (
            <StepPanel key="form">
              <EditForm section={section} students={current} onDone={backToSections} onBack={backToSections} />
            </StepPanel>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="edit-steps">
      {STEPS.map((label, i) => {
        const number = i + 1;
        const done = current > number;
        return (
          <Fragment key={label}>
            {i > 0 && <div className="edit-step-line" />}
            <div className={`edit-step ${current === number ? 'active' : ''} ${done ? 'done' : ''}`}>
              <span className="edit-step-num">{done ? '✓' : number}</span>
              {label}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

/** One step. It slides in, and out when moving to the next one. */
function StepPanel({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3 }}
    >
      {children}
    </motion.div>
  );
}

function ModeCard({ icon, iconClass, label, desc, onClick }: {
  icon: ReactNode;
  iconClass: string;
  label: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <div className="edit-mode-card" onClick={onClick}>
      <div className={`edit-mode-icon ${iconClass}`}>{icon}</div>
      <span className="edit-mode-label">{label}</span>
      <span className="edit-mode-desc">{desc}</span>
    </div>
  );
}

/** Who is being edited, with a button to choose someone else. */
function PickedBanner({ students, isGroup, onChange }: { students: Student[]; isGroup: boolean; onChange: () => void }) {
  const [student] = students;
  const classNames = [...new Set(students.map((s) => s.className).filter(Boolean))].join(', ');

  return (
    <div className={`edit-student-banner${isGroup ? ' edit-student-banner--group' : ''}`}>
      {isGroup ? (
        <div>
          <div className="edit-student-banner-name">
            <Users size={18} className="edit-student-banner-icon" />
            {students.length} תלמידים נבחרו
          </div>
          <div className="edit-student-banner-meta">{classNames || 'שיעורים מעורבים'}</div>
        </div>
      ) : (
        <div>
          <div className="edit-student-banner-name">{student.lastName} {student.firstName}</div>
          <div className="edit-student-banner-meta">
            ת"ז: {student.passportOrId || '-'} &nbsp;|&nbsp; שיעור: {student.className || '-'}
          </div>
        </div>
      )}
      <button className="edit-change-btn" onClick={onChange}>החלף</button>
    </div>
  );
}
