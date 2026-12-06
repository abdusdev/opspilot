import type { Metadata } from 'next';
import { AskForm } from '@/components/ask-form';

export const metadata: Metadata = { title: 'Ask' };

export default function AskPage() {
  return (
    <>
      <h1>Ask OpsPilot</h1>
      <AskForm />
    </>
  );
}
