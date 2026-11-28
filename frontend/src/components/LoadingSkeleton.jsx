export function LoadingSkeleton({ variant = 'cards', count = 3 }) {
  if (variant === 'stats') {
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 16,
        }}
        aria-busy="true"
        aria-label="Loading summary statistics"
      >
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="card" style={{ padding: 20 }}>
            <div className="skeleton" style={{ width: '48%', height: 12, marginBottom: 12 }} />
            <div className="skeleton" style={{ width: '35%', height: 28 }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
        gap: 20,
      }}
      aria-busy="true"
      aria-label="Loading items"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="card" style={{ padding: 22, display: 'grid', gap: 14 }}>
          <div className="skeleton" style={{ width: '65%', height: 22 }} />
          <div className="skeleton" style={{ width: '45%', height: 14 }} />
          <div className="skeleton" style={{ width: '100%', height: 52 }} />
          <div className="skeleton" style={{ width: '100%', height: 8 }} />
          <div className="skeleton" style={{ width: '40%', height: 38, justifySelf: 'end' }} />
        </div>
      ))}
    </div>
  );
}
