/** Marks a cancelled transaction in the lists: it is kept for history but is not in any balance. */
export function CancelledTag({ reason }: { reason?: string | null }) {
  return (
    <span title={reason ?? undefined} style={{
      fontSize: 11, fontWeight: 800, color: '#c62828', background: 'rgba(198,40,40,0.1)',
      border: '1px solid rgba(198,40,40,0.3)', borderRadius: 4, padding: '1px 6px', marginInlineStart: 6,
      display: 'inline-block', textDecoration: 'none',
    }}>
      בוטל
    </span>
  );
}
