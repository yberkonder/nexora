import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { useAppStore } from '../stores/useAppStore';

interface PhasePlaceholderProps {
  icon: LucideIcon;
  title: string;
  phase: string;
  description: string;
  plannedItems: string[];
}

export function PhasePlaceholder({
  icon: Icon,
  title,
  phase,
  description,
  plannedItems,
}: PhasePlaceholderProps) {
  const setActiveSection = useAppStore((s) => s.setActiveSection);

  return (
    <div className="nx-page-scroll">
      <div className="nx-page-container">
        <section className="nx-card nx-placeholder-card">
          <div className="nx-placeholder-icon">
            <Icon size={24} />
          </div>
          <span className="nx-badge nx-badge-accent">{phase} — Planlandı</span>
          <h1 className="nx-placeholder-title">{title}</h1>
          <p className="nx-placeholder-desc">{description}</p>
          <ul className="nx-scope-list">
            {plannedItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <button
            type="button"
            className="nx-btn nx-btn-primary"
            style={{ marginTop: 6 }}
            onClick={() => setActiveSection('notes')}
          >
            <span>Aktif Kalem Prototipine Dön</span>
            <ArrowRight size={15} />
          </button>
        </section>
      </div>
    </div>
  );
}
