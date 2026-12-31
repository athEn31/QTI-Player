import React, { useEffect, useState } from 'react';
import './FeedbackModal.css';

type FeedbackCategory = 'improvement' | 'feature' | 'bug';

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
  tool?: string;
  onNotify?: (message: string) => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ open, onClose, tool, onNotify }) => {
  const [category, setCategory] = useState<FeedbackCategory>('improvement');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
    else setToast(msg);
  };

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || sending) return;
    setSending(true);
    const payload = {
      tool: tool || 'app',
      category,
      message: message.trim(),
      url: location.href,
      createdAt: new Date().toISOString(),
    };
    try {
      const endpoint = import.meta.env.VITE_FEEDBACK_ENDPOINT as string | undefined;
      if (endpoint) {
        await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        const list = JSON.parse(localStorage.getItem('qti_user_feedback') || '[]') as unknown[];
        list.push(payload);
        localStorage.setItem('qti_user_feedback', JSON.stringify(list));
      }
      onClose();
      setMessage('');
      notify('Thank you for your feedback!');
    } catch {
      notify('Could not send feedback right now.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {open && (
        <div
          className="fb-shared-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fbSharedTitle"
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
          }}
        >
          <form className="fb-shared-modal" onSubmit={(e) => void submitFeedback(e)}>
            <div className="fb-shared-head">
              <div>
                <h2 id="fbSharedTitle">Any issue you faced?</h2>
                <p className="fb-shared-sub">Tell us to improve</p>
              </div>
            </div>
            <div className="fb-shared-cats" role="group" aria-label="Feedback type">
              <button
                type="button"
                className={category === 'improvement' ? 'is-active' : ''}
                onClick={() => setCategory('improvement')}
              >
                What can be improved
              </button>
              <button
                type="button"
                className={category === 'feature' ? 'is-active' : ''}
                onClick={() => setCategory('feature')}
              >
                Add functionality
              </button>
              <button
                type="button"
                className={category === 'bug' ? 'is-active' : ''}
                onClick={() => setCategory('bug')}
              >
                Not working
              </button>
            </div>
            <textarea
              required
              autoFocus
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us what can be improved, what functionality you need, or what is not working…"
            />
            <div className="fb-shared-actions">
              <button type="button" onClick={onClose}>
                Maybe later
              </button>
              <button
                type="submit"
                className="fb-shared-primary"
                disabled={sending || !message.trim()}
              >
                {sending ? 'Sending…' : 'Send feedback'}
              </button>
            </div>
          </form>
        </div>
      )}
      {toast && (
        <div className="fb-shared-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
};
