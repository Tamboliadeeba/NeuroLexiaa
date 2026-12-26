import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { GlassCard, GlowButton } from '../../components/common';

interface Character {
  id: string;
  key: string;
  name: string;
  sprite_svg: string;
  description_en: string;
  description_hi: string;
}

interface Props {
  selectedId: string | null;
  onChange: (id: string) => void;
}

export default function CharacterSelect({ selectedId, onChange }: Props) {
  const { t, i18n } = useTranslation('parent');
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/api/characters')
      .then((r) => setCharacters(r.data as Character[]))
      .finally(() => setLoading(false));
  }, []);

  const isHi = i18n.language.startsWith('hi');

  return (
    <div>
      <p style={{ color: 'var(--color-text)', fontWeight: 600, fontSize: '1rem', margin: '0 0 0.75rem', letterSpacing: '0.04em' }}>
        {t('character_select_title')}
      </p>
      {loading ? (
        <p style={{ color: 'var(--color-muted)' }}>{t('loading')}</p>
      ) : (
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          {characters.map((ch) => {
            const isSelected = ch.id === selectedId;
            return (
              <button
                key={ch.id}
                onClick={() => onChange(ch.id)}
                aria-pressed={isSelected}
                title={isHi ? ch.description_hi : ch.description_en}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.75rem',
                  background: isSelected ? 'rgba(123,97,255,0.22)' : 'rgba(13,16,53,0.5)',
                  border: `2px solid ${isSelected ? 'var(--color-accent)' : 'rgba(123,97,255,0.2)'}`,
                  borderRadius: '0.875rem',
                  cursor: 'pointer',
                  color: 'var(--color-text)',
                  minWidth: 80,
                  minHeight: 48,
                  transition: 'border-color 0.2s, background 0.2s',
                }}
              >
                <div
                  style={{ width: 48, height: 48 }}
                  dangerouslySetInnerHTML={{ __html: ch.sprite_svg }}
                />
                <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{ch.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
