/**
 * Astrotales.tsx — Phase 3: minimal "Coming soon" screen
 */
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { StarBackground, GlassCard, GlowButton } from '../../../components/common';
import CharacterGuide from '../../../components/common/CharacterGuide';
import { useChildStore } from '../../../store/childStore';
import { useGameStore } from '../../../store/gameStore';
import AstrotalesIcon from '../../../components/child/game-icons/AstrotalesIcon';

export default function Astrotales() {
  const { t, i18n } = useTranslation('child');
  const navigate = useNavigate();
  const profile = useChildStore((s) => s.profile);
  const setSelectedGame = useGameStore((s) => s.setSelectedGame);
  const lang = (i18n.language === 'hi' ? 'hi' : 'en') as 'en' | 'hi';

  useEffect(() => { setSelectedGame('astrotales'); }, [setSelectedGame]);

  const spokenMessage = `${t('game_card_astro')}. ${t('coming_soon_desc')}`;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', position: 'relative' }}>
      <StarBackground intensity="calm" />
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} style={{ maxWidth: '420px', width: '100%', zIndex: 2, position: 'relative' }}>
        <GlassCard style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem' }}>
          <div aria-hidden="true"><AstrotalesIcon size={72} /></div>
          <h1 style={{ fontSize: 'clamp(1.4rem, 4vw, 1.8rem)', margin: 0, fontWeight: 700, color: 'var(--color-text)' }}>
            {t('game_card_astro')}
          </h1>
          {profile?.character_model_key && (
            <CharacterGuide
              characterKey={profile.character_model_key}
              fallbackSvg={null}
              message={spokenMessage}
              bubbleText={t('coming_soon')}
              lang={lang}
              autoSpeak
              size={110}
            />
          )}
          <GlowButton variant="accent" size="md" onClick={() => navigate('/child/dashboard')}>
            {t('coming_soon_back')}
          </GlowButton>
        </GlassCard>
      </motion.div>
    </div>
  );
}
