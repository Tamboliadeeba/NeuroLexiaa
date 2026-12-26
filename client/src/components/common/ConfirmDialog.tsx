import { useTranslation } from 'react-i18next';
import { GlowButton } from './index';
import GlassCard from './GlassCard';

interface Props {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export default function ConfirmDialog({ message, onConfirm, onCancel, loading }: Props) {
  const { t } = useTranslation('parent');

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(4px)',
      }}
      role="dialog"
      aria-modal="true"
    >
      <GlassCard style={{ maxWidth: 420, width: '100%', textAlign: 'center', padding: '2rem' }}>
        <p
          style={{
            color: 'var(--color-text)',
            fontSize: '1.1rem',
            lineHeight: 1.7,
            margin: '0 0 1.75rem',
          }}
        >
          {message}
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <GlowButton variant="ghost" size="md" onClick={onCancel} disabled={loading}>
            {t('confirm_cancel')}
          </GlowButton>
          <GlowButton variant="accent" size="md" onClick={onConfirm} disabled={loading}>
            {loading ? t('loading') : t('confirm_yes')}
          </GlowButton>
        </div>
      </GlassCard>
    </div>
  );
}
