/**
 * ParentPageContainer
 *
 * A thin centering wrapper for every parent portal page.
 * Provides a consistent max-width, centred with auto side margins,
 * and responsive horizontal padding.
 *
 * Usage:
 *   <ParentPageContainer>          — standard width  (max 1100 px)
 *   <ParentPageContainer wide>     — dashboard width (max 1280 px)
 *   <ParentPageContainer narrow>   — form width      (max 640 px)
 */

export function ParentPageContainer({
  children,
  wide,
  narrow,
}: {
  children: React.ReactNode;
  wide?: boolean;
  narrow?: boolean;
}) {
  const maxWidth = narrow ? '640px' : wide ? '1280px' : '1100px';

  return (
    <div
      style={{
        width: '100%',
        maxWidth,
        marginInline: 'auto',
        paddingInline: 'clamp(16px, 4vw, 48px)',
        boxSizing: 'border-box',
        position: 'relative',
        zIndex: 2,
      }}
    >
      {children}
    </div>
  );
}
