import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthCard, AuthField } from '../components/auth/AuthCard';
import { useAuth } from '../context/AuthContext';
import { authErrorMessage } from '../utils/dbErrors';
import { passwordChosen } from '../utils/passwordLink';

/** Opened from an invitation or a password-reset email. */
export default function SetPasswordPage({ onDone }: { onDone?: () => void }) {
  const { updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setError('הסיסמה חייבת להכיל לפחות 6 תווים');
      return;
    }
    if (password !== confirm) {
      setError('הסיסמאות אינן תואמות');
      return;
    }
    setLoading(true);
    setError('');
    const err = await updatePassword(password);
    if (err) {
      setError(authErrorMessage(err));
      setLoading(false);
    } else {
      passwordChosen();
      onDone?.();
      navigate('/', { replace: true });
    }
  }

  return (
    <AuthCard
      subtitle="הגדרת סיסמה"
      error={error}
      submitLabel="שמור סיסמה וכנס"
      busy={loading}
      busyLabel="שומר..."
      onSubmit={handleSubmit}
    >
      <AuthField label="סיסמה חדשה" type="password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="לפחות 6 תווים" />
      <AuthField label="אימות סיסמה" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="••••••••" />
    </AuthCard>
  );
}
