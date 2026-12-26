/**
 * CharacterSelectChild.tsx  (child portal)
 *
 * Shown on first login when character_id is null,
 * or when the child taps "Change Guide".
 *
 * - Fetches all characters from GET /api/characters (public, no auth)
 * - Shows CharacterCard (2D SVG) for each character
 * - On select: PATCH /api/child/me { character_id } (child token)
 * - Navigates to /child/dashboard on success
 *
 * NOTE: This is the child-portal version. The parent-portal version
 * (client/src/pages/parent/CharacterSelect.tsx) is not used here.
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { StarBackground, GlassCard, GlowButton } from '../../components/common';
import CharacterCard from '../../components/character/CharacterCard';
import type { CharacterCardData } from '../../components/character/CharacterCard';
import CharacterGuide from '../../components/common/CharacterGuide';
import { useChildStore } from '../../store/childStore';
import { useAuthStore } from '../../store/authStore';
import { api } from '../../services/api';

interface CharacterData extends CharacterCardData {
  model_key: string;
}

export default function CharacterSelectChild() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const setProfile = useChildStore((s) => s.setProfile);
  const childToken = useAuthStore((s) => s.childToken);

  const [characters, setCharacters] = useState<CharacterData[]>([]);
  const [selected, setSelected] = useState<string | null>(profile?.character_id ?? null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';

  useEffect(() => {
    if (!childToken) { navigate('/', { replace: true }); return; }
    api.get<CharacterData[]>('/api/characters')
      .then((r) => {
        setCharacters(r.data);
        // Pre-select current character if any
        if (profile?.character_id) setSelected(profile.character_id);
      })
      .catch(() => setError(t('character_select_load_error')))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childToken]);

  const guideCharacter = characters.find((c) => c.id === selected) ?? characters[0] ?? null;
  const guideMessage = t('character_select_hint');

  async function handleConfirm() {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch('/api/child/me', { character_id: selected });
      // Update local profile — also carry the model_key forward
      if (profile) {
        const selectedChar = characters.find((c) => c.id === selected);
        setProfile({
          ...profile,
          character_id: selected,
          character_model_key: selectedChar?.model_key ?? profile.character_model_key ?? null,
        });
      }
      navigate('/child/dashboard');
    } catch {
      setError(t('character_select_save_error'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: '2rem 1.5rem',
        position: 'relative',
      }}
    >
      <StarBackground intensity="calm" />

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '2rem',
          maxWidth: '700px',
          width: '100%',
          position: 'relative',
          zIndex: 2,
          paddingTop: '2rem',
        }}
      >
        {/* Guide speaks the prompt */}
        {guideCharacter && (
          <CharacterGuide
            characterKey={guideCharacter.model_key}
            fallbackSvg={guideCharacter.fallback_svg}
            message={guideMessage}
            lang={lang}
            autoSpeak
            size={160}
          />
        )}

        <GlassCard style={{ width: '100%', textAlign: 'center' }}>
          <h1
            className="nl-title-gold"
            style={{ fontSize: 'clamp(1.5rem, 4vw, 2rem)', margin: '0 0 0.5rem', fontWeight: 700 }}
          >
            {t('character_select_title')}
          </h1>

          {loading && (
            <p style={{ color: 'var(--color-muted)', margin: '2rem 0' }}>{t('loading')}</p>
          )}

          {error && (
            <p style={{ color: 'var(--color-error)', margin: '1rem 0', fontSize: '1rem' }}>{error}</p>
          )}

          {!loading && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '1rem',
                justifyContent: 'center',
                marginTop: '1.5rem',
              }}
            >
              {characters.map((char) => (
                <CharacterCard
                  key={char.id}
                  character={char}
                  selected={selected === char.id}
                  language={lang}
                  onSelect={(id) => setSelected(id)}
                />
              ))}
            </div>
          )}

          {!loading && (
            <div style={{ marginTop: '2rem' }}>
              <GlowButton
                variant="accent"
                size="lg"
                onClick={handleConfirm}
                disabled={!selected || saving}
                style={{ minWidth: '180px' }}
              >
                {saving ? t('saving') : t('character_select_confirm')}
              </GlowButton>
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
