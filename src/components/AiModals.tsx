import { useState } from 'react';
import { isSupabaseConfigured, supabase } from '../utils/supabase';
import './AiModals.css';

export const FREE_DAILY_LIMIT = 10;

interface PricingPlan {
  id: string;
  name: string;
  price: string;
  unit: string;
  limit: string;
  description: string;
  recommended?: boolean;
}

const INDIVIDUAL_PLANS: PricingPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: '$3',
    unit: '/ user / mo',
    limit: '100 requests / day',
    description: 'Up to 3,000 AI fixes/month with fast patch mode.',
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '$7',
    unit: '/ user / mo',
    limit: '300 requests / day',
    description: 'Up to 9,000 AI fixes/month with priority routing.',
    recommended: true,
  },
  {
    id: 'power',
    name: 'Power',
    price: '$15',
    unit: '/ user / mo',
    limit: '1,000 requests / day',
    description: 'Up to 30,000 AI fixes/month for heavy authoring.',
  },
];

const BUSINESS_PLANS: PricingPlan[] = [
  {
    id: 'biz-5',
    name: 'Business 5 Users',
    price: '$14',
    unit: '/ mo',
    limit: '100 requests / day per seat',
    description: '5 team seats included (500 team fixes/day total).',
    recommended: true,
  },
  {
    id: 'biz-15',
    name: 'Business Scale 15',
    price: '$39',
    unit: '/ mo',
    limit: '150 requests / day per seat',
    description: '15 team seats included (2,250 team fixes/day total).',
  },
];

interface AiAuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function AiAuthModal({ open, onClose, onSuccess }: AiAuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (!open) return null;

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !isSupabaseConfigured) {
      setError('Please try again after sometime.');
      return;
    }
    setLoading(true);
    setError('');
    setInfo('');
    try {
      if (mode === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({ email, password });
        if (signUpErr) throw signUpErr;
        if (data.session) {
          onSuccess?.();
          onClose();
        } else {
          setInfo('Check your email to confirm your account, then sign in.');
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
        if (signInErr) throw signInErr;
        onSuccess?.();
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleAuth() {
    if (!supabase || !isSupabaseConfigured) {
      setError('Please try again after sometime.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.href },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      setLoading(false);
    }
  }

  return (
    <div className="ai-modal-backdrop" role="dialog" aria-modal="true" aria-label="Sign in for AI Fix">
      <div className="ai-modal">
        <div className="ai-modal-head">
          <div>
            <h2>{mode === 'signin' ? 'Sign in to use AI Fix' : 'Create your AI Fix account'}</h2>
            <p className="ai-modal-sub">
              Free includes {FREE_DAILY_LIMIT} AI fixes per day. Your request count is synced to your account.
            </p>
          </div>
          <button type="button" className="ai-modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <button
          type="button"
          className="ai-google-btn"
          onClick={handleGoogleAuth}
          disabled={loading}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.66Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.1Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="ai-auth-divider">
          <span>or with email</span>
        </div>

        <form className="ai-auth-form" onSubmit={handleEmailAuth}>
          <label className="ai-field">
            <span>Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <label className="ai-field">
            <span>Password</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </label>

          {error && <p className="ai-auth-error" role="alert">{error}</p>}
          {info && <p className="ai-auth-info">{info}</p>}

          <button type="submit" className="ai-primary-btn" disabled={loading}>
            {loading ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Sign up'}
          </button>
        </form>

        <p className="ai-auth-switch">
          {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            className="ai-link-btn"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError('');
              setInfo('');
            }}
          >
            {mode === 'signin' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}

interface AiPricingModalProps {
  open: boolean;
  onClose: () => void;
  dailyUsed?: number;
}

export function AiPricingModal({ open, onClose, dailyUsed }: AiPricingModalProps) {
  const [tab, setTab] = useState<'individual' | 'business'>('individual');
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  if (!open) return null;

  const plans = tab === 'individual' ? INDIVIDUAL_PLANS : BUSINESS_PLANS;

  return (
    <div className="ai-modal-backdrop" role="dialog" aria-modal="true" aria-label="Upgrade AI Fix">
      <div className="ai-modal pricing-modal">
        <div className="ai-modal-head">
          <div>
            <h2>Upgrade AI Fix</h2>
            <p className="ai-modal-sub">
              {typeof dailyUsed === 'number' && dailyUsed >= FREE_DAILY_LIMIT
                ? `You have used ${dailyUsed}/${FREE_DAILY_LIMIT} free AI fixes today. `
                : `Free includes ${FREE_DAILY_LIMIT} AI fixes/day. `}
              Choose a plan for higher daily limits and priority routing.
            </p>
          </div>
          <button type="button" className="ai-modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className={`pricing-tabs ${tab === 'business' ? 'is-business' : ''}`} role="tablist" aria-label="Plan type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'individual'}
            className={`pricing-tab ${tab === 'individual' ? 'active' : ''}`}
            onClick={() => {
              setTab('individual');
              setSelectedPlan(null);
            }}
          >
            Individual
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'business'}
            className={`pricing-tab ${tab === 'business' ? 'active' : ''}`}
            onClick={() => {
              setTab('business');
              setSelectedPlan(null);
            }}
          >
            Business (Teams)
          </button>
        </div>

        <div className={`pricing-grid ${tab === 'business' ? 'pricing-grid-two' : ''}`}>
          {plans.map((plan) => (
            <div key={plan.id} className={`pricing-card ${plan.recommended ? 'recommended' : ''}`}>
              <div className="pricing-card-head">
                <h3>{plan.name}</h3>
                {plan.recommended && <span className="pricing-badge">Recommended</span>}
              </div>
              <div className="pricing-price-row">
                <span className="pricing-price">{plan.price}</span>
                <span className="pricing-unit">{plan.unit}</span>
              </div>
              <p className="pricing-limit">{plan.limit}</p>
              <p className="pricing-desc">{plan.description}</p>
              <button
                type="button"
                className={`pricing-cta ${plan.recommended ? 'primary' : ''}`}
                onClick={() => setSelectedPlan(plan.name)}
              >
                Choose {plan.name}
              </button>
            </div>
          ))}
        </div>

        {selectedPlan && (
          <p className="pricing-note" role="status">
            Selected <strong>{selectedPlan}</strong>. Self-serve billing is coming soon — contact support to activate your plan immediately.
          </p>
        )}
      </div>
    </div>
  );
}
