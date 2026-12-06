import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { IncidentView } from '@/components/incident-view';
import { parseIncidentId } from '@/lib/incident-id';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseIncidentId((await params).id);
  return { title: id ? `Incident ${id}` : 'Page not found' };
}

export default async function IncidentPage({ params }: Props) {
  const id = parseIncidentId((await params).id);
  if (!id) notFound();
  // A new key per incident, so nothing of the previous one is shown while loading.
  return <IncidentView key={id} id={id} />;
}
