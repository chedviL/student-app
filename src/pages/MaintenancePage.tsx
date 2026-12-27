import './MaintenancePage.css';

/** Shown to everyone instead of the site when MAINTENANCE_MODE is on (see AppRouter). */
export default function MaintenancePage() {
  return (
    <div className="maintenance-page">
      <div className="maintenance-card">
        <div className="maintenance-icon">🔧</div>
        <h1>תחזוקה קצרה</h1>
        <p>
          האתר נמצא כעת בתחזוקה קצרה ויחזור לפעילות בעוד מספר דקות.
          <br />
          תודה על הסבלנות 💛
        </p>
        <div className="maintenance-dots">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}
