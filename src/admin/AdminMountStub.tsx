import type { FC } from 'react';

export interface AdminMountStubProps {
  readonly phaseLabel?: string;
}

/**
 * Isolated React 19 stub reserved for Phase 5 (/admin custom CMS shell).
 * Kept strictly decoupled from public static Astro components.
 */
export const AdminMountStub: FC<AdminMountStubProps> = ({
  phaseLabel = 'فاز ۵ — داشبورد مدیریت محتوا',
}) => {
  return (
    <section dir="rtl" lang="fa" aria-label={phaseLabel}>
      <p>{phaseLabel}</p>
    </section>
  );
};

export default AdminMountStub;
