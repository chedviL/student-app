import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

/** One number at the top of a table page, for example "120 students". */
export function StatCard({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <motion.div
      className="db-stat-card"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="db-stat-icon">{icon}</div>
      <div className="db-stat-value">{value}</div>
      <div className="db-stat-label">{label}</div>
    </motion.div>
  );
}
