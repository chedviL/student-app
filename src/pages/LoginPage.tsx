import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthCard, AuthField } from '../components/auth/AuthCard';
import { useAuth } from '../context/AuthContext';
import { authErrorMessage } from '../utils/dbErrors';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('יש למלא אימייל וסיסמה');
      return;
    }
    setLoading(true);
    setError('');
    const err = await signIn(email.trim(), password);
    if (err) {
      setError(authErrorMessage(err));
      setLoading(false);
    } else {
      navigate('/', { replace: true });
    }
  }

  return (
    <AuthCard
      subtitle="כניסה למערכת הניהול"
      error={error}
      submitLabel="כניסה"
      busy={loading}
      busyLabel="מתחבר..."
      onSubmit={handleSubmit}
    >
      <AuthField label="אימייל" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="admin@example.com" />
      <AuthField label="סיסמה" type="password" value={password} onChange={setPassword} autoComplete="current-password" placeholder="••••••••" />
    </AuthCard>
  );
}
