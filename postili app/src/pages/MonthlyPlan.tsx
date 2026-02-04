import { AppLayout } from '@/components/layout/AppLayout';

export default function MonthlyPlan() {
  return (
    <AppLayout 
      title="Monthly Plan"
      breadcrumbs={[{ label: 'Monthly Plan' }]}
    >
      <div className="p-6 rounded-xl border bg-muted/30">
        Monthly Plan is temporarily unavailable.
      </div>
    </AppLayout>
  );
}
