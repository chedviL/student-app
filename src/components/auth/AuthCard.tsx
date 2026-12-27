import type { FormEvent, InputHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import logo from '../../assets/logo.webp';
import './AuthCard.css';

interface Props {
  subtitle: string;
  error: string;
  submitLabel: string;
  busy: boolean;
  busyLabel: string;
  onSubmit: (e: FormEvent) => void;
  /** The fields of the form */
  children: ReactNode;
}

/** The card with the logo and the form, shared by the login page and the "choose a password" page. */
export function AuthCard({ subtitle, error, submitLabel, busy, busyLabel, onSubmit, children }: Props) {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-gold-line" />
        <div className="auth-header">
          <img className="auth-logo" src={logo} alt="לוגו" />
          <div className="auth-title">ישיבת פני מנחם</div>
          <div className="auth-subtitle">{subtitle}</div>
        </div>

        <form onSubmit={onSubmit}>
          <div className="auth-fields">{children}</div>
          {error && <div className="auth-error">{error}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>
            {busy && <Loader2 size={15} className="spin" />}
            {busy ? busyLabel : submitLabel}
          </button>
        </form>
      </div>
    </div>
  );
}

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  onChange: (value: string) => void;
}

export function AuthField({ label, onChange, ...inputProps }: FieldProps) {
  return (
    <div className="auth-field">
      <label className="auth-label">{label}</label>
      <input className="auth-input" dir="ltr" onChange={(e) => onChange(e.target.value)} {...inputProps} />
    </div>
  );
}
